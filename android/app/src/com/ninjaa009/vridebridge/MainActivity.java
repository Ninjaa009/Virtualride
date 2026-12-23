package com.ninjaa009.vridebridge;

import android.Manifest;
import android.app.*;
import android.bluetooth.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.*;
import android.graphics.drawable.GradientDrawable;
import android.location.LocationManager;
import android.os.*;
import android.provider.Settings;
import android.text.InputType;
import android.view.*;
import android.widget.*;
import java.util.*;

/** One screen, black on white with no motion so that it suits an e-ink display. */
public final class MainActivity extends Activity implements Bridge.Listener {
    private static final int ASK_ON = 1, ASK_TRAINER = 2, ASK_BT = 3;
    private Bridge b;
    private TextView power, cad, speed, inState, outState, note;
    private TextView go, srcApp, srcTrainer, pick, test;
    private View meterRow;
    private Dialog picker;
    private float dp;

    @Override protected void onCreate(Bundle s) {
        super.onCreate(s);
        dp = getResources().getDisplayMetrics().density;
        b = Bridge.get(this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        build();
        if (s == null && !b.on) turnOn();
    }

    @Override protected void onStart() { super.onStart(); b.listener = this; changed(); }
    @Override protected void onStop() { b.listener = null; closePicker(); super.onStop(); }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); build(); changed(); }

    /* ---------- actions ---------- */
    private boolean need(int code, String... perms) {
        List<String> l = new ArrayList<>();
        for (String p : perms) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) l.add(p);
        if (l.isEmpty()) return false;
        requestPermissions(l.toArray(new String[0]), code);
        return true;
    }

    private void turnOn() {
        if (Build.VERSION.SDK_INT >= 31 && need(ASK_ON, "android.permission.BLUETOOTH_CONNECT", "android.permission.BLUETOOTH_ADVERTISE")) return;
        BluetoothAdapter a = b.adapter();
        if (a != null && !a.isEnabled()) { startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ASK_BT); return; }
        b.start();
        KeepService.set(this, true);
    }

    private void turnOff() { b.stop(); KeepService.set(this, false); }

    private void choose() {
        boolean asked = Build.VERSION.SDK_INT >= 31
                ? need(ASK_TRAINER, "android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT", Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION)
                : need(ASK_TRAINER, Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION);
        if (asked) return;
        LocationManager m = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (m != null && !m.isProviderEnabled(LocationManager.GPS_PROVIDER) && !m.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            new AlertDialog.Builder(this).setTitle("เปิดตำแหน่งก่อน").setMessage("Android ต้องเปิดตำแหน่ง (Location) ไว้ ถึงจะค้นหาเทรนเนอร์ผ่าน Bluetooth ได้ แอปนี้ไม่เก็บตำแหน่ง")
                    .setPositiveButton("เปิดการตั้งค่า", (d, w) -> { try { startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); } catch (ActivityNotFoundException e) { toast("เปิดจากการตั้งค่าของเครื่อง"); } })
                    .setNegativeButton("ยกเลิก", null).show();
            return;
        }
        if (!b.on) { turnOn(); if (!b.on) return; }
        showPicker();
    }

    private void showPicker() {
        closePicker();
        List<BluetoothDevice> devs = new ArrayList<>();
        ArrayAdapter<String> names = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1);
        picker = new AlertDialog.Builder(this).setTitle("กำลังค้นหา… หมุนบันไดให้ power meter ตื่น")
                .setAdapter(names, (d, i) -> { b.stopScan(); b.useTrainer(devs.get(i), names.getItem(i)); })
                .setNegativeButton("ยกเลิก", null).create();
        picker.setOnDismissListener(d -> { if (picker == d) { b.stopScan(); picker = null; } });
        boolean ok;
        try {
            ok = b.scan((d, n) -> {
                for (int i = 0; i < devs.size(); i++) if (devs.get(i).equals(d)) {
                    if (n != null) { names.remove(names.getItem(i)); names.insert(n, i); }
                    return;
                }
                // the same name at a new address is the same thing seen again
                for (int i = 0; n != null && i < devs.size(); i++) if (n.equals(names.getItem(i))) { devs.set(i, d); return; }
                devs.add(d);
                names.add(n == null ? "ไม่มีชื่อ " + d.getAddress() : n);
            });
        } catch (SecurityException e) { ok = false; }
        if (ok) picker.show(); else { picker = null; toast("ค้นหาไม่ได้ · เช็กว่าเปิด Bluetooth และอนุญาตแล้ว"); }
    }

    /** The four values of Virtualride's "Rider & bike" that its speed formula uses. */
    private void speedSettings() {
        String[] names = {"น้ำหนักตัว (kg)", "น้ำหนักจักรยาน (kg)", "CdA (m²)", "Crr"};
        EditText[] in = new EditText[names.length];
        LinearLayout l = box(this, LinearLayout.VERTICAL);
        l.setPadding(px(24), px(8), px(24), 0);
        TextView why = text(15, false, Gravity.START);
        why.setText("ใช้สูตรเดียวกับ Virtualride แบบทางราบ ใส่ให้ตรงกับแท็บตั้งค่าในแอป");
        l.addView(why);
        for (int i = 0; i < names.length; i++) {
            LinearLayout r = box(this, LinearLayout.HORIZONTAL);
            r.setGravity(Gravity.CENTER_VERTICAL);
            TextView t = text(16, true, Gravity.START);
            t.setText(names[i]);
            in[i] = new EditText(this);
            in[i].setSingleLine();
            in[i].setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
            in[i].setText(num(b.speed.set[i]));
            r.addView(t, lp(0, ViewGroup.LayoutParams.WRAP_CONTENT, 3, 0, 0));
            r.addView(in[i], lp(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2, 0, 10));
            l.addView(r);
        }
        ScrollView sc = new ScrollView(this);
        sc.addView(l);
        new AlertDialog.Builder(this).setTitle("ค่าคิดความเร็ว").setView(sc).setNegativeButton("ยกเลิก", null)
                .setPositiveButton("บันทึก", (d, w) -> {
                    StringBuilder bad = new StringBuilder();
                    for (int i = 0; i < in.length; i++) {
                        boolean ok;
                        try { ok = b.setSpeed(i, Double.parseDouble(in[i].getText().toString().trim().replace(',', '.'))); }
                        catch (NumberFormatException e) { ok = false; }
                        if (!ok) bad.append(bad.length() > 0 ? " · " : "").append(names[i]).append(' ').append(num(Speed.MIN[i])).append("–").append(num(Speed.MAX[i]));
                    }
                    if (bad.length() > 0) toast("ไม่ได้บันทึก ต้องอยู่ในช่วง " + bad);
                }).show();
    }

    private static String num(double x) { return new java.math.BigDecimal(String.format(Locale.ROOT, "%.4f", x)).stripTrailingZeros().toPlainString(); }

    private void closePicker() { Dialog p = picker; if (p != null) p.dismiss(); }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        boolean ok = r.length > 0;
        for (int i = 0; i < r.length; i++)
            // with only the approximate location Android finds no sensors
            if (r[i] != PackageManager.PERMISSION_GRANTED) ok = false;
        if (!ok) { toast(code == ASK_TRAINER ? "ต้องอนุญาตอุปกรณ์ใกล้เคียงและตำแหน่งแบบแม่นยำ ถึงจะค้นหาเทรนเนอร์ได้" : "ต้องอนุญาตอุปกรณ์ใกล้เคียง ถึงจะส่งค่าได้"); return; }
        if (code == ASK_ON) turnOn(); else if (code == ASK_TRAINER) choose();
    }

    @Override protected void onActivityResult(int code, int res, Intent i) { if (code == ASK_BT && res == RESULT_OK) turnOn(); }
    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    /* ---------- screen ---------- */
    private int px(float v) { return Math.round(v * dp); }

    private TextView text(float sp, boolean bold, int gravity) {
        TextView t = new TextView(this);
        t.setTextSize(sp);
        t.setTextColor(Color.BLACK);
        t.setGravity(gravity);
        if (bold) t.setTypeface(Typeface.DEFAULT_BOLD);
        return t;
    }

    private void look(TextView t, boolean dark) {
        if (t.getTag() != null && t.getTag().equals(dark)) return;
        t.setTag(dark);
        GradientDrawable g = new GradientDrawable();
        g.setColor(dark ? Color.BLACK : Color.WHITE);
        g.setStroke(px(2), Color.BLACK);
        g.setCornerRadius(px(4));
        t.setBackground(g);
        t.setTextColor(dark ? Color.WHITE : Color.BLACK);
    }

    private TextView button(String label, Runnable r) {
        TextView t = text(17, true, Gravity.CENTER);
        t.setText(label);
        t.setMinHeight(px(54));
        t.setPadding(px(10), px(8), px(10), px(8));
        t.setClickable(true);
        t.setFocusable(true);
        t.setOnClickListener(v -> { r.run(); changed(); });
        look(t, false);
        return t;
    }

    private static LinearLayout box(Context c, int dir) { LinearLayout l = new LinearLayout(c); l.setOrientation(dir); return l; }
    private LinearLayout.LayoutParams lp(int w, int h, float weight, int top, int left) {
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(w, h, weight);
        p.topMargin = px(top);
        p.leftMargin = px(left);
        return p;
    }

    private LinearLayout stat(TextView value, String label) {
        LinearLayout l = box(this, LinearLayout.VERTICAL);
        l.addView(value);
        TextView t = text(16, false, Gravity.CENTER);
        t.setText(label);
        // digits have no tails, so the empty foot of the big line is taken back
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        p.topMargin = -Math.round(value.getTextSize() * .12f);
        l.addView(t, p);
        return l;
    }

    private LinearLayout row(String label, TextView value) {
        LinearLayout l = box(this, LinearLayout.HORIZONTAL);
        l.setPadding(0, px(10), 0, px(10));
        TextView t = text(16, false, Gravity.START);
        t.setText(label);
        l.addView(t, new LinearLayout.LayoutParams(px(56), ViewGroup.LayoutParams.WRAP_CONTENT));
        l.addView(value, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        return l;
    }

    private View line() { View v = new View(this); v.setBackgroundColor(Color.BLACK); v.setLayoutParams(new LinearLayout.LayoutParams(-1, px(1))); return v; }

    private void build() {
        final int M = ViewGroup.LayoutParams.MATCH_PARENT, W = ViewGroup.LayoutParams.WRAP_CONTENT;
        Configuration c = getResources().getConfiguration();
        boolean wide = c.screenWidthDp > c.screenHeightDp && c.screenWidthDp >= 560;
        int col = wide ? c.screenWidthDp / 2 : c.screenWidthDp;

        LinearLayout nums = box(this, LinearLayout.VERTICAL);
        nums.setGravity(Gravity.CENTER);
        power = text(Math.max(80, Math.min(190, Math.min(col * .36f, c.screenHeightDp * (wide ? .38f : .24f)))), true, Gravity.CENTER);
        power.setIncludeFontPadding(false);
        power.setSingleLine();
        nums.addView(stat(power, "วัตต์"), lp(M, W, 0, 0, 0));
        LinearLayout two = box(this, LinearLayout.HORIZONTAL);
        float small = Math.max(38, Math.min(76, col * .13f));
        cad = text(small, true, Gravity.CENTER);
        speed = text(small, true, Gravity.CENTER);
        two.addView(stat(cad, "รอบขา rpm"), lp(0, W, 1, 0, 0));
        two.addView(stat(speed, "ความเร็ว km/h"), lp(0, W, 1, 0, 0));
        nums.addView(two, lp(M, W, 0, 14, 0));

        LinearLayout ctl = box(this, LinearLayout.VERTICAL);
        note = text(16, true, Gravity.START);
        note.setPadding(px(12), px(10), px(12), px(10));
        look(note, true);
        ctl.addView(note, lp(M, W, 0, 0, 0));
        inState = text(17, true, Gravity.START);
        outState = text(17, true, Gravity.START);
        ctl.addView(row("เข้า", inState));
        ctl.addView(line());
        ctl.addView(row("ออก", outState));
        TextView ask = text(16, false, Gravity.START);
        ask.setText("เอาวัตต์มาจาก");
        ctl.addView(ask, lp(M, W, 0, 10, 0));
        LinearLayout src = box(this, LinearLayout.HORIZONTAL);
        srcApp = button("iPad ส่งมา", () -> b.setSource(Bridge.FROM_APP));
        srcTrainer = button("Power meter", () -> { b.setSource(Bridge.FROM_TRAINER); if (!b.hasTrainer()) choose(); });
        src.addView(srcTrainer, lp(0, M, 1, 0, 0));
        src.addView(srcApp, lp(0, M, 1, 0, 10));
        ctl.addView(src, lp(M, W, 0, 4, 0));
        LinearLayout mr = box(this, LinearLayout.HORIZONTAL);
        pick = button("เลือกตัว", this::choose);
        mr.addView(pick, lp(0, M, 1, 0, 0));
        mr.addView(button("ค่าคิดความเร็ว", this::speedSettings), lp(0, M, 1, 0, 10));
        ctl.addView(meterRow = mr, lp(M, W, 0, 10, 0));
        LinearLayout end = box(this, LinearLayout.HORIZONTAL);
        test = button("ค่าทดสอบ", () -> b.setTesting(!b.testing));
        go = button("", () -> { if (b.on) turnOff(); else turnOn(); });
        end.addView(test, lp(0, M, 1, 0, 0));
        end.addView(go, lp(0, M, 1, 0, 10));
        ctl.addView(end, lp(M, W, 0, 10, 0));

        LinearLayout root = box(this, wide ? LinearLayout.HORIZONTAL : LinearLayout.VERTICAL);
        root.setPadding(px(20), px(16), px(20), px(20));
        root.setGravity(Gravity.CENTER);
        root.addView(nums, wide ? lp(0, W, 1, 0, 0) : lp(M, W, 0, 0, 0));
        root.addView(ctl, wide ? lp(0, W, 1, 0, 24) : lp(M, W, 0, 24, 0));
        ScrollView sc = new ScrollView(this);
        sc.setFillViewport(true);
        sc.setBackgroundColor(Color.WHITE);
        sc.setFitsSystemWindows(true);
        sc.addView(root, new ScrollView.LayoutParams(M, W));
        setContentView(sc);
    }

    /** E-ink redraws whatever is set, so set only what differs. */
    private static void put(TextView t, String s) { if (!s.contentEquals(t.getText())) t.setText(s); }
    private static void show(View v, boolean on) { int w = on ? View.VISIBLE : View.GONE; if (v.getVisibility() != w) v.setVisibility(w); }

    @Override public void changed() {
        if (power == null) return;
        boolean data = b.on && (b.testing || b.live), app = b.source == Bridge.FROM_APP;
        put(power, data ? String.valueOf(b.power) : "--");
        put(cad, data ? String.valueOf(Math.round(b.cad)) : "--");
        put(speed, data ? String.format(Locale.ROOT, "%.1f", b.kmh) : "--");
        String in;
        if (!b.on) in = "หยุดอยู่";
        else if (b.testing) in = "ค่าทดสอบ (ไม่ใช่ของจริง)";
        else if (app) in = b.live ? "Virtualride กำลังส่งค่า" : "รอ Virtualride บน iPad";
        else if (!b.hasTrainer()) in = "ยังไม่ได้เลือก power meter";
        else if (b.trainerState == Bridge.T_OK) in = b.trainerName + (b.live ? "" : " · รอวัตต์");
        else in = "กำลังหา " + b.trainerName + "…";
        put(inState, in);
        int n = b.watchers();
        put(outState, !b.on || !b.advertising && n == 0 ? "ยังไม่ส่งสัญญาณ" : n == 0 ? "รอนาฬิกาหรือ iPad มาต่อ" : "ต่ออยู่ " + n + " เครื่อง");
        show(note, b.problem != null);
        if (b.problem != null) put(note, b.problem);
        look(srcApp, app);
        look(srcTrainer, !app);
        show(meterRow, !app);
        put(pick, b.hasTrainer() ? "เปลี่ยนตัว" : "เลือกตัว");
        look(test, b.testing);
        test.setEnabled(b.on);
        put(go, b.on ? "หยุดส่ง" : "เริ่มส่ง");
        look(go, !b.on);
    }
}
