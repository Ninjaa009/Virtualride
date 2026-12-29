// Stand-ins for the board, so that main.cpp runs on a computer. See ../sim.cpp.
#pragma once
#include <cctype>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstring>
#include <string>
extern uint32_t T; extern bool BTN; extern uint32_t LED; extern std::string usbIn, usbOut;
inline uint32_t millis() { return T; }
inline uint64_t esp_timer_get_time() { return T * 1000ull + 1; }
inline void delay(int) {}
#define INPUT 0
#define LOW 0
inline void pinMode(int, int) {}
inline int digitalRead(int) { return BTN ? 0 : 1; }
inline void neopixelWrite(int, int r, int g, int b) { LED = r << 16 | g << 8 | b; }
inline void xTaskCreatePinnedToCore(void (*)(void *), const char *, int, void *, int, void *, int) {}
struct SerialT { void begin(int) {} void print(const char *s) { usbOut += s; } void println(const char *s) { usbOut += s; usbOut += "\n"; }
  int available() { return usbIn.size(); } int read() { char c = usbIn[0]; usbIn.erase(0, 1); return c; } };
extern SerialT Serial;
