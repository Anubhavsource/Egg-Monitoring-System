import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from backend.app.main import SessionLocal,Egg,summary_update
from sqlalchemy import select
with SessionLocal() as db:
 pairs={(e.coop_id,e.detected_at) for e in db.scalars(select(Egg))}
 for cid,dt in pairs:summary_update(db,cid,dt)
print("Daily summaries rebuilt.")
