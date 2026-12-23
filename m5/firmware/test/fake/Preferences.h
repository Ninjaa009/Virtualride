#pragma once
#include <map>
#include <string>
struct StrT { std::string s; const char *c_str() const { return s.c_str(); } };
extern std::map<std::string, std::string> NVS;
struct Preferences { void begin(const char *, bool) {} void end() {}
  void putString(const char *k, const char *v) { NVS[k] = v; } void putUChar(const char *k, uint8_t v) { NVS[k] = std::to_string(v); }
  StrT getString(const char *k, const char *d) { return {NVS.count(k) ? NVS[k] : d}; } uint8_t getUChar(const char *k, uint8_t d) { return NVS.count(k) ? std::stoi(NVS[k]) : d; } };
