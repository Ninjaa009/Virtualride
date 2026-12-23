package com.ninjaa009.vridebridge;

import android.Manifest;
import android.app.*;
import android.bluetooth.BluetoothAdapter;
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

/**
 * The M5 bridge's screen: what it measures, and the settings of m5/ui.html. Black on white with no motion so that it
 * suits an e-ink display.
 */
public final class MainActivity extends Activity implements M5.Listener {
    private static final int ASK = 1, ASK_BT = 2;
    static final int METER = 1, TRAINER = 2;
    private static final String[] KIND = {"รับจาก", "Power Meter", "Smart Trainer"};
    private M5 m;
    private TextView power, cad, speed, inState, outState, inLabel, mode, note, trainer, meter, test;
    private int wanted, others; // the kind that the list is for, and how many of the other kind went by
    private View buttons;
    private AlertDialog picker;
    private final List<M5.Sensor> sensors = new ArrayList<>();
    private ArrayAdapter<String> names;
    private final Handler h = new Handler(Looper.getMainLooper());
    private boolean askedOnce;
    private float dp;

    @Override protected void onCreate(Bundle s) {
        super.onCreate(s);
        dp = getResources().getDisplayMetrics().density;
        m = new M5(this, this);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR);
        build();
    }

    // a look at another app keeps the link; longer away gives the place on the board back
    private final Runnable leave = new Runnable() { @Override public void run() { m.stop(); } };
    @Override protected void onStart() { super.onStart(); h.removeCallbacks(leave); go(false); changed(); }
    @Override protected void onStop() { closePicker(); h.postDelayed(leave, 20000); super.onStop(); }
    @Override protected void onDestroy() { h.removeCallbacks(leave); m.stop(); super.onDestroy(); }
    @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); build(); changed(); }

    /* ---------- connecting ---------- */
    private static String[] perms() {
        return Build.VERSION.SDK_INT >= 31 ? new String[]{"android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT"}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION};
    }

    private boolean allowed() {
        for (String p : perms()) if (checkSelfPermission(p) != PackageManager.PERMISSION_GRANTED) return false;
        return true;
    }

    /** By itself when the app opens, or because the person tapped the message. */
    private void go(boolean tapped) {
        if (m.state != M5.OFF) return;
        if (!allowed()) {
            m.problem = "ยังไม่ได้อนุญาต Bluetooth · แตะที่นี่เพื่ออนุญาต";
            if (tapped || !askedOnce) { askedOnce = true; requestPermissions(perms(), ASK); }
            return;
        }
        BluetoothAdapter a = m.adapter();
        if (a != null && !a.isEnabled()) {
            m.problem = "Bluetooth ปิดอยู่ · แตะที่นี่เพื่อเปิด";
            if (tapped) startActivityForResult(new Intent(BluetoothAdapter.ACTION_REQUEST_ENABLE), ASK_BT);
            return;
        }
        LocationManager l = (LocationManager) getSystemService(LOCATION_SERVICE);
        if (Build.VERSION.SDK_INT < 31 && l != null && !l.isProviderEnabled(LocationManager.GPS_PROVIDER) && !l.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
            m.problem = "เปิดตำแหน่ง (Location) ก่อน Android รุ่นนี้ถึงจะหา M5 ได้ · แตะที่นี่";
            if (tapped) try { startActivity(new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)); } catch (ActivityNotFoundException e) { toast("เปิดจากการตั้งค่าของเครื่อง"); }
            return;
        }
        m.start();
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code != ASK || r.length == 0) return;
        go(false);
        // refused for good: Android shows no question any more
        if (!allowed() && !shouldShowRequestPermissionRationale(perms()[0])) m.problem = "เปิดการตั้งค่าของเครื่อง → แอป → VRide M5 → สิทธิ์ แล้วอนุญาตอุปกรณ์ใกล้เคียง (หรือตำแหน่ง)";
        changed();
    }

    @Override protected void onActivityResult(int code, int res, Intent i) { if (code == ASK_BT) { go(false); changed(); } }
    private void toast(String t) { Toast.makeText(this, t, Toast.LENGTH_LONG).show(); }

    /* ---------- choosing the power meter: the board does the looking ---------- */
    private void choose(int kind) {
        closePicker();
        wanted = kind;
        names = new ArrayAdapter<>(this, android.R.layout.simple_list_item_1);
        AlertDialog.Builder q = new AlertDialog.Builder(this).setTitle(looking())
                .setAdapter(names, (d, i) -> { M5.Sensor s = sensors.get(i); m.use(s); toast("กำลังให้ M5 ต่อ " + title(s)); })
                .setNegativeButton("ปิด", null).setPositiveButton("ค้นหาอีกครั้ง", null);
        if (m.link > 0) q.setNeutralButton("เลิกใช้ตัวเดิม", (d, w) -> m.forget());
        AlertDialog p = picker = q.create();
        p.setOnDismissListener(d -> { if (picker == d) picker = null; });
        p.show();
        p.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v -> search());
        search();
    }

    private void search() {
        if (picker == null) return;
        sensors.clear();
        names.clear();
        others = 0;
        picker.setTitle(looking());
        picker.getButton(DialogInterface.BUTTON_POSITIVE).setEnabled(false);
        m.scan();
        h.removeCallbacks(late);
        h.postDelayed(late, 16000);
    }
    private final Runnable late = new Runnable() { @Override public void run() { scanEnded(); } };

    private String looking() { return "กำลังค้นหา " + KIND[wanted] + "… หมุนบันไดให้ตื่น"; }
    private static String title(M5.Sensor s) { return s.name.isEmpty() ? "ไม่มีชื่อ " + s.addr : s.name; }

    @Override public void found(M5.Sensor s) {
        if (picker == null) return;
        if (s.trainer != (wanted == TRAINER)) { others++; return; }
        String t = title(s) + (s.addr.equals(m.sensorAddr) ? "\nใช้อยู่" : s.rssi > -65 ? "\nอยู่ใกล้" : "");
        for (int i = 0; i < sensors.size(); i++) if (sensors.get(i).addr.equals(s.addr)) {
            if (s.name.isEmpty()) return;
            sensors.set(i, s);
            names.remove(names.getItem(i));
            names.insert(t, i);
            return;
        }
        sensors.add(s);
        names.add(t);
    }

    @Override public void scanEnded() {
        h.removeCallbacks(late);
        if (picker == null) return;
        picker.setTitle(!sensors.isEmpty() ? "แตะชื่อเพื่อเลือก" : others > 0 ? "ไม่พบ " + KIND[wanted] + " แต่พบ " + KIND[3 - wanted] + " · ลองอีกปุ่ม" : "ไม่พบ " + KIND[wanted] + " · หมุนบันได และปิดแอปอื่นที่ต่ออยู่");
        picker.getButton(DialogInterface.BUTTON_POSITIVE).setEnabled(true);
    }

    private void closePicker() { Dialog p = picker; picker = null; h.removeCallbacks(late); if (p != null) p.dismiss(); }

    /** The four values of Virtualride's "Rider & bike" that the board's speed formula uses. */
    private void speedSettings() {
        if (m.body == null) { toast("ต้องลงโปรแกรม M5 รุ่น 1.2 ขึ้นไปก่อน"); return; }
        String[] label = {"น้ำหนักตัว (kg)", "น้ำหนักจักรยาน (kg)", "CdA (m²)", "Crr"};
        EditText[] in = new EditText[label.length];
        LinearLayout l = box(this, LinearLayout.VERTICAL);
        l.setPadding(px(24), px(8), px(24), 0);
        TextView why = text(15, false, Gravity.START);
        why.setText("M5 คิดความเร็วจากวัตต์ด้วยสูตรเดียวกับ Virtualride แบบทางราบ ใส่ให้ตรงกับแท็บค่าตั้งในแอป");
        l.addView(why);
        for (int i = 0; i < label.length; i++) {
            LinearLayout r = box(this, LinearLayout.HORIZONTAL);
            r.setGravity(Gravity.CENTER_VERTICAL);
            TextView t = text(16, true, Gravity.START);
            t.setText(label[i]);
            in[i] = new EditText(this);
            in[i].setSingleLine();
            in[i].setInputType(InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL);
            in[i].setText(M5.num(m.body[i]));
            r.addView(t, lp(0, ViewGroup.LayoutParams.WRAP_CONTENT, 3, 0, 0));
            r.addView(in[i], lp(0, ViewGroup.LayoutParams.WRAP_CONTENT, 2, 0, 10));
            l.addView(r);
        }
        ScrollView sc = new ScrollView(this);
        sc.addView(l);
        AlertDialog d = new AlertDialog.Builder(this).setTitle("ค่าคิดความเร็ว").setView(sc).setNegativeButton("ยกเลิก", null).setPositiveButton("บันทึก", null).create();
        d.show();
        d.getButton(DialogInterface.BUTTON_POSITIVE).setOnClickListener(v -> {
            double[] x = new double[in.length];
            boolean good = true;
            for (int i = 0; i < in.length; i++) {
                try { x[i] = Double.parseDouble(in[i].getText().toString().trim().replace(',', '.')); } catch (NumberFormatException e) { x[i] = -1; }
                boolean ok = M5.fits(i, x[i]);
                in[i].setError(ok ? null : M5.num(M5.MIN[i]) + "–" + M5.num(M5.MAX[i]));
                good &= ok;
            }
            if (!good) return;
            if (m.state != M5.ON) { toast("M5 หลุด ยังไม่ได้บันทึก"); return; }
            m.setBody(x);
            d.dismiss();
        });
    }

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
        l.addView(t, new LinearLayout.LayoutParams(px(112), ViewGroup.LayoutParams.WRAP_CONTENT));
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
        mode = text(Math.max(22, Math.min(34, col * .055f)), true, Gravity.CENTER);
        mode.setPadding(px(18), px(4), px(18), px(4));
        LinearLayout.LayoutParams mp = lp(W, W, 0, 10, 0);
        mp.gravity = Gravity.CENTER_HORIZONTAL;
        nums.addView(mode, mp);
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
        note.setOnClickListener(v -> { go(true); changed(); });
        look(note, true);
        ctl.addView(note, lp(M, W, 0, 0, 0));
        inState = text(17, true, Gravity.START);
        outState = text(17, true, Gravity.START);
        LinearLayout from = row(KIND[0], inState);
        inLabel = (TextView) from.getChildAt(0);
        ctl.addView(from);
        ctl.addView(line());
        ctl.addView(row("ส่งต่อให้", outState));
        LinearLayout set = box(this, LinearLayout.VERTICAL);
        LinearLayout kinds = box(this, LinearLayout.HORIZONTAL);
        trainer = button("เลือก " + KIND[TRAINER], () -> choose(TRAINER));
        meter = button("เลือก " + KIND[METER], () -> choose(METER));
        kinds.addView(trainer, lp(0, M, 1, 0, 0));
        kinds.addView(meter, lp(0, M, 1, 0, 10));
        set.addView(kinds, lp(M, W, 0, 0, 0));
        LinearLayout end = box(this, LinearLayout.HORIZONTAL);
        test = button("ค่าทดสอบ", () -> m.test(!m.testing()));
        end.addView(button("ค่าคิดความเร็ว", this::speedSettings), lp(0, M, 1, 0, 0));
        end.addView(test, lp(0, M, 1, 0, 10));
        set.addView(end, lp(M, W, 0, 10, 0));
        ctl.addView(buttons = set, lp(M, W, 0, 8, 0));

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
        boolean on = m.fresh(), data = m.live(), none = on && m.link == 0;
        put(power, data ? String.valueOf(m.power) : "--");
        put(cad, data ? String.valueOf(m.cad) : "--");
        put(speed, data ? String.format(Locale.ROOT, "%.1f", m.kmh) : "--");
        String msg = m.problem != null ? m.problem : on ? null : m.state == M5.OFF ? "แตะที่นี่เพื่อเชื่อมต่อ M5"
                : m.state == M5.LOOK ? "กำลังหา M5… เสียบไฟแล้ววางไว้ใกล้ๆ" : m.state == M5.JOIN ? "กำลังเชื่อมต่อ M5…" : "รอข้อมูลจาก M5…";
        show(note, msg != null);
        if (msg != null) put(note, msg);
        put(inState, !on ? "–" : m.testing() ? "ค่าทดสอบ (ไม่ใช่ของจริง)" : none ? "ยังไม่ได้เลือก"
                : m.link == 2 ? m.sensor : "กำลังหา " + m.sensor + "… หมุนบันได");
        put(inLabel, KIND[on && !none && !m.testing() ? m.kind : 0]);
        // only a smart trainer can be steered; what is shown is what it said yes to
        boolean steer = on && m.link == 2 && m.erg && m.mode >= 0 && !m.testing();
        show(mode, steer);
        if (steer) {
            put(mode, m.mode == 0 ? "ERG ปิดอยู่" : m.mode == 5 ? "ERG " + m.modeValue + " W" : m.mode == 0x11 ? String.format(Locale.ROOT, "ความชัน %.1f%%", m.modeValue / 100.0) : "คุมแรงต้านอยู่");
            look(mode, m.mode != 0);
        }
        // Virtualride on a smart trainer does not listen to the power meter, so the board reports it apart
        put(outState, !on ? "–" : m.watchers > 0 || m.app ? "ต่ออยู่ " + Math.max(1, m.watchers) + " เครื่อง" : "รอนาฬิกาหรือ iPad มาต่อ");
        show(buttons, on);
        look(trainer, none);
        look(meter, none);
        look(test, m.testing());
        if (picker != null && m.state != M5.ON) closePicker();
    }
}
