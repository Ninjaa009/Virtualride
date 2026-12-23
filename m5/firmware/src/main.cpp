// Virtualride bridge for M5Stack Atom Lite.
// The app writes power, cadence and speed; this board shows them to an Apple Watch as a power meter.
#include <Arduino.h>
#include <NimBLEDevice.h>
#include "bridge.h"

#define LED_PIN 27
#define BTN_PIN 39
#define NAME "VRide M5"
#define SVC_UUID "56520001-4d35-4000-8000-566972747561"
#define RIDE_UUID "56520002-4d35-4000-8000-566972747561"
#define STAT_UUID "56520003-4d35-4000-8000-566972747561"

static const uint32_t STALE_MS = 4000, TEST_MS = 600000;
static const uint16_t NONE = 0xffff;

static portMUX_TYPE mux = portMUX_INITIALIZER_UNLOCKED;
static Ride ride;                    // guarded by mux
static volatile uint32_t rideAt = 0; // millis of the last packet, 0 = never
static volatile uint16_t subs[3] = {NONE, NONE, NONE};
static volatile bool testing = false;
static uint32_t testFrom = 0;
static PowerMeter meter;
static NimBLECharacteristic *cpm, *stat_;

static int watchers() { int n = 0; for (auto s : subs) n += s != NONE; return n; }
static void unsub(uint16_t h) { for (auto &s : subs) if (s == h) s = NONE; }

class ServerCb : public NimBLEServerCallbacks {
  void onDisconnect(NimBLEServer *, NimBLEConnInfo &c, int) override { unsub(c.getConnHandle()); }
} serverCb;

class RideCb : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic *ch, NimBLEConnInfo &) override {
    NimBLEAttValue v = ch->getValue();
    Ride r;
    if (!parseRide(v.data(), v.size(), r)) return;
    portENTER_CRITICAL(&mux);
    ride = r;
    portEXIT_CRITICAL(&mux);
    rideAt = millis() | 1;
    testing = false;  // real data always wins
  }
} rideCb;

class MeterCb : public NimBLECharacteristicCallbacks {
  void onSubscribe(NimBLECharacteristic *, NimBLEConnInfo &c, uint16_t v) override {
    unsub(c.getConnHandle());
    if (v) for (auto &s : subs) if (s == NONE) { s = c.getConnHandle(); break; }
  }
} meterCb;

static void led(uint8_t r, uint8_t g, uint8_t b) {
  static uint32_t was = 0xffffffff;
  uint32_t k = (r << 16) | (g << 8) | b;
  if (k != was) { was = k; neopixelWrite(LED_PIN, r, g, b); }
}

void setup() {
  Serial.begin(115200);
  pinMode(BTN_PIN, INPUT);  // the board has its own pull-up
  led(20, 20, 20);

  NimBLEDevice::init(NAME);
  NimBLEDevice::setPower(9);
  NimBLEDevice::setSecurityAuth(true, false, true);
  NimBLEDevice::setSecurityIOCap(BLE_HS_IO_NO_INPUT_OUTPUT);

  NimBLEServer *srv = NimBLEDevice::createServer();
  srv->setCallbacks(&serverCb, false);

  NimBLEService *cps = srv->createService("1818");
  cpm = cps->createCharacteristic("2A63", NIMBLE_PROPERTY::NOTIFY);
  cpm->setCallbacks(&meterCb);
  const uint8_t feature[4] = {0x0C, 0, 0, 0};  // wheel and crank revolution data
  cps->createCharacteristic("2A65", NIMBLE_PROPERTY::READ)->setValue(feature, 4);
  const uint8_t place[1] = {13};  // rear hub, where a trainer measures
  cps->createCharacteristic("2A5D", NIMBLE_PROPERTY::READ)->setValue(place, 1);

  NimBLEService *dis = srv->createService("180A");
  dis->createCharacteristic("2A29", NIMBLE_PROPERTY::READ)->setValue("Virtualride");
  dis->createCharacteristic("2A24", NIMBLE_PROPERTY::READ)->setValue("Atom Lite bridge");
  dis->createCharacteristic("2A26", NIMBLE_PROPERTY::READ)->setValue("1.0");

  NimBLEService *app = srv->createService(SVC_UUID);
  app->createCharacteristic(RIDE_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR)->setCallbacks(&rideCb);
  stat_ = app->createCharacteristic(STAT_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  const uint8_t s0[2] = {0, 0};
  stat_->setValue(s0, 2);
  srv->start();

  NimBLEAdvertisementData ad, sr;
  ad.setFlags(BLE_HS_ADV_F_DISC_GEN | BLE_HS_ADV_F_BREDR_UNSUP);
  ad.setAppearance(0x0484);  // cycling power sensor
  ad.addServiceUUID(NimBLEUUID("1818"));
  ad.setName(NAME);
  sr.addServiceUUID(NimBLEUUID(SVC_UUID));
  NimBLEAdvertising *adv = NimBLEDevice::getAdvertising();
  adv->setAdvertisementData(ad);
  adv->setScanResponseData(sr);
  adv->start();
  Serial.println("ready: " NAME);
}

void loop() {
  static uint32_t nextSend = 0, nextAdv = 0, btnAt = 0;
  static bool btnWas = false;
  uint32_t now = millis();

  bool btn = digitalRead(BTN_PIN) == LOW;
  if (btn != btnWas && now - btnAt > 60) {
    btnAt = now;
    btnWas = btn;
    if (btn) { testing = !testing; testFrom = now; }
  }
  if (testing && now - testFrom > TEST_MS) testing = false;

  uint32_t at = rideAt;
  bool live = at && (int32_t)(now - at) < (int32_t)STALE_MS;
  Ride r;
  if (testing) {
    r.power = 150 + (int)(15 * sin(now / 4000.0));
    r.cad = 85;
    r.speed = 3000;
  } else if (live) {
    portENTER_CRITICAL(&mux);
    r = ride;
    portEXIT_CRITICAL(&mux);
  }
  meter.step(r, esp_timer_get_time());

  if ((int32_t)(now - nextSend) >= 0) {
    nextSend = now + 1000;
    uint8_t b[PowerMeter::LEN];
    cpm->setValue(b, meter.encode(b));
    cpm->notify();
    const uint8_t s[2] = {(uint8_t)watchers(), (uint8_t)testing};
    stat_->setValue(s, 2);
    stat_->notify();
  }
  // the radio stops advertising at each new connection; the app and the watch both need to find it
  if ((int32_t)(now - nextAdv) >= 0) {
    nextAdv = now + 1000;
    if (NimBLEDevice::getServer()->getConnectedCount() < 3 && !NimBLEDevice::getAdvertising()->isAdvertising())
      NimBLEDevice::startAdvertising();
  }

  bool w = watchers() > 0;
  if (testing) led(30, 0, 40);                          // purple: made-up numbers
  else if (live && w) led(0, 40, 0);                    // green: app -> watch working
  else if (live) led(45, 25, 0);                        // yellow: app ok, no watch
  else if (w) led(0, 0, 50);                            // blue: watch ok, no app
  else (now / 700) % 2 ? led(0, 0, 50) : led(0, 0, 0);  // blinking blue: waiting for both
  delay(10);
}
