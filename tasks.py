"""Cross-platform task runner: python tasks.py <setup|run|seed|simulate|test|check|...>"""
import os,sys,subprocess,secrets,socket,json,shutil
from pathlib import Path
import time,urllib.request
ROOT=Path(__file__).resolve().parent
VENV=ROOT/".venv"
PY=VENV/ ("Scripts/python.exe" if os.name=="nt" else "bin/python")
def run(cmd,check=True): subprocess.run(cmd,cwd=ROOT,check=check)
def load_env():
 p=ROOT/".env"
 if p.exists():
  for line in p.read_text().splitlines():
   if "=" in line and not line.lstrip().startswith("#"):
    k,v=line.split("=",1);os.environ.setdefault(k,v)
def setup():
 if not VENV.exists():run([sys.executable,"-m","venv",str(VENV)])
 has_fastapi=subprocess.run([str(PY),"-c","import fastapi"],cwd=ROOT,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL).returncode==0
 if not has_fastapi:run([str(PY),"-m","pip","install","-r","requirements.txt"])
 env=ROOT/".env"
 if not env.exists():
  pw=secrets.token_urlsafe(12);content=(ROOT/".env.example").read_text().replace("JWT_SECRET=replace-me",f"JWT_SECRET={secrets.token_urlsafe(48)}").replace("FARMER_PASSWORD=",f"FARMER_PASSWORD={pw}");env.write_text(content);print(f"Farmer login: farmer / {pw} (also saved in .env)")
 load_env()
 run([str(PY),"-m","alembic","upgrade","head"])
 run([str(PY),str(ROOT/"tasks.py"),"provision"])
def provision():
 load_env();sys.path.insert(0,str(ROOT));from backend.app import main as app
 with app.SessionLocal() as db:
  app.defaults()
  devices={}
  for name in ("sensor-node-1","camera-node-1"):
   d=db.query(app.Device).filter_by(name=name).first();key=secrets.token_urlsafe(32);d.api_key_hash=app.digest(key);devices[name]=key
  db.commit()
 (ROOT/".device_keys.json").write_text(json.dumps(devices,indent=2))
 ip=lan_ip()
 write_firmware_secrets(ip,devices)
 print(f"Setup complete. Server IP: {ip}. Device keys saved to .device_keys.json.")
 print("Enter WIFI_SSID and WIFI_PASS in both firmware include/secrets.h files.")
def write_firmware_secrets(ip,keys):
 for role,name in (("sensor_node","sensor-node-1"),("camera_node","camera-node-1")):
  d=ROOT/"firmware"/role/"include";d.mkdir(parents=True,exist_ok=True)
  (d/"secrets.h").write_text(f'#pragma once\n#define WIFI_SSID ""\n#define WIFI_PASS ""\n#define SERVER_HOST "{ip}"\n#define SERVER_PORT 8000\n#define API_KEY "{keys[name]}"\n#define DEVICE_NAME "{name}"\n')
def lan_ip():
 try:
  s=socket.socket(socket.AF_INET,socket.SOCK_DGRAM);s.connect(("8.8.8.8",80));ip=s.getsockname()[0];s.close();return ip
 except OSError:return "127.0.0.1"
def init():
 load_env();sys.path.insert(0,str(ROOT));from backend.app import main
 main.defaults();print("Database and defaults ready.")
def frontend_build():
 front=ROOT/"frontend"
 if not (front/"package.json").exists():raise SystemExit("Frontend build unavailable: frontend/package.json is missing from this checkout.")
 npm=shutil.which("npm")
 if not npm:raise SystemExit("Node.js/npm is required for the frontend build.")
 subprocess.run([npm,"install"],cwd=front,check=True);subprocess.run([npm,"run","lint"],cwd=front,check=True);subprocess.run([npm,"run","build"],cwd=front,check=True)
 if not (front/"dist"/"index.html").exists():raise SystemExit("Frontend build did not create dist/index.html")
 print("PASS: frontend lint, build and dist verification")
def demo():
 if not (ROOT/".env").exists():setup()
 load_env();py=str(PY) if PY.exists() else sys.executable
 run([py,"-m","alembic","upgrade","head"]);run([py,"tools/seed.py"])
 front=ROOT/"frontend"
 if (front/"package.json").exists() and not (front/"dist"/"index.html").exists():frontend_build()
 try:urllib.request.urlopen("http://127.0.0.1:8000/health",timeout=1)
 except Exception:
  log=ROOT/"data"/"server.log";out=log.open("a",encoding="utf-8")
  flags=subprocess.CREATE_NEW_PROCESS_GROUP if os.name=="nt" else 0
  subprocess.Popen([py,"-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000"],cwd=ROOT,stdout=out,stderr=subprocess.STDOUT,creationflags=flags)
  for _ in range(60):
   try:urllib.request.urlopen("http://127.0.0.1:8000/health",timeout=1);break
   except Exception:time.sleep(.5)
 run([py,"tools/simulate.py","--speed","20"])
 ip=lan_ip();print(f"Dashboard: http://{ip}:8000");print(f"Farmer username: {os.getenv('FARMER_USERNAME','farmer')}; password is saved in {ROOT/'.env'}")
 print("Open the dashboard from a phone on the same Wi-Fi. If it cannot connect, allow TCP port 8000 through the computer firewall.")
def main():
 cmd=sys.argv[1] if len(sys.argv)>1 else "help"
 if cmd=="setup":setup();return
 if cmd in ("firmware-config","show-keys","create-device"):
  p=ROOT/".device_keys.json"
  if not p.exists():raise SystemExit("Run python tasks.py setup first")
  keys=json.loads(p.read_text())
  if cmd=="show-keys":print(json.dumps(keys,indent=2));return
  if cmd=="firmware-config":load_env();write_firmware_secrets(lan_ip(),keys);print("Firmware secrets regenerated.");return
  print("Devices are created during setup.");return
 if cmd in ("init","provision"):
  if cmd=="init":init()
  else:provision()
  return
 if cmd=="build-frontend":frontend_build();return
 if cmd in ("demo","run-all"):demo();return
 load_env()
 py=str(PY) if PY.exists() else sys.executable
 if cmd=="run":
  run([py,"-m","uvicorn","backend.app.main:app","--host","0.0.0.0","--port","8000"])
 elif cmd in ("seed","simulate"):run([py,"tools/"+cmd+".py"]+sys.argv[2:])
 elif cmd=="test":run([py,"-m","pytest","-q"])
 elif cmd=="check":
  run([py,"-m","compileall","-q","backend","tools","tasks.py"]);print("PASS: Python sources compile");run([py,"-m","pytest","-q"]);print("PASS: backend tests")
  run([py,"tools/integration_check.py"]);run([py,"tools/contract_check.py"])
  if (ROOT/"frontend"/"package.json").exists():frontend_build()
  else:raise SystemExit("FAIL: frontend checks cannot run because frontend/package.json is missing.")
 elif cmd=="rebuild-summaries":run([py,"tools/rebuild_summaries.py"])
 elif cmd=="help":print("Commands: setup, run, demo, run-all, build-frontend, seed, simulate, test, check, rebuild-summaries, create-device, show-keys, firmware-config")
 else:raise SystemExit("Unknown command: "+cmd)
if __name__=="__main__":main()
