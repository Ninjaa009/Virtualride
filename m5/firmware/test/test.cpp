// g++ -std=c++17 test/test.cpp -o /tmp/t && /tmp/t   -> one hex packet per line for the app's own parser
// /tmp/t FILE compares the speed formula with core.js; FILE comes from android/test/speed.js
#include <cstdio>
#include <cstring>
#include "../src/bridge.h"
int main(int argc, char **argv) {
  if (argc > 1) {
    FILE *f = fopen(argv[1], "r");
    char l[200];
    Speed s;
    double worst = 0, a[4], t, p, k;
    int n = 0;
    while (f && fgets(l, sizeof l, f)) {
      if (!strncmp(l, "set", 3)) { s = Speed(); if (sscanf(l + 4, "%lf %lf %lf %lf", a, a + 1, a + 2, a + 3) != 4 || !s.put(a)) return 1; continue; }
      sscanf(l, "%lf %lf %lf", &t, &p, &k);
      double d = fabs(s.step(p, 80, 1000000 + (uint64_t)llround(t * 1e6)) - k);
      if (d > worst) worst = d;
      n++;
    }
    printf("%d steps, largest difference %.2g km/h\n", n, worst);
    const double no[4] = {70, 9, 5, 0.004};
    return n < 1000 || worst > 0.01 || s.put(no);
  }
  Ride r;
  PowerMeter m;
  uint8_t b[PowerMeter::LEN];
  uint64_t us = 1000;
  const int rides[4][3] = {{200, 90, 3300}, {320, 47, 1210}, {0, 0, 2500}, {1100, 121, 5230}};
  for (auto &q : rides) {
    r.power = q[0]; r.cad = q[1]; r.speed = q[2];
    for (int i = 0; i < 120; i++) {
      for (int k = 0; k < 97; k++) m.step(r, us += 10309);
      m.encode(b);
      printf("%d %d %d ", q[0], q[1], q[2]);
      for (auto x : b) printf("%02x", x);
      puts("");
    }
  }
}
