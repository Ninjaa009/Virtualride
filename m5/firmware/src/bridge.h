// Pure logic, no hardware: also compiled on a computer by test/test.cpp
#pragma once
#include <stdint.h>
#include <stddef.h>

// app -> M5: 'V', version 1, power int16 W, cadence uint8 rpm, speed uint16 0.01 km/h (little endian)
struct Ride { int16_t power = 0; uint8_t cad = 0; uint16_t speed = 0; };
static const size_t RIDE_LEN = 7;

inline bool parseRide(const uint8_t *b, size_t n, Ride &r) {
  if (n < RIDE_LEN || b[0] != 'V' || b[1] != 1) return false;
  int p = (int16_t)(b[2] | (b[3] << 8));
  if (p < 0) p = 0;
  if (p > 2500) p = 2500;
  r.power = (int16_t)p;
  r.cad = b[4] > 220 ? 220 : b[4];
  uint16_t s = (uint16_t)(b[5] | (b[6] << 8));
  r.speed = s > 15000 ? 15000 : s;
  return true;
}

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
