import pandas as pd
import pytest

from tests.conftest import FIXTURE
from tests.test_models import trained  # noqa: F401

CONTOH = {
    "hotel": "City Hotel", "tanggal_kedatangan": "2017-06-15", "lead_time": 120,
    "stays_in_weekend_nights": 1, "stays_in_week_nights": 2, "adults": 2, "children": 0,
    "babies": 0, "meal": "BB", "country": "PRT", "market_segment": "Online TA",
    "distribution_channel": "TA/TO", "is_repeated_guest": 0, "previous_cancellations": 0,
    "previous_bookings_not_canceled": 0, "reserved_room_type": "A", "deposit_type": "No Deposit",
    "agent": "9", "ada_perusahaan": 0, "customer_type": "Transient", "adr": 110.5,
    "required_car_parking_spaces": 0, "total_of_special_requests": 1,
}


@pytest.fixture(scope="module")
def client(trained):  # noqa: F811
    models_dir, rows, _ = trained
    raw = pd.read_csv(FIXTURE)
    raw.head(40).to_parquet(models_dir / "shap_background.parquet")
    import json
    rows = json.loads(raw.head(8).drop(columns=["is_canceled"]).to_json(orient="records"))
    (models_dir / "check_predictions.json").write_text(json.dumps([{"booking": r, "label": 0} for r in rows]))
    from app.app import create_app
    app = create_app(models_dir)
    app.testing = True
    return app.test_client()


def post(client, url, **body):
    return client.post(url, json={"model": "ffnn", "booking": dict(CONTOH), **body})


def test_predict_ok(client):
    r = post(client, "/api/predict")
    assert r.status_code == 200
    j = r.get_json()
    assert 0 <= j["prob"] <= 1
    assert j["tingkat"] in {"rendah", "sedang", "tinggi"}
    assert j["saran"] and isinstance(j["saran"][0], str)


def _with(**changes):
    return {**CONTOH, **changes}


def test_predict_zero_guests_422(client):
    r = client.post("/api/predict", json={"model": "xgb", "booking": _with(adults=0, children=0, babies=0)})
    assert r.status_code == 422
    assert "adults" in r.get_json()["errors"]


def test_predict_zero_nights_422(client):
    r = client.post("/api/predict", json={"model": "xgb",
                                          "booking": _with(stays_in_weekend_nights=0, stays_in_week_nights=0)})
    assert r.status_code == 422


def test_predict_negative_lead_time_422(client):
    r = client.post("/api/predict", json={"model": "xgb", "booking": _with(lead_time=-3)})
    assert r.status_code == 422
    assert "lead_time" in r.get_json()["errors"]


def test_predict_missing_field_422(client):
    b = dict(CONTOH)
    del b["adr"]
    r = client.post("/api/predict", json={"model": "xgb", "booking": b})
    assert r.status_code == 422
    assert "adr" in r.get_json()["errors"]


def test_bad_date_422(client):
    r = client.post("/api/predict", json={"model": "xgb", "booking": _with(tanggal_kedatangan="15/06/2017")})
    assert r.status_code == 422


def test_unknown_country_ok(client):
    r = client.post("/api/predict", json={"model": "tabnet", "booking": _with(country="ZZZ")})
    assert r.status_code == 200


def test_future_date_ok(client):
    r = client.post("/api/predict", json={"model": "xgb", "booking": _with(tanggal_kedatangan="2027-03-10")})
    assert r.status_code == 200


def test_unknown_model_404(client):
    r = client.post("/api/predict", json={"model": "svm", "booking": CONTOH})
    assert r.status_code == 404


def test_explain_ok(client):
    r = post(client, "/api/explain")
    j = r.get_json()
    assert r.status_code == 200 and len(j["faktor"]) > 5


def test_whatif_length(client):
    r = post(client, "/api/whatif", fitur="lead_time", nilai=[0, 30, 90, 180])
    j = r.get_json()
    assert r.status_code == 200 and [p[0] for p in j["titik"]] == [0, 30, 90, 180]


def test_models_and_form(client):
    assert {m["key"] for m in client.get("/api/models").get_json()} == {"xgb", "ffnn", "tabnet", "ensemble"}
    names = {f["nama"] for f in client.get("/api/form").get_json()}
    assert set(CONTOH) <= names


def test_contoh_in_form_format(client):
    j = client.get("/api/contoh").get_json()
    assert len(j) >= 5
    first = j[0]
    assert set(CONTOH) <= set(first["booking"])
    r = client.post("/api/predict", json={"model": "xgb", "booking": first["booking"]})
    assert r.status_code == 200


def test_fasad_168_rooms(client):
    j = client.get("/api/fasad").get_json()
    assert len(j["kamar"]) == 168
    assert all(0 <= k["p"] <= 100 for k in j["kamar"])
    assert j["tinggi"] == sum(k["p"] > 60 for k in j["kamar"])


def test_predict_ensemble_ok(client):
    r = client.post("/api/predict", json={"model": "ensemble", "booking": CONTOH})
    assert r.status_code == 200 and 0 <= r.get_json()["prob"] <= 1


def test_fasad_kamar_has_booking_details(client):
    k = client.get("/api/fasad").get_json()["kamar"][0]
    assert {"lead", "malam", "segmen"} <= set(k)
    assert k["lead"] >= 0 and k["malam"] >= 0
