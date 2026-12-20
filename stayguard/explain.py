"""Penjelasan SHAP per prediksi di ruang fitur booking mentah.

Dipakai shap.PermutationExplainer (model-agnostik) sehingga ketiga model dijelaskan
dengan cara yang sama dan nama faktornya terbaca manusia. Kolom teks diubah ke kode
angka sementara karena masker shap hanya menerima angka; fungsi model
mengubahnya kembali ke teks sebelum prediksi.
"""
import numpy as np
import pandas as pd
import shap

FEATURE_LABELS = {
    "hotel": "Jenis hotel",
    "lead_time": "Jarak pesan ke kedatangan (hari)",
    "arrival_date_month": "Bulan kedatangan",
    "stays_in_weekend_nights": "Malam akhir pekan",
    "stays_in_week_nights": "Malam hari kerja",
    "adults": "Jumlah dewasa",
    "children": "Jumlah anak",
    "babies": "Jumlah bayi",
    "meal": "Paket makan",
    "country": "Negara asal tamu",
    "market_segment": "Segmen pasar",
    "distribution_channel": "Saluran distribusi",
    "is_repeated_guest": "Tamu langganan",
    "previous_cancellations": "Riwayat pembatalan",
    "previous_bookings_not_canceled": "Riwayat booking tidak batal",
    "reserved_room_type": "Tipe kamar dipesan",
    "deposit_type": "Jenis deposit",
    "agent": "Agen travel",
    "company": "Perusahaan pemesan",
    "customer_type": "Tipe pelanggan",
    "adr": "Harga rata-rata per malam (ADR)",
    "required_car_parking_spaces": "Butuh tempat parkir",
    "total_of_special_requests": "Jumlah permintaan khusus",
}
EXPLAIN_FEATURES = list(FEATURE_LABELS)


def _fmt(v) -> str:
    if v is None or (isinstance(v, float) and np.isnan(v)):
        return "—"
    if isinstance(v, (float, np.floating)) and float(v).is_integer():
        return str(int(v))
    if isinstance(v, (float, np.floating)):
        return f"{v:.2f}"
    return str(v)


def explain_row(predictor, row: pd.DataFrame, background: pd.DataFrame,
                max_evals: int | None = None) -> dict:
    """SHAP untuk satu booking. base + jumlah shap = peluang batal."""
    row = row.iloc[[0]].reset_index(drop=True)
    feats = EXPLAIN_FEATURES
    both = pd.concat([background[feats], row[feats]], ignore_index=True)
    vocab = {c: list(pd.unique(both[c].astype(object))) for c in feats if not pd.api.types.is_numeric_dtype(both[c])}

    def encode(d: pd.DataFrame) -> np.ndarray:
        cols = []
        for c in feats:
            if c in vocab:
                idx = {v: i for i, v in enumerate(vocab[c])}
                cols.append(d[c].map(idx).astype(float).to_numpy())
            else:
                cols.append(d[c].astype(float).to_numpy())
        return np.stack(cols, axis=1)

    def f(x: np.ndarray) -> np.ndarray:
        d = pd.concat([row] * len(x), ignore_index=True)
        for j, c in enumerate(feats):
            col = x[:, j]
            d[c] = [vocab[c][int(i)] for i in col] if c in vocab else col
        return predictor.predict_proba(d)

    n = len(feats)
    explainer = shap.PermutationExplainer(
        f, shap.maskers.Independent(encode(background), max_samples=len(background)))
    res = explainer(encode(row), max_evals=max_evals or 4 * n + 1, silent=True)
    vals = res.values[0]
    faktor = [{"fitur": c, "label": FEATURE_LABELS[c], "nilai": _fmt(row[c].iloc[0]),
               "shap": float(v)} for c, v in zip(feats, vals)]
    faktor.sort(key=lambda r: abs(r["shap"]), reverse=True)
    return {"base": float(res.base_values[0]), "prob": float(predictor.predict_proba(row)[0]),
            "faktor": faktor}
