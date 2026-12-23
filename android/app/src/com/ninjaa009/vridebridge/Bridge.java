package com.ninjaa009.vridebridge;

import android.annotation.SuppressLint;
import android.bluetooth.*;
import android.bluetooth.le.*;
import android.content.*;
import android.os.*;
import java.util.*;

/**
 * Takes power, cadence and speed from Virtualride (which writes them, as it does to the M5Stack) or straight from
 * a trainer, and shows them as a Bluetooth power meter. Everything here runs on the main thread; Bluetooth
 * callbacks arrive on other threads and are posted over.
 */
@SuppressLint("MissingPermission")
final class Bridge {
    static final int FROM_APP = 0, FROM_TRAINER = 1;
    static final int T_NONE = 0, T_WAIT = 1, T_OK = 2;
    static final long STALE = 4000, TEST_MS = 600000;

    static UUID u16(int n) { return UUID.fromString(String.format(Locale.ROOT, "%08x-0000-1000-8000-00805f9b34fb", n)); }
    static final UUID CPS = u16(0x1818), CPM = u16(0x2a63), CPF = u16(0x2a65), LOC = u16(0x2a5d), CCCD = u16(0x2902);
    static final UUID FTMS = u16(0x1826), IBD = u16(0x2ad2);
    static final UUID APP = UUID.fromString("56520001-4d35-4000-8000-566972747561");
    static final UUID RIDE = UUID.fromString("56520002-4d35-4000-8000-566972747561");
    static final UUID STAT = UUID.fromString("56520003-4d35-4000-8000-566972747561");

    interface Listener { void changed(); }
    interface Found { void device(BluetoothDevice d, String name); }

    @SuppressLint("StaticFieldLeak") private static Bridge one; // holds the application context only
    static Bridge get(Context c) { if (one == null) one = new Bridge(c.getApplicationContext()); return one; }

    private final Context ctx;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final SharedPreferences pref;
    private final BluetoothManager mgr;
    Listener listener;

    boolean on, advertising, testing;
    String problem;      // shown to the person, null = fine
    int source;
    int trainerState;
    String trainerName;
    private String trainerAddr;
    private long testFrom;
    private final Reading app = new Reading(), trainer = new Reading();
    int power;
    double cad, kmh;
    boolean live;
    private final PowerMeter meter = new PowerMeter();
    final Speed speed = new Speed();
    private int ticks;

    private Bridge(Context c) {
        ctx = c;
        mgr = (BluetoothManager) c.getSystemService(Context.BLUETOOTH_SERVICE);
        pref = c.getSharedPreferences("bridge", Context.MODE_PRIVATE);
        source = pref.getInt("source", FROM_APP);
        trainerAddr = pref.getString("addr", null);
        trainerName = pref.getString("name", null);
        for (int i = 0; i < Speed.KEYS.length; i++) speed.put(i, pref.getFloat(Speed.KEYS[i], (float) Speed.FIRST[i]));
        c.registerReceiver(new BroadcastReceiver() {
            @Override public void onReceive(Context x, Intent i) {
                int s = i.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1);
                if (!on) return;
                if (s == BluetoothAdapter.STATE_OFF) { closeAll(); problem = "Bluetooth ปิดอยู่"; changed(); }
                else if (s == BluetoothAdapter.STATE_ON) { problem = null; open(); changed(); }
            }
        }, new IntentFilter(BluetoothAdapter.ACTION_STATE_CHANGED));
    }

    private void changed() { if (listener != null) listener.changed(); }
    BluetoothAdapter adapter() { return mgr == null ? null : mgr.getAdapter(); }

    /* ---------- on / off ---------- */
    void start() {
        if (on) return;
        on = true;
        problem = null;
        open();
        h.removeCallbacks(tick);
        h.post(tick);
        changed();
    }

    void stop() {
        on = false;
        testing = false;
        h.removeCallbacks(tick);
        closeAll();
        problem = null;
        power = 0;
        cad = kmh = 0;
        live = false;
        changed();
    }

    private void open() {
        BluetoothAdapter a = adapter();
        if (a == null) { problem = "เครื่องนี้ไม่มี Bluetooth"; return; }
        if (!a.isEnabled()) { problem = "Bluetooth ปิดอยู่"; return; }
        try {
            openServer(a);
            if (source == FROM_TRAINER && trainerAddr != null) lookFor(trainerAddr);
        } catch (SecurityException e) { problem = "ยังไม่ได้อนุญาต Bluetooth"; }
    }

    private void closeAll() {
        closeServer();
        dropTrainer();
    }

    void setSource(int s) {
        if (source == s) return;
        source = s;
        pref.edit().putInt("source", s).apply();
        if (s == FROM_APP) dropTrainer();
        else if (on && trainerAddr != null) try { lookFor(trainerAddr); } catch (SecurityException e) { problem = "ยังไม่ได้อนุญาตให้ค้นหาอุปกรณ์"; }
        changed();
    }

    /** Weight, CdA and Crr for the speed formula; false = outside the limits, nothing kept. */
    boolean setSpeed(int i, double x) {
        if (!speed.put(i, x)) return false;
        pref.edit().putFloat(Speed.KEYS[i], (float) x).apply();
        return true;
    }

    boolean hasTrainer() { return trainerAddr != null; }
    void setTesting(boolean t) { testing = t; testFrom = now(); changed(); }
    private static long now() { return SystemClock.elapsedRealtime(); }

    private final Runnable tick = new Runnable() {
        @Override public void run() {
            long t = now();
            if (testing && t - testFrom > TEST_MS) testing = false;
            Reading r = source == FROM_TRAINER ? trainer : app;
            r.expire(t, STALE);
            live = r.live(t, STALE);
            if (testing) { power = 150 + (int) (15 * Math.sin(t / 4000.0)); cad = 85; kmh = 30; }
            else {
                power = r.power;
                cad = r.cad;
                // Virtualride sends its own speed, hills included; a power meter has none, so work it out here
                kmh = source == FROM_TRAINER ? speed.step(power, cad, t / 1000.0) : r.kmh;
            }
            meter.step(power, cad, kmh, t / 1000.0);
            if (ticks++ % 5 == 0) { send(); changed(); }
            h.postDelayed(this, 200);
        }
    };

    /* ---------- the power meter that the watch sees ---------- */
    private BluetoothGattServer server;
    private BluetoothLeAdvertiser adv;
    private BluetoothGattCharacteristic cpm, stat;
    private final ArrayDeque<BluetoothGattService> toAdd = new ArrayDeque<>();
    private final Map<String, BluetoothDevice> cpmSubs = new LinkedHashMap<>(), statSubs = new LinkedHashMap<>();
    private boolean nameTooLong;

    int watchers() { return cpmSubs.size(); }

    private static BluetoothGattCharacteristic ch(UUID u, int props, int perms, byte[] v) {
        BluetoothGattCharacteristic c = new BluetoothGattCharacteristic(u, props, perms);
        if (v != null) c.setValue(v);
        if ((props & BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0)
            c.addDescriptor(new BluetoothGattDescriptor(CCCD, BluetoothGattDescriptor.PERMISSION_READ | BluetoothGattDescriptor.PERMISSION_WRITE));
        return c;
    }

    private void openServer(BluetoothAdapter a) {
        closeServer();
        adv = a.getBluetoothLeAdvertiser();
        if (adv == null) { problem = "ชิป Bluetooth ของเครื่องนี้ส่งสัญญาณเป็น sensor ไม่ได้ · ใช้ M5Stack แทน"; return; }
        server = mgr.openGattServer(ctx, serverCb);
        if (server == null) { problem = "เปิด Bluetooth ไม่สำเร็จ ลองปิดแล้วเปิดใหม่"; return; }
        int R = BluetoothGattCharacteristic.PROPERTY_READ, N = BluetoothGattCharacteristic.PROPERTY_NOTIFY, pr = BluetoothGattCharacteristic.PERMISSION_READ;
        BluetoothGattService p = new BluetoothGattService(CPS, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        p.addCharacteristic(cpm = ch(CPM, N, pr, new byte[14]));
        p.addCharacteristic(ch(CPF, R, pr, new byte[]{0x0C, 0, 0, 0})); // wheel and crank revolution data
        p.addCharacteristic(ch(LOC, R, pr, new byte[]{13}));            // rear hub, where a trainer measures
        BluetoothGattService s = new BluetoothGattService(APP, BluetoothGattService.SERVICE_TYPE_PRIMARY);
        s.addCharacteristic(ch(RIDE, BluetoothGattCharacteristic.PROPERTY_WRITE | BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE,
                BluetoothGattCharacteristic.PERMISSION_WRITE, null));
        s.addCharacteristic(stat = ch(STAT, R | N, pr, new byte[2]));
        toAdd.clear();
        toAdd.add(p);
        toAdd.add(s);
        nextService();
    }

    /** Android takes one service at a time; the next goes in when onServiceAdded comes. */
    private void nextService() {
        h.removeCallbacks(slowService);
        BluetoothGattService s = toAdd.poll();
        if (s == null) { advertise(); return; }
        if (server != null) server.addService(s);
        h.postDelayed(slowService, 3000);
    }
    private final Runnable slowService = new Runnable() { @Override public void run() { if (server != null) nextService(); } };

    private void advertise() {
        if (adv == null || server == null) return;
        if (steady != null) { steady.wake(); return; }
        if (Build.VERSION.SDK_INT >= 26 && !oldWay) {
            steady = new Steady();
            try { steady.start(); return; }
            catch (SecurityException e) { steady = null; problem = "ยังไม่ได้อนุญาต Bluetooth"; return; }
            catch (RuntimeException e) { steady = null; oldWay = true; }
        }
        AdvertiseSettings set = new AdvertiseSettings.Builder().setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setTxPowerLevel(AdvertiseSettings.ADVERTISE_TX_POWER_HIGH).setConnectable(true).setTimeout(0).build();
        AdvertiseData d = new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(CPS)).addServiceUuid(new ParcelUuid(APP)).build();
        AdvertiseData sr = new AdvertiseData.Builder().setIncludeDeviceName(!nameTooLong).build();
        try { adv.stopAdvertising(advCb); adv.startAdvertising(set, d, sr, advCb); }
        catch (IllegalStateException e) { problem = "Bluetooth ปิดอยู่"; }
        catch (SecurityException e) { problem = "ยังไม่ได้อนุญาต Bluetooth"; }
    }
    private final Runnable again = new Runnable() { @Override public void run() { if (on) advertise(); } };

    private Steady steady;
    private boolean oldWay;

    /**
     * One advertisement for the whole time that the bridge is on. Android gives every new advertisement a new random
     * address, and a watch or an iPad lists each address as another device with the same name, so this one is woken
     * up again when it stops, never replaced.
     */
    @android.annotation.TargetApi(26)
    private final class Steady extends AdvertisingSetCallback {
        private AdvertisingSet set;

        void start() {
            AdvertisingSetParameters p = new AdvertisingSetParameters.Builder().setLegacyMode(true).setConnectable(true).setScannable(true)
                    .setInterval(AdvertisingSetParameters.INTERVAL_LOW).setTxPowerLevel(AdvertisingSetParameters.TX_POWER_HIGH).build();
            AdvertiseData d = new AdvertiseData.Builder().addServiceUuid(new ParcelUuid(CPS)).addServiceUuid(new ParcelUuid(APP)).build();
            AdvertiseData sr = new AdvertiseData.Builder().setIncludeDeviceName(!nameTooLong).build();
            adv.startAdvertisingSet(p, d, sr, null, null, this);
        }

        /** Some phones stop when somebody connects. The same set goes on with the same address. */
        void wake() { if (set != null) try { set.enableAdvertising(true, 0, 0); } catch (RuntimeException e) { /* Bluetooth is off */ } }
        void stop() { try { adv.stopAdvertisingSet(this); } catch (RuntimeException e) { /* Bluetooth is off */ } }

        @Override public void onAdvertisingSetStarted(AdvertisingSet s, int tx, int st) {
            h.post(() -> {
                if (steady != this) return;
                if (st == ADVERTISE_SUCCESS) { set = s; advertising = true; problem = null; changed(); return; }
                steady = null;
                if (st == ADVERTISE_FAILED_DATA_TOO_LARGE && !nameTooLong) nameTooLong = true; else oldWay = true;
                advertise();
            });
        }
        @Override public void onAdvertisingEnabled(AdvertisingSet s, boolean yes, int st) {
            h.post(() -> {
                if (steady != this) return;
                advertising = yes;
                if (!yes) { h.removeCallbacks(again); h.postDelayed(again, 1000); }
                changed();
            });
        }
    }

    private final AdvertiseCallback advCb = new AdvertiseCallback() {
        @Override public void onStartSuccess(AdvertiseSettings s) { h.post(() -> { advertising = true; problem = null; changed(); }); }
        @Override public void onStartFailure(int e) {
            h.post(() -> {
                if (e == ADVERTISE_FAILED_ALREADY_STARTED) { advertising = true; return; }
                advertising = false;
                if (e == ADVERTISE_FAILED_DATA_TOO_LARGE && !nameTooLong) { nameTooLong = true; advertise(); return; }
                problem = e == ADVERTISE_FAILED_FEATURE_UNSUPPORTED ? "ชิป Bluetooth ของเครื่องนี้ส่งสัญญาณเป็น sensor ไม่ได้ · ใช้ M5Stack แทน"
                        : "ส่งสัญญาณไม่สำเร็จ (รหัส " + e + ") ลองปิดแล้วเปิด Bluetooth ใหม่";
                changed();
            });
        }
    };

    private void closeServer() {
        h.removeCallbacks(slowService);
        h.removeCallbacks(again);
        toAdd.clear();
        cpmSubs.clear();
        statSubs.clear();
        advertising = false;
        if (steady != null) steady.stop();
        steady = null;
        try { if (adv != null) adv.stopAdvertising(advCb); } catch (RuntimeException e) { /* Bluetooth is already off */ }
        try { if (server != null) server.close(); } catch (RuntimeException e) { /* same */ }
        adv = null;
        server = null;
    }

    private void send() {
        if (server == null || cpm == null) return;
        push(cpm, meter.encode(), cpmSubs);
        push(stat, new byte[]{(byte) watchers(), (byte) (testing ? 1 : 0)}, statSubs);
    }

    private void push(BluetoothGattCharacteristic c, byte[] v, Map<String, BluetoothDevice> to) {
        c.setValue(v);
        for (BluetoothDevice d : new ArrayList<>(to.values()))
            try { server.notifyCharacteristicChanged(d, c, false); } catch (RuntimeException e) { /* it has just left */ }
    }

    private final BluetoothGattServerCallback serverCb = new BluetoothGattServerCallback() {
        private void reply(BluetoothDevice d, int id, int status, int off, byte[] v) {
            BluetoothGattServer s = server;
            try { if (s != null) s.sendResponse(d, id, status, off, v); } catch (RuntimeException e) { /* it has just left */ }
        }
        @Override public void onServiceAdded(int st, BluetoothGattService s) { h.post(() -> { if (server != null) nextService(); }); }
        @Override public void onConnectionStateChange(BluetoothDevice d, int st, int state) {
            h.post(() -> {
                if (state == BluetoothProfile.STATE_DISCONNECTED) { cpmSubs.remove(d.getAddress()); statSubs.remove(d.getAddress()); }
                // some phones stop advertising when somebody connects; the app and the watch both need to find it
                h.removeCallbacks(again);
                if (on && server != null && !d.getAddress().equals(trainerAddr)) h.postDelayed(again, 1500);
                changed();
            });
        }
        @Override public void onCharacteristicReadRequest(BluetoothDevice d, int id, int off, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue();
            if (v == null) v = new byte[0];
            reply(d, id, off > v.length ? BluetoothGatt.GATT_INVALID_OFFSET : BluetoothGatt.GATT_SUCCESS, off,
                    off > v.length ? null : Arrays.copyOfRange(v, off, v.length));
        }
        @Override public void onCharacteristicWriteRequest(BluetoothDevice d, int id, BluetoothGattCharacteristic c, boolean prep, boolean need, int off, byte[] v) {
            if (need) reply(d, id, BluetoothGatt.GATT_SUCCESS, off, v);
            if (RIDE.equals(c.getUuid())) h.post(() -> { if (app.app(v, now()) && source == FROM_APP) testing = false; });
        }
        @Override public void onDescriptorReadRequest(BluetoothDevice d, int id, int off, BluetoothGattDescriptor x) {
            Map<String, BluetoothDevice> m = STAT.equals(x.getCharacteristic().getUuid()) ? statSubs : cpmSubs;
            reply(d, id, BluetoothGatt.GATT_SUCCESS, off, off > 0 ? new byte[0] : new byte[]{(byte) (m.containsKey(d.getAddress()) ? 1 : 0), 0});
        }
        @Override public void onDescriptorWriteRequest(BluetoothDevice d, int id, BluetoothGattDescriptor x, boolean prep, boolean need, int off, byte[] v) {
            if (need) reply(d, id, BluetoothGatt.GATT_SUCCESS, off, v);
            if (!CCCD.equals(x.getUuid())) return;
            boolean want = v != null && v.length > 0 && (v[0] & 3) != 0;
            UUID c = x.getCharacteristic().getUuid();
            h.post(() -> {
                Map<String, BluetoothDevice> m = STAT.equals(c) ? statSubs : cpmSubs;
                if (want) m.put(d.getAddress(), d); else m.remove(d.getAddress());
                changed();
            });
        }
    };

    /* ---------- the trainer, when it is the source ---------- */
    private BluetoothLeScanner scanner;
    private ScanCallback scanCb;
    private BluetoothDevice dev;
    private BluetoothGatt gatt;
    private int tries;

    /** Reports each trainer or power meter near by, once per device. */
    boolean scan(Found f) {
        stopScan();
        BluetoothAdapter a = adapter();
        scanner = a == null || !a.isEnabled() ? null : a.getBluetoothLeScanner();
        if (scanner == null) return false;
        List<ScanFilter> want = new ArrayList<>();
        for (UUID u : new UUID[]{FTMS, CPS}) want.add(new ScanFilter.Builder().setServiceUuid(new ParcelUuid(u)).build());
        Set<String> seen = new HashSet<>();
        scanCb = new ScanCallback() {
            @Override public void onScanResult(int t, ScanResult r) {
                h.post(() -> {
                    if (scanCb != this) return;
                    ScanRecord rec = r.getScanRecord();
                    String n = rec == null ? null : rec.getDeviceName();
                    if (n == null) n = r.getDevice().getName();
                    if (n != null && (n.startsWith("VRide M5") || n.equals(a.getName()))) return; // a bridge or this device, not a source
                    String key = r.getDevice().getAddress();
                    if (n == null ? seen.add(key) : seen.add(key + "n")) f.device(r.getDevice(), n);
                });
            }
            @Override public void onScanFailed(int e) { h.post(() -> { problem = "ค้นหาไม่สำเร็จ (รหัส " + e + ")"; changed(); }); }
        };
        scanner.startScan(want, new ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scanCb);
        return true;
    }

    void stopScan() {
        ScanCallback c = scanCb;
        scanCb = null;
        try { if (scanner != null && c != null) scanner.stopScan(c); } catch (RuntimeException e) { /* Bluetooth is already off */ }
    }

    /** A remembered address alone is not enough to connect after a restart, so find the device first. */
    private void lookFor(String addr) {
        dropTrainer();
        trainerState = T_WAIT;
        scan((d, n) -> { if (d.getAddress().equals(addr) && dev == null) { stopScan(); connect(d); } });
    }

    void useTrainer(BluetoothDevice d, String name) {
        dropTrainer();
        trainerAddr = d.getAddress();
        trainerName = name == null ? "เทรนเนอร์" : name;
        pref.edit().putString("addr", trainerAddr).putString("name", trainerName).apply();
        connect(d);
    }

    private void connect(BluetoothDevice d) {
        dev = d;
        trainerState = T_WAIT;
        closeGatt();
        gatt = d.connectGatt(ctx, false, gattCb, BluetoothDevice.TRANSPORT_LE);
        h.removeCallbacks(tooSlow);
        h.postDelayed(tooSlow, 15000);
        changed();
    }

    private final Runnable tooSlow = new Runnable() { @Override public void run() { if (trainerState != T_OK) retry(); } };
    private final Runnable redo = new Runnable() { @Override public void run() { if (dev != null && on) connect(dev); } };

    private void retry() {
        closeGatt();
        h.removeCallbacks(tooSlow);
        h.removeCallbacks(redo);
        if (dev == null) return;
        trainerState = T_WAIT;
        h.postDelayed(redo, Math.min(15000, 1500L * ++tries));
        changed();
    }

    private void closeGatt() {
        BluetoothGatt g = gatt;
        gatt = null;
        try { if (g != null) { g.disconnect(); g.close(); } } catch (RuntimeException e) { /* Bluetooth is already off */ }
    }

    private void dropTrainer() {
        stopScan();
        h.removeCallbacks(tooSlow);
        h.removeCallbacks(redo);
        dev = null;
        tries = 0;
        speed.reset();
        closeGatt();
        trainerState = T_NONE;
    }

    private final BluetoothGattCallback gattCb = new BluetoothGattCallback() {
        @Override public void onConnectionStateChange(BluetoothGatt g, int st, int state) {
            h.post(() -> {
                if (g != gatt) return;
                if (state == BluetoothProfile.STATE_CONNECTED) h.postDelayed(() -> { if (g == gatt) g.discoverServices(); }, 300);
                else if (state == BluetoothProfile.STATE_DISCONNECTED) retry();
            });
        }
        @Override public void onServicesDiscovered(BluetoothGatt g, int st) {
            h.post(() -> {
                if (g != gatt) return;
                BluetoothGattCharacteristic c = find(g, FTMS, IBD);
                if (c == null) c = find(g, CPS, CPM);
                BluetoothGattDescriptor x = c == null ? null : c.getDescriptor(CCCD);
                if (x == null) { problem = "อุปกรณ์นี้ไม่ส่งวัตต์"; dropTrainer(); changed(); return; }
                g.setCharacteristicNotification(c, true);
                x.setValue(BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE);
                if (!g.writeDescriptor(x)) retry();
            });
        }
        @Override public void onDescriptorWrite(BluetoothGatt g, BluetoothGattDescriptor x, int st) {
            h.post(() -> {
                if (g != gatt) return;
                if (st != BluetoothGatt.GATT_SUCCESS) { retry(); return; }
                h.removeCallbacks(tooSlow);
                trainerState = T_OK;
                tries = 0;
                problem = null;
                changed();
            });
        }
        @Override public void onCharacteristicChanged(BluetoothGatt g, BluetoothGattCharacteristic c) {
            byte[] v = c.getValue() == null ? null : c.getValue().clone();
            boolean ftms = IBD.equals(c.getUuid());
            h.post(() -> { if (g != gatt) return; if (ftms) trainer.trainer(v, now()); else trainer.meter(v, now()); });
        }
    };

    private static BluetoothGattCharacteristic find(BluetoothGatt g, UUID s, UUID c) {
        BluetoothGattService x = g.getService(s);
        return x == null ? null : x.getCharacteristic(c);
    }
}
