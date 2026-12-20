"""Preprocessing yang disimpan ke JSON dan dipakai sama persis di Colab dan web."""
import json
from pathlib import Path

import numpy as np
import pandas as pd

CAT_COLS = [
    "hotel", "meal", "country", "market_segment", "distribution_channel",
    "reserved_room_type", "deposit_type", "customer_type", "agent", "musim",
    "bulan_kedatangan",
]
NUM_COLS = [
    "lead_time", "stays_in_weekend_nights", "stays_in_week_nights", "adults",
    "children", "babies", "is_repeated_guest", "previous_cancellations",
    "previous_bookings_not_canceled", "adr", "required_car_parking_spaces",
    "total_of_special_requests", "total_malam", "total_tamu", "adr_per_tamu",
    "ada_agen", "ada_perusahaan", "is_portugal",
]
LOG_COLS = ["lead_time", "adr", "adr_per_tamu"]
TOP_N = {"country": 20, "agent": 15}
OTHER = "Lainnya"


class Preprocessor:
    def __init__(self) -> None:
        self.categories: dict[str, list[str]] = {}
        self.mean: dict[str, float] = {}
        self.std: dict[str, float] = {}

    # ---------- fit ----------
    def fit(self, df: pd.DataFrame) -> "Preprocessor":
        for c in CAT_COLS:
            counts = df[c].astype(str).value_counts()
            keep = counts.index[: TOP_N[c]] if c in TOP_N else counts.index
            self.categories[c] = [OTHER] + sorted(v for v in keep if v != OTHER)
        num = self._num_raw(df)
        for c in NUM_COLS:
            self.mean[c] = float(num[c].mean())
            s = float(num[c].std(ddof=0))
            self.std[c] = s if s > 0 else 1.0
        return self

    # ---------- transform ----------
    @staticmethod
    def _num_raw(df: pd.DataFrame) -> pd.DataFrame:
        num = df[NUM_COLS].astype(float).copy()
        for c in LOG_COLS:
            num[c] = np.log1p(num[c].clip(lower=0))
        return num

    def transform_cat(self, df: pd.DataFrame) -> np.ndarray:
        cols = []
        for c in CAT_COLS:
            index = {v: i for i, v in enumerate(self.categories[c])}
            cols.append(df[c].astype(str).map(index).fillna(0).astype(np.int64).to_numpy())
        return np.stack(cols, axis=1)

    def transform_num(self, df: pd.DataFrame) -> np.ndarray:
        num = self._num_raw(df)
        out = [(num[c].to_numpy() - self.mean[c]) / self.std[c] for c in NUM_COLS]
        return np.nan_to_num(np.stack(out, axis=1)).astype(np.float32)

    def transform_onehot(self, df: pd.DataFrame) -> np.ndarray:
        cat = self.transform_cat(df)
        blocks = [np.eye(d, dtype=np.float32)[cat[:, i]] for i, d in enumerate(self.cat_dims)]
        return np.concatenate([self.transform_num(df)] + blocks, axis=1)

    def onehot_names(self) -> list[str]:
        names = list(NUM_COLS)
        for c in CAT_COLS:
            names += [f"{c}={v}" for v in self.categories[c]]
        return names

    @property
    def cat_dims(self) -> list[int]:
        return [len(self.categories[c]) for c in CAT_COLS]

    # ---------- simpan / muat ----------
    def save(self, path: str | Path) -> None:
        data = {"cat_cols": CAT_COLS, "num_cols": NUM_COLS, "log_cols": LOG_COLS,
                "categories": self.categories, "mean": self.mean, "std": self.std}
        Path(path).write_text(json.dumps(data, indent=1, ensure_ascii=False))

    @classmethod
    def load(cls, path: str | Path) -> "Preprocessor":
        data = json.loads(Path(path).read_text())
        if data["cat_cols"] != CAT_COLS or data["num_cols"] != NUM_COLS:
            raise ValueError("preprocess.json tidak cocok dengan versi kode ini")
        pre = cls()
        pre.categories, pre.mean, pre.std = data["categories"], data["mean"], data["std"]
        return pre
