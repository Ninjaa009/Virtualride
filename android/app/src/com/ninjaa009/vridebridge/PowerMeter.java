package com.ninjaa009.vridebridge;

/** Cycling Power Measurement (0x2A63) from watts, rpm and km/h. Same sums as m5/firmware/src/bridge.h. */
final class PowerMeter {
    static final double WHEEL_M = 2.105; // 700x25c; the watch has its own wheel-size setting

    private double last = -1, crankPhase, wheelPhase, crankAt, wheelAt;
    private int crank, power;
    private long wheel;

    void step(int watts, double rpm, double kmh, double now) {
        power = Math.max(0, Math.min(2500, watts));
        if (last < 0) { last = now; return; }
        double dt = now - last;
        last = now;
        double hz = rpm / 60;
        if (hz > 0) {
            crankPhase += hz * dt;
            while (crankPhase >= 1) { crankPhase--; crankAt = now - crankPhase / hz; crank++; }
        }
        hz = kmh / 3.6 / WHEEL_M;
        if (hz > 0) {
            wheelPhase += hz * dt;
            while (wheelPhase >= 1) { wheelPhase--; wheelAt = now - wheelPhase / hz; wheel++; }
        }
    }

    byte[] encode() {
        byte[] b = new byte[14];
        put16(b, 0, 0x0030); // wheel and crank revolution data present
        put16(b, 2, power);
        put16(b, 4, wheel);
        put16(b, 6, wheel >> 16);
        put16(b, 8, (long) (wheelAt * 2048));
        put16(b, 10, crank);
        put16(b, 12, (long) (crankAt * 1024));
        return b;
    }

    private static void put16(byte[] b, int i, long v) { b[i] = (byte) v; b[i + 1] = (byte) (v >> 8); }
}
