// g++ -std=c++17 test/test.cpp -o /tmp/t && /tmp/t   -> one hex packet per line for the app's own parser
#include <cstdio>
#include "../src/bridge.h"
int main() {
  Ride r;
  uint8_t bad[7] = {'X', 1, 0, 0, 0, 0, 0}, shortp[3] = {'V', 1, 0}, neg[7] = {'V', 1, 0xff, 0xff, 255, 0xff, 0xff};
  if (parseRide(bad, 7, r) || parseRide(shortp, 3, r)) return 1;
  if (!parseRide(neg, 7, r) || r.power != 0 || r.cad != 220 || r.speed != 15000) return 2;
  PowerMeter m;
  uint8_t b[PowerMeter::LEN];
  uint64_t us = 1000;
  const int rides[4][3] = {{200, 90, 3300}, {320, 47, 1210}, {0, 0, 2500}, {1100, 121, 5230}};
  for (auto &q : rides) {
    int p = q[0], c = q[1], s = q[2];
    uint8_t in[7] = {'V', 1, (uint8_t)(p & 255), (uint8_t)(p >> 8), (uint8_t)c, (uint8_t)(s & 255), (uint8_t)(s >> 8)};
    if (!parseRide(in, 7, r)) return 3;
    for (int i = 0; i < 120; i++) {
      for (int k = 0; k < 97; k++) m.step(r, us += 10309);
      m.encode(b);
      printf("%d %d %d ", p, c, s);
      for (auto x : b) printf("%02x", x);
      puts("");
    }
  }
}
