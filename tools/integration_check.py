"""Verify simulator-style device calls against the actual FastAPI app."""
import os,sys,json,uuid
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
for line in (Path(".env").read_text().splitlines() if Path(".env").exists() else []):
 if "=" in line and not line.startswith("#"):
  k,v=line.split("=",1);os.environ.setdefault(k,v)
from fastapi.testclient import TestClient
from backend.app.main import app
def main():
 keys=json.loads(Path(".device_keys.json").read_text());headers={"X-API-Key":keys["sensor-node-1"]};passed=[]
 with TestClient(app) as c:
  def check(name,fn):
   try:fn();passed.append(name);print("PASS",name)
   except Exception as e:print("FAIL",name,"-",e);raise
  check("device heartbeat online",lambda: (_ for _ in ()).throw(AssertionError()) if c.post("/api/v1/device/heartbeat",headers=headers,json={"firmware_version":"sim-1.0","wifi_rssi":-61}).status_code!=200 else None)
  cid="integrate-"+uuid.uuid4().hex;body={"client_event_id":cid,"weight_g":58.3};one=c.post("/api/v1/device/egg-event",headers=headers,json=body);two=c.post("/api/v1/device/egg-event",headers=headers,json=body);assert one.status_code==200 and one.json()["data"]["event_id"]==two.json()["data"]["event_id"];check("egg event idempotency",lambda:None)
  rid=cid+"-env";env=c.post("/api/v1/device/env",headers=headers,json={"client_reading_id":rid,"temperature_c":26,"humidity_pct":60,"light_raw":1800});dup=c.post("/api/v1/device/env",headers=headers,json={"client_reading_id":rid,"temperature_c":26,"humidity_pct":60,"light_raw":1800});assert env.status_code==200 and dup.json()["data"]["duplicate"] is True;check("environment reading de-duplication",lambda:None)
  tray=c.post("/api/v1/device/tray",headers=headers,json={"client_reading_id":cid+"-tray","distance_cm":10});assert tray.status_code==200;check("tray mapping",lambda:None)
  daily=c.get("/api/v1/analytics/timeseries?metric=eggs&range=day").json()["data"]["points"];assert len(daily)==24;check("day chart buckets",lambda:None)
 print(f"PASS: {len(passed)} simulator integration checks")
if __name__=="__main__":main()
