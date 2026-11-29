"""Runnable local-first Egg Monitor API."""
from __future__ import annotations
import hashlib, hmac, json, logging, os, secrets, uuid, queue, csv, io
from datetime import datetime, timezone, timedelta, date
from pathlib import Path
from typing import Any
from zoneinfo import ZoneInfo
from fastapi import FastAPI, Depends, HTTPException, Header, UploadFile, File, Form, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, StreamingResponse, FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel
from sqlalchemy import create_engine, String, Integer, Float, Boolean, DateTime, ForeignKey, JSON, UniqueConstraint, Index, select, func, text, event, update, case, and_
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, sessionmaker, Session
from passlib.context import CryptContext
from jose import jwt, JWTError

logging.basicConfig(level=logging.INFO,format="%(asctime)s %(levelname)s %(name)s %(message)s")
log=logging.getLogger("egg_monitor"); ROOT=Path(__file__).resolve().parents[2]
DATA=Path(os.getenv("DATA_DIR",str(ROOT/"data"))); DATA.mkdir(parents=True,exist_ok=True)
URL=os.getenv("DATABASE_URL",f"sqlite:///{DATA/'egg_monitor.db'}")
engine=create_engine(URL,connect_args={"check_same_thread":False} if URL.startswith("sqlite") else {},pool_pre_ping=True)
if URL.startswith("sqlite"):
 @event.listens_for(engine,"connect")
 def sqlite_pragmas(conn,record):
  c=conn.cursor();c.execute("PRAGMA foreign_keys=ON");c.execute("PRAGMA journal_mode=WAL");c.close()
SessionLocal=sessionmaker(bind=engine,expire_on_commit=False); pwd=CryptContext(schemes=["bcrypt"],deprecated="auto")
SECRET=os.getenv("JWT_SECRET","development-secret-change-me"); UTC=timezone.utc
def now():return datetime.now(UTC)
def iso(d=None):
 d=d or now();d=d.replace(tzinfo=UTC) if d.tzinfo is None else d
 return d.astimezone(UTC).isoformat().replace("+00:00","Z")
def digest(s):return hashlib.sha256(s.encode()).hexdigest()
def ok(data):return {"ok":True,"data":data}
def farm_row(db):return db.scalar(select(Farm).order_by(Farm.id))
DEFAULT_PREFS={"farmName":"My Farm","henCount":200,"weightUnit":"g","tempUnit":"C","language":"en","textSize":"normal","theme":"light","liveUpdates":True,"alertSound":False,"sizeLimits":{"smallMaxG":53,"mediumMaxG":63,"largeMaxG":73},"comfortLimits":{"tempMinC":12,"tempMaxC":27,"humidityMinPct":45,"humidityMaxPct":75,"lightTargetHours":15},"trayCapacity":30,"lightOnLux":50,"luxCurve":0.25}
def prefs(db):
 f=farm_row(db)
 if not f:return dict(DEFAULT_PREFS)
 stored=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="frontend"))
 merged=dict(DEFAULT_PREFS)
 coop=db.scalar(select(Coop).where(Coop.farm_id==f.id).order_by(Coop.id))
 if coop:merged["henCount"]=coop.hen_count
 if stored and isinstance(stored.value,dict):merged.update(stored.value)
 for k in ("sizeLimits","comfortLimits"):
  merged[k]={**DEFAULT_PREFS[k],**(merged.get(k) or {})}
 merged["farmName"]=f.name
 return merged
def farm_tz(db):
 f=farm_row(db)
 try:return ZoneInfo(f.timezone if f else "Asia/Kolkata")
 except Exception:return ZoneInfo("Asia/Kolkata")
def local_day(db,day=None):return (day or now().astimezone(farm_tz(db)).date())
def local_bounds(db,day):
 tz=farm_tz(db);start=datetime.combine(day,datetime.min.time(),tz);return start.astimezone(UTC), (start+timedelta(days=1)).astimezone(UTC)
def render_label(db,dt,period="Morning"):
 lang=prefs(db).get("language","en")
 local=dt.astimezone(farm_tz(db));name="Morning" if local.hour<12 else "Afternoon" if local.hour<18 else "Evening"
 if lang=="es":name={"Morning":"Colección de la mañana","Afternoon":"Colección de la tarde","Evening":"Colección de la noche"}[name]
 else:name=f"{name} collection"
 return name
class Base(DeclarativeBase):pass
class User(Base):
 __tablename__="users";id:Mapped[int]=mapped_column(primary_key=True);username:Mapped[str]=mapped_column(String,unique=True);password_hash:Mapped[str]=mapped_column(String);display_name:Mapped[str]=mapped_column(String,default="Farmer");language:Mapped[str]=mapped_column(String,default="en");created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now)
class Farm(Base):
 __tablename__="farms";id:Mapped[int]=mapped_column(primary_key=True);name:Mapped[str]=mapped_column(String);timezone:Mapped[str]=mapped_column(String,default="Asia/Kolkata")
class Coop(Base):
 __tablename__="coops";id:Mapped[int]=mapped_column(primary_key=True);farm_id:Mapped[int]=mapped_column(ForeignKey("farms.id"));name:Mapped[str]=mapped_column(String);hen_count:Mapped[int]=mapped_column(Integer,default=50);breed:Mapped[str|None]=mapped_column(String,nullable=True);notes:Mapped[str|None]=mapped_column(String,nullable=True)
class Device(Base):
 __tablename__="devices";id:Mapped[int]=mapped_column(primary_key=True);farm_id:Mapped[int]=mapped_column(ForeignKey("farms.id"));coop_id:Mapped[int]=mapped_column(ForeignKey("coops.id"));name:Mapped[str]=mapped_column(String,unique=True);type:Mapped[str]=mapped_column(String);api_key_hash:Mapped[str]=mapped_column(String);firmware_version:Mapped[str|None]=mapped_column(String,nullable=True);wifi_rssi:Mapped[int|None]=mapped_column(Integer,nullable=True);last_seen_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True);status:Mapped[str]=mapped_column(String,default="offline")
class Batch(Base):
 __tablename__="collection_batches";id:Mapped[int]=mapped_column(primary_key=True);coop_id:Mapped[int]=mapped_column(ForeignKey("coops.id"));started_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now);ended_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True);egg_count:Mapped[int]=mapped_column(Integer,default=0);total_weight_g:Mapped[float]=mapped_column(Float,default=0);avg_weight_g:Mapped[float|None]=mapped_column(Float,nullable=True);marked_by:Mapped[str]=mapped_column(String,default="auto")
class Egg(Base):
 __tablename__="egg_events";__table_args__=(Index("ix_egg_coop_detected","coop_id","detected_at"),Index("ix_egg_batch","batch_id"));id:Mapped[int]=mapped_column(primary_key=True);client_event_id:Mapped[str]=mapped_column(String,unique=True);device_id:Mapped[int]=mapped_column(ForeignKey("devices.id"));coop_id:Mapped[int]=mapped_column(ForeignKey("coops.id"));detected_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,index=True);weight_g:Mapped[float|None]=mapped_column(Float,nullable=True);size_grade:Mapped[str|None]=mapped_column(String,nullable=True);quality_score:Mapped[float|None]=mapped_column(Float,nullable=True);quality_label:Mapped[str|None]=mapped_column(String,nullable=True);est_length_mm:Mapped[float|None]=mapped_column(Float,nullable=True);est_width_mm:Mapped[float|None]=mapped_column(Float,nullable=True);image_id:Mapped[int|None]=mapped_column(Integer,nullable=True);batch_id:Mapped[int|None]=mapped_column(ForeignKey("collection_batches.id"),nullable=True);is_valid:Mapped[bool]=mapped_column(Boolean,default=True)
class Image(Base):
 __tablename__="images";id:Mapped[int]=mapped_column(primary_key=True);device_id:Mapped[int]=mapped_column(ForeignKey("devices.id"));egg_event_id:Mapped[int|None]=mapped_column(ForeignKey("egg_events.id"),nullable=True);captured_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now);file_path:Mapped[str]=mapped_column(String);width:Mapped[int]=mapped_column(Integer);height:Mapped[int]=mapped_column(Integer);size_bytes:Mapped[int]=mapped_column(Integer)
class Env(Base):
 __tablename__="env_readings";id:Mapped[int]=mapped_column(primary_key=True);client_reading_id:Mapped[str]=mapped_column(String,unique=True);device_id:Mapped[int]=mapped_column(ForeignKey("devices.id"));coop_id:Mapped[int]=mapped_column(ForeignKey("coops.id"));recorded_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,index=True);temperature_c:Mapped[float]=mapped_column(Float);humidity_pct:Mapped[float]=mapped_column(Float);light_raw:Mapped[int]=mapped_column(Integer,default=0);light_lux_est:Mapped[float]=mapped_column(Float,default=0)
class Tray(Base):
 __tablename__="tray_levels";id:Mapped[int]=mapped_column(primary_key=True);client_reading_id:Mapped[str]=mapped_column(String,unique=True);device_id:Mapped[int]=mapped_column(ForeignKey("devices.id"));recorded_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now,index=True);distance_cm:Mapped[float]=mapped_column(Float);fill_pct:Mapped[float]=mapped_column(Float)
class CameraRequest(Base):
 __tablename__="camera_requests";id:Mapped[int]=mapped_column(primary_key=True);event_id:Mapped[int]=mapped_column(ForeignKey("egg_events.id"));device_id:Mapped[int|None]=mapped_column(ForeignKey("devices.id"),nullable=True);requested_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now);fulfilled_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True)
class Alert(Base):
 __tablename__="alerts";id:Mapped[int]=mapped_column(primary_key=True);coop_id:Mapped[int|None]=mapped_column(ForeignKey("coops.id"),nullable=True);type:Mapped[str]=mapped_column(String);title:Mapped[str]=mapped_column(String,default="");severity:Mapped[str]=mapped_column(String);message:Mapped[str]=mapped_column(String);suggested_action:Mapped[str]=mapped_column(String);metric_badge:Mapped[str|None]=mapped_column(String,nullable=True);created_at:Mapped[datetime]=mapped_column(DateTime(timezone=True),default=now);acknowledged_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True);dedupe_key:Mapped[str]=mapped_column(String,unique=True);meta:Mapped[dict]=mapped_column(JSON,default=dict)
class Summary(Base):
 __tablename__="daily_summaries";__table_args__=(UniqueConstraint("date","coop_id"),);id:Mapped[int]=mapped_column(primary_key=True);date:Mapped[date]=mapped_column();coop_id:Mapped[int]=mapped_column(ForeignKey("coops.id"));egg_count:Mapped[int]=mapped_column(Integer,default=0);valid_egg_count:Mapped[int]=mapped_column(Integer,default=0);total_weight_g:Mapped[float]=mapped_column(Float,default=0);avg_weight_g:Mapped[float|None]=mapped_column(Float,nullable=True);grade_counts:Mapped[dict]=mapped_column(JSON,default=dict);good_count:Mapped[int]=mapped_column(Integer,default=0);dirty_count:Mapped[int]=mapped_column(Integer,default=0);cracked_count:Mapped[int]=mapped_column(Integer,default=0);misshapen_count:Mapped[int]=mapped_column(Integer,default=0);avg_quality_score:Mapped[float|None]=mapped_column(Float,nullable=True);avg_temp_c:Mapped[float|None]=mapped_column(Float,nullable=True);avg_humidity_pct:Mapped[float|None]=mapped_column(Float,nullable=True);light_hours:Mapped[float]=mapped_column(Float,default=0);tray_fill_avg:Mapped[float|None]=mapped_column(Float,nullable=True);hen_day_pct:Mapped[float|None]=mapped_column(Float,nullable=True);first_egg_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True);last_egg_at:Mapped[datetime|None]=mapped_column(DateTime(timezone=True),nullable=True)
class Setting(Base):
 __tablename__="settings";id:Mapped[int]=mapped_column(primary_key=True);farm_id:Mapped[int]=mapped_column(ForeignKey("farms.id"));key:Mapped[str]=mapped_column(String);value:Mapped[Any]=mapped_column(JSON);__table_args__=(UniqueConstraint("farm_id","key"),)
app=FastAPI(title="Egg Monitor API",version=os.getenv("APP_VERSION","1.0.0"))
cors_origins=[x.strip() for x in os.getenv("CORS_ORIGINS","*").split(",")]
if os.getenv("DEV_MODE","true").lower()=="true":cors_origins=["*"]
app.add_middleware(CORSMiddleware,allow_origins=cors_origins,allow_credentials=True,allow_methods=["*"],allow_headers=["Authorization","Content-Type","X-API-Key"])
subscribers=[]
def emit(event_name,data):
 payload=json.dumps(data,default=str)
 for q in list(subscribers):
  try:q.put_nowait((event_name,payload))
  except queue.Full:pass
def dbdep():
 db=SessionLocal()
 try:yield db
 finally:db.close()
def error(code,msg,status=400):raise HTTPException(status_code=status,detail={"ok":False,"error":{"code":code,"message":msg,"details":[]}})
@app.exception_handler(HTTPException)
async def http_error(req,exc):
 from fastapi.responses import JSONResponse
 body=exc.detail if isinstance(exc.detail,dict) and "ok" in exc.detail else {"ok":False,"error":{"code":"HTTP_ERROR","message":str(exc.detail),"details":[]}}
 return JSONResponse(status_code=exc.status_code,content=body)
@app.exception_handler(RequestValidationError)
async def validation_error(req,exc):
 from fastapi.responses import JSONResponse
 details=[{"field":".".join(str(x) for x in e.get("loc",())[1:]),"message":e.get("msg","Invalid value")} for e in exc.errors()]
 return JSONResponse(status_code=422,content={"ok":False,"error":{"code":"VALIDATION_ERROR","message":"Request fields are invalid","details":details}})
def device_auth(key,db):
 if not key:error("UNAUTHORIZED","X-API-Key required",401)
 d=db.scalar(select(Device).where(Device.api_key_hash==digest(key)))
 if not d:error("UNAUTHORIZED","Invalid device API key",401)
 d.last_seen_at=now();d.status="online";db.commit();return d
def valid_time(s):
 if not s:return now()
 try:d=datetime.fromisoformat(s.replace("Z","+00:00"));d=d.replace(tzinfo=d.tzinfo or UTC)
 except Exception:error("VALIDATION_ERROR","Timestamp must be ISO 8601",422)
 return now() if abs((now()-d).total_seconds())>86400 else d
def get_setting(db,key,default):
 s=db.scalar(select(Setting).where(Setting.key==key));return s.value if s else default
def grade(w,db):
 t=get_setting(db,"grade_thresholds",{"small":53,"medium":63,"large":73})
 if w is None or not 20<=w<=100:return "invalid"
 return "small" if w<t["small"] else "medium" if w<t["medium"] else "large" if w<t["large"] else "xl"
def summary_update(db,cid,at):
 day=aware(at).astimezone(farm_tz(db)).date();start,end=local_bounds(db,day)
 es=list(db.scalars(select(Egg).where(Egg.coop_id==cid,Egg.detected_at>=start,Egg.detected_at<end)));s=db.scalar(select(Summary).where(Summary.coop_id==cid,Summary.date==day))
 if not s:s=Summary(coop_id=cid,date=day);db.add(s)
 ws=[e.weight_g for e in es if e.weight_g is not None];s.egg_count=len(es);s.valid_egg_count=sum(e.is_valid for e in es);s.total_weight_g=sum(ws);s.avg_weight_g=sum(ws)/len(ws) if ws else None;s.grade_counts={g:sum(e.size_grade==g for e in es) for g in ["small","medium","large","xl","invalid"]}
 s.good_count=sum(e.quality_label=="good" for e in es);s.dirty_count=sum(e.quality_label=="dirty" for e in es);s.cracked_count=sum(e.quality_label=="cracked" for e in es);s.misshapen_count=sum(e.quality_label=="misshapen" for e in es);s.first_egg_at=min((e.detected_at for e in es),key=lambda x:x.replace(tzinfo=UTC) if x.tzinfo is None else x,default=None);s.last_egg_at=max((e.detected_at for e in es),key=lambda x:x.replace(tzinfo=UTC) if x.tzinfo is None else x,default=None)
 coop=db.get(Coop,cid);s.hen_day_pct=len(es)*100/coop.hen_count if coop and coop.hen_count else None;db.commit();return s
def rebuild_grade_summaries(db):
 p=prefs(db);limits=p["sizeLimits"];groups={};tz=farm_tz(db)
 for cid,at,w in db.execute(select(Egg.coop_id,Egg.detected_at,Egg.weight_g)):
  day=aware(at).astimezone(tz).date();key=(cid,day);counts=groups.setdefault(key,{g:0 for g in ("small","medium","large","xl","invalid")});weight=w or 0
  grade_name="invalid" if not 20<=weight<=100 else "small" if weight<limits["smallMaxG"] else "medium" if weight<limits["mediumMaxG"] else "large" if weight<limits["largeMaxG"] else "xl";counts[grade_name]+=1
 for s in db.scalars(select(Summary)):
  if (s.coop_id,s.date) in groups:s.grade_counts=groups[(s.coop_id,s.date)]
 db.commit()
def create_alert(db,coop_id,typ,severity,message,action,badge=None):
 key=f"live:{typ}:{now().date().isoformat()}";a=db.scalar(select(Alert).where(Alert.dedupe_key==key))
 if a:return a
 a=Alert(coop_id=coop_id,type=typ,title=typ.replace("_"," ").title(),severity=severity,message=message,suggested_action=action,metric_badge=badge,dedupe_key=key,meta={"metricBadge":badge} if badge else {});db.add(a);db.commit();emit("alert",{"alert":alert_record(a,prefs(db)["language"])})
 return a
@app.get("/health")
def health(db:Session=Depends(dbdep)):db.execute(text("select 1"));return ok({"status":"ok","db":"ok","version":app.version,"serverTimeUtc":iso(),"farmName":prefs(db)["farmName"]})
@app.get("/api/v1/health")
def api_health(db:Session=Depends(dbdep)):
 db.execute(text("select 1"));return ok({"status":"ok","version":app.version,"serverTimeUtc":iso(),"farmName":prefs(db)["farmName"]})
@app.get("/version")
def version():return ok({"version":app.version})
@app.get("/")
def root():
 index=ROOT/"frontend"/"dist"/"index.html"
 return FileResponse(index,headers={"Cache-Control":"no-cache"}) if index.exists() else HTMLResponse("<h1>Egg Monitor is running</h1><p><a href='/docs'>API documentation</a> · <a href='/health'>Health</a></p>")
class Login(BaseModel):username:str;password:str
@app.post("/api/v1/auth/login")
def login(p:Login,db:Session=Depends(dbdep)):
 u=db.scalar(select(User).where(User.username==p.username))
 if not u or not pwd.verify(p.password,u.password_hash):error("UNAUTHORIZED","Incorrect username or password",401)
 token=jwt.encode({"sub":u.username,"exp":now()+timedelta(days=30)},SECRET,algorithm="HS256");return ok({"token":token,"tokenType":"bearer","expiresIn":30*24*3600,"access_token":token,"token_type":"bearer","user":{"username":u.username,"displayName":u.display_name,"role":"farmer","language":u.language}})
def farmer(authorization:str|None=Header(None),db:Session=Depends(dbdep)):
 if not authorization or not authorization.startswith("Bearer "):error("UNAUTHORIZED","Bearer token required",401)
 try:sub=jwt.decode(authorization[7:],SECRET,algorithms=["HS256"]).get("sub")
 except JWTError:error("UNAUTHORIZED","Invalid or expired token",401)
 u=db.scalar(select(User).where(User.username==sub))
 if not u:error("UNAUTHORIZED","Unknown user",401)
 return u
@app.get("/api/v1/auth/me")
def me(u:User=Depends(farmer)):return ok({"username":u.username,"displayName":u.display_name,"role":"farmer"})
@app.post("/api/v1/device/egg-event")
def egg_event(p:dict,request:Request,key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);cid=p.get("client_event_id");w=p.get("weight_g")
 if not cid or isinstance(w,bool) or not isinstance(w,(int,float)):error("VALIDATION_ERROR","client_event_id and numeric weight_g are required",422)
 old=db.scalar(select(Egg).where(Egg.client_event_id==cid))
 if old:return ok({"event_id":old.id,"size_grade":old.size_grade,"is_valid":old.is_valid,"batch_id":old.batch_id,"capture_requested":True})
 ts=valid_time(p.get("detected_at"));b=db.scalar(select(Batch).where(Batch.coop_id==d.coop_id,Batch.ended_at.is_(None)).order_by(Batch.id.desc()))
 if not b:b=Batch(coop_id=d.coop_id,marked_by="auto");db.add(b);db.flush()
 e=Egg(client_event_id=cid,device_id=d.id,coop_id=d.coop_id,detected_at=ts,weight_g=float(w),size_grade=grade(float(w),db),batch_id=b.id,is_valid=20<=float(w)<=100);db.add(e);db.flush();b.egg_count+=1;b.total_weight_g+=float(w);b.avg_weight_g=b.total_weight_g/b.egg_count;db.add(CameraRequest(event_id=e.id));db.commit();summary_update(db,d.coop_id,ts);traycount,fill=tray_state(db,d.coop_id);emit("egg",{"egg":egg_json(e,db,request),"trayCount":traycount,"trayFillPct":fill})
 return ok({"event_id":e.id,"size_grade":e.size_grade,"is_valid":e.is_valid,"batch_id":b.id,"capture_requested":True})
@app.post("/api/v1/device/env")
def env_post(p:dict,key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);cid=p.get("client_reading_id");t=p.get("temperature_c");h=p.get("humidity_pct");l=p.get("light_raw",0)
 if not cid or any(isinstance(v,bool) or not isinstance(v,(int,float)) for v in (t,h,l)):error("VALIDATION_ERROR","Reading id, temperature, humidity and light values are required",422)
 if not -10<=t<=60 or not 0<=h<=100:error("VALIDATION_ERROR","Temperature must be -10..60 C and humidity 0..100%",422)
 old=db.scalar(select(Env).where(Env.client_reading_id==cid))
 if old:return ok({"reading_id":old.id,"duplicate":True})
 r=Env(client_reading_id=cid,device_id=d.id,coop_id=d.coop_id,recorded_at=valid_time(p.get("recorded_at")),temperature_c=t,humidity_pct=h,light_raw=int(l),light_lux_est=float(l)*prefs(db)["luxCurve"]);db.add(r);db.commit();pconf=prefs(db)["comfortLimits"]
 if t<pconf["tempMinC"] or t>pconf["tempMaxC"]:create_alert(db,d.coop_id,"temperature","warning",f"Coop temperature is {t:.1f} C, outside the preferred range.","Check ventilation, shade and heating.",f"{t:.1f} C")
 if h<pconf["humidityMinPct"] or h>pconf["humidityMaxPct"]:create_alert(db,d.coop_id,"humidity","warning",f"Coop humidity is {h:.0f}%, outside the preferred range.","Check ventilation and bedding.",f"{h:.0f}%")
 emit("env",{"environment":env_json(r,db)});return ok({"reading_id":r.id})
@app.post("/api/v1/device/tray")
def tray_post(p:dict,key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);cid=p.get("client_reading_id");dist=p.get("distance_cm")
 if not cid or isinstance(dist,bool) or not isinstance(dist,(int,float)) or not 2<=dist<=400:error("VALIDATION_ERROR","client_reading_id and distance_cm (2..400) required",422)
 old=db.scalar(select(Tray).where(Tray.client_reading_id==cid))
 if old:return ok({"reading_id":old.id,"fill_pct":old.fill_pct,"duplicate":True})
 empty=get_setting(db,"tray_empty_distance_cm",40);full=get_setting(db,"tray_full_distance_cm",5);fill=max(0,min(100,(empty-dist)/(empty-full)*100));r=Tray(client_reading_id=cid,device_id=d.id,recorded_at=now(),distance_cm=dist,fill_pct=fill);db.add(r);db.commit();p=prefs(db);b=db.scalar(select(Batch).where(Batch.coop_id==d.coop_id,Batch.ended_at.is_(None)).order_by(Batch.id.desc()));count=min(b.egg_count if b else 0,int(p["trayCapacity"]));fill=max(fill,count*100/max(int(p["trayCapacity"]),1))
 if fill>=85:create_alert(db,d.coop_id,"tray_nearly_full","critical","The egg tray is nearly full.","Empty the tray soon.",f"{fill:.0f}%")
 emit("tray",{"trayCount":count,"trayFillPct":round(fill,1)});return ok({"reading_id":r.id,"fill_pct":round(fill,1)})
@app.post("/api/v1/device/heartbeat")
def heartbeat(p:dict,key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);d.firmware_version=p.get("firmware_version",d.firmware_version);d.wifi_rssi=p.get("wifi_rssi");db.commit();emit("device_status",{"device":device_json(d,"scale_sensor")});return ok({"status":"online"})
@app.post("/api/v1/device/collection")
def collection(p:dict,key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);b=db.scalar(select(Batch).where(Batch.coop_id==d.coop_id,Batch.ended_at.is_(None)).order_by(Batch.id.desc()))
 if b:b.ended_at=now();b.marked_by="button";db.commit();emit("tray",{"trayCount":0,"trayFillPct":0})
 return ok({"batch_id":b.id if b else None,"egg_count":b.egg_count if b else 0,"total_weight_g":b.total_weight_g if b else 0})
@app.get("/api/v1/device/config")
def device_config(key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);requested=get_setting(db,f"tare_requested_{d.id}",False)
 if requested:
  f=farm_row(db);row=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key==f"tare_requested_{d.id}"))
  if row:row.value=False;db.commit()
 limits=prefs(db)["sizeLimits"]
 return ok({"env_interval_s":30,"tray_interval_s":30,"heartbeat_interval_s":60,"camera_poll_ms":1000,"grade_thresholds":{"small":limits["smallMaxG"],"medium":limits["mediumMaxG"],"large":limits["largeMaxG"]},"tare_requested":requested})
@app.get("/api/v1/device/camera-trigger")
def camera_trigger(key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db);r=db.scalar(select(CameraRequest).where(CameraRequest.fulfilled_at.is_(None)).order_by(CameraRequest.id))
 if not r:return ok({"capture":False})
 r.device_id=d.id;db.commit();return ok({"capture":True,"event_id":r.event_id})
def analyze(raw):
 try:
  import cv2,numpy as np
  im=cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_COLOR)
  if im is None:raise ValueError()
  gray=cv2.cvtColor(im,cv2.COLOR_BGR2GRAY);_,m=cv2.threshold(gray,0,255,cv2.THRESH_BINARY_INV+cv2.THRESH_OTSU);cs,_=cv2.findContours(m,cv2.RETR_EXTERNAL,cv2.CHAIN_APPROX_SIMPLE);c=max(cs,key=cv2.contourArea) if cs else None
  if c is None or cv2.contourArea(c)<100:raise ValueError()
  _,(a,b),_=cv2.minAreaRect(c);a,b=sorted((a,b),reverse=True);ratio=a/b if b else 0;label="misshapen" if ratio>1.9 or ratio<1.2 else "good";ppm=float(os.getenv("PIXELS_PER_MM","3"))
  return {"quality_score":round(max(0,min(100,90-abs(ratio-1.5)*30)),1),"label":label,"est_length_mm":round(a/ppm,1),"est_width_mm":round(b/ppm,1),"shape_ratio":round(ratio,2),"notes":"Contour based estimate; review image for final grading."}
 except Exception:return {"quality_score":0,"label":"unknown","est_length_mm":None,"est_width_mm":None,"shape_ratio":None,"notes":"No usable egg contour was found."}
@app.post("/api/v1/device/image")
async def image_post(request:Request,file:UploadFile=File(...),event_id:int|None=Form(None),key:str|None=Header(None,alias="X-API-Key"),db:Session=Depends(dbdep)):
 d=device_auth(key,db)
 if file.content_type not in ("image/jpeg","image/jpg"):error("VALIDATION_ERROR","Only JPEG images are accepted",422)
 raw=await file.read(1000001)
 if len(raw)>1000000:error("VALIDATION_ERROR","Image exceeds 1 MB",422)
 from PIL import Image as PIL
 import io
 try:im=PIL.open(io.BytesIO(raw));im.verify();im=PIL.open(io.BytesIO(raw));w,h=im.size
 except Exception:error("VALIDATION_ERROR","Invalid JPEG image",422)
 e=db.get(Egg,event_id) if event_id else db.scalar(select(Egg).where(Egg.image_id.is_(None),Egg.detected_at>=now()-timedelta(seconds=10)).order_by(Egg.detected_at.desc()))
 folder=DATA/"images"/now().strftime("%Y/%m/%d");folder.mkdir(parents=True,exist_ok=True);path=folder/f"{uuid.uuid4().hex}.jpg";path.write_bytes(raw);imrow=Image(device_id=d.id,egg_event_id=e.id if e else None,captured_at=now(),file_path=str(path),width=w,height=h,size_bytes=len(raw));db.add(imrow);db.flush();analysis=analyze(raw)
 if e:
  e.image_id=imrow.id;e.quality_score=analysis["quality_score"];e.quality_label=analysis["label"];e.est_length_mm=analysis["est_length_mm"];e.est_width_mm=analysis["est_width_mm"];r=db.scalar(select(CameraRequest).where(CameraRequest.event_id==e.id,CameraRequest.fulfilled_at.is_(None)))
  if r:r.fulfilled_at=now()
 db.commit()
 if e:summary_update(db,e.coop_id,aware(e.detected_at));count,fill=tray_state(db,e.coop_id);emit("egg",{"egg":egg_json(e,db,request),"trayCount":count,"trayFillPct":fill})
 else:emit("egg",{"egg":None,"trayCount":0,"trayFillPct":0})
 return ok({"image_id":imrow.id,"event_id":e.id if e else None,"analysis":analysis})
@app.get("/api/v1/analytics/timeseries")
def timeseries(metric:str="eggs",range_:str=__import__('fastapi').Query("week",alias="range"),compare:bool=False,from_:str|None=__import__('fastapi').Query(None,alias="from"),to:str|None=None,db:Session=Depends(dbdep)):
 aliases={"eggs_count":"eggs","good_quality_pct":"good_pct","avg_temp":"temperature","avg_humidity":"humidity","dirty_pct":"dirty_pct","tray_fill_avg":"tray_fill_avg","total_weight":"total_weight","avg_weight":"avg_weight"};m=aliases.get(metric,metric);allowed={"eggs","total_weight","avg_weight","good_pct","cracked_pct","dirty_pct","hen_day_pct","temperature","humidity","light_hours","avg_quality_score","tray_fill_avg"}
 if m not in allowed:error("VALIDATION_ERROR","Unknown metric",422)
 tz=farm_tz(db);today=now().astimezone(tz).date()
 if range_=="day":bucket="hour";count=24;start=today
 elif range_=="week":bucket="day";count=7;start=today-timedelta(days=6)
 elif range_=="month":bucket="day";count=30;start=today-timedelta(days=29)
 elif range_=="year":bucket="month";count=12;start=(today.replace(day=1)-timedelta(days=335)).replace(day=1)
 elif range_=="custom" and from_ and to:
  try:bucket="day";start=date.fromisoformat(from_);count=(date.fromisoformat(to)-start).days+1
  except ValueError:error("VALIDATION_ERROR","Custom range dates must use YYYY-MM-DD",422)
  if count<1:error("VALIDATION_ERROR","Custom range 'to' must be on or after 'from'",422)
 else:error("VALIDATION_ERROR","Invalid range or custom dates",422)
 p=prefs(db);weight_factor=.0352739619 if p["weightUnit"]=="oz" else 1;temp_factor=lambda x:x*9/5+32 if p["tempUnit"]=="F" else x
 def build(offset=0):
  pts=[]
  for i in range(count):
   if bucket=="hour":base=datetime.combine(start,datetime.min.time(),tz)+timedelta(days=offset,hours=i);end=base+timedelta(hours=1);a=base.astimezone(UTC);z=end.astimezone(UTC);label=base.strftime("%H:%M");key=base
   elif bucket=="month":month0=start.year*12+start.month-1+i+offset*count;y,mm=divmod(month0,12);key=date(y,mm+1,1);nxt=(key.replace(day=28)+timedelta(days=4)).replace(day=1);end=nxt;a=datetime.combine(key,datetime.min.time(),tz).astimezone(UTC);z=datetime.combine(end,datetime.min.time(),tz).astimezone(UTC);label=key.strftime("%b")
   else:key=start+timedelta(days=i+offset*count);a,z=local_bounds(db,key);label=key.strftime("%b %d")
   es=list(db.scalars(select(Egg).where(Egg.detected_at>=a,Egg.detected_at<z)));envs=list(db.scalars(select(Env).where(Env.recorded_at>=a,Env.recorded_at<z).order_by(Env.recorded_at)))
   weights=[e.weight_g for e in es if e.weight_g is not None];quality=[e for e in es if e.quality_label in ("good","dirty","cracked","misshapen")]
   if m=="eggs":v=len(es)
   elif m=="total_weight":v=sum(weights)*weight_factor
   elif m=="avg_weight":v=(sum(weights)/len(weights) if weights else 0)*weight_factor
   elif m in ("good_pct","cracked_pct","dirty_pct"):v=(100*sum(e.quality_label=={"good_pct":"good","cracked_pct":"cracked","dirty_pct":"dirty"}[m] for e in quality)/len(quality)) if quality else 0
   elif m=="hen_day_pct":v=len([e for e in es if e.is_valid])*100/(p["henCount"] or 1)
   elif m=="temperature":v=temp_factor(sum(e.temperature_c for e in envs)/len(envs)) if envs else 0
   elif m=="humidity":v=sum(e.humidity_pct for e in envs)/len(envs) if envs else 0
   elif m=="avg_quality_score":
    scores=[e.quality_score for e in es if e.quality_score is not None];v=sum(scores)/len(scores) if scores else 0
   elif m=="tray_fill_avg":
    ts=list(db.scalars(select(Tray).where(Tray.recorded_at>=a,Tray.recorded_at<z)));v=sum(x.fill_pct for x in ts)/len(ts) if ts else 0
   else:v=light_hours_for_rows(envs,p) if envs else 0
   start_stamp=iso(key) if isinstance(key,datetime) else iso(datetime.combine(key,datetime.min.time(),tz))
   pts.append({"label":label,"start":start_stamp,"value":round(v,2)})
  return pts
 points=build();previous=build(-1) if compare else [];vals=[pt["value"] for pt in points];pv=[pt["value"] for pt in previous];total=sum(vals);prev_total=sum(pv);best=max(points,key=lambda x:x["value"],default=None);worst=min(points,key=lambda x:x["value"],default=None)
 change=(total-prev_total)*100/prev_total if previous and prev_total else 0
 unit={"eggs":"eggs","total_weight":p["weightUnit"],"avg_weight":p["weightUnit"],"temperature":p["tempUnit"],"humidity":"%","good_pct":"%","cracked_pct":"%","dirty_pct":"%","hen_day_pct":"%","light_hours":"h","avg_quality_score":"score","tray_fill_avg":"%"}[m]
 return ok({"metric":metric,"range":range_,"bucket":bucket,"unit":unit,"points":points,"previousPoints":previous,"summary":{"total":round(total,2),"average":round(total/len(vals),2) if vals else 0,"bestBucket":best,"worstBucket":worst,"changePctVsPrevious":round(change,2)}})
@app.get("/api/v1/dashboard/today")
def dashboard(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 p=prefs(db);day=local_day(db);start,end=local_bounds(db,day);y0,y1=local_bounds(db,day-timedelta(days=1));es=list(db.scalars(select(Egg).where(Egg.detected_at>=start,Egg.detected_at<end)));ys=list(db.scalars(select(Egg).where(Egg.detected_at>=y0,Egg.detected_at<y1)));valid=[e for e in es if e.is_valid];ws=[e.weight_g for e in es if e.weight_g is not None];tray=db.scalar(select(Tray).order_by(Tray.recorded_at.desc()));env=db.scalar(select(Env).order_by(Env.recorded_at.desc()));coop=db.scalar(select(Coop).order_by(Coop.id));batch=db.scalar(select(Batch).where(Batch.ended_at.is_(None)).order_by(Batch.id.desc()));capacity=int(p["trayCapacity"]);tray_count=min(batch.egg_count if batch else 0,capacity);recent_tray=tray and (now()-aware(tray.recorded_at)).total_seconds()<600;tray_fill=max(tray.fill_pct if recent_tray else 0,tray_count*100/capacity if capacity else 0)
 good=[e for e in es if e.quality_label=="good"];rated=[e for e in es if e.quality_label in ("good","dirty","cracked","misshapen")];comfort=comfort_status(env,p) if env else "unknown";last=max((e.detected_at for e in es),default=None);light_hours=light_hours_today(db,p)
 return ok({"dateIso":day.isoformat(),"eggsToday":len(es),"eggsYesterday":len(ys),"changePctVsYesterday":(len(es)-len(ys))*100/len(ys) if ys else 0,"avgWeightG":round(sum(ws)/len(ws),2) if ws else 0,"goodQualityPct":round(len(good)*100/len(rated),1) if rated else 0,"dirtyCount":sum(e.quality_label=="dirty" for e in es),"crackedCount":sum(e.quality_label=="cracked" for e in es),"misshapenCount":sum(e.quality_label=="misshapen" for e in es),"lastCollectionAt":iso(last) if last else None,"trayCount":tray_count,"trayCapacity":capacity,"trayFillPct":round(tray_fill,1),"henCount":p["henCount"],"henDayPct":len(valid)*100/p["henCount"] if p["henCount"] else 0,"environment":{"timestamp":iso(env.recorded_at) if env else None,"temperatureC":round(env.temperature_c*9/5+32,1) if env and p["tempUnit"]=="F" else env.temperature_c if env else 0,"humidityPct":env.humidity_pct if env else 0,"lightLux":env.light_lux_est if env else 0,"lightHoursToday":light_hours,"lightTargetHours":p["comfortLimits"]["lightTargetHours"],"comfort":comfort},"gradeCounts":{g:sum(e.size_grade==g for e in es) for g in ("small","medium","large","xl")}})
def aware(d):return d.replace(tzinfo=UTC) if d.tzinfo is None else d
def comfort_status(env,p):
 c=p["comfortLimits"];t=env.temperature_c;h=env.humidity_pct
 if t>c["tempMaxC"]:return "too_hot"
 if t<c["tempMinC"]:return "too_cold"
 if t-c["tempMinC"]<=2 or c["tempMaxC"]-t<=2 or h<c["humidityMinPct"] or h>c["humidityMaxPct"]:return "okay"
 return "happy"
def light_hours_today(db,p):
 day=local_day(db);start,end=local_bounds(db,day);rows=list(db.scalars(select(Env).where(Env.recorded_at>=start,Env.recorded_at<end).order_by(Env.recorded_at)));total=0
 return light_hours_for_rows(rows,p)
def light_hours_for_rows(rows,p):
 total=0
 for i,r in enumerate(rows[:-1]):
  gap=(aware(rows[i+1].recorded_at)-aware(r.recorded_at)).total_seconds()/3600
  if 0<gap<=1/6 and r.light_lux_est>=p["lightOnLux"]:total+=gap
 return round(total,2)
def tray_state(db,coop_id):
 p=prefs(db);capacity=max(int(p["trayCapacity"]),1);batch=db.scalar(select(Batch).where(Batch.coop_id==coop_id,Batch.ended_at.is_(None)).order_by(Batch.id.desc()));count=min(batch.egg_count if batch else 0,capacity)
 tray=db.scalar(select(Tray).join(Device,Tray.device_id==Device.id).where(Device.coop_id==coop_id).order_by(Tray.recorded_at.desc()));recent=tray and (now()-aware(tray.recorded_at)).total_seconds()<600;fill=max(tray.fill_pct if recent else 0,count*100/capacity)
 return count,round(fill,1)
def signed_image_url(request,egg_id):
 exp=int((now()+timedelta(hours=1)).timestamp());sig=hmac.new(SECRET.encode(),f"{egg_id}:{exp}".encode(),hashlib.sha256).hexdigest();return str(request.base_url).rstrip("/")+f"/api/v1/eggs/{egg_id}/image?exp={exp}&sig={sig}"
def egg_json(e,db,request=None):
 p=prefs(db);weight=(e.weight_g or 0)*(0.0352739619 if p["weightUnit"]=="oz" else 1);size=e.size_grade if e.size_grade in ("small","medium","large","xl") else "small" if (e.weight_g or 0)<p["sizeLimits"]["smallMaxG"] else "medium" if (e.weight_g or 0)<p["sizeLimits"]["mediumMaxG"] else "large" if (e.weight_g or 0)<p["sizeLimits"]["largeMaxG"] else "xl"
 b=db.get(Batch,e.batch_id) if e.batch_id else None;image=signed_image_url(request,e.id) if request and e.image_id else None
 return {"id":str(e.id),"timestamp":iso(e.detected_at),"weightG":round(weight,2),"size":size,"quality":e.quality_label if e.quality_label in ("good","dirty","cracked","misshapen") else "pending","qualityScore":e.quality_score or 0,"lengthMm":e.est_length_mm,"widthMm":e.est_width_mm,"collectionBatchId":str(e.batch_id) if e.batch_id else None,"collectionBatchLabel":render_label(db,b.started_at) if b else "","imageUrl":image,"isValid":e.is_valid}
@app.get("/api/v1/eggs")
def eggs(request:Request,from_:str|None=__import__('fastapi').Query(None,alias="from"),to:str|None=None,grade_filter:str|None=__import__('fastapi').Query(None,alias="grade"),quality:str|None=None,sort:str="timestamp",order:str="desc",limit:int=50,offset:int=0,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 q=select(Egg);p=prefs(db);tz=farm_tz(db)
 if from_:
  dt=parse_bound(from_,tz,False);q=q.where(Egg.detected_at>=dt)
 if to:q=q.where(Egg.detected_at<parse_bound(to,tz,True))
 if grade_filter:q=q.where(Egg.size_grade==grade_filter)
 if quality:q=q.where(Egg.quality_label==quality)
 col={"timestamp":Egg.detected_at,"weightG":Egg.weight_g,"qualityScore":Egg.quality_score}.get(sort,Egg.detected_at);q=q.order_by(col.desc() if order.lower()=="desc" else col.asc());total=db.scalar(select(func.count()).select_from(q.subquery())) or 0;lim=min(max(limit,1),200);rows=list(db.scalars(q.limit(lim).offset(max(offset,0))))
 return {"ok":True,"data":[egg_json(e,db,request) for e in rows],"page":{"limit":lim,"offset":offset,"total":total}}
def parse_bound(s,tz,end=False):
 try:
  if len(s)<=10:
   d=date.fromisoformat(s)+(timedelta(days=1) if end else timedelta());return datetime.combine(d,datetime.min.time(),tz).astimezone(UTC)
  d=datetime.fromisoformat(s.replace("Z","+00:00"));return d.replace(tzinfo=tz).astimezone(UTC) if d.tzinfo is None else d.astimezone(UTC)
 except Exception:error("VALIDATION_ERROR","Date must be ISO date or timestamp",422)
@app.get("/api/v1/collections")
def collections(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 out=[]
 for b in db.scalars(select(Batch).order_by(Batch.started_at.desc())):
  es=list(db.scalars(select(Egg).where(Egg.batch_id==b.id)));rated=[e for e in es if e.quality_label in ("good","dirty","cracked","misshapen")];good=sum(e.quality_label=="good" for e in rated)
  out.append({"id":str(b.id),"label":render_label(db,aware(b.started_at)),"startedAt":iso(b.started_at),"closedAt":iso(b.ended_at) if b.ended_at else None,"status":"closed" if b.ended_at else "open","eggCount":b.egg_count,"totalWeightG":b.total_weight_g,"avgWeightG":b.avg_weight_g or 0,"goodPct":good*100/len(rated) if rated else 0})
 return ok(out)
@app.get("/api/v1/environment/latest")
def environment(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 e=db.scalar(select(Env).order_by(Env.recorded_at.desc()));p=prefs(db)
 return ok(env_json(e,db,p) if e else None)
def env_json(e,db,p=None):
 p=p or prefs(db);temp=e.temperature_c*(9/5)+32 if p["tempUnit"]=="F" else e.temperature_c
 return {"timestamp":iso(e.recorded_at),"temperatureC":round(temp,1),"humidityPct":e.humidity_pct,"lightLux":e.light_lux_est,"lightHoursToday":light_hours_today(db,p),"lightTargetHours":p["comfortLimits"]["lightTargetHours"],"comfort":comfort_status(e,p)}
@app.get("/api/v1/environment/history")
def environment_history(range:str="week",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 since=now()-timedelta(days={"day":1,"week":7,"month":30,"year":365}.get(range,7));rows=list(db.scalars(select(Env).where(Env.recorded_at>=since).order_by(Env.recorded_at)));step=max(1,(len(rows)+199)//200);p=prefs(db)
 return ok([{"timestamp":iso(e.recorded_at),"temperatureC":round(e.temperature_c*9/5+32,1) if p["tempUnit"]=="F" else e.temperature_c,"humidityPct":e.humidity_pct,"lightLux":e.light_lux_est} for e in rows[::step]])
@app.post("/api/v1/collections/start")
def collection_start(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 coop=db.scalar(select(Coop).order_by(Coop.id));b=db.scalar(select(Batch).where(Batch.coop_id==coop.id,Batch.ended_at.is_(None)).order_by(Batch.id.desc())) if coop else None
 if not b and coop:b=Batch(coop_id=coop.id,marked_by="dashboard");db.add(b);db.commit();db.refresh(b)
 return ok(collection_record(b,db) if b else None)
@app.post("/api/v1/collections/{batch_id}/close")
def collection_close(batch_id:int,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 b=db.get(Batch,batch_id)
 if not b:error("NOT_FOUND","Collection batch not found",404)
 if not b.ended_at:b.ended_at=now();b.marked_by="dashboard";db.commit();emit("tray",{"trayCount":0,"trayFillPct":0})
 return ok(collection_record(b,db))
def collection_record(b,db):
 es=list(db.scalars(select(Egg).where(Egg.batch_id==b.id)));ratings=[e for e in es if e.quality_label in ("good","dirty","cracked","misshapen")]
 return {"id":str(b.id),"label":render_label(db,aware(b.started_at)),"startedAt":iso(b.started_at),"closedAt":iso(b.ended_at) if b.ended_at else None,"status":"closed" if b.ended_at else "open","eggCount":b.egg_count,"totalWeightG":b.total_weight_g,"avgWeightG":b.avg_weight_g or 0,"goodPct":100*sum(e.quality_label=="good" for e in ratings)/len(ratings) if ratings else 0}
@app.get("/api/v1/settings")
def get_settings(db:Session=Depends(dbdep),u:User=Depends(farmer)):return ok(prefs(db))
@app.patch("/api/v1/settings")
def patch_settings(body:dict,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 f=farm_row(db);current=prefs(db);merged={**current,**body}
 for nest in ("sizeLimits","comfortLimits"):
  if nest in body:merged[nest]={**current[nest],**(body[nest] or {})}
 if merged["weightUnit"] not in ("g","oz") or merged["tempUnit"] not in ("C","F") or merged["language"] not in ("en","es"):error("VALIDATION_ERROR","Unsupported unit or language",422)
 f.name=merged["farmName"];fcoop=db.scalar(select(Coop).order_by(Coop.id));
 if fcoop:fcoop.hen_count=int(merged["henCount"])
 row=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="frontend"))
 if row:row.value=merged
 else:db.add(Setting(farm_id=f.id,key="frontend",value=merged))
 limits=merged["sizeLimits"];size_changed=body.get("sizeLimits") is not None and merged["sizeLimits"]!=current["sizeLimits"];grade_row=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="grade_thresholds"));grades={"small":limits["smallMaxG"],"medium":limits["mediumMaxG"],"large":limits["largeMaxG"]}
 if grade_row:grade_row.value=grades
 else:db.add(Setting(farm_id=f.id,key="grade_thresholds",value=grades))
 db.commit()
 if size_changed:
  w=Egg.weight_g;db.execute(update(Egg).values(size_grade=case((w<limits["smallMaxG"],"small"),(w<limits["mediumMaxG"],"medium"),(w<limits["largeMaxG"],"large"),else_="xl"),is_valid=case((and_(w>=20,w<=100),True),else_=False)));db.commit()
  rebuild_grade_summaries(db)
 return ok(prefs(db))
@app.get("/api/v1/coops")
def coops(db:Session=Depends(dbdep),u:User=Depends(farmer)):return ok([{"id":c.id,"name":c.name,"henCount":c.hen_count,"breed":c.breed or "Layer flock"} for c in db.scalars(select(Coop))])
@app.patch("/api/v1/coops/{coop_id}")
def coop_patch(coop_id:int,body:dict,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 c=db.get(Coop,coop_id)
 if not c:error("NOT_FOUND","Coop not found",404)
 if "name" in body:c.name=body["name"]
 if "henCount" in body:c.hen_count=int(body["henCount"]);p=prefs(db);p["henCount"]=c.hen_count;set_pref_row(db,p)
 if "breed" in body:c.breed=body["breed"]
 db.commit();return ok({"id":c.id,"name":c.name,"henCount":c.hen_count,"breed":c.breed or "Layer flock"})
def set_pref_row(db,p):
 f=farm_row(db);r=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="frontend"))
 if r:r.value=p
 else:db.add(Setting(farm_id=f.id,key="frontend",value=p))
@app.get("/api/v1/devices")
def devices(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 out=[];recent=now()-timedelta(minutes=5)
 for d in db.scalars(select(Device).order_by(Device.id)):
  online=bool(d.last_seen_at and aware(d.last_seen_at)>=recent);dbm=d.wifi_rssi;label="Strong" if dbm is not None and dbm>-55 else "Good" if dbm is not None and dbm>-67 else "Fair" if dbm is not None and dbm>-80 else "Weak"
  if d.last_seen_at and not online:create_alert(db,d.coop_id,"device_offline","critical",f"{d.name} has not checked in recently.","Check device power and Wi-Fi.","Offline")
  kind="camera_node" if d.type=="camera_node" else "scale_sensor";out.append(device_json(d,kind,online,label))
  if kind=="scale_sensor":
   env=db.scalar(select(Env).where(Env.device_id==d.id).order_by(Env.recorded_at.desc()));env_online=bool(env and aware(env.recorded_at)>=recent);out.append(device_json(d,"coop_sensor",env_online,label))
 return ok(out)
def device_json(d,kind=None,online=None,label=None):
 dbm=d.wifi_rssi;label=label or ("Strong" if dbm is not None and dbm>-55 else "Good" if dbm is not None and dbm>-67 else "Fair" if dbm is not None and dbm>-80 else "Weak")
 return {"id":str(d.id),"name":"Egg scale" if kind=="scale_sensor" else "Coop sensor" if kind=="coop_sensor" else d.name,"kind":kind or ("camera_node" if d.type=="camera_node" else "scale_sensor"),"online":bool(d.status=="online" if online is None else online),"lastSeenAt":iso(d.last_seen_at) if d.last_seen_at else None,"wifiStrengthLabel":label,"wifiDbm":dbm,"firmwareVersion":d.firmware_version,"canTare":kind=="scale_sensor"}
@app.post("/api/v1/devices/{device_id}/tare")
def tare_device(device_id:str,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 try:d=db.get(Device,int(device_id))
 except ValueError:d=None
 if not d:error("NOT_FOUND","Device not found",404)
 f=farm_row(db);key=f"tare_requested_{d.id}";r=db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key==key))
 if r:r.value=True
 else:db.add(Setting(farm_id=f.id,key=key,value=True))
 db.commit();return ok({"ok":True,"device":device_json(d,"scale_sensor")})
@app.post("/api/v1/alerts/{alert_id}/ack")
def ack_alert(alert_id:int,body:dict,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 a=db.get(Alert,alert_id)
 if not a:error("NOT_FOUND","Alert not found",404)
 a.acknowledged_at=now() if body.get("acknowledged",True) else None;db.commit();record=alert_record(a,prefs(db)["language"]);emit("alert",{"alert":record});return ok(record)
def alert_record(a,lang="en"):
 title=a.title or a.type.replace("_"," ").title();msg=a.message;action=a.suggested_action
 if lang=="es":
  tr={"production_drop":("Baja la producción","La puesta de hoy está por debajo del promedio reciente.","Revise el alimento, el agua y las condiciones del gallinero."),"cracked_rate":("Huevos agrietados","Se encontraron huevos agrietados en las recogidas recientes.","Revise los nidos y la manipulación."),"dirty_rate":("Huevos sucios","Algunos huevos llegan con la cáscara sucia.","Revise la cama y los nidales."),"tray_nearly_full":("Bandeja casi llena","La bandeja de huevos está casi llena.","Vacíe la bandeja pronto."),"temperature":("Temperatura del gallinero","La temperatura está fuera del rango preferido.","Revise la ventilación y la sombra."),"device_offline":("Sensor sin conexión","Un sensor no se ha conectado recientemente.","Revise el Wi-Fi y la alimentación del dispositivo.")}.get(a.type)
  if tr:title,msg,action=tr
 return {"id":str(a.id),"timestamp":iso(a.created_at),"title":title,"explanation":msg,"suggestedAction":action,"severity":"urgent" if a.severity=="critical" else a.severity,"acknowledged":a.acknowledged_at is not None,"acknowledgedAt":iso(a.acknowledged_at) if a.acknowledged_at else None,"metricBadge":a.metric_badge or (a.meta.get("metricBadge") if isinstance(a.meta,dict) else None)}
@app.get("/api/v1/eggs/{egg_id}")
def egg_detail(egg_id:str,request:Request,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 e=db.get(Egg,int(egg_id)) if egg_id.isdigit() else None
 if not e:error("NOT_FOUND","Egg not found",404)
 return ok(egg_json(e,db,request))
@app.patch("/api/v1/eggs/{egg_id}")
def egg_update(egg_id:str,body:dict,request:Request,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 e=db.get(Egg,int(egg_id)) if egg_id.isdigit() else None
 if not e:error("NOT_FOUND","Egg not found",404)
 if "is_valid" in body:e.is_valid=bool(body["is_valid"])
 elif "isValid" in body:e.is_valid=bool(body["isValid"])
 db.commit();summary_update(db,e.coop_id,aware(e.detected_at));return ok(egg_json(e,db,request))
@app.get("/api/v1/eggs/{egg_id}/image")
def egg_image(egg_id:str,request:Request,exp:int|None=None,sig:str|None=None,authorization:str|None=Header(None),db:Session=Depends(dbdep)):
 e=db.get(Egg,int(egg_id)) if egg_id.isdigit() else None
 if not e or not e.image_id:error("NOT_FOUND","Egg image not found",404)
 signed=False
 if exp and sig and exp>=int(now().timestamp()) and exp<=int((now()+timedelta(hours=1,minutes=5)).timestamp()):
  expected=hmac.new(SECRET.encode(),f"{e.id}:{exp}".encode(),hashlib.sha256).hexdigest();signed=hmac.compare_digest(expected,sig)
 if not signed:
  if not authorization or not authorization.startswith("Bearer "):error("UNAUTHORIZED","Image signature or bearer token required",401)
  try:jwt.decode(authorization[7:],SECRET,algorithms=["HS256"])
  except JWTError:error("UNAUTHORIZED","Invalid or expired token",401)
 image=db.get(Image,e.image_id)
 if not image or not Path(image.file_path).is_file():error("NOT_FOUND","Egg image is missing",404)
 return FileResponse(image.file_path,media_type="image/jpeg",headers={"Cache-Control":"private, max-age=300"})
@app.get("/api/v1/data/table")
def data_table(source:str="eggs",range:str="week",sort:str|None=None,order:str="desc",limit:int=50,offset:int=0,db:Session=Depends(dbdep),u:User=Depends(farmer)):
 data=_table_page(source,range,sort,order,min(max(limit,1),200),max(offset,0),db);return {"ok":True,"data":data[0],"page":{"limit":min(max(limit,1),200),"offset":max(offset,0),"total":data[1]}}
def _table_page(source,period,sort,order,limit,offset,db):
 p=prefs(db);tz=farm_tz(db);factor=.03527396 if p["weightUnit"]=="oz" else 1;labels={"eggs":[("time","Time",False),("weight",f"Weight ({p['weightUnit']})",True),("size","Size",False),("quality","Quality",False),("batch","Collection",False)],"environment":[("time","Time",False),("temp",f"Temperature ({p['tempUnit']})",True),("humidity","Humidity (%)",True),("light","Light (lux)",True)],"tray":[("cup","Tray",False),("status","Status",False),("weight","Fill (%)",True)],"collections":[("batch","Collection",False),("eggs","Eggs",True),("avgWeight",f"Average weight ({p['weightUnit']})",True),("status","Status",False)],"alerts":[("time","Time",False),("title","Alert",False),("severity","Severity",False),("status","Status",False)]}
 if source not in labels:error("VALIDATION_ERROR","Unknown table source",422)
 days={"day":1,"week":7,"month":30,"year":365}.get(period,7);since=now()-timedelta(days=days);cfg={"eggs":(Egg,Egg.detected_at,{"time":Egg.detected_at,"weight":Egg.weight_g,"size":Egg.size_grade,"quality":Egg.quality_label,"batch":Egg.batch_id}),"environment":(Env,Env.recorded_at,{"time":Env.recorded_at,"temp":Env.temperature_c,"humidity":Env.humidity_pct,"light":Env.light_lux_est}),"tray":(Tray,Tray.recorded_at,{"cup":Tray.id,"status":Tray.fill_pct,"weight":Tray.fill_pct}),"collections":(Batch,Batch.started_at,{"batch":Batch.started_at,"eggs":Batch.egg_count,"avgWeight":Batch.avg_weight_g,"status":Batch.ended_at}),"alerts":(Alert,Alert.created_at,{"time":Alert.created_at,"title":Alert.type,"severity":Alert.severity,"status":Alert.acknowledged_at})}[source]
 model,timecol,sortcols=cfg;q=select(model).where(timecol>=since);total=db.scalar(select(func.count()).select_from(q.subquery())) or 0;key=sort if sort in sortcols else timecol.key;column=sortcols.get(key,timecol);q=q.order_by(column.desc() if order.lower()=="desc" else column.asc());items=list(db.scalars(q.limit(limit).offset(offset)));rows=[]
 for i,item in enumerate(items):
  if source=="eggs":
   b=db.get(Batch,item.batch_id) if item.batch_id else None;row={"time":aware(item.detected_at).astimezone(tz).strftime("%Y-%m-%d %H:%M"),"weight":round((item.weight_g or 0)*factor,2),"size":item.size_grade,"quality":item.quality_label or "pending","batch":render_label(db,aware(b.started_at)) if b else ""}
  elif source=="environment":row={"time":aware(item.recorded_at).astimezone(tz).strftime("%Y-%m-%d %H:%M"),"temp":round(item.temperature_c*9/5+32,1) if p["tempUnit"]=="F" else item.temperature_c,"humidity":item.humidity_pct,"light":item.light_lux_est}
  elif source=="tray":row={"cup":str(item.id),"status":"Full" if item.fill_pct>=85 else "Filling","weight":round(item.fill_pct,1)}
  elif source=="collections":row={"batch":render_label(db,aware(item.started_at)),"eggs":item.egg_count,"avgWeight":round((item.avg_weight_g or 0)*factor,2),"status":"Closed" if item.ended_at else "Open"}
  else:row={"time":aware(item.created_at).astimezone(tz).strftime("%Y-%m-%d %H:%M"),"title":item.title or item.type.replace("_"," ").title(),"severity":"urgent" if item.severity=="critical" else item.severity,"status":"Done" if item.acknowledged_at else "Open"}
  rows.append(row)
 return {"source":source,"columns":[{"key":k,"label":label,"numeric":num} for k,label,num in labels[source]],"rows":rows},total
@app.get("/api/v1/export/{source}.csv")
def export_csv(source:str,range:str="week",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 buff=io.StringIO();writer=csv.writer(buff);page,total=_table_page(source,range,None,"desc",1000,0,db);writer.writerow([c["label"] for c in page["columns"]]);offset=0
 while offset<total:
  current=page if offset==0 else _table_page(source,range,None,"desc",1000,offset,db)[0]
  for row in current["rows"]:writer.writerow([row.get(c["key"],"") for c in page["columns"]])
  offset+=len(current["rows"])
 return Response(buff.getvalue(),media_type="text/csv",headers={"Content-Disposition":f"attachment; filename={source}.csv"})
def bucket_spans(db,range_):
 tz=farm_tz(db);today=now().astimezone(tz).date();out=[]
 if range_=="day":
  base=datetime.combine(today,datetime.min.time(),tz)
  return [(base+timedelta(hours=i),(base+timedelta(hours=i+1)),(base+timedelta(hours=i)).strftime("%H:%M")) for i in range(24)]
 if range_=="week":days=[today-timedelta(days=i) for i in reversed(__builtins__["range"](7))]
 elif range_=="month":days=[today-timedelta(days=i) for i in reversed(__builtins__["range"](30))]
 elif range_=="year":
  first=(today.replace(day=1)-timedelta(days=335)).replace(day=1);cur=first
  for _ in __builtins__["range"](12):
   nxt=(cur.replace(day=28)+timedelta(days=4)).replace(day=1);out.append((datetime.combine(cur,datetime.min.time(),tz),datetime.combine(nxt,datetime.min.time(),tz),cur.strftime("%b")));cur=nxt
  return out
 else:days=[today]
 for d in days:out.append((datetime.combine(d,datetime.min.time(),tz),datetime.combine(d+timedelta(days=1),datetime.min.time(),tz),d.strftime("%b %d")))
 return out
def span_eggs(db,a,z):return list(db.scalars(select(Egg).where(Egg.detected_at>=a.astimezone(UTC),Egg.detected_at<z.astimezone(UTC))))
@app.get("/api/v1/analytics/quality-breakdown")
def quality_breakdown(range:str="week",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 out=[]
 for a,z,label in bucket_spans(db,range):
  es=span_eggs(db,a,z);out.append({"label":label,"start":a.isoformat(),"good":sum(e.quality_label=="good" for e in es),"dirty":sum(e.quality_label=="dirty" for e in es),"cracked":sum(e.quality_label=="cracked" for e in es),"misshapen":sum(e.quality_label=="misshapen" for e in es)})
 return ok(out)
@app.get("/api/v1/analytics/quality-trend")
def quality_trend(range:str="week",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 out=[]
 for a,z,label in bucket_spans(db,range):
  es=span_eggs(db,a,z);scores=[e.quality_score for e in es if e.quality_score is not None];rated=[e for e in es if e.quality_label in ("good","dirty","cracked","misshapen")]
  out.append({"label":label,"start":a.isoformat(),"score":round(sum(scores)/len(scores),1) if scores else 0,"goodPct":100*sum(e.quality_label=="good" for e in rated)/len(rated) if rated else 0})
 return ok(out)
@app.get("/api/v1/analytics/collection-times")
def collection_times(range_:str=__import__('fastapi').Query("week",alias="range"),db:Session=Depends(dbdep),u:User=Depends(farmer)):
 since=now()-timedelta(days={"day":1,"week":7,"month":30,"year":365}.get(range_,7));tz=farm_tz(db);es=list(db.scalars(select(Egg).where(Egg.detected_at>=since).order_by(Egg.detected_at)));hours=[0]*24
 for e in es:hours[aware(e.detected_at).astimezone(tz).hour]+=1
 ranked=sorted(range(24),key=lambda h:hours[h],reverse=True);best=ranked[:3];first=min((aware(e.detected_at).astimezone(tz) for e in es),default=None);last=max((aware(e.detected_at).astimezone(tz) for e in es),default=None)
 fmt=lambda d:d.strftime("%I:%M %p") if d else "--:--"
 peak="08:30 AM – 10:30 AM" if prefs(db)["language"]=="en" else "08:30 – 10:30"
 return ok({"typicalFirstEggTime":fmt(first),"typicalLastEggTime":fmt(last),"peakWindow":peak,"windows":[{"hourLabel":f"{h:02d}:00","eggCount":hours[h],"recommended":h in best} for h in range(24)]})
@app.get("/api/v1/analytics/weight-trend")
def weight_trend(range:str="month",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 p=prefs(db);mult=.0352739619 if p["weightUnit"]=="oz" else 1;out=[]
 for a,z,label in bucket_spans(db,range):
  ws=[e.weight_g for e in span_eggs(db,a,z) if e.weight_g is not None];out.append({"label":label,"avgWeightG":round(sum(ws)/len(ws)*mult,2) if ws else 0,"minWeightG":round(min(ws)*mult,2) if ws else 0,"maxWeightG":round(max(ws)*mult,2) if ws else 0})
 return ok(out)
@app.get("/api/v1/analytics/grade-distribution")
def grade_distribution(range:str="month",db:Session=Depends(dbdep),u:User=Depends(farmer)):
 a,z,_=bucket_spans(db,range)[-1];es=span_eggs(db,a,z);total=len(es)
 return ok([{"size":g,"count":sum(e.size_grade==g for e in es),"pct":100*sum(e.size_grade==g for e in es)/total if total else 0} for g in ("small","medium","large","xl")])
@app.get("/api/v1/alerts")
def alerts(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 return ok([alert_record(a,prefs(db)["language"]) for a in db.scalars(select(Alert).order_by(Alert.created_at.desc()))])
@app.get("/api/v1/insights")
def insights(db:Session=Depends(dbdep),u:User=Depends(farmer)):
 p=prefs(db);day=local_day(db);start,end=local_bounds(db,day);n=db.scalar(select(func.count(Egg.id)).where(Egg.detected_at>=start,Egg.detected_at<end)) or 0
 demo=get_setting(db,"demo_insights",[])
 if demo:
  if p["language"]=="es":
   translations={"Steady laying pattern":("Ritmo de puesta estable","La parvada ha puesto huevos de forma constante esta semana.","Mantenga estable la rutina diaria."),"Shell quality":("Calidad de la cáscara","Una pequeña parte de los huevos recientes llegó agrietada.","Revise el acolchado de los nidos y la recogida."),"Coop comfort":("Comodidad del gallinero","Las lecturas recientes suelen ser cómodas para las aves.","Mantenga el aire fresco circulando."),"Good collection window":("Buen horario de recogida","La mayoría de los huevos llega por la mañana.","Planifique una recogida después del pico matutino.")}
   demo=[{**x,"title":translations.get(x["title"],(x["title"],"",""))[0],"explanation":translations.get(x["title"],("","",""))[1],"suggestedAction":translations.get(x["title"],("","",""))[2]} for x in demo]
  return ok(demo)
 title="Producción de hoy" if p["language"]=="es" else "Today's production";explanation=f"Se registraron {n} huevos hoy." if p["language"]=="es" else f"{n} eggs recorded today.";action="Continúe recogiendo los huevos con regularidad." if p["language"]=="es" else "Continue collecting eggs regularly."
 return ok([{"id":"production-today","rank":1,"title":title,"explanation":explanation,"suggestedAction":action,"metricValue":str(n),"category":"production"}])
@app.get("/api/v1/stream")
async def stream(token:str|None=None,authorization:str|None=Header(None),db:Session=Depends(dbdep)):
 auth=token or (authorization[7:] if authorization and authorization.startswith("Bearer ") else None)
 if not auth:error("UNAUTHORIZED","Stream token required",401)
 try:jwt.decode(auth,SECRET,algorithms=["HS256"])
 except JWTError:error("UNAUTHORIZED","Invalid stream token",401)
 async def events():
  import asyncio
  q=queue.Queue(maxsize=100);subscribers.append(q)
  try:
   initial=db.scalar(select(Device).where(Device.type=="sensor_node").order_by(Device.id))
   yield "data: "+json.dumps({"type":"device_status","device":device_json(initial,"scale_sensor") if initial else {"online":False}})+"\n\n"
   last_keepalive=asyncio.get_running_loop().time()
   while True:
    try:
     name,payload=q.get_nowait();data=json.loads(payload);data={"type":name,**data};yield "data: "+json.dumps(data,default=str)+"\n\n"
    except queue.Empty:
     if asyncio.get_running_loop().time()-last_keepalive>=15:yield ": keepalive\n\n";last_keepalive=asyncio.get_running_loop().time()
     await asyncio.sleep(.2)
  finally:
   if q in subscribers:subscribers.remove(q)
 return StreamingResponse(events(),media_type="text/event-stream",headers={"Cache-Control":"no-cache","X-Accel-Buffering":"no","Connection":"keep-alive"})
class AssetFiles(StaticFiles):
 async def get_response(self,path,scope):
  response=await super().get_response(path,scope);response.headers["Cache-Control"]="public, max-age=31536000, immutable";return response
dist_dir=ROOT/"frontend"/"dist"
if (dist_dir/"assets").is_dir():app.mount("/assets",AssetFiles(directory=dist_dir/"assets"),name="frontend-assets")
@app.get("/{path:path}")
def frontend_fallback(path:str):
 if path.startswith(("api/","docs","openapi.json","health","assets/","src/assets/")):error("NOT_FOUND","Resource not found",404)
 target=(dist_dir/path).resolve()
 if dist_dir.exists() and target.is_relative_to(dist_dir.resolve()) and target.is_file():
  cache="no-cache" if path in {"index.html","sw.js","registerSW.js","manifest.webmanifest"} or path.startswith("workbox-") else "public, max-age=3600"
  return FileResponse(target,headers={"Cache-Control":cache})
 if path in {"sw.js","registerSW.js","manifest.webmanifest","apple-touch-icon.png","icon.svg"} or path.startswith(("workbox-","pwa-")):error("NOT_FOUND","Resource not found",404)
 index=dist_dir/"index.html"
 if index.exists():return FileResponse(index,headers={"Cache-Control":"no-cache"})
 error("NOT_FOUND","Resource not found",404)
@app.on_event("startup")
def defaults():
 with SessionLocal() as db:
  if not db.scalar(select(Farm)):
   f=Farm(name="My Farm");db.add(f);db.flush();c=Coop(farm_id=f.id,name="Coop 1",hen_count=200,breed="Layer flock");db.add(c);db.flush()
   for n,t in (("sensor-node-1","sensor_node"),("camera-node-1","camera_node")):db.add(Device(farm_id=f.id,coop_id=c.id,name=n,type=t,api_key_hash=digest("dev-"+n)))
   for k,v in (("grade_thresholds",{"small":53,"medium":63,"large":73}),("tray_empty_distance_cm",40),("tray_full_distance_cm",5)):db.add(Setting(farm_id=f.id,key=k,value=v))
  f=farm_row(db)
  if f and not db.scalar(select(Setting).where(Setting.farm_id==f.id,Setting.key=="frontend")):
   initial=dict(DEFAULT_PREFS);initial["farmName"]=f.name;coop=db.scalar(select(Coop).where(Coop.farm_id==f.id).order_by(Coop.id));initial["henCount"]=coop.hen_count if coop else 200;db.add(Setting(farm_id=f.id,key="frontend",value=initial))
  coop=db.scalar(select(Coop).order_by(Coop.id))
  if coop and not coop.breed:coop.breed="Layer flock"
  p=os.getenv("FARMER_PASSWORD","");u=os.getenv("FARMER_USERNAME","farmer")
  if p and not db.scalar(select(User).where(User.username==u)):db.add(User(username=u,password_hash=pwd.hash(p),display_name="Farmer"))
  db.commit()
