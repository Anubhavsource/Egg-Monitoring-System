from types import SimpleNamespace
from fastapi.testclient import TestClient
from backend.app.main import app,SessionLocal,grade,comfort_status,prefs

def test_grade_thresholds_use_less_than_boundaries():
    with SessionLocal() as db:
        assert grade(52.9,db)=="small"
        assert grade(53,db)=="medium"
        assert grade(63,db)=="large"
        assert grade(73,db)=="xl"
        assert grade(12,db)=="invalid"

def test_comfort_matches_limits_and_humidity():
    p={"comfortLimits":{"tempMinC":12,"tempMaxC":27,"humidityMinPct":45,"humidityMaxPct":75}}
    assert comfort_status(SimpleNamespace(temperature_c=28,humidity_pct=60),p)=="too_hot"
    assert comfort_status(SimpleNamespace(temperature_c=11,humidity_pct=60),p)=="too_cold"
    assert comfort_status(SimpleNamespace(temperature_c=13,humidity_pct=60),p)=="okay"
    assert comfort_status(SimpleNamespace(temperature_c=20,humidity_pct=80),p)=="okay"
    assert comfort_status(SimpleNamespace(temperature_c=20,humidity_pct=60),p)=="happy"

def test_timeseries_aliases_and_boundaries():
    with TestClient(app) as c:
        day=c.get("/api/v1/analytics/timeseries?metric=eggs&range=day").json()["data"]
        alias=c.get("/api/v1/analytics/timeseries?metric=eggs_count&range=day").json()["data"]
        week=c.get("/api/v1/analytics/timeseries?metric=good_quality_pct&range=week&compare=true").json()["data"]
        assert len(day["points"])==24 and day["points"][0]["label"]=="00:00"
        assert day["points"]==alias["points"]
        assert len(week["points"])==len(week["previousPoints"])==7

def test_settings_round_trip_units_and_size_limits():
    with TestClient(app) as c:
        # No credentials are required by this test; the route is exercised with
        # the test account token when the local setup has created it.
        import os
        from jose import jwt
        from datetime import datetime,timezone,timedelta
        from backend.app.main import SECRET
        token=jwt.encode({"sub":os.getenv("FARMER_USERNAME","farmer"),"exp":datetime.now(timezone.utc)+timedelta(minutes=5)},SECRET,algorithm="HS256")
        h={"Authorization":"Bearer "+token};before=c.get("/api/v1/settings",headers=h).json()["data"]
        changed=c.patch("/api/v1/settings",headers=h,json={"weightUnit":"oz","tempUnit":"F","sizeLimits":{"smallMaxG":50}})
        assert changed.status_code==200 and changed.json()["data"]["weightUnit"]=="oz"
        assert c.get("/api/v1/analytics/timeseries?metric=avg_weight&range=week").json()["data"]["unit"]=="oz"
        c.patch("/api/v1/settings",headers=h,json={"weightUnit":before["weightUnit"],"tempUnit":before["tempUnit"],"sizeLimits":before["sizeLimits"]})
