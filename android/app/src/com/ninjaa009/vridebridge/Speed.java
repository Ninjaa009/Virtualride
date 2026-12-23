package com.ninjaa009.vridebridge;

/**
 * Speed from power on a flat road, for a power meter that has none. The same formula as VR.step in core.js:
 * m*1.03*dv/dt = 0.976*P/v - m*g*Crr - 0.5*rho*CdA*v^2, in steps of at most 0.05 s, with the app's rule that three
 * seconds without power and cadence is a stop.
 */
final class Speed {
    static final String[] KEYS = {"rider", "bike", "cda", "crr"};
    static final double[] FIRST = {70, 9, 0.32, 0.004}, MIN = {30, 3, 0.15, 0.002}, MAX = {200, 30, 0.6, 0.012};

    final double[] set = FIRST.clone();
    private double v, last = -1, idleSince = -1; // m/s, s, s

    /** Takes a value only if it lies within the limits that Virtualride has. */
    boolean put(int i, double x) {
        if (!(x >= MIN[i] && x <= MAX[i])) return false;
        set[i] = x;
        return true;
    }

    void reset() { v = 0; last = idleSince = -1; }

    /** Watts and rpm now, time in seconds; gives km/h. */
    double step(double watts, double rpm, double now) {
        double dt = last < 0 ? 0 : Math.min(5, now - last);
        last = now;
        if (watts <= 0 && (v < 1.5 || rpm <= 0)) {
            if (idleSince < 0) idleSince = now;
            if (now - idleSince > 3) { v = 0; return 0; }
        } else idleSince = -1;
        if (dt <= 0) return v * 3.6;
        double m = set[0] + set[1];
        int n = Math.max(1, (int) Math.ceil(dt / 0.05));
        double h = dt / n;
        for (int k = 0; k < n; k++) {
            double f = watts * 0.976 / Math.max(v, 1) - m * 9.81 * set[3] - 0.5 * 1.2 * set[2] * v * v;
            v = Math.max(0, v + f / (m * 1.03) * h);
        }
        return v * 3.6;
    }
}
