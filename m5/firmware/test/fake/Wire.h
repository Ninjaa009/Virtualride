#pragma once
// Default simulator has no Grove unit. Tests can supply a reply frame.
struct FakeWire {
  uint8_t data[6]{}, cursor=0, result=2, command=0, address=0;
  int sda=-1, scl=-1;
  void begin(int dataPin, int clockPin) { sda=dataPin; scl=clockPin; }
  void beginTransmission(uint8_t a) { address=a; }
  void write(uint8_t b) { command=b; }
  int endTransmission() { return result; }
  int requestFrom(uint8_t, uint8_t n) { cursor=0; return n; }
  int read() { return data[cursor++]; }
};
static FakeWire Wire;
