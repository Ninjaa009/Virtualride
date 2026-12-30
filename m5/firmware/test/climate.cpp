#include <Arduino.h>
#include "../src/climate.h"
#include <cassert>
int main(){
  ClimateSensor sensor; int16_t temp; uint16_t rh;
  sensor.begin();
  assert(Wire.sda==26 && Wire.scl==32);
  Wire.result=0;
  // Sensirion CRC example BE EF 92 for both words.
  uint8_t frame[]={0xbe,0xef,0x92,0xbe,0xef,0x92};
  memcpy(Wire.data,frame,sizeof(frame));
  assert(!sensor.sample(0,temp,rh) && Wire.command==0xfd);
  assert(sensor.sample(20,temp,rh) && temp==8552 && rh==8723);
  assert(!sensor.sample(4999,temp,rh));
  assert(!sensor.sample(5000,temp,rh));
  Wire.data[2]^=1;
  assert(!sensor.sample(5020,temp,rh));
  Wire.data[2]^=1;
  assert(!sensor.sample(5270,temp,rh) && Wire.command==0x00);
  assert(sensor.sample(5290,temp,rh) && rh==7458);
}
