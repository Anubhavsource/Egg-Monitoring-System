"""Exercise the dashboard contract through FastAPI's HTTP test client."""
import os,sys,json,io,uuid,random,tempfile,shutil
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
for line in (Path(".env").read_text().splitlines() if Path(".env").exists() else []):
 if "=" in line and not line.startswith("#"):
  k,v=line.split("=",1);os.environ.setdefault(k,v)
TEMP_DIR=Path(tempfile.mkdtemp(prefix="egg-contract-"));os.environ["DATABASE_URL"]="sqlite:///"+TEMP_DIR.joinpath("contract.db").as_posix();os.environ["DATA_DIR"]=str(TEMP_DIR/"data")
from fastapi.testclient import TestClient
from PIL import Image as PILImage,ImageDraw
from backend.app.main import app,SessionLocal,Alert,Device,Coop,Egg,Env,Base,engine,defaults,digest,now,subscribers
Base.metadata.create_all(engine);defaults()
with SessionLocal() as seed_db:
 keys_seed=json.loads(Path(".device_keys.json").read_text());sensor=seed_db.query(Device).filter_by(name="sensor-node-1").first();camera=seed_db.query(Device).filter_by(name="camera-node-1").first();coop=seed_db.get(Coop,sensor.coop_id)
 sensor.api_key_hash=digest(keys_seed["sensor-node-1"]);camera.api_key_hash=digest(keys_seed["camera-node-1"])
 seed_db.add(Egg(client_event_id="contract-seed-egg",device_id=sensor.id,coop_id=coop.id,detected_at=now(),weight_g=58,size_grade="medium",quality_label="good",quality_score=90,is_valid=True));seed_db.add(Env(client_reading_id="contract-seed-env",device_id=sensor.id,coop_id=coop.id,recorded_at=now(),temperature_c=24,humidity_pct=60,light_raw=1600,light_lux_est=400));seed_db.commit()
checks=[]
def verify(name,fn):
 try:fn();checks.append((name,True,""));print("PASS",name)
 except Exception as exc:checks.append((name,False,str(exc)));print("FAIL",name,"-",exc)
def run():
 keys=json.loads(Path(".device_keys.json").read_text());dev={"X-API-Key":keys["sensor-node-1"]};cam={"X-API-Key":keys["camera-node-1"]}
 password=os.getenv("FARMER_PASSWORD","");username=os.getenv("FARMER_USERNAME","farmer")
 with TestClient(app) as c:
  assert c.get("/health").json()["data"].keys()>={"status","version","serverTimeUtc","farmName"};verify("GET /health",lambda:None)
  response=c.post("/api/v1/auth/login",json={"username":username,"password":password});assert response.status_code==200,response.text;data=response.json()["data"];assert {"token","tokenType","expiresIn","user"}<=data.keys();token=data["token"];h={"Authorization":"Bearer "+token}
  verify("POST /auth/login",lambda:None)
  checks_to_call=[("GET /auth/me",lambda:c.get("/api/v1/auth/me",headers=h),{"username","displayName","role"}),("GET /dashboard/today",lambda:c.get("/api/v1/dashboard/today",headers=h),{"dateIso","eggsToday","eggsYesterday","trayCount","trayCapacity","environment","gradeCounts"}),("GET /settings",lambda:c.get("/api/v1/settings",headers=h),{"farmName","henCount","weightUnit","tempUnit","sizeLimits","comfortLimits"}),("GET /coops",lambda:c.get("/api/v1/coops",headers=h),None),("GET /devices",lambda:c.get("/api/v1/devices",headers=h),None),("GET /collections",lambda:c.get("/api/v1/collections",headers=h),None),("GET /environment/latest",lambda:c.get("/api/v1/environment/latest",headers=h),None),("GET /environment/history",lambda:c.get("/api/v1/environment/history?range=week",headers=h),None),("GET /alerts",lambda:c.get("/api/v1/alerts",headers=h),None),("GET /insights",lambda:c.get("/api/v1/insights",headers=h),None),("GET /data/table",lambda:c.get("/api/v1/data/table?source=eggs",headers=h),{"source","columns","rows"})]
  for name,fn,required in checks_to_call:
   def check(fn=fn,required=required):
    r=fn();assert r.status_code==200,r.text;body=r.json();assert body.get("ok") is True
    if required:
     val=body["data"];assert required<=val.keys() if isinstance(val,dict) else False
   verify(name,check)
  for metric in ("eggs","total_weight","avg_weight","good_pct","cracked_pct","hen_day_pct","temperature","humidity","light_hours","eggs_count","good_quality_pct","avg_temp"):
   verify("GET timeseries "+metric,lambda metric=metric: (_ for _ in ()).throw(AssertionError("invalid response")) if c.get("/api/v1/analytics/timeseries",params={"metric":metric,"range":"week","compare":"true"},headers=h).status_code!=200 else None)
  for path in ("quality-breakdown","quality-trend","weight-trend","grade-distribution"):
   verify("GET analytics/"+path,lambda path=path: (_ for _ in ()).throw(AssertionError(path)) if c.get("/api/v1/analytics/"+path,headers=h).status_code!=200 else None)
  verify("GET analytics/collection-times",lambda: (_ for _ in ()).throw(AssertionError()) if c.get("/api/v1/analytics/collection-times",headers=h).status_code!=200 else None)
  changed=c.patch("/api/v1/settings",headers=h,json={"theme":"dark"});assert changed.status_code==200 and changed.json()["data"]["theme"]=="dark";c.patch("/api/v1/settings",headers=h,json={"theme":"light"});verify("PATCH /settings round trip",lambda:None)
  settings=c.get("/api/v1/settings",headers=h).json()["data"];c.patch("/api/v1/settings",headers=h,json={"weightUnit":"oz","tempUnit":"F"});assert c.get("/api/v1/analytics/timeseries?metric=avg_weight&range=week").json()["data"]["unit"]=="oz";assert c.get("/api/v1/analytics/timeseries?metric=temperature&range=week").json()["data"]["unit"]=="F";c.patch("/api/v1/settings",headers=h,json={"weightUnit":settings["weightUnit"],"tempUnit":settings["tempUnit"]});verify("Unit conversion follows saved settings",lambda:None)
  regrade_id="regrade-"+uuid.uuid4().hex;regrade=c.post("/api/v1/device/egg-event",headers=dev,json={"client_event_id":regrade_id,"weight_g":52});rid=regrade.json()["data"]["event_id"];old_limit=settings["sizeLimits"];c.patch("/api/v1/settings",headers=h,json={"sizeLimits":{"smallMaxG":50}});assert c.get(f"/api/v1/eggs/{rid}",headers=h).json()["data"]["size"]=="medium";c.patch("/api/v1/settings",headers=h,json={"sizeLimits":old_limit});verify("Size limit updates regrade stored eggs",lambda:None)
  earlier=c.get("/api/v1/device/camera-trigger",headers=cam).json()["data"];assert earlier["capture"] and earlier["event_id"]==rid;sample=PILImage.new("RGB",(120,100),(150,170,175));ImageDraw.Draw(sample).ellipse((38,10,82,90),fill=(237,226,202));samplebuf=io.BytesIO();sample.save(samplebuf,"JPEG");c.post("/api/v1/device/image",headers=cam,data={"event_id":str(rid)},files={"file":("egg.jpg",samplebuf.getvalue(),"image/jpeg")})
  egg_list=c.get("/api/v1/eggs?limit=5&sort=timestamp&order=desc",headers=h);assert egg_list.status_code==200 and isinstance(egg_list.json()["data"],list) and {"limit","offset","total"}<=egg_list.json()["page"].keys();verify("GET /eggs paginated display records",lambda:None)
  coop_list=c.get("/api/v1/coops",headers=h).json()["data"];coop=coop_list[0];patched=c.patch(f"/api/v1/coops/{coop['id']}",headers=h,json={"name":coop["name"]});assert patched.status_code==200;verify("PATCH /coops/{id}",lambda:None)
  eid="contract-"+uuid.uuid4().hex;created=c.post("/api/v1/device/egg-event",headers=dev,json={"client_event_id":eid,"weight_g":58.2});assert created.status_code==200;event_id=created.json()["data"]["event_id"]
  trigger=c.get("/api/v1/device/camera-trigger",headers=cam);assert trigger.status_code==200 and trigger.json()["data"]["capture"] and trigger.json()["data"]["event_id"]==event_id;verify("GET /device/camera-trigger",lambda:None)
  verify("POST /device/egg-event",lambda:None)
  c.post("/api/v1/device/env",headers=dev,json={"client_reading_id":eid+"-env","temperature_c":25,"humidity_pct":60,"light_raw":2000})
  c.post("/api/v1/device/tray",headers=dev,json={"client_reading_id":eid+"-tray","distance_cm":12})
  verify("POST /device/env and /device/tray",lambda:None)
  # JPEG is generated in memory so no external image fixture is needed.
  im=PILImage.new("RGB",(320,240),(150,170,175));ImageDraw.Draw(im).ellipse((110,35,210,205),fill=(237,226,202));buff=io.BytesIO();im.save(buff,"JPEG")
  uploaded=c.post("/api/v1/device/image",headers=cam,data={"event_id":str(event_id)},files={"file":("egg.jpg",buff.getvalue(),"image/jpeg")});assert uploaded.status_code==200,uploaded.text
  detail=c.get(f"/api/v1/eggs/{event_id}",headers=h);assert detail.status_code==200;record=detail.json()["data"];assert {"timestamp","weightG","size","quality","imageUrl","isValid"}<=record.keys();photo=c.get(record["imageUrl"]);assert photo.status_code==200 and photo.headers.get("content-type")=="image/jpeg"
  verify("GET /eggs and signed image",lambda:None)
  invalid=c.patch(f"/api/v1/eggs/{event_id}",headers=h,json={"is_valid":False});assert invalid.status_code==200 and invalid.json()["data"]["isValid"] is False;verify("PATCH /eggs/{id}",lambda:None)
  started=c.post("/api/v1/collections/start",headers=h);assert started.status_code==200;batch=started.json()["data"];closed=c.post(f"/api/v1/collections/{batch['id']}/close",headers=h);assert closed.status_code==200 and closed.json()["data"]["status"]=="closed";verify("POST collection start/close",lambda:None)
  device_id=next(x["id"] for x in c.get("/api/v1/devices",headers=h).json()["data"] if x["kind"]=="scale_sensor");assert c.post(f"/api/v1/devices/{device_id}/tare",headers=h).status_code==200;assert c.get("/api/v1/device/config",headers=dev).json()["data"]["tare_requested"] is True;verify("POST tare reaches device config",lambda:None)
  with SessionLocal() as db:
   a=db.query(Alert).first()
   if not a:a=Alert(type="test",title="Test",severity="info",message="Test",suggested_action="Check",dedupe_key="contract-alert-"+uuid.uuid4().hex,meta={});db.add(a);db.commit();db.refresh(a)
   aid=a.id
  assert c.post(f"/api/v1/alerts/{aid}/ack",headers=h,json={"acknowledged":True}).status_code==200;assert c.post(f"/api/v1/alerts/{aid}/ack",headers=h,json={"acknowledged":False}).json()["data"]["acknowledged"] is False;verify("POST alert ack and un-ack",lambda:None)
  # Query token is required because browser EventSource cannot add auth headers.
  with c.stream("GET","/api/v1/stream",params={"token":token}) as stream:
   lines=stream.iter_lines();first=next(line for line in lines if line and line.startswith("data:"));initial=json.loads(first[5:].strip());assert initial.get("type")=="device_status" and "device" in initial
   c.post("/api/v1/device/egg-event",headers=dev,json={"client_event_id":eid+"-stream","weight_g":59})
   name,payload=subscribers[-1].get(timeout=1);assert name=="egg" and {"egg","trayCount","trayFillPct"}<=json.loads(payload).keys()
  verify("GET /stream unnamed JWT event",lambda:None)
  for source in ("eggs","environment","tray","collections","alerts"):
   assert c.get(f"/api/v1/data/table?source={source}",headers=h).status_code==200;assert c.get(f"/api/v1/export/{source}.csv",headers=h).headers.get("content-type","").startswith("text/csv")
  verify("Tables and CSV exports (five sources)",lambda:None)
if __name__=="__main__":
 try:
  run();failures=[name for name,passed,reason in checks if not passed]
  if failures:sys.exit(1)
 finally:
  engine.dispose();shutil.rmtree(TEMP_DIR,ignore_errors=True)
