"""Send a short simulated sensor session over the real HTTP API."""
import argparse,json,random,time,sys
from pathlib import Path
import httpx
from PIL import Image,ImageDraw
import io
p=argparse.ArgumentParser();p.add_argument("--speed",type=float,default=1);p.add_argument("--days",type=int,default=1);p.add_argument("--coop",type=int);p.add_argument("--duplicates",action="store_true");a=p.parse_args()
keys=json.loads(Path(".device_keys.json").read_text());base="http://127.0.0.1:8000/api/v1/device/";h={"X-API-Key":keys["sensor-node-1"]};cam={"X-API-Key":keys["camera-node-1"]};client=httpx.Client(timeout=5)
for i in range(max(1,int(a.days*10))):
 cid=f"sim-{int(time.time())}-{i}";r=client.post(base+"egg-event",headers=h,json={"client_event_id":cid,"weight_g":round(random.gauss(58,3),1),"ir_triggered":True});print("egg",r.status_code,r.json())
 if a.duplicates:client.post(base+"egg-event",headers=h,json={"client_event_id":cid,"weight_g":58})
 trigger=client.get(base+"camera-trigger",headers=cam)
 if trigger.status_code==200 and trigger.json().get("data",{}).get("capture"):
  image=Image.new("RGB",(320,240),(145,170,175));ImageDraw.Draw(image).ellipse((108,30,212,210),fill=(237,226,202));buf=io.BytesIO();image.save(buf,"JPEG",quality=80)
  client.post(base+"image",headers=cam,data={"event_id":str(trigger.json()["data"]["event_id"])},files={"file":("egg.jpg",buf.getvalue(),"image/jpeg")})
 client.post(base+"env",headers=h,json={"client_reading_id":cid+"-env","temperature_c":27.2,"humidity_pct":61,"light_raw":2100})
 client.post(base+"tray",headers=h,json={"client_reading_id":cid+"-tray","distance_cm":15})
 client.post(base+"heartbeat",headers=h,json={"firmware_version":"sim-1.0","wifi_rssi":-48})
 if i%10==0:time.sleep(max(0,.1/a.speed))
