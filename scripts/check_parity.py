"""Membuktikan prediksi web sama dengan notebook Colab.

Memuat models/check_predictions.json (dibuat notebook 01), memprediksi ulang lewat
jalur yang dipakai web, lalu mencetak selisih terbesar. Exit 1 jika > 1e-5.
"""
import json
import sys
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from stayguard.models import load_predictors  # noqa: E402

models_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "models"
cek = json.loads((models_dir / "check_predictions.json").read_text())
preds = load_predictors(models_dir)
rows = pd.DataFrame([c["booking"] for c in cek])
worst = 0.0
for key, p in preds.items():
    diff = max(abs(a - c[key]) for a, c in zip(p.predict_proba(rows), cek))
    worst = max(worst, diff)
    print(f"{p.name:28s} selisih maks = {diff:.2e}")
print(f"selisih maks keseluruhan = {worst:.2e} ({len(cek)} booking)")
sys.exit(0 if worst <= 1e-5 else 1)
