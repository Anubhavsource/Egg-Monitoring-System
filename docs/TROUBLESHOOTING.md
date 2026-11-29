# Troubleshooting

## Quick start

1. Run `python tasks.py setup`.
2. Run `python tasks.py demo` to seed demo history and start the backend.
3. Open the printed dashboard URL and sign in with `farmer` and the generated password in `.env`. Use the LAN URL from a phone on the same Wi-Fi; allow inbound TCP port 8000 in the computer firewall if it does not load.

- Board cannot reach the server: connect both to the same Wi-Fi, allow inbound TCP port 8000 in the computer firewall, check the server IP, then run `python tasks.py firmware-config`.
- HTTP 401: copy the matching API key from `.device_keys.json` and regenerate firmware secrets if keys were rotated.
- Weight jumps or is wrong: run tare, check HX711 wiring and stable power, then calibrate with a known weight.
- DHT11 returns NaN: verify power/data wiring and sample interval; try a different sensor.
- OLED is blank: check 3.3 V/GND, SDA GPIO21, SCL GPIO22, and address 0x3C.
- ESP32-CAM brownout or upload fails: use a stable separate 5 V supply; connect GPIO0 to GND while flashing and disconnect it to run.
- Photo did not link: pass the event ID returned by the camera trigger; fallback matching only accepts recent unmatched events.
- Time is wrong: connect to Wi-Fi for NTP; the server ignores device timestamps more than one day from its clock.
- Duplicate readings are expected during retry: use a stable unique client ID per reading/event.
- Serial monitor: use 115200 baud and read startup, Wi-Fi, HTTP status, and calibration messages.
