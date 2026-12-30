// Virtualride bridge for M5Stack Atom Lite.
//   power meter or trainer -> M5 -> Apple Watch and Virtualride
// Both see a power meter; a smart trainer is also shown as one, so that Virtualride's ERG and slope are passed on.
// The source is chosen on the web page m5/ui.html, over Bluetooth or the USB cable.
//
// Three threads: loop() talks to the watch, the app and the page; trainerTask() talks to the trainer and may wait for it;
// Bluetooth callbacks only put things in the boxes below.
#include <Arduino.h>
#include <NimBLEDevice.h>
#include <Preferences.h>
#include <atomic>
#include <mutex>
#include <string>
#include <vector>
#include "bridge.h"

#include "climate.h"
static ClimateSensor climate;
static NimBLECharacteristic *airTemp, *airHumidity;
#define VERSION "1.5"
#define LED_PIN 27
#define BTN_PIN 39
#define NAME "VRide M5"
#define SVC_UUID "56520001-4d35-4000-8000-566972747561"
#define STAT_UUID "56520003-4d35-4000-8000-566972747561"
#define CMD_UUID "56520004-4d35-4000-8000-566972747561"
#define EVT_UUID "56520005-4d35-4000-8000-566972747561"

static const uint32_t STALE_MS = 4000, TEST_MS = 600000, FIND_MS = 12000, LET_GO_MS = 8000;
static const uint16_t NONE = 0xffff;
static const size_t MAX_CONN = CONFIG_BT_NIMBLE_MAX_CONNECTIONS;

/* ---------- boxes between threads ---------- */
struct Pkt { uint8_t len = 0; uint8_t b[24]; };
template <class T, size_t N> class Box {
 public:
  bool put(const T &v) { std::lock_guard<std::mutex> l(m_); if (n_ == N) return false; q_[(i_ + n_++) % N] = v; return true; }
  bool take(T &v) { std::lock_guard<std::mutex> l(m_); if (!n_) return false; v = q_[i_]; i_ = (i_ + 1) % N; n_--; return true; }
  void clear() { std::lock_guard<std::mutex> l(m_); n_ = 0; }
 private:
  std::mutex m_;
  T q_[N];
  size_t i_ = 0, n_ = 0;
};
static Pkt pkt(const uint8_t *b, size_t n) { Pkt p; p.len = n > sizeof p.b ? sizeof p.b : n; memcpy(p.b, b, p.len); return p; }

static Box<Pkt, 12> toTrainer;     // control commands from the app
static Box<Pkt, 12> replies;       // the trainer's answers to them
static Box<Pkt, 6> bikeData;       // Indoor Bike Data to pass on unchanged
static Box<std::string, 24> lines; // to the web page
static Box<std::string, 8> orders; // from the web page

struct Target { std::string addr, name; uint8_t type = 0; bool set() const { return !addr.empty(); } };
static std::mutex mTarget, mData;
static Target target;              // mTarget
static TrainerData trainer;        // mData
static std::atomic<uint32_t> testFrom{0}, letGoAt{0}, findUntil{0}, serialUntil{0};
static std::atomic<bool> testing{false}, retarget{false}, advDirty{false}, advHold{false}, seen{false}, hasControl{false};
enum Link : uint8_t { L_NONE, L_LOOK, L_OK };
static std::atomic<uint8_t> link_{L_NONE};
static std::atomic<uint16_t> ctlConn{NONE};
enum Kind : uint8_t { K_UNKNOWN, K_METER, K_TRAINER };
static std::atomic<uint8_t> kind{K_UNKNOWN};     // what the chosen source is, known once it was connected
static std::atomic<uint8_t> modeOp{0}, askOp{0}; // the control command that the trainer said yes to, and the last one sent
static std::atomic<int> modeVal{0}, askVal{0};   // ERG: W, slope: 0.01 %
static std::atomic<int> ownWrites{0};  // answers that are for us, not for the app

class Subs {
 public:
  void set(uint16_t h, bool on) { std::lock_guard<std::mutex> l(m_); for (size_t i = 0; i < v_.size(); i++) if (v_[i] == h) { v_.erase(v_.begin() + i); break; } if (on) v_.push_back(h); }
  std::vector<uint16_t> all() { std::lock_guard<std::mutex> l(m_); return v_; }
  int count() { std::lock_guard<std::mutex> l(m_); return v_.size(); }
 private:
  std::mutex m_;
  std::vector<uint16_t> v_;
};
static Subs watchers, pages;

static NimBLECharacteristic *cpm, *stat_, *evt, *ibd, *fcp, *fFeature, *fResist, *fPower;
static NimBLEClient *cli;
static NimBLERemoteCharacteristic *rFcp;
static PowerMeter meter;
static Speed speed;  // only loop()

static Target getTarget() { std::lock_guard<std::mutex> l(mTarget); return target; }
static void setTarget(const Target &t) {
  { std::lock_guard<std::mutex> l(mTarget); target = t; }
  Preferences p;
  p.begin("vride", false);
  p.putString("addr", t.addr.c_str());
  p.putString("name", t.name.c_str());
  p.putUChar("type", t.type);
  p.putUChar("kind", K_UNKNOWN);
  p.end();
  kind = K_UNKNOWN;
  retarget = true;
  advDirty = true;
}
static std::string clean(const std::string &s) {  // safe inside a JSON string
  std::string o;
  for (char c : s) if ((uint8_t)c >= 32 && c != '"' && c != '\\' && o.size() < 40) o += c;
  return o;
}

/* ---------- the side that the watch, the app and the page connect to ---------- */
class ServerCb : public NimBLEServerCallbacks {
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &c, int) override {
    uint16_t h = c.getConnHandle();
    watchers.set(h, false);
    pages.set(h, false);
    if (h == ctlConn) { ctlConn = NONE; letGoAt = millis() | 1; }
  }
} serverCb;

class SubCb : public NimBLECharacteristicCallbacks {
 public:
  explicit SubCb(Subs &s) : s_(s) {}
  void onSubscribe(NimBLECharacteristic *, NimBLEConnInfo &c, uint16_t v) override { s_.set(c.getConnHandle(), v != 0); }
 private:
  Subs &s_;
};
static SubCb watchCb(watchers), pageCb(pages);

class CmdCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *ch, NimBLEConnInfo &) override {
    NimBLEAttValue v = ch->getValue();
    orders.put(std::string((const char *)v.data(), v.size()));
  }
} cmdCb;

// ERG and slope commands from the app. The answer comes later, from the trainer.
class ControlCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *ch, NimBLEConnInfo &c) override {
    NimBLEAttValue v = ch->getValue();
    if (!v.size()) return;
    ctlConn = c.getConnHandle();
    letGoAt = 0;
    if (link_ != L_OK || !hasControl || !toTrainer.put(pkt(v.data(), v.size()))) {
      const uint8_t no[3] = {0x80, v.data()[0], 0x04};
      replies.put(pkt(no, 3));
    }
  }
} controlCb;

/* ---------- the trainer ---------- */
class ScanCb : public NimBLEScanCallbacks {
  void onResult(const NimBLEAdvertisedDevice *d) override {
    bool f = d->isAdvertisingService(NimBLEUUID("1826")), p = d->isAdvertisingService(NimBLEUUID("1818"));
    if (!f && !p) return;
    std::string n = d->getName(), a = d->getAddress().toString();
    if (n.rfind(NAME, 0) == 0) return;  // another bridge
    if (findUntil) {
      char s[160];
      snprintf(s, sizeof s, "{\"d\":\"%s\",\"y\":%d,\"n\":\"%s\",\"r\":%d,\"f\":%d}", a.c_str(), d->getAddress().getType(), clean(n).c_str(), d->getRSSI(), f);
      lines.put(s);
    }
    Target t = getTarget();
    if (t.set() && t.addr == a) seen = true;
  }
} scanCb;

static void onBike(NimBLERemoteCharacteristic *, uint8_t *b, size_t n, bool) {
  { std::lock_guard<std::mutex> l(mData); trainer.ftms(b, n, millis()); }
  if (n <= sizeof(Pkt::b)) bikeData.put(pkt(b, n));
}
static void onPower(NimBLERemoteCharacteristic *, uint8_t *b, size_t n, bool) { std::lock_guard<std::mutex> l(mData); trainer.cps(b, n, millis()); }
static void onAnswer(NimBLERemoteCharacteristic *, uint8_t *b, size_t n, bool) {
  if (n >= 3 && b[0] == 0x80 && b[2] == 1) {
    if (b[1] == 0x01) modeOp = 0;
    else if (b[1] == askOp) { modeVal = (int)askVal; modeOp = (uint8_t)askOp; }
  }
  if (ownWrites > 0) { ownWrites--; return; }
  replies.put(pkt(b, n));
}

static Pkt lastCmd;  // only trainerTask: the ERG or slope setting to give back after a dropout

static bool tell(const uint8_t *b, size_t n, bool own) {
  if (!rFcp) return false;
  if (n >= 3 && b[0] == 0x05) { askVal = (int16_t)(b[1] | (b[2] << 8)); askOp = 0x05; }
  else if (n >= 5 && b[0] == 0x11) { askVal = (int16_t)(b[3] | (b[4] << 8)); askOp = 0x11; }
  else if (b[0] >= 0x02 && b[0] <= 0x06) { askVal = 0; askOp = b[0]; }
  if (own) ownWrites++;
  bool ok = rFcp->writeValue(b, n, true);
  if (own && !ok) ownWrites--;
  return ok;
}

static void copyValue(NimBLERemoteService *s, const char *uuid, NimBLECharacteristic *to) {
  NimBLERemoteCharacteristic *c = s->getCharacteristic(uuid);
  if (!c || !c->canRead()) return;
  NimBLEAttValue v = c->readValue();
  if (v.size()) to->setValue(v.data(), v.size());
}

static void hangUp() {
  hasControl = false;
  rFcp = nullptr;
  ownWrites = 0;
  modeOp = askOp = 0;
  if (cli && cli->isConnected()) cli->disconnect();
  std::lock_guard<std::mutex> l(mData);
  trainer.reset();
}

static bool dial(const Target &t) {
  if (!cli) { cli = NimBLEDevice::createClient(); if (!cli) return false; cli->setConnectTimeout(6000); }
  advHold = true;  // the radio cannot advertise and dial well at the same time
  NimBLEDevice::stopAdvertising();
  bool ok = cli->connect(NimBLEAddress(t.addr, t.type));
  advHold = false;
  if (!ok) return false;
  bool data = false;
  NimBLERemoteService *s = cli->getService("1826");
  if (s) {
    NimBLERemoteCharacteristic *c = s->getCharacteristic("2AD2");
    data = c && c->subscribe(true, onBike);
    if (data) {
      copyValue(s, "2ACC", fFeature);
      copyValue(s, "2AD6", fResist);
      copyValue(s, "2AD8", fPower);
      NimBLERemoteCharacteristic *k = s->getCharacteristic("2AD9");
      if (k && k->subscribe(false, onAnswer)) { rFcp = k; hasControl = true; }
    }
  }
  const uint8_t k = data ? K_TRAINER : K_METER;
  if (!data && (s = cli->getService("1818"))) {
    NimBLERemoteCharacteristic *c = s->getCharacteristic("2A63");
    data = c && c->subscribe(true, onPower);
  }
  if (!data) { hangUp(); return false; }
  if (k != kind) {
    kind = k;
    Preferences p;
    p.begin("vride", false);
    p.putUChar("kind", k);
    p.end();
  }
  toTrainer.clear();
  if (hasControl && lastCmd.len && ctlConn != NONE) {  // back after a dropout in the middle of a ride
    const uint8_t ask[1] = {0x00}, go[1] = {0x07};
    tell(ask, 1, true);
    tell(go, 1, true);
    tell(lastCmd.b, lastCmd.len, true);
  }
  return true;
}

void trainerStep() {
  static uint32_t waitUntil = 0;
  static bool finding = false;
  uint32_t now = millis();
  NimBLEScan *scan = NimBLEDevice::getScan();
  if (retarget.exchange(false)) { hangUp(); lastCmd.len = 0; seen = false; waitUntil = 0; scan->stop(); }

  uint32_t fu = findUntil;
  if (fu && !finding) { scan->stop(); finding = true; }
  if (finding && (int32_t)(now - fu) >= 0) { findUntil = 0; finding = false; scan->stop(); lines.put("{\"scan\":0}"); }

  Target t = getTarget();
  bool up = cli && cli->isConnected() && link_ == L_OK;
  if (!t.set()) link_ = L_NONE;
  else if (!up) {
    if (link_ == L_OK) hangUp();
    link_ = L_LOOK;
    if (seen && !finding && (int32_t)(now - waitUntil) >= 0) {
      seen = false;
      scan->stop();
      if (dial(t)) link_ = L_OK;
      else waitUntil = millis() + 3000;
      return;
    }
  }
  if (finding || link_ == L_LOOK) {
    if (!scan->isScanning()) {
      scan->setActiveScan(true);
      scan->setInterval(finding ? 100 : 160);
      scan->setWindow(finding ? 80 : 50);  // leaves air for the watch and the app
      scan->setMaxResults(0);
      scan->start(finding ? FIND_MS : 5000, false, true);
    }
  } else if (scan->isScanning()) scan->stop();

  if (link_ != L_OK) return;
  Pkt p;
  while (toTrainer.take(p)) {
    uint8_t op = p.b[0];
    if (op == 0x01) lastCmd.len = 0;
    else if ((op >= 0x02 && op <= 0x06) || op == 0x11) lastCmd = p;
    if (!tell(p.b, p.len, false)) { const uint8_t no[3] = {0x80, op, 0x04}; replies.put(pkt(no, 3)); }
  }
  uint32_t lg = letGoAt;
  if (lg && now - lg > LET_GO_MS && ctlConn == NONE) {  // the app is gone: do not leave the brake on
    letGoAt = 0;
    lastCmd.len = 0;
    const uint8_t reset[1] = {0x01};
    if (hasControl) tell(reset, 1, true);
  }
}

static void trainerTask(void *) { for (;;) { trainerStep(); delay(20); } }

/* ---------- web page ---------- */
static void say(const std::string &s) {
  if ((int32_t)(serialUntil - millis()) > 0) { Serial.print("~"); Serial.println(s.c_str()); }
  std::string l = s + "\n";
  for (uint16_t h : pages.all()) {
    int mtu = NimBLEDevice::getServer()->getPeerMTU(h);
    size_t n = mtu < 23 ? 20 : mtu > 247 ? 244 : mtu - 3;
    for (size_t i = 0; i < l.size(); i += n)
      for (int k = 0; k < 5 && !evt->notify((const uint8_t *)l.data() + i, l.size() - i < n ? l.size() - i : n, h); k++) delay(8);
  }
}

static void obey(std::string s, bool usb) {
  while (!s.empty() && (uint8_t)s.back() <= 32) s.pop_back();
  if (usb) serialUntil = millis() + 12000;
  if (s == "SCAN") findUntil = (millis() + FIND_MS) | 1;
  else if (s == "FORGET") setTarget(Target());
  else if (s == "TEST 1") { testing = true; testFrom = millis(); }
  else if (s == "TEST 0") testing = false;
  else if (s.rfind("SET ", 0) == 0) {  // rider kg, bike kg, CdA, Crr
    double x[4];
    if (sscanf(s.c_str() + 4, "%lf %lf %lf %lf", x, x + 1, x + 2, x + 3) != 4 || !speed.put(x)) return;
    Preferences p;
    p.begin("vride", false);
    p.putString("body", s.c_str() + 4);
    p.end();
  }
  else if (s.rfind("USE ", 0) == 0 && s.size() >= 23 && s[21] == ' ' && (s[22] == '0' || s[22] == '1')) {
    Target t;
    t.addr = s.substr(4, 17);
    t.type = s[22] - '0';
    t.name = clean(s.size() > 24 ? s.substr(24) : "");
    for (size_t i = 0; i < 17; i++) if (i % 3 == 2 ? t.addr[i] != ':' : !isxdigit((uint8_t)t.addr[i])) return;
    if (t.name.empty()) t.name = t.addr;
    findUntil = 0;
    setTarget(t);
  }
}

static void readUsb() {
  static std::string in;
  while (Serial.available()) {
    char c = Serial.read();
    if (c == '\n') { obey(in, true); in.clear(); }
    else if (in.size() < 120) in += c;
  }
}

static void advertise() {
  NimBLEAdvertisementData ad, sr;
  ad.setFlags(BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP);
  ad.setAppearance(0x0484);  // cycling power sensor
  ad.addServiceUUID(NimBLEUUID("1818"));
  if (getTarget().set()) ad.addServiceUUID(NimBLEUUID("1826"));  // a smart trainer only when it has one
  ad.setName(NAME);
  sr.addServiceUUID(NimBLEUUID(SVC_UUID));
  NimBLEAdvertising *a = NimBLEDevice::getAdvertising();
  a->stop();
  a->setAdvertisementData(ad);
  a->setScanResponseData(sr);
}

static void led(uint8_t r, uint8_t g, uint8_t b) {
  static uint32_t was = 0xffffffff;
  uint32_t k = (r << 16) | (g << 8) | b;
  if (k != was) { was = k; neopixelWrite(LED_PIN, r, g, b); }
}

void setup() {
  Serial.begin(115200);
  climate.begin();
  pinMode(BTN_PIN, INPUT);  // the board has its own pull-up
  led(20, 20, 20);
  {
    Preferences p;
    p.begin("vride", false);
    target.addr = p.getString("addr", "").c_str();
    target.name = p.getString("name", "").c_str();
    target.type = p.getUChar("type", 0);
    kind = p.getUChar("kind", K_UNKNOWN);
    double x[4];
    if (sscanf(p.getString("body", "").c_str(), "%lf %lf %lf %lf", x, x + 1, x + 2, x + 3) == 4) speed.put(x);
    p.end();
  }

  NimBLEDevice::init(NAME);
  NimBLEDevice::setPower(9);
  NimBLEDevice::setMTU(247);
  NimBLEDevice::setSecurityAuth(true, false, true);
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);
  const uint32_t R = NIMBLE_PROPERTY::READ, N = NIMBLE_PROPERTY::NOTIFY, W = NIMBLE_PROPERTY::WRITE, WN = NIMBLE_PROPERTY::WRITE_NR;

  NimBLEServer *srv = NimBLEDevice::createServer();
  srv->setCallbacks(&serverCb, false);

  NimBLEService *cps = srv->createService("1818");
  cpm = cps->createCharacteristic("2A63", N);
  cpm->setCallbacks(&watchCb);
  const uint8_t feature[4] = {0x0C, 0, 0, 0};  // wheel and crank revolution data
  cps->createCharacteristic("2A65", R)->setValue(feature, 4);
  const uint8_t place[1] = {13};  // rear hub, where a trainer measures
  cps->createCharacteristic("2A5D", R)->setValue(place, 1);

  NimBLEService *f = srv->createService("1826");
  fFeature = f->createCharacteristic("2ACC", R);
  const uint8_t ff[8] = {0x02, 0x40, 0, 0, 0x0C, 0x20, 0, 0};  // cadence, power; targets: resistance, power, simulation
  fFeature->setValue(ff, 8);
  fResist = f->createCharacteristic("2AD6", R);
  const uint8_t fr[6] = {0, 0, 0xE8, 0x03, 1, 0};
  fResist->setValue(fr, 6);
  fPower = f->createCharacteristic("2AD8", R);
  const uint8_t fp[6] = {0, 0, 0xD0, 0x07, 1, 0};
  fPower->setValue(fp, 6);
  ibd = f->createCharacteristic("2AD2", N);
  fcp = f->createCharacteristic("2AD9", W | NIMBLE_PROPERTY::INDICATE);
  fcp->setCallbacks(&controlCb);

  NimBLEService *ess = srv->createService("181A");
  airTemp = ess->createCharacteristic("2A6E", R | N);
  airHumidity = ess->createCharacteristic("2A6F", R | N);

  NimBLEService *dis = srv->createService("180A");
  dis->createCharacteristic("2A29", R)->setValue("Virtualride");
  dis->createCharacteristic("2A24", R)->setValue("Atom Lite bridge");
  dis->createCharacteristic("2A26", R)->setValue(VERSION);

  NimBLEService *app = srv->createService(SVC_UUID);
  stat_ = app->createCharacteristic(STAT_UUID, R | N);
  const uint8_t s0[3] = {0, 0, 0};
  stat_->setValue(s0, 3);
  app->createCharacteristic(CMD_UUID, W | WN)->setCallbacks(&cmdCb);
  evt = app->createCharacteristic(EVT_UUID, N);
  evt->setCallbacks(&pageCb);
  srv->start();

  NimBLEDevice::getScan()->setScanCallbacks(&scanCb, false);
  advertise();
  NimBLEDevice::startAdvertising();
  xTaskCreatePinnedToCore(trainerTask, "trainer", 6144, nullptr, 1, nullptr, 1);
  Serial.println("ready: " NAME " " VERSION);
}

void loop() {
  static uint32_t nextSend = 0, nextAdv = 0, btnAt = 0;
  static bool btnWas = false, held = false;
  uint32_t now = millis();

  static int16_t lastTemp;
  static uint16_t lastHumidity;
  static bool hasClimate = false;
  static uint32_t climateAt;
  int16_t t; uint16_t rh;
  if (climate.sample(now, t, rh)) {
    lastTemp = t; lastHumidity = rh; climateAt = now; hasClimate = true;
    airTemp->setValue((const uint8_t *)&t, 2); airTemp->notify();
    airHumidity->setValue((const uint8_t *)&rh, 2); airHumidity->notify();
  }

  bool btn = digitalRead(BTN_PIN) == LOW;
  if (btn != btnWas && now - btnAt > 60) {
    btnAt = now;
    btnWas = btn;
    if (btn) held = false;
    else if (!held) { testing = !testing; testFrom = now; }
  }
  if (btn && btnWas && !held && now - btnAt > 5000) { held = true; setTarget(Target()); }  // hold: forget the trainer
  if (testing && now - testFrom > TEST_MS) testing = false;

  readUsb();
  std::string s;
  while (orders.take(s)) obey(s, false);

  bool own = link_ == L_OK, live;
  Ride r;
  {
    std::lock_guard<std::mutex> l(mData);
    trainer.expire(now, STALE_MS);
    live = own && trainer.hasPower;
    if (own) r = trainer.ride;
  }
  // a power meter has no speed, and a trainer's depends on the gear, so it is always worked out from the watts
  if (own) r.speed = (uint16_t)lround(speed.step(r.power, r.cad, esp_timer_get_time()) * 100);
  else speed.reset();
  if (testing) { r.power = 150 + (int)(15 * sin(now / 4000.0)); r.cad = 85; r.speed = 3000; }
  meter.step(r, esp_timer_get_time());

  Pkt p;
  while (bikeData.take(p)) { ibd->setValue(p.b, p.len); ibd->notify(); }
  while (replies.take(p)) { uint16_t h = ctlConn; if (h != NONE) fcp->indicate(p.b, p.len, h); }
  while (lines.take(s)) say(s);

  int w = watchers.count();
  if ((int32_t)(now - nextSend) >= 0) {
    nextSend = now + 1000;
    uint8_t b[PowerMeter::LEN];
    cpm->setValue(b, meter.encode(b));
    cpm->notify();
    const uint8_t st[3] = {(uint8_t)w, (uint8_t)testing, link_};
    stat_->setValue(st, 3);
    stat_->notify();
    if (pages.count() || (int32_t)(serialUntil - now) > 0) {
      Target t = getTarget();
      char climateJson[64] = "null";
      if (hasClimate && now - climateAt < 15000)
        snprintf(climateJson, sizeof climateJson, "[%d,%u]", (int)lastTemp, (unsigned)lastHumidity);
      char j[430];
      snprintf(j, sizeof j, "{\"v\":\"" VERSION "\",\"s\":\"%s\",\"p\":%d,\"c\":%d,\"k\":%.1f,\"w\":%d,\"t\":%d,\"tn\":\"%s\",\"ta\":\"%s\",\"e\":%d,\"a\":%d,\"q\":[%.4g,%.4g,%.4g,%.4g],\"y\":%d,\"m\":%d,\"mv\":%d,\"room\":%s}",
               testing ? "test" : own ? "trainer" : "none", r.power, r.cad, r.speed / 100.0, w, (int)link_, t.name.c_str(), t.addr.c_str(),
               (int)hasControl, (int)(ctlConn != NONE), speed.set[0], speed.set[1], speed.set[2], speed.set[3],
               (int)kind, (int)modeOp, (int)modeVal, climateJson);
      say(j);
    }
  }
  // the radio stops advertising at each new connection; the app and the watch both need to find it
  if (advDirty.exchange(false)) { advertise(); nextAdv = now; }
  if ((int32_t)(now - nextAdv) >= 0) {
    nextAdv = now + 1000;
    size_t used = NimBLEDevice::getServer()->getConnectedCount() + 1;  // one place is kept for the trainer
    if (!advHold && used < MAX_CONN && !NimBLEDevice::getAdvertising()->isAdvertising()) NimBLEDevice::startAdvertising();
  }

  bool look = link_ == L_LOOK;
  if (held && btnWas) led(60, 0, 0);                              // red: trainer forgotten
  else if (testing) led(30, 0, 40);                               // purple: made-up numbers
  else if (live && w) led(0, 40, 0);                              // green: numbers reach the watch
  else if (live) led(45, 25, 0);                                  // yellow: numbers, no watch
  else if (look) (now / 400) % 2 ? led(25, 25, 25) : led(0, 0, 0);// blinking white: looking for the trainer
  else if (w || own) led(0, 0, 50);                               // blue: connected, no numbers yet
  else (now / 700) % 2 ? led(0, 0, 50) : led(0, 0, 0);            // blinking blue: nothing chosen
  delay(10);
}
