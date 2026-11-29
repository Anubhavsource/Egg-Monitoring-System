from fastapi.testclient import TestClient
from backend.app.main import app, analyze
import json, uuid
from pathlib import Path

def test_health():
    with TestClient(app) as c:
        r=c.get("/health")
        assert r.status_code==200 and r.json()["data"]["db"]=="ok" and r.json()["data"]["status"]=="ok"

def test_version():
    with TestClient(app) as c:
        assert c.get("/version").json()["data"]["version"]

def test_device_auth_required():
    with TestClient(app) as c:
        r=c.post("/api/v1/device/heartbeat",json={})
        assert r.status_code==401 and r.json()["ok"] is False

def test_timeseries_validation():
    with TestClient(app) as c:
        r=c.get("/api/v1/analytics/timeseries?metric=bad")
        assert r.status_code==422

def test_device_event_is_idempotent_and_grades_weight():
    keys=json.loads(Path(".device_keys.json").read_text())
    with TestClient(app) as c:
        body={"client_event_id":"test-"+uuid.uuid4().hex,"weight_g":58.5}
        h={"X-API-Key":keys["sensor-node-1"]}
        first=c.post("/api/v1/device/egg-event",headers=h,json=body)
        second=c.post("/api/v1/device/egg-event",headers=h,json=body)
        assert first.status_code==200
        assert first.json()["data"]["size_grade"]=="medium"
        assert first.json()["data"]["event_id"]==second.json()["data"]["event_id"]

def test_out_of_range_weight_is_kept_invalid():
    keys=json.loads(Path(".device_keys.json").read_text())
    with TestClient(app) as c:
        r=c.post("/api/v1/device/egg-event",headers={"X-API-Key":keys["sensor-node-1"]},json={"client_event_id":"test-"+uuid.uuid4().hex,"weight_g":12})
        assert r.status_code==200
        assert r.json()["data"]["size_grade"]=="invalid"
        assert r.json()["data"]["is_valid"] is False

def test_quality_analysis_unknown_for_unusable_bytes():
    assert analyze(b"not an image")["label"]=="unknown"
