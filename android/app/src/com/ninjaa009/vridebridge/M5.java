package com.ninjaa009.vridebridge;

import android.annotation.SuppressLint;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.os.*;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.*;
import org.json.*;

/**
 * The link to the M5Stack bridge. The board says how things are once a second, one JSON line at a time, and takes short
 * text commands: the same talk as m5/ui.js has with it. This device only listens and asks; it is no sensor itself.
 * Everything here runs on the main thread; Bluetooth callbacks arrive on other threads and are posted over.
 */
@SuppressLint("MissingPermission")
final class M5 {
    static final int OFF = 0, LOOK = 1, JOIN = 2, ON = 3;
    static final long STALE = 4000, SILENT = 10000;
    static final String NAME = "VRide M5";
    static final double[] MIN = {30, 3, 0.15, 0.002}, MAX = {200, 30, 0.6, 0.012};

    private static UUID own(int n) { return UUID.fromString("5652000" + n + "-4d35-4000-8000-566972747561"); }
    static final UUID SVC = own(1), CMD = own(4), EVT = own(5);
    static final UUID CPS = UUID.fromString("00001818-0000-1000-8000-00805f9b34fb"), CCCD = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb");

    interface Listener { void changed(); void found(Sensor s); void scanEnded(); }
    /** A power meter or trainer that the board sees. */
    static final class Sensor { String addr, name; int type, rssi; boolean trainer; }

    private final Context ctx;
    private final Listener to;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final BluetoothManager mgr;

    int state = OFF;
    String problem;                 // shown to the person, null = fine
    // what the board said last
    String version = "", source = "", sensor = "", sensorAddr = "";
    int power, cad, watchers, link; // link: 0 nothing chosen, 1 looking for it, 2 connected
    double kmh;
    boolean erg, app;               // the source takes ERG and slope; Virtualride is there to send them
    int kind;                       // 0 not known yet, 1 power meter, 2 smart trainer
    int mode = -1, modeValue;       // what the trainer agreed to: 0 nothing, 5 ERG in W, 0x11 slope in 0.01 %; -1 before firmware 1.3
    double[] body;                  // rider kg, bike kg, CdA, Crr; null before firmware 1.2
    private long heardAt;

    M5(Context c, Listener l) {
        ctx = c.getApplicationContext();
        to = l;
        mgr = (BluetoothManager) c.getSystemService(Context.BLUETOOTH_SERVICE);
    }

    BluetoothAdapter adapter() { return mgr == null ? null : mgr.getAdapter(); }
    private static long now() { return SystemClock.elapsedRealtime(); }
    boolean fresh() { return state == ON && !version.isEmpty() && now() - heardAt < STALE; }
    boolean live() { return fresh() && !source.equals("none"); }
    boolean testing() { return fresh() && source.equals("test"); }

    /* ---------- on / off ---------- */
    void start() {
        if (state != OFF) return;
        problem = null;
        tries = 0;
        ctx.registerReceiver(radio, new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED));
        look();
        h.postDelayed(watch, 1000);
    }

    void stop() {
        if (state == OFF) return;
        ctx.unregisterReceiver(radio);
        h.removeCallbacks(watch);
        hangUp();
        state = OFF;
        to.changed();
    }

    private final BroadcastReceiver radio = new BroadcastReceiver() {
        @Override public void onReceive(Context x, Intent i) {
            int s = i.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1);
            if (state == OFF) return;
            if (s == BluetoothAdapter.STATE_OFF) { hangUp(); state = LOOK; problem = "Bluetooth ปิดอยู่"; to.changed(); }
            else if (s == BluetoothAdapter.STATE_ON) { problem = null; tries = 0; look(); }
        }
    };

    private boolean wasFresh;
    private final Runnable watch = new Runnable() {
        @Override public void run() {
            if (state == ON && now() - heardAt > SILENT) again();
            boolean f = fresh();
            if (f != wasFresh) { wasFresh = f; to.changed(); }
            h.postDelayed(this, 1000);
        }
    };

    /* ---------- finding the board ---------- */
    private BluetoothLeScanner scanner;
    private ScanCallback scanCb;
    private int tries;

    private final Runnable look = new Runnable() { @Override public void run() { look(); } };

    private void look() {
        hangUp();
        state = LOOK;
        BluetoothAdapter a = adapter();
        if (a == null) { problem = "เครื่องนี้ไม่มี Bluetooth"; to.changed(); return; }
        if (!a.isEnabled() || (scanner = a.getBluetoothLeScanner()) == null) { problem = "Bluetooth ปิดอยู่"; to.changed(); return; }
        List<ScanFilter> want = new ArrayList<>();
        // the name and 1818 are in the advertisement itself, the board's own service only in its scan response
        want.add(new ScanFilter.Builder().setDeviceName(NAME).build());
        for (UUID u : new UUID[]{CPS, SVC}) want.add(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(u)).build());
        scanCb = new ScanCallback() {
            @Override public void onScanResult(int t, ScanResult r) {
                h.post(() -> {
                    if (scanCb != this) return;
                    ScanRecord rec = r.getScanRecord();
                    String n = rec == null ? null : rec.getDeviceName();
                    if (n == null) n = r.getDevice().getName();
                    boolean mine = rec != null && rec.getServiceUuids() != null && rec.getServiceUuids().contains(new ParcelUuid(SVC));
                    if (mine || n != null && n.startsWith(NAME)) join(r.getDevice());
                });
            }
            @Override public void onScanFailed(int e) {
                h.post(() -> { if (scanCb == this) { problem = "ค้นหาไม่สำเร็จ (รหัส " + e + ") ลองปิดแล้วเปิด Bluetooth"; again(); } });
            }
        };
        try { scanner.startScan(want, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scanCb); }
        catch (SecurityException e) { scanCb = null; problem = "ยังไม่ได้อนุญาต Bluetooth"; }
        catch (IllegalStateException e) { scanCb = null; problem = "Bluetooth ปิดอยู่"; }
        h.postDelayed(look, 120000); // Android puts a scan to sleep after some time
        to.changed();
    }

    private void stopScan() {
        ScanCallback c = scanCb;
        scanCb = null;
        try { if (scanner != null && c != null) scanner.stopScan(c); } catch (RuntimeException e) { /* Bluetooth is already off */ }
    }

    /** Look again after a while; Android refuses more than five scans in half a minute. */
    private void again() {
        hangUp();
        state = LOOK;
        h.postDelayed(look, Math.min(15000, 2000L * ++tries));
        to.changed();
    }

    /* ---------- talking to it ---------- */
    private BluetoothGatt gatt;
    private BluetoothGattCharacteristic cmd;
    private final ByteArrayOutputStream line = new ByteArrayOutputStream();
    private final ArrayDeque<String> out = new ArrayDeque<>();
    private boolean writing;
    private int refused;

    private void join(BluetoothDevice d) {
        hangUp();
        state = JOIN;
        gatt = d.connectGatt(ctx, false, gattCb, BluetoothDevice.TRANSPORT_LE);
        h.postDelayed(tooSlow, 15000);
        to.changed();
    }

    private final Runnable tooSlow = () -> { if (state == JOIN) again(); };

    private void hangUp() {
        stopScan();
        h.removeCallbacks(look);
        h.removeCallbacks(tooSlow);
        h.removeCallbacks(freed);
        BluetoothGatt g = gatt;
        gatt = null;
        cmd = null;
        out.clear();
        writing = false;
        line.reset();
        version = source = sensor = sensorAddr = "";
        body = null;
        link = kind = 0;
        mode = -1;
        erg = app = false;
        try { if (g != null) { g.disconnect(); g.close(); } } catch (RuntimeException e) { /* Bluetooth is already off */ }
    }

    private final BluetoothGattCallback gattCb = new BluetoothGattCallback() {
        @Override public void onConnectionStateChange(BluetoothGatt g, int st, int s) {
            h.post(() -> {
                if (g != gatt) return;
                if (s == BluetoothProfile.STATE_CONNECTED) h.postDelayed(() -> { if (g == gatt && !g.requestMtu(247)) g.discoverServices(); }, 300);
                else if (s == BluetoothProfile.STATE_DISCONNECTED) again();
            });
        }
        @Override public void onMtuChanged(BluetoothGatt g, int mtu, int st) {
            h.post(() -> { if (g == gatt && state == JOIN && cmd == null) g.discoverServices(); });
        }
        @Override public void onServicesDiscovered(BluetoothGatt g, int st) {
            h.post(() -> {
                if (g != gatt || cmd != null) return;
                BluetoothGattService s = g.getService(SVC);
                BluetoothGattCharacteristic e = s == null ? null : s.getCharacteristic(EVT);
                BluetoothGattDescriptor x = e == null ? null : e.getDescriptor(CCCD);
                if (x == null) { problem = "โปรแกรมใน M5 เป็นรุ่นเก่า · ลงรุ่น 1.3 จากคอมก่อน"; again(); return; }
                cmd = s.getCharacteristic(CMD);
                g.setCharacteristicNotification(e, true);
                x.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                if (!g.writeDescriptor(x)) again();
            });
        }
        @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor x, int st) {
            h.post(() -> {
                if (g != gatt) return;
                if (st != BluetoothGatt.GATT_SUCCESS) { again(); return; }
                h.removeCallbacks(tooSlow);
                state = ON;
                heardAt = now();
                problem = null;
                to.changed();
            });
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue() == null ? null : c.getValue().clone();
            if (v != null && EVT.equals(c.getUuid())) h.post(() -> { if (g == gatt) take(v); });
        }
        @Override public void onCharacteristicWrite(BluetoothGatt g, BluetoothGattCharacteristic c, int st) {
            h.post(() -> { if (g == gatt) freed.run(); });
        }
    };

    private void take(byte[] v) {
        for (byte b : v) {
            if (b != '\n') { if (line.size() < 2000) line.write(b); continue; }
            String s = new String(line.toByteArray(), StandardCharsets.UTF_8).trim();
            line.reset();
            try { read(new JSONObject(s)); } catch (JSONException e) { /* the first line can lack its head */ }
        }
    }

    private void read(JSONObject o) {
        if (o.has("d")) {
            Sensor s = new Sensor();
            s.addr = o.optString("d");
            s.name = o.optString("n");
            s.type = o.optInt("y");
            s.rssi = o.optInt("r", -100);
            s.trainer = o.optInt("f") == 1;
            to.found(s);
        } else if (o.has("scan")) to.scanEnded();
        else if (o.has("v")) {
            heardAt = now();
            tries = 0;
            version = o.optString("v");
            source = o.optString("s", "none");
            power = o.optInt("p");
            cad = o.optInt("c");
            kmh = o.optDouble("k", 0);
            watchers = o.optInt("w");
            link = o.optInt("t");
            sensor = o.optString("tn");
            sensorAddr = o.optString("ta");
            erg = o.optInt("e") == 1;
            app = o.optInt("a") == 1;
            kind = o.optInt("y", erg ? 2 : 0);
            mode = o.optInt("m", -1);
            modeValue = o.optInt("mv");
            JSONArray q = o.optJSONArray("q");
            body = q == null || q.length() != 4 ? null : new double[]{q.optDouble(0), q.optDouble(1), q.optDouble(2), q.optDouble(3)};
            wasFresh = true;
            to.changed();
        }
    }

    /* ---------- commands ---------- */
    private final Runnable freed = new Runnable() { @Override public void run() { h.removeCallbacks(this); writing = false; next(); } };

    private void send(String s) { if (state != ON) return; out.add(s); next(); }

    private void next() {
        if (writing || out.isEmpty() || gatt == null || cmd == null) return;
        cmd.setValue(out.peek().getBytes(StandardCharsets.UTF_8));
        cmd.setWriteType(BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT);
        writing = true;
        boolean ok = gatt.writeCharacteristic(cmd);
        if (ok || ++refused > 5) { out.poll(); refused = 0; }
        h.postDelayed(freed, ok ? 3000 : 200); // the answer normally comes long before that
    }

    void scan() { send("SCAN"); }
    void use(Sensor s) { send("USE " + s.addr + " " + s.type + " " + s.name); }
    void forget() { send("FORGET"); }
    void test(boolean on) { send(on ? "TEST 1" : "TEST 0"); }

    static boolean fits(int i, double x) { return x >= MIN[i] && x <= MAX[i]; }
    void setBody(double[] v) {
        StringBuilder s = new StringBuilder("SET");
        for (double x : v) s.append(' ').append(num(x));
        send(s.toString());
    }

    static String num(double x) {
        return new java.math.BigDecimal(String.format(Locale.ROOT, "%.4f", x)).stripTrailingZeros().toPlainString();
    }
}
