"""Idempotently generate a realistic year of local demo data."""
import sys,random,math,io
from pathlib import Path
from datetime import timedelta,datetime,time
from zoneinfo import ZoneInfo
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from sqlalchemy import select
from PIL import Image as PILImage,ImageDraw
from backend.app.main import (SessionLocal,Device,Coop,Egg,Env,Tray,Batch,Image,Summary,Alert,Setting,now,summary_update,DATA,farm_tz,digest)
random.seed(45)
def egg_hour():return random.choices(range(5,19),weights=[1,2,4,8,14,17,16,13,10,7,4,2,1,1])[0]+random.random()
def write_egg_image(day):
 target=DATA/"images"/day.strftime("%Y/%m/%d")/f"seed-{day.isoformat()}.jpg";target.parent.mkdir(parents=True,exist_ok=True)
 im=PILImage.new("RGB",(640,480),(145,170,175));draw=ImageDraw.Draw(im);draw.ellipse((207,72,433,407),fill=(237,226,202),outline=(110,103,91),width=5);im.save(target,"JPEG",quality=82);return target
with SessionLocal() as db:
 d=db.scalar(select(Device).where(Device.type=="sensor_node").order_by(Device.id));cam=db.scalar(select(Device).where(Device.type=="camera_node").order_by(Device.id));coop=db.get(Coop,d.coop_id) if d else None
 if not d or not coop:raise SystemExit("Run python tasks.py setup first")
 coop.hen_count=200
 f=db.get(__import__('backend.app.main',fromlist=['Farm']).Farm,coop.farm_id);pref=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="frontend"))
 if pref:pref.value={**pref.value,"henCount":200,"trayCapacity":30}
 else:db.add(Setting(farm_id=f.id,key="frontend",value={"henCount":200,"trayCapacity":30}))
 tz=farm_tz(db);today=now().astimezone(tz).date()
 for days_ago in range(364,-1,-1):
  day=today-timedelta(days=days_ago);prefix=f"frontseed-{day.isoformat()}-%";exists=db.scalar(select(Egg.id).where(Egg.client_event_id.like(prefix)).limit(1))
  if exists:continue
  daily=max(140,min(170,round(155+7*math.sin(days_ago/57)+random.gauss(0,3))));start_local=datetime.combine(day,time.min,tz);batches=[]
  for hour,label in ((6,"morning"),(13,"afternoon")):
   batch=Batch(coop_id=coop.id,started_at=(start_local+timedelta(hours=hour)).astimezone(now().tzinfo),marked_by="seed",ended_at=None if days_ago==0 and hour==13 else (start_local+timedelta(hours=hour+4)).astimezone(now().tzinfo));db.add(batch);db.flush();batches.append(batch)
  today_img_event=None
  for i in range(daily):
   hour=egg_hour();w=max(20,min(100,random.gauss(58,4.1)));quality=random.choices(["good","dirty","cracked","misshapen"],[.90,.05,.03,.02])[0];stamp=(start_local+timedelta(hours=hour)).astimezone(now().tzinfo);batch=batches[0] if hour<12 else batches[1]
   size="small" if w<53 else "medium" if w<63 else "large" if w<73 else "xl";e=Egg(client_event_id=f"frontseed-{day.isoformat()}-{i}",device_id=d.id,coop_id=coop.id,detected_at=stamp,weight_g=round(w,1),size_grade=size,quality_score=round(random.uniform(72,99),1) if quality!="unknown" else None,quality_label=quality,batch_id=batch.id,is_valid=True);db.add(e);batch.egg_count+=1;batch.total_weight_g+=w
   if days_ago<7 and i==0:today_img_event=e
  for batch in batches:batch.avg_weight_g=batch.total_weight_g/batch.egg_count if batch.egg_count else None
  # Hourly environmental samples are enough for charts and comfort calculations.
  for halfhour in range(48):
   hour=halfhour/2;recorded=start_local+timedelta(hours=hour)
   if recorded>now().astimezone(tz):continue
   temp=24+5*math.sin((hour-7)*math.pi/12)+random.gauss(0,1);hum=max(35,min(85,61+random.gauss(0,5)));sun=max(0,math.sin((hour-6)*math.pi/13));raw=round(max(0,min(4095,100+3500*sun+random.gauss(0,80))));lux=raw*.25
   db.add(Env(client_reading_id=f"frontseed-env-{day.isoformat()}-{halfhour}",device_id=d.id,coop_id=coop.id,recorded_at=recorded.astimezone(now().tzinfo),temperature_c=round(temp,1),humidity_pct=round(hum,1),light_raw=raw,light_lux_est=lux))
   dist=max(5,40-((hour+days_ago)%24)*1.2);db.add(Tray(client_reading_id=f"frontseed-tray-{day.isoformat()}-{halfhour}",device_id=d.id,recorded_at=recorded.astimezone(now().tzinfo),distance_cm=dist,fill_pct=max(0,min(100,(40-dist)/35*100))))
  db.flush()
  if today_img_event:
   target=write_egg_image(day);img=Image(device_id=cam.id if cam else d.id,egg_event_id=today_img_event.id,captured_at=today_img_event.detected_at,file_path=str(target),width=640,height=480,size_bytes=target.stat().st_size);db.add(img);db.flush();today_img_event.image_id=img.id
  summary_update(db,coop.id,datetime.combine(day,time(12),tz).astimezone(now().tzinfo))
  print(f"Seeded {day.isoformat()}: {daily} eggs")
 fine_prefix="frontseed-fine-env-%";existing=set(db.scalars(select(Env.client_reading_id).where(Env.client_reading_id.like(fine_prefix))))
 for ago in range(364,-1,-1):
  day=today-timedelta(days=ago);base=datetime.combine(day,time.min,tz)
  for slot in range(144):
   cid=f"frontseed-fine-env-{day.isoformat()}-{slot}"
   if cid in existing:continue
   recorded=base+timedelta(minutes=slot*10)
   if recorded>now().astimezone(tz):continue
   hour=slot/6;sun=max(0,math.sin((hour-6)*math.pi/13));raw=round(max(0,min(4095,100+3500*sun)));temp=24+5*math.sin((hour-7)*math.pi/12);hum=max(35,min(85,61+4*math.sin(hour*math.pi/12)))
   db.add(Env(client_reading_id=cid,device_id=d.id,coop_id=coop.id,recorded_at=recorded.astimezone(now().tzinfo),temperature_c=round(temp,1),humidity_pct=round(hum,1),light_raw=raw,light_lux_est=raw*.25))
 db.flush()
 open_batch=db.scalar(select(Batch).where(Batch.coop_id==coop.id,Batch.ended_at.is_(None)))
 if not open_batch:open_batch=Batch(coop_id=coop.id,started_at=now()-timedelta(hours=2),marked_by="seed");db.add(open_batch);db.flush()
 for typ,sev,msg,action in [("production_drop","warning","Today's laying is below the recent daily average.","Check feed, water and coop conditions."),("cracked_rate","warning","Cracked eggs are appearing in recent collections.","Check nesting areas and handling."),("dirty_rate","info","Some eggs are arriving with dirty shells.","Inspect bedding and nesting boxes."),("tray_nearly_full","critical","The egg tray is nearly full.","Empty the tray soon."),("temperature","warning","The coop temperature is outside the preferred range.","Check ventilation and shade."),("device_offline","critical","A sensor device has not checked in recently.","Check Wi-Fi and device power.")]:
  key=f"demo-{typ}";a=db.scalar(select(Alert).where(Alert.dedupe_key==key))
  if not a:db.add(Alert(coop_id=coop.id,type=typ,title=typ.replace("_"," ").title(),severity=sev,message=msg,suggested_action=action,dedupe_key=key,meta={"metricBadge":"Check"}))
 insights=[{"id":"demo-prod","rank":1,"category":"production","metricValue":"155/day","title":"Steady laying pattern","explanation":"The flock has been laying consistently this week.","suggestedAction":"Keep the daily routine steady."},{"id":"demo-quality","rank":2,"category":"quality","metricValue":"3% cracked","title":"Shell quality","explanation":"A small share of recent eggs arrived cracked.","suggestedAction":"Review nest padding and collection handling."},{"id":"demo-coop","rank":3,"category":"coop","metricValue":"24 C","title":"Coop comfort","explanation":"Recent readings are generally comfortable for the flock.","suggestedAction":"Keep fresh air moving through the coop."},{"id":"demo-collection","rank":4,"category":"collection","metricValue":"08:00","title":"Good collection window","explanation":"Most eggs arrive during the morning hours.","suggestedAction":"Plan a collection after the morning peak."}]
 row=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="demo_insights"))
 if row:row.value=insights
 else:db.add(Setting(farm_id=f.id,key="demo_insights",value=insights))
 db.commit();print("Seeded a year of demo history. Safe to rerun.")
