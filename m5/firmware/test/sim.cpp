// g++ -std=c++17 -Itest/fake test/sim.cpp -o /tmp/sim && /tmp/sim      runs the real main.cpp with a pretend radio
#include "../src/main.cpp"
uint32_t T = 1000; bool BTN = false; uint32_t LED; std::string usbIn, usbOut; SerialT Serial; std::map<std::string, std::string> NVS; std::vector<Room *> ROOM;
NimBLEServer NimBLEDevice::srv; NimBLEAdvertising NimBLEDevice::adv; NimBLEScan NimBLEDevice::scan; NimBLEClient NimBLEDevice::cli;
static int bad = 0;
#define OK(c, what) do { bool o_ = (c); if (!o_) bad++; printf("%s %s\n", o_ ? "ok  " : "FAIL", what); } while (0)
static std::function<void()> each;
static void run(int ms) { for (int i = 0; i < ms; i += 10) { T += 10; NimBLEDevice::scan.air(); if (each) each(); loop(); if (T % 20 == 0) trainerStep(); } }
static NimBLECharacteristic &ch(const char *s, const char *c) { return NimBLEDevice::srv.s[s].c[c]; }
static void join(uint16_t h, int mtu) { NimBLEDevice::srv.on.insert(h); NimBLEDevice::srv.mtu[h] = mtu; NimBLEDevice::adv.on = false; }
static std::string page(uint16_t h) { std::string s; for (auto &b : ch(SVC_UUID, EVT_UUID).got[h]) s.append(b.begin(), b.end()); ch(SVC_UUID, EVT_UUID).got[h].clear(); return s; }
static bool has(const std::string &s, const char *x) { return s.find(x) != std::string::npos; }
static int watts() { auto &v = ch("1818", "2A63").val; return v[2] | v[3] << 8; }
static Bytes B(std::string s) { return Bytes(s.begin(), s.end()); }
int main() {
  Room kickr, meter2; kickr.addr = "e1:22:33:44:55:66"; kickr.name = "KICKR \"CORE\" 12"; kickr.awake = false;
  auto &fs = kickr.s["1826"].c; std::vector<Bytes> cmds; std::vector<Bytes> pend; bool granted = false;
  fs["2AD2"]; fs["2ACC"].readable = true; fs["2ACC"].val = {1, 2, 3, 4, 5, 6, 7, 8}; fs["2AD8"].readable = true; fs["2AD8"].val = {0, 0, 0x98, 8, 1, 0};
  fs["2AD9"].onW = [&](Bytes b) { cmds.push_back(b); if (b[0] == 0) granted = true; pend.push_back({0x80, b[0], (uint8_t)(granted ? 1 : 5)}); if (b[0] == 1) granted = false; return true; };
  int W = 210; bool pedal = true;
  each = [&] { for (auto &p : pend) if (kickr.linked) fs["2AD9"].send(p); pend.clear(); if (!kickr.linked) granted = false; else if (pedal && T % 250 == 0) fs["2AD2"].send({0x44, 0, 0x7a, 0x0d, 178, 0, (uint8_t)W, (uint8_t)(W >> 8)}); };
  meter2.addr = "c1:22:33:44:55:77"; meter2.name = "PM"; meter2.s["1818"].c["2A63"];
  Room other; other.addr = "c1:22:33:44:55:78"; other.name = "VRide M5"; other.s["1818"];
  ROOM = {&kickr, &meter2, &other};
  const uint16_t WATCH = 1, APP_ = 2, PAGE = 3;
  setup(); run(1500);
  OK(NimBLEDevice::adv.on && !NimBLEDevice::adv.d.u.count("1826"), "advertises as a power meter only, no trainer chosen");
  OK(!NimBLEDevice::scan.isScanning(), "does not scan without a reason");
  join(WATCH, 100); ch("1818", "2A63").clientSubs(WATCH, true); run(1500); OK(LED == 50, "blue: watch, no numbers"); OK(NimBLEDevice::adv.on, "advertises again after the watch joined");
  join(APP_, 180); run(1100); OK(!NimBLEDevice::srv.s[SVC_UUID].c.count("56520002-4d35-4000-8000-566972747561"), "takes no numbers from the app");
  join(PAGE, 23); ch(SVC_UUID, EVT_UUID).clientSubs(PAGE, true); page(PAGE); kickr.awake = true;
  ch(SVC_UUID, CMD_UUID).clientWrites(PAGE, B("SCAN")); run(13000); std::string s = page(PAGE);
  OK(has(s, "\"n\":\"KICKR CORE 12\"") && has(s, "\"n\":\"PM\"") && has(s, "{\"scan\":0}\n"), "page gets the list in 20-byte pieces, name made safe");
  OK(!has(s, "VRide"), "does not list another bridge"); OK(!NimBLEDevice::scan.isScanning(), "scan ends");
  ch(SVC_UUID, CMD_UUID).clientWrites(PAGE, B("USE zz:22:33:44:55:66 1 x")); run(100); OK(!getTarget().set(), "refuses a bad address");
  ch(SVC_UUID, CMD_UUID).clientWrites(PAGE, B("USE e1:22:33:44:55:66 1 KICKR CORE 12\n")); run(4000);
  OK(kickr.linked && link_ == L_OK, "connects to the chosen trainer"); OK(NVS["addr"] == "e1:22:33:44:55:66" && NVS["type"] == "1", "remembers it");
  OK(NimBLEDevice::srv.on.size() == 3 || NimBLEDevice::adv.on, "advertising follows the free places"); OK(NimBLEDevice::adv.d.u.count("1826"), "now also a smart trainer");
  OK(watts() == 210 && LED == (40 << 8), "trainer's watts reach the watch, green"); s = page(PAGE); OK(has(s, "\"s\":\"trainer\"") && has(s, "\"p\":210,\"c\":89,\"k\":") && !has(s, "34.5") && has(s, "\"q\":[70,9,0.32,0.004],\"y\":2,\"m\":0,\"mv\":0,\"room\":null}") && has(s, "\"e\":1"), "page shows live numbers");
  OK(ch("1826", "2ACC").val == Bytes({1, 2, 3, 4, 5, 6, 7, 8}) && ch("1826", "2AD8").val[2] == 0x98, "trainer's features copied");
  auto &C = ch("1826", "2AD9"); auto &I = ch("1826", "2AD2"); C.clientSubs(APP_, true); I.clientSubs(APP_, true); run(1000);
  OK(I.got[APP_].size() >= 4 && I.got[APP_].back() == Bytes({0x44, 0, 0x7a, 0x0d, 178, 0, 210, 0}), "bike data passed on unchanged");
  C.clientWrites(APP_, {0}); run(100); C.clientWrites(APP_, {7}); run(100); C.clientWrites(APP_, {5, 150, 0}); run(100);
  OK(cmds == std::vector<Bytes>({{0}, {7}, {5, 150, 0}}), "ERG commands reach the trainer in order"); OK(C.got[APP_] == std::vector<Bytes>({{0x80, 0, 1}, {0x80, 7, 1}, {0x80, 5, 1}}), "answers reach the app");
  OK(modeOp == 5 && modeVal == 150, "ERG 150 W is reported once the trainer said yes"); page(PAGE); run(1100); OK(has(page(PAGE), "\"m\":5,\"mv\":150,\"room\":null}"), "page shows ERG");
  C.got.clear(); cmds.clear(); kickr.linked = false; kickr.awake = false; run(6000); OK(link_ == L_LOOK && watts() == 0, "dropout: looks for it, zero watts"); OK(modeOp == 0, "no ERG while it is away");
  C.clientWrites(APP_, {5, 170, 0}); run(100); OK(C.got[APP_].size() == 1 && C.got[APP_][0] == Bytes({0x80, 5, 4}), "a command while it is away is answered 'failed'");
  C.got.clear(); kickr.awake = true; run(7000); OK(kickr.linked && watts() == 210, "comes back by itself"); OK(cmds == std::vector<Bytes>({{0}, {7}, {5, 150, 0}}), "takes control again and gives the ERG target back"); OK(modeOp == 5 && modeVal == 150, "ERG reported again"); OK(C.got[APP_].empty(), "its own answers stay away from the app");
  cmds.clear(); C.clientWrites(APP_, {0x11, 0, 0, 200, 0, 40, 51}); run(100); OK(cmds.size() == 1 && C.got[APP_].size() == 1, "slope command and answer after the dropout"); OK(modeOp == 0x11 && modeVal == 200, "slope 2.00 % reported");
  cmds.clear(); NimBLEDevice::srv.leave(APP_); run(3000); OK(cmds.empty(), "app away for a moment: brake kept"); join(APP_, 180); C.clientSubs(APP_, true); C.clientWrites(APP_, {0}); run(9000); OK(cmds == std::vector<Bytes>({{0}}), "app back in time: no reset");
  cmds.clear(); NimBLEDevice::srv.leave(APP_); run(10000); OK(cmds == std::vector<Bytes>({{1}}), "app gone: brake released once"); OK(modeOp == 0, "ERG and slope off after the reset"); run(10000); OK(cmds.size() == 1 && watts() == 210, "watch goes on without the app");
  pedal = false; run(5000); OK(watts() == 0 && kickr.linked, "trainer silent: zero, stays connected"); pedal = true;
  BTN = true; run(200); BTN = false; run(1200); OK(testing && LED == (30 << 16 | 40), "short press: test numbers"); BTN = true; run(200); BTN = false; run(1200); OK(!testing && watts() == 210, "short press again: real numbers");
  NimBLEDevice::srv.leave(PAGE); usbOut.clear(); usbIn = "HI\r\n"; run(1200); OK(has(usbOut, "~{\"v\":\"1.5\"") && has(usbOut, "\n"), "page over USB"); run(13000); usbOut.clear(); run(3000); OK(usbOut.empty(), "USB goes quiet when the page leaves");
  usbIn = "SCAN\nUSE c1:22:33:44:55:77 1 PM\n"; run(6000); OK(meter2.linked && !kickr.linked && !hasControl, "change to a power meter over USB"); OK(kind == K_METER && NVS["kind"] == "1" && modeOp == 0, "known as a power meter");
  uint16_t cr = 0; double at = 0; each = [&] { if (T % 700 == 0) { cr++; at = T * 1.024; } if (T % 500 == 0) meter2.s["1818"].c["2A63"].send({0x20, 0, 0xfa, 0, (uint8_t)cr, (uint8_t)(cr >> 8), (uint8_t)(uint16_t)at, (uint8_t)((uint32_t)at >> 8)}); }; run(6000); OK(watts() == 250 && trainer.ride.cad >= 85 && trainer.ride.cad <= 87, "power meter: watts and cadence");
  auto wheel = [] { auto &v = ch("1818", "2A63").val; return v[4] | v[5] << 8 | v[6] << 16; };
  usbIn = "SET 66.5 8 0.3 0.005\nSET 66.5 8 9 0.005\nSET x\n"; run(1200); OK(speed.set[0] == 66.5 && speed.set[2] == 0.3 && NVS["body"] == "66.5 8 0.3 0.005", "weights kept, wrong ones refused");
  usbIn = "SET 70 9 0.32 0.004\n"; run(90000); int w0 = wheel(); run(10000); double kmh = (wheel() - w0) * 2.105 / 10 * 3.6; printf("     250 W: %.1f km/h by the wheel turns the watch counts\n", kmh); OK(kmh > 36 && kmh < 39.5, "power meter: speed worked out from the watts");
  auto was = each; each = nullptr; run(9000); w0 = wheel(); run(5000); OK(wheel() == w0, "stopped: no wheel turns"); each = was; run(3000);
  BTN = true; run(5500); OK(LED == (60 << 16), "hold 5 s: red"); BTN = false; run(1500); OK(!meter2.linked && !getTarget().set() && NVS["addr"].empty() && link_ == L_NONE && !testing, "trainer forgotten, test mode not touched"); OK(!NimBLEDevice::adv.d.u.count("1826"), "power meter only again");
  // power cut: starts with the remembered trainer
  NVS["addr"] = kickr.addr; NVS["type"] = "1"; NVS["name"] = "KICKR"; setup(); run(3000); OK(kickr.linked, "after power-on connects by itself"); OK(kind == K_TRAINER, "known as a smart trainer");
  printf("%d failed\n", bad); return bad != 0;
}
