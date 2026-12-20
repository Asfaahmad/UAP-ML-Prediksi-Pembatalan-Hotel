"""StayGuard — web Flask: halaman dan API prediksi risiko pembatalan."""
import json
import os
import sys
import time
from pathlib import Path

import pandas as pd
from flask import Flask, abort, jsonify, render_template, request

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from stayguard.explain import explain_row  # noqa: E402
from stayguard.models import load_predictors  # noqa: E402
from stayguard.schema import form_fields, raw_to_form, validate_booking  # noqa: E402

BATAS = (0.30, 0.60)
SARAN = {
    "rendah": ["Konfirmasi biasa lewat email sudah cukup.",
               "Tidak perlu deposit tambahan; utamakan pengalaman tamu."],
    "sedang": ["Kirim pengingat H-7 dan H-1 beserta tautan ubah jadwal.",
               "Tawarkan upgrade kecil atau fasilitas agar tamu tetap datang."],
    "tinggi": ["Minta deposit atau ubah ke tarif tidak dapat dikembalikan bila kebijakan mengizinkan.",
               "Masukkan booking ini ke perhitungan overbooking terukur.",
               "Hubungi tamu untuk konfirmasi ulang 14 hari sebelum kedatangan."],
}


def tingkat(prob: float) -> str:
    return "rendah" if prob < BATAS[0] else ("sedang" if prob <= BATAS[1] else "tinggi")


def create_app(models_dir: str | Path = ROOT / "models") -> Flask:
    models_dir = Path(models_dir)
    app = Flask(__name__)
    preds = load_predictors(models_dir)
    pre = next(iter(preds.values())).pre
    fields = form_fields(pre)
    bg_path = models_dir / "shap_background.parquet"
    background = pd.read_parquet(bg_path) if bg_path.exists() else None
    ev_path = models_dir / "evaluation.json"
    evaluation = json.loads(ev_path.read_text()) if ev_path.exists() else {}
    cek_path = models_dir / "check_predictions.json"
    contoh = [{"booking": raw_to_form(c["booking"]), "label": c["label"]}
              for c in (json.loads(cek_path.read_text()) if cek_path.exists() else [])]
    test_path = models_dir / "test_raw.parquet"
    fasad_src = (pd.read_parquet(test_path) if test_path.exists() else pd.read_csv(ROOT / "tests/fixtures/sample.csv"))
    fasad_src = fasad_src.sample(168, random_state=7, replace=len(fasad_src) < 168)
    fasad_p = preds["ffnn"].predict_proba(fasad_src)
    fasad = {"kamar": [{"p": int(round(float(q) * 100)), "hotel": h, "negara": str(n), "batal": int(b)}
                       for q, h, n, b in zip(fasad_p, fasad_src["hotel"], fasad_src["country"], fasad_src["is_canceled"])]}
    fasad["tinggi"] = sum(k["p"] > 60 for k in fasad["kamar"])
    fasad["sedang"] = sum(30 <= k["p"] <= 60 for k in fasad["kamar"])
    fasad["rendah"] = sum(k["p"] < 30 for k in fasad["kamar"])

    def body():
        data = request.get_json(silent=True) or {}
        key = data.get("model", "ffnn")
        if key not in preds:
            abort(404, description=f"Model '{key}' tidak dikenal")
        return data, preds[key]

    def booking_or_422(data):
        row, errors = validate_booking(data.get("booking"), fields)
        return row, (jsonify(errors=errors), 422) if errors else None

    # ---------------- halaman ----------------
    @app.get("/")
    def intro():
        return render_template("intro.html")

    @app.get("/<halaman>")
    def page(halaman):
        if halaman not in {"model", "prediksi", "evaluasi", "data"}:
            abort(404)
        return render_template(f"{halaman}.html", halaman=halaman)

    # ---------------- API ----------------
    @app.get("/api/models")
    def models():
        return jsonify([p.info() for p in preds.values()])

    @app.get("/api/form")
    def form():
        return jsonify(fields)

    @app.get("/api/contoh")
    def contoh_booking():
        return jsonify(contoh)

    @app.get("/api/fasad")
    def fasad_api():
        return jsonify(fasad)

    @app.get("/api/evaluation")
    def eval_():
        return jsonify(evaluation)

    @app.post("/api/predict")
    def predict():
        data, p = body()
        row, err = booking_or_422(data)
        if err:
            return err
        t0 = time.perf_counter()
        prob = float(p.predict_proba(row)[0])
        lvl = tingkat(prob)
        return jsonify(prob=prob, tingkat=lvl, saran=SARAN[lvl], batas=BATAS,
                       ms=round((time.perf_counter() - t0) * 1000, 2), model=p.key)

    @app.post("/api/explain")
    def explain():
        data, p = body()
        row, err = booking_or_422(data)
        if err:
            return err
        bg = background if background is not None else row
        t0 = time.perf_counter()
        out = explain_row(p, row, bg)
        out["ms"] = round((time.perf_counter() - t0) * 1000, 1)
        return jsonify(out)

    @app.post("/api/whatif")
    def whatif():
        data, p = body()
        fitur, nilai = data.get("fitur"), data.get("nilai") or []
        if fitur not in {f["nama"] for f in fields} or not isinstance(nilai, list) or len(nilai) > 60:
            return jsonify(errors={"fitur": "Fitur atau daftar nilai tidak valid"}), 422
        rows, keep = [], []
        for v in nilai:
            row, errors = validate_booking({**(data.get("booking") or {}), fitur: v}, fields)
            if row is not None:
                rows.append(row)
                keep.append(v)
        if not rows:
            return jsonify(errors={"booking": "Booking tidak valid"}), 422
        probs = p.predict_proba(pd.concat(rows, ignore_index=True))
        return jsonify(fitur=fitur, titik=[[v, float(q)] for v, q in zip(keep, probs)])

    @app.errorhandler(404)
    def not_found(e):
        if request.path.startswith("/api/"):
            return jsonify(error=e.description), 404
        return render_template("404.html"), 404

    return app


app = create_app(Path(os.environ.get("STAYGUARD_MODELS", ROOT / "models")))

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5001)), debug=False)
