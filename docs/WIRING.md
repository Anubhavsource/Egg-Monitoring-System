# Wiring guide

All pin definitions live in `firmware/sensor_node/include/pins.h`.

Sensor node: HX711 DT 16/SCK 4; OLED SDA 21/SCL 22 at 0x3C; IR OUT 27; HC-SR04 TRIG 5/ECHO 18; DHT11 data 14; LDR divider output 34; button 13 to GND (INPUT_PULLUP); LEDs GPIO 25 power, 26 Wi-Fi, 32 egg, 33 grade, 19 alert.

HC-SR04 ECHO is 5 V: use a divider with 1 kΩ from ECHO to GPIO18 and 2 kΩ from GPIO18 to GND. Each LED needs its own 220 Ω series resistor. Do not connect 5 V signals directly to ESP32 GPIO. ESP32-CAM uses a stable separate 5 V supply; common ground is required. For programming, use FTDI or MB programmer; connect GPIO0 to GND for flashing, then remove it before boot. HX711 calibration: tare empty platform, place known mass, measure raw delta, then set factor = delta / known grams and test repeatability.
