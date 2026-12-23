#pragma once
#include <cstdint>
#include <functional>
#include <map>
#include <memory>
#include <set>
#include <string>
#include <vector>
#define CONFIG_BT_NIMBLE_MAX_CONNECTIONS 4
#define BLE_HS_IO_NO_INPUT_OUTPUT 3
#define BLE_HS_ADV_F_DISC_GEN 2
#define BLE_HS_ADV_F_BREDR_UNSUP 4
namespace NIMBLE_PROPERTY { enum { READ = 1, NOTIFY = 2, WRITE = 4, WRITE_NR = 8, INDICATE = 16 }; }
typedef std::vector<uint8_t> Bytes;
struct NimBLEAttValue { Bytes v; const uint8_t *data() const { return v.data(); } size_t size() const { return v.size(); } };
struct NimBLEUUID { std::string s; NimBLEUUID(const char *c) : s(c) {} };
struct NimBLEConnInfo { uint16_t h; uint16_t getConnHandle() { return h; } };
struct NimBLEAddress { std::string a; uint8_t t; NimBLEAddress(const std::string &x, uint8_t y) : a(x), t(y) {} std::string toString() const { return a; } uint8_t getType() const { return t; } };
struct NimBLECharacteristic; struct NimBLEServer;
struct NimBLECharacteristicCallbacks { virtual void onWrite(NimBLECharacteristic *, NimBLEConnInfo &) {} virtual void onSubscribe(NimBLECharacteristic *, NimBLEConnInfo &, uint16_t) {} };
struct NimBLECharacteristic { std::string uuid; Bytes val; NimBLECharacteristicCallbacks *cb = nullptr; std::set<uint16_t> subs; std::map<uint16_t, std::vector<Bytes>> got;
  NimBLECharacteristic *setCallbacks(NimBLECharacteristicCallbacks *c) { cb = c; return this; }
  void setValue(const uint8_t *b, size_t n) { val.assign(b, b + n); } void setValue(const char *s) { val.assign(s, s + strlen(s)); }
  NimBLEAttValue getValue() { return {val}; }
  bool notify() { for (auto h : subs) got[h].push_back(val); return true; }
  bool notify(const uint8_t *b, size_t n, uint16_t h) { got[h].push_back(Bytes(b, b + n)); return true; }
  bool indicate(const uint8_t *b, size_t n, uint16_t h) { return notify(b, n, h); }
  void clientWrites(uint16_t h, Bytes b) { val = b; NimBLEConnInfo c{h}; cb->onWrite(this, c); }
  void clientSubs(uint16_t h, bool on) { if (on) subs.insert(h); else subs.erase(h); NimBLEConnInfo c{h}; if (cb) cb->onSubscribe(this, c, on); } };
struct NimBLEService { std::map<std::string, NimBLECharacteristic> c; NimBLECharacteristic *createCharacteristic(const char *u, uint32_t) { c[u].uuid = u; return &c[u]; } };
struct NimBLEServerCallbacks { virtual void onDisconnect(NimBLEServer *, NimBLEConnInfo &, int) {} };
struct NimBLEServer { std::map<std::string, NimBLEService> s; NimBLEServerCallbacks *cb = nullptr; std::set<uint16_t> on; std::map<uint16_t, int> mtu;
  void setCallbacks(NimBLEServerCallbacks *c, bool) { cb = c; } NimBLEService *createService(const char *u) { return &s[u]; } void start() {}
  size_t getConnectedCount() { return on.size(); } uint16_t getPeerMTU(uint16_t h) { return mtu.count(h) ? mtu[h] : 23; }
  void leave(uint16_t h) { on.erase(h); for (auto &x : s) for (auto &y : x.second.c) y.second.subs.erase(h); NimBLEConnInfo c{h}; cb->onDisconnect(this, c, 0); } };
struct NimBLEAdvertisementData { std::set<std::string> u; std::string n; void setFlags(int) {} void setAppearance(int) {} void addServiceUUID(NimBLEUUID x) { u.insert(x.s); } void setName(const char *x) { n = x; } };
struct NimBLEAdvertising { bool on = false; NimBLEAdvertisementData d; bool isAdvertising() { return on; } void stop() { on = false; } void setAdvertisementData(NimBLEAdvertisementData x) { d = x; } void setScanResponseData(NimBLEAdvertisementData) {} };

// the trainer on the other side of the room
struct NimBLERemoteCharacteristic { Bytes val; bool readable = false; int subs = 0; std::function<void(NimBLERemoteCharacteristic *, uint8_t *, size_t, bool)> f; std::function<bool(Bytes)> onW;
  bool canRead() { return readable; } NimBLEAttValue readValue() { return {val}; }
  bool subscribe(bool n, std::function<void(NimBLERemoteCharacteristic *, uint8_t *, size_t, bool)> cb) { f = cb; subs = n ? 1 : 2; return true; }
  bool writeValue(const uint8_t *b, size_t n, bool) { return onW && onW(Bytes(b, b + n)); }
  void send(Bytes b) { if (subs) f(this, b.data(), b.size(), subs == 1); } };
struct NimBLERemoteService { std::map<std::string, NimBLERemoteCharacteristic> c; NimBLERemoteCharacteristic *getCharacteristic(const char *u) { return c.count(u) ? &c[u] : nullptr; } };
struct Room { bool awake = true; std::string addr, name; uint8_t type = 1; std::map<std::string, NimBLERemoteService> s; bool linked = false; int dials = 0; };
extern std::vector<Room *> ROOM;
struct NimBLEAdvertisedDevice { Room *r; NimBLEAddress a; bool isAdvertisingService(NimBLEUUID u) const { return r->s.count(u.s); } std::string getName() const { return r->name; } const NimBLEAddress &getAddress() const { return a; } int getRSSI() const { return -60; } };
struct NimBLEScanCallbacks { virtual void onResult(const NimBLEAdvertisedDevice *) {} };
struct NimBLEScan { bool on = false; uint32_t end = 0, from = 0; std::set<Room *> told; NimBLEScanCallbacks *cb = nullptr;
  bool isScanning() { if (on && millis() >= end) on = false; return on; } bool stop() { on = false; return true; }
  void setScanCallbacks(NimBLEScanCallbacks *c, bool) { cb = c; } void setActiveScan(bool) {} void setInterval(int) {} void setWindow(int) {} void setMaxResults(int) {}
  bool start(uint32_t ms, bool, bool) { on = true; from = millis(); end = from + ms; told.clear(); return true; }
  void air() { if (isScanning() && millis() - from > 200) for (auto r : ROOM) if (r->awake && !r->linked && !told.count(r)) { told.insert(r); NimBLEAdvertisedDevice d{r, {r->addr, r->type}}; cb->onResult(&d); } } };
struct NimBLEClient { Room *r = nullptr; void setConnectTimeout(int) {} bool isConnected() { return r && r->linked; } bool disconnect() { if (r) r->linked = false; return true; }
  bool connect(NimBLEAddress a); NimBLERemoteService *getService(const char *u) { return r->s.count(u) ? &r->s[u] : nullptr; } };
struct NimBLEDevice { static NimBLEServer srv; static NimBLEAdvertising adv; static NimBLEScan scan; static NimBLEClient cli;
  static void init(const char *) {} static void setPower(int) {} static void setMTU(int) {} static void setSecurityAuth(bool, bool, bool) {} static void setSecurityIOCap(int) {}
  static NimBLEServer *createServer() { return &srv; } static NimBLEServer *getServer() { return &srv; } static NimBLEAdvertising *getAdvertising() { return &adv; } static NimBLEScan *getScan() { return &scan; }
  static NimBLEClient *createClient() { return &cli; } static bool startAdvertising() { adv.on = true; return true; } static bool stopAdvertising() { adv.on = false; return true; } };
inline bool NimBLEClient::connect(NimBLEAddress a) { if (NimBLEDevice::adv.on) puts("FAIL: dialled while advertising"); for (auto x : ROOM) if (x->addr == a.a && x->awake && !x->linked) { r = x; x->linked = true; x->dials++; for (auto &s : x->s) for (auto &c : s.second.c) c.second.subs = 0; return true; } return false; }
