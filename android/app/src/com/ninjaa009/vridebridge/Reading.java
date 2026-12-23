package com.ninjaa009.vridebridge;

/** Last known watts, rpm and km/h from one source, and the parsers that fill it. */
final class Reading {
    int power;
    double cad, kmh;
    long powerAt = -1, cadAt = -1, speedAt = -1; // ms, -1 = never
    private int crank = -1, crankT;

    private static int u8(byte[] b, int i) { return b[i] & 255; }
    private static int u16(byte[] b, int i) { return u8(b, i) | u8(b, i + 1) << 8; }
    private static int s16(byte[] b, int i) { return (short) u16(b, i); }

    /** From Virtualride: 'V', 1, power int16, cadence uint8, speed uint16 0.01 km/h. */
    boolean app(byte[] b, long now) {
        if (b == null || b.length < 7 || b[0] != 'V' || b[1] != 1) return false;
        power = Math.max(0, Math.min(2500, s16(b, 2)));
        cad = Math.min(220, u8(b, 4));
        kmh = Math.min(15000, u16(b, 5)) / 100.0;
        powerAt = cadAt = speedAt = now;
        return true;
    }

    /** FTMS Indoor Bike Data (0x2AD2). A packet may hold only some of the fields. */
    boolean trainer(byte[] b, long now) {
        if (b == null || b.length < 2) return false;
        int f = u16(b, 0), o = 2;
        try {
            if ((f & 1) == 0) { kmh = u16(b, o) / 100.0; speedAt = now; o += 2; }
            if ((f & 2) != 0) o += 2;
            if ((f & 4) != 0) { cad = u16(b, o) / 2.0; cadAt = now; o += 2; }
            if ((f & 8) != 0) o += 2;
            if ((f & 16) != 0) o += 3;
            if ((f & 32) != 0) o += 2;
            if ((f & 64) != 0) { power = Math.max(0, s16(b, o)); powerAt = now; }
        } catch (ArrayIndexOutOfBoundsException e) { return false; }
        return true;
    }

    /** Cycling Power Measurement (0x2A63). */
    boolean meter(byte[] b, long now) {
        if (b == null || b.length < 4) return false;
        int f = u16(b, 0), o = 4;
        power = Math.max(0, s16(b, 2));
        powerAt = now;
        if ((f & 1) != 0) o += 1;
        if ((f & 4) != 0) o += 2;
        if ((f & 16) != 0) o += 6;
        if ((f & 32) != 0 && b.length >= o + 4) {
            int c = u16(b, o), t = u16(b, o + 2);
            if (crank >= 0) {
                int dc = c - crank & 0xffff, dt = t - crankT & 0xffff;
                if (dc > 0 && dc < 50 && dt > 0) { cad = Math.min(220, dc * 61440.0 / dt); cadAt = now; }
            }
            crank = c;
            crankT = t;
        }
        return true;
    }

    /** Old values must not keep showing: a silent sensor means zero. */
    void expire(long now, long ms) {
        if (now - powerAt > ms) power = 0;
        if (now - cadAt > ms) cad = 0;
        if (now - speedAt > ms) kmh = 0;
    }

    boolean live(long now, long ms) { return powerAt >= 0 && now - powerAt <= ms; }
}
