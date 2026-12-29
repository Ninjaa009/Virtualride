// External Grove port on Atom Lite: yellow SDA=32, white SCL=26.
#pragma once
#include <Wire.h>

class ClimateSensor {
  uint8_t address = 0x44;
  bool sht4 = true, waiting = false;
  uint32_t due = 0;
  static bool validWord(const uint8_t *p) {
    uint8_t crc = 0xff;
    for (int i = 0; i < 2; ++i) {
      crc ^= p[i];
      for (int bit = 0; bit < 8; ++bit)
        crc = (crc & 0x80) ? (crc << 1) ^ 0x31 : crc << 1;
    }
    return crc == p[2];
  }
  void nextMode() {
    sht4 = !sht4;
    if (sht4) address = address == 0x44 ? 0x45 : 0x44;
  }
public:
  void begin() { Wire.begin(32, 26); }
  bool sample(uint32_t now, int16_t &temp, uint16_t &humidity) {
    if ((int32_t)(now - due) < 0) return false;
    if (!waiting) {
      Wire.beginTransmission(address);
      if (sht4) Wire.write(0xfd);
      else { Wire.write(0x24); Wire.write(0x00); }
      if (Wire.endTransmission()) { nextMode(); due = now + 250; return false; }
      waiting = true;
      due = now + 20;
      return false;
    }
    waiting = false;
    uint8_t data[6];
    if (Wire.requestFrom(address, (uint8_t)6) == 6) {
      for (auto &b : data) b = Wire.read();
      if (validWord(data) && validWord(data + 3)) {
        double t = (data[0] * 256 + data[1]) / 65535.0;
        double h = (data[3] * 256 + data[4]) / 65535.0;
        temp = lround((-45 + 175 * t) * 100);
        humidity = lround(fmin(100, fmax(0, sht4 ? -6 + 125 * h : 100 * h)) * 100);
        due = now + 4980;
        return true;
      }
    }
    nextMode(); due = now + 250;
    return false;
  }
};
