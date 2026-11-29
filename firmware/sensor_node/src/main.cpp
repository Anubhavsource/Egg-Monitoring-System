#include <Arduino.h>
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>
#include <HX711.h>
#include <DHT.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <Preferences.h>
#include "pins.h"
#include "secrets.h"
HX711 scale; DHT dht(PIN_DHT,DHT11); Adafruit_SSD1306 oled(128,64,&Wire,-1); Preferences prefs;
unsigned long hb=0,envAt=0,trayAt=0,lastButton=0; bool oldButton=true; uint32_t seq=0; float factor=420.0f;
String base(){return String("http://")+SERVER_HOST+":"+String(SERVER_PORT)+"/api/v1/device/";}
void request(const char* path,const String& body){if(WiFi.status()!=WL_CONNECTED)return;HTTPClient h;h.begin(base()+path);h.addHeader("Content-Type","application/json");h.addHeader("X-API-Key",API_KEY);h.POST(body);h.end();}
void setup(){Serial.begin(115200);pinMode(PIN_IR,INPUT);pinMode(PIN_TRIG,OUTPUT);pinMode(PIN_ECHO,INPUT);pinMode(PIN_BUTTON,INPUT_PULLUP);for(int p:{PIN_LED_POWER,PIN_LED_WIFI,PIN_LED_EGG,PIN_LED_GRADE,PIN_LED_ALERT})pinMode(p,OUTPUT);Wire.begin(PIN_OLED_SDA,PIN_OLED_SCL);oled.begin(SSD1306_SWITCHCAPVCC,0x3C);scale.begin(PIN_HX711_DT,PIN_HX711_SCK);dht.begin();prefs.begin("egg",false);factor=prefs.getFloat("factor",420);scale.set_scale(factor);scale.tare();WiFi.begin(WIFI_SSID,WIFI_PASS);}
void loop(){unsigned long ms=millis();digitalWrite(PIN_LED_POWER,HIGH);digitalWrite(PIN_LED_WIFI,WiFi.status()==WL_CONNECTED);
 if(WiFi.status()==WL_CONNECTED&&ms-hb>60000){request("heartbeat",String("{\"firmware_version\":\"1.0\",\"wifi_rssi\":")+WiFi.RSSI()+"}");hb=ms;}
 bool btn=digitalRead(PIN_BUTTON);if(oldButton&&!btn)lastButton=ms;if(!oldButton&&btn){if(ms-lastButton>2000)request("collection","{\"action\":\"done\"}");else {scale.tare();Serial.println("Scale tared");}}oldButton=btn;
 if(ms-envAt>30000){float t=dht.readTemperature(),h=dht.readHumidity();if(!isnan(t)&&!isnan(h)){String id=String(DEVICE_NAME)+"-env-"+String(++seq);request("env",String("{\"client_reading_id\":\"")+id+"\",\"temperature_c\":"+t+",\"humidity_pct\":"+h+",\"light_raw\":"+analogRead(PIN_LDR)+"}");}envAt=ms;}
 if(ms-trayAt>30000){digitalWrite(PIN_TRIG,LOW);delayMicroseconds(3);digitalWrite(PIN_TRIG,HIGH);delayMicroseconds(10);digitalWrite(PIN_TRIG,LOW);float cm=pulseIn(PIN_ECHO,HIGH,25000)/58.0f;if(cm>=2&&cm<=400){String id=String(DEVICE_NAME)+"-tray-"+String(++seq);request("tray",String("{\"client_reading_id\":\"")+id+"\",\"distance_cm\":"+cm+"}");}trayAt=ms;}
 if(digitalRead(PIN_IR)==LOW&&scale.is_ready()){float w=scale.get_units(5);if(w>10){String id=String(DEVICE_NAME)+"-"+String((uint32_t)esp_random(),HEX)+"-"+String(++seq);request("egg-event",String("{\"client_event_id\":\"")+id+"\",\"weight_g\":"+String(w,1)+",\"ir_triggered\":true}");digitalWrite(PIN_LED_EGG,HIGH);delay(400);digitalWrite(PIN_LED_EGG,LOW);}}
 oled.clearDisplay();oled.setTextColor(SSD1306_WHITE);oled.setTextSize(1);oled.setCursor(0,0);oled.printf("Weight: %.1fg\nWiFi: %s\nServer: %s\n",scale.is_ready()?scale.get_units(2):0,WiFi.status()==WL_CONNECTED?"OK":"offline",WiFi.status()==WL_CONNECTED?"ready":"offline");oled.display();delay(20);
}
