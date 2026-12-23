// Pure logic, no hardware: also compiled on a computer by test/test.cpp
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <math.h>

struct Ride { int16_t power = 0; uint8_t cad = 0; uint16_t speed = 0; };  // W, rpm, 0.01 km/h

// Speed from power on a flat road, the same formula as VR.step in core.js (and Speed.java of the Android bridge):
// m*1.03*dv/dt = 0.976*P/v - m*g*Crr - 0.5*rho*CdA*v^2, in steps of at most 0.05 s, with the app's rule that three
// seconds without power and cadence is a stop.
class Speed {
 public:
  double set[4] = {70, 9, 0.32, 0.004};  // rider kg, bike kg, CdA, Crr

  bool put(const double (&x)[4]) {  // all four within Virtualride's limits, or nothing changes
    static const double lo[4] = {30, 3, 0.15, 0.002}, hi[4] = {200, 30, 0.6, 0.012};
    for (int i = 0; i < 4; i++) if (!(x[i] >= lo[i] && x[i] <= hi[i])) return false;
    for (int i = 0; i < 4; i++) set[i] = x[i];
    return true;
  }

  void reset() { v_ = 0; last_ = idle_ = 0; }

  double step(double watts, double rpm, uint64_t us) {  // km/h
    double dt = last_ ? (us - last_) / 1e6 : 0;
    if (dt > 5) dt = 5;
    last_ = us;
    if (watts <= 0 && (v_ < 1.5 || rpm <= 0)) {
      if (!idle_) idle_ = us;
      if (us - idle_ > 3000000) { v_ = 0; return 0; }
    } else idle_ = 0;
    if (dt <= 0) return v_ * 3.6;
    double m = set[0] + set[1];
    int n = (int)ceil(dt / 0.05);
    if (n < 1) n = 1;
    double h = dt / n;
    for (int k = 0; k < n; k++) {
      double f = watts * 0.976 / (v_ > 1 ? v_ : 1) - m * 9.81 * set[3] - 0.5 * 1.2 * set[2] * v_ * v_;
      v_ += f / (m * 1.03) * h;
      if (v_ < 0) v_ = 0;
    }
    return v_ * 3.6;
  }

 private:
  double v_ = 0;
  uint64_t last_ = 0, idle_ = 0;
};

// Cycling Power Measurement (0x2A63). The profile carries cadence and speed as
// "how many turns, and when was the last one", so turns are counted from rpm and km/h.
class PowerMeter {
 public:
  static constexpr double WHEEL_M = 2.105;  // 700x25c; the watch has its own wheel-size setting
  static const size_t LEN = 14;

  void step(const Ride &r, uint64_t us) {
    if (last_ == 0) { last_ = us; return; }
    double dt = (us - last_) / 1e6, now = us / 1e6;
    last_ = us;
    turn(r.cad / 60.0, dt, now, crankPhase_, crankAt_, [this] { crank_++; });
    turn(r.speed / 360.0 / WHEEL_M, dt, now, wheelPhase_, wheelAt_, [this] { wheel_++; });
    power_ = r.power;
  }

  size_t encode(uint8_t *b) const {
    put16(b, 0x0030);  // wheel and crank revolution data present
    put16(b + 2, (uint16_t)power_);
    put16(b + 4, wheel_ & 0xffff);
    put16(b + 6, wheel_ >> 16);
    put16(b + 8, (uint16_t)(uint64_t)(wheelAt_ * 2048));
    put16(b + 10, crank_);
    put16(b + 12, (uint16_t)(uint64_t)(crankAt_ * 1024));
    return LEN;
  }

 private:
  template <class F>
  static void turn(double hz, double dt, double now, double &phase, double &at, F count) {
    if (hz <= 0) return;
    phase += hz * dt;
    while (phase >= 1) {
      phase -= 1;
      at = now - phase / hz;
      count();
    }
  }
  static void put16(uint8_t *b, uint32_t v) { b[0] = v & 255; b[1] = (v >> 8) & 255; }

  uint64_t last_ = 0;
  double crankPhase_ = 0, wheelPhase_ = 0, crankAt_ = 0, wheelAt_ = 0;
  uint16_t crank_ = 0;
  uint32_t wheel_ = 0;
  int16_t power_ = 0;
};

// What the trainer or power meter says: FTMS Indoor Bike Data (0x2AD2) or Cycling Power Measurement (0x2A63).
class TrainerData {
 public:
  Ride ride;
  bool hasPower = false;
  uint32_t powerAt = 0, cadAt = 0, speedAt = 0;  // ms

  void reset() { *this = TrainerData(); }

  // a packet may hold only some of the fields
  bool ftms(const uint8_t *b, size_t n, uint32_t now) {
    if (n < 2) return false;
    uint16_t f = u16(b);
    size_t o = 2;
    if (!(f & 1)) { if (n < o + 2) return false; uint32_t v = u16(b + o); ride.speed = v > 15000 ? 15000 : v; speedAt = now; o += 2; }
    if (f & 2) o += 2;
    if (f & 4) { if (n < o + 2) return false; uint32_t v = u16(b + o) / 2; ride.cad = v > 220 ? 220 : v; cadAt = now; o += 2; }
    if (f & 8) o += 2;
    if (f & 16) o += 3;
    if (f & 32) o += 2;
    if (f & 64) { if (n < o + 2) return false; power((int16_t)u16(b + o), now); }
    return true;
  }

  bool cps(const uint8_t *b, size_t n, uint32_t now) {
    if (n < 4) return false;
    uint16_t f = u16(b);
    size_t o = 4;
    power((int16_t)u16(b + 2), now);
    if (f & 1) o += 1;
    if (f & 4) o += 2;
    if (f & 16) o += 6;
    if ((f & 32) && n >= o + 4) {
      uint16_t c = u16(b + o), t = u16(b + o + 2);
      if (hasCrank_) {
        uint16_t dc = c - crank_, dt = t - crankT_;
        if (dc > 0 && dc < 50 && dt > 0) { uint32_t v = (dc * 61440u + dt / 2) / dt; ride.cad = v > 220 ? 220 : v; cadAt = now; }
      }
      hasCrank_ = true;
      crank_ = c;
      crankT_ = t;
    }
    return true;
  }

  // a silent sensor means zero, not its last number
  void expire(uint32_t now, uint32_t ms) {
    if (now - powerAt > ms) { ride.power = 0; hasPower = false; }
    if (now - cadAt > ms) ride.cad = 0;
    if (now - speedAt > ms) ride.speed = 0;
  }

 private:
  static uint16_t u16(const uint8_t *b) { return b[0] | (b[1] << 8); }
  void power(int p, uint32_t now) { ride.power = p < 0 ? 0 : p > 2500 ? 2500 : p; hasPower = true; powerAt = now; }
  bool hasCrank_ = false;
  uint16_t crank_ = 0, crankT_ = 0;
};
