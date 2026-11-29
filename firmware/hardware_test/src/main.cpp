#include <Arduino.h>
#include <Wire.h>
#include <Adafruit_SSD1306.h>
#include <HX711.h>
#include <DHT.h>
#include "../../sensor_node/include/pins.h"
Adafruit_SSD1306 oled(128,64,&Wire,-1);HX711 scale;DHT dht(PIN_DHT,DHT11);
void check(const char*n,bool pass,const char*advice){Serial.printf("%s: %s — %s\n",n,pass?"PASS":"FAIL",advice);}
void setup(){Serial.begin(115200);Wire.begin(PIN_OLED_SDA,PIN_OLED_SCL);bool o=oled.begin(SSD1306_SWITCHCAPVCC,0x3C);check("OLED",o,"verify SDA21 SCL22 address 0x3C");for(int p:{PIN_LED_POWER,PIN_LED_WIFI,PIN_LED_EGG,PIN_LED_GRADE,PIN_LED_ALERT}){pinMode(p,OUTPUT);digitalWrite(p,HIGH);delay(150);digitalWrite(p,LOW);}check("LEDs",true,"five LED outputs blinked");pinMode(PIN_BUTTON,INPUT_PULLUP);check("Button",true,digitalRead(PIN_BUTTON)==LOW?"pressed":"press button to ground");pinMode(PIN_IR,INPUT);check("IR",true,digitalRead(PIN_IR)==LOW?"active":"clear");pinMode(PIN_TRIG,OUTPUT);pinMode(PIN_ECHO,INPUT);digitalWrite(PIN_TRIG,LOW);delayMicroseconds(3);digitalWrite(PIN_TRIG,HIGH);delayMicroseconds(10);digitalWrite(PIN_TRIG,LOW);check("Ultrasonic",pulseIn(PIN_ECHO,HIGH,25000)>0,"check divider and sensor aim");dht.begin();check("DHT11",!isnan(dht.readTemperature()),"check data pin 14/power");check("LDR",analogRead(PIN_LDR)>=0,"cover/uncover sensor and watch raw value");scale.begin(PIN_HX711_DT,PIN_HX711_SCK);check("HX711",scale.is_ready(),"check DT16 SCK4; calibrate with known mass");}
void loop(){Serial.printf("Button=%d IR=%d LDR=%d\n",digitalRead(PIN_BUTTON),digitalRead(PIN_IR),analogRead(PIN_LDR));delay(1000);}
