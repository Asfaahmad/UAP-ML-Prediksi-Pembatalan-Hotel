"""Lapisan layanan StayGuard: logika semua endpoint API, dipakai Flask dan Streamlit.

`Layanan.call(path, body)` mengembalikan (status_http, data_json), sehingga web Flask dan
jembatan komponen Streamlit memanggil kode yang sama persis.
"""
import json
import time
from pathlib import Path

import pandas as pd

from .explain import explain_row
from .models import load_predictors
from .schema import form_fields, raw_to_form, validate_booking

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
ROOT = Path(__file__).resolve().parent.parent


def tingkat(prob: float) -> str:
    return "rendah" if prob < BATAS[0] else ("sedang" if prob <= BATAS[1] else "tinggi")


class Layanan:
    def __init__(self, models_dir: str | Path) -> None:
        d = Path(models_dir)
        self.preds = load_predictors(d)
        self.fields = form_fields(next(iter(self.preds.values())).pre)
        bg = d / "shap_background.parquet"
        self.background = pd.read_parquet(bg) if bg.exists() else None
        ev = d / "evaluation.json"
        self.evaluation = json.loads(ev.read_text()) if ev.exists() else {}
        cek = d / "check_predictions.json"
        self.contoh = [{"booking": raw_to_form(c["booking"]), "label": c["label"]}
                       for c in (json.loads(cek.read_text()) if cek.exists() else [])]
        self.fasad = self._fasad(d)
        self.routes = {
            "/api/models": self.models, "/api/form": lambda b: (200, self.fields),
            "/api/contoh": lambda b: (200, self.contoh), "/api/fasad": lambda b: (200, self.fasad),
            "/api/evaluation": lambda b: (200, self.evaluation),
            "/api/predict": self.predict, "/api/explain": self.explain, "/api/whatif": self.whatif,
        }

    def _fasad(self, d: Path) -> dict:
        tp = d / "test_raw.parquet"
        src = pd.read_parquet(tp) if tp.exists() else pd.read_csv(ROOT / "tests/fixtures/sample.csv")
        src = src.sample(168, random_state=7, replace=len(src) < 168)
        probs = self.preds["ffnn"].predict_proba(src)
        malam = src["stays_in_weekend_nights"] + src["stays_in_week_nights"]
        kamar = [{"p": int(round(float(q) * 100)), "hotel": h, "negara": str(n), "batal": int(b),
                  "lead": int(lt), "malam": int(m), "segmen": str(sg)}
                 for q, h, n, b, lt, m, sg in zip(probs, src["hotel"], src["country"], src["is_canceled"],
                                                  src["lead_time"], malam, src["market_segment"])]
        return {"kamar": kamar, "tinggi": sum(k["p"] > 60 for k in kamar),
                "sedang": sum(30 <= k["p"] <= 60 for k in kamar), "rendah": sum(k["p"] < 30 for k in kamar)}

    # ---------- pintu masuk tunggal ----------
    def call(self, path: str, body: dict | None) -> tuple[int, dict | list]:
        fn = self.routes.get(path)
        if fn is None:
            return 404, {"error": f"Alamat {path} tidak dikenal"}
        return fn(body if isinstance(body, dict) else {})

    # ---------- endpoint ----------
    def models(self, body):
        return 200, [p.info() for p in self.preds.values()]

    def _siapkan(self, body):
        key = body.get("model", "ffnn")
        if key not in self.preds:
            return None, None, (404, {"error": f"Model '{key}' tidak dikenal"})
        row, errors = validate_booking(body.get("booking"), self.fields)
        if errors:
            return None, None, (422, {"errors": errors})
        return self.preds[key], row, None

    def predict(self, body):
        p, row, err = self._siapkan(body)
        if err:
            return err
        t0 = time.perf_counter()
        prob = float(p.predict_proba(row)[0])
        lvl = tingkat(prob)
        return 200, {"prob": prob, "tingkat": lvl, "saran": SARAN[lvl], "batas": BATAS,
                     "ms": round((time.perf_counter() - t0) * 1000, 2), "model": p.key}

    def explain(self, body):
        p, row, err = self._siapkan(body)
        if err:
            return err
        t0 = time.perf_counter()
        out = explain_row(p, row, self.background if self.background is not None else row)
        out["ms"] = round((time.perf_counter() - t0) * 1000, 1)
        return 200, out

    def whatif(self, body):
        key = body.get("model", "ffnn")
        if key not in self.preds:
            return 404, {"error": f"Model '{key}' tidak dikenal"}
        fitur, nilai = body.get("fitur"), body.get("nilai") or []
        if fitur not in {f["nama"] for f in self.fields} or not isinstance(nilai, list) or len(nilai) > 60:
            return 422, {"errors": {"fitur": "Fitur atau daftar nilai tidak valid"}}
        rows, keep = [], []
        for v in nilai:
            row, _ = validate_booking({**(body.get("booking") or {}), fitur: v}, self.fields)
            if row is not None:
                rows.append(row)
                keep.append(v)
        if not rows:
            return 422, {"errors": {"booking": "Booking tidak valid"}}
        probs = self.preds[key].predict_proba(pd.concat(rows, ignore_index=True))
        return 200, {"fitur": fitur, "titik": [[v, float(q)] for v, q in zip(keep, probs)]}
