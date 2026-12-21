"""Definisi FFNN dan pembungkus prediktor yang seragam untuk XGBoost, FFNN, dan TabNet.

Semua prediktor menerima booking mentah (kolom dataset tanpa kolom bocor)
dan mengembalikan peluang batal.
"""
import json
import time
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn

from .features import add_features
from .preprocess import Preprocessor


def emb_dim(n: int) -> int:
    return min(50, (n + 1) // 2)


class FFNN(nn.Module):
    """Embedding per kolom kategori + fitur numerik -> MLP -> logit."""

    def __init__(self, cat_dims: list[int], n_num: int,
                 hidden: tuple[int, ...] = (256, 128, 64), dropout: float = 0.3) -> None:
        super().__init__()
        self.config = {"cat_dims": list(cat_dims), "n_num": n_num,
                       "hidden": list(hidden), "dropout": dropout}
        self.embs = nn.ModuleList(nn.Embedding(n, emb_dim(n)) for n in cat_dims)
        width = sum(emb_dim(n) for n in cat_dims) + n_num
        layers: list[nn.Module] = []
        for h in hidden:
            layers += [nn.Linear(width, h), nn.BatchNorm1d(h), nn.ReLU(), nn.Dropout(dropout)]
            width = h
        layers.append(nn.Linear(width, 1))
        self.mlp = nn.Sequential(*layers)

    def forward(self, x_cat: torch.Tensor, x_num: torch.Tensor) -> torch.Tensor:
        parts = [e(x_cat[:, i]) for i, e in enumerate(self.embs)] + [x_num]
        return self.mlp(torch.cat(parts, dim=1)).squeeze(1)


class _Base:
    key = ""
    name = ""
    file = ""

    def __init__(self, models_dir: Path, pre: Preprocessor, metrics: dict) -> None:
        self.dir = Path(models_dir)
        self.pre = pre
        self.metrics = metrics.get(self.key, {})
        self.last_ms: float | None = None

    def predict_proba(self, df: pd.DataFrame) -> np.ndarray:
        t0 = time.perf_counter()
        prob = np.clip(self._proba(add_features(df)), 0.0, 1.0).astype(float)
        self.last_ms = (time.perf_counter() - t0) * 1000
        return prob

    def _proba(self, feats: pd.DataFrame) -> np.ndarray:  # pragma: no cover
        raise NotImplementedError

    def n_params(self) -> int:  # pragma: no cover
        raise NotImplementedError

    def info(self) -> dict:
        return {"key": self.key, "name": self.name, "n_params": int(self.n_params()),
                "size_kb": round((self.dir / self.file).stat().st_size / 1024, 1),
                "last_ms": None if self.last_ms is None else round(self.last_ms, 2),
                **{k: v for k, v in self.metrics.items() if k not in ("n_params", "size_kb")}}


class XGBPredictor(_Base):
    key, name, file = "xgb", "XGBoost (baseline)", "xgb.json"

    def __init__(self, *a) -> None:
        super().__init__(*a)
        import xgboost as xgb
        self.booster = xgb.Booster()
        self.booster.load_model(str(self.dir / self.file))
        self._dm = xgb.DMatrix

    def _proba(self, feats):
        return self.booster.predict(self._dm(self.pre.transform_onehot(feats)))

    def n_params(self):
        # jumlah simpul di seluruh pohon
        return sum(t.count('"split_condition"') + t.count('"leaf"')
                   for t in self.booster.get_dump(dump_format="json"))


class FFNNPredictor(_Base):
    key, name, file = "ffnn", "Feedforward Neural Network", "ffnn.pt"

    def __init__(self, *a) -> None:
        super().__init__(*a)
        ckpt = torch.load(self.dir / self.file, map_location="cpu", weights_only=True)
        cfg = ckpt["config"]
        self.model = FFNN(cfg["cat_dims"], cfg["n_num"], tuple(cfg["hidden"]), cfg["dropout"])
        self.model.load_state_dict(ckpt["state_dict"])
        self.model.eval()

    def _proba(self, feats):
        with torch.no_grad():
            logits = self.model(torch.from_numpy(self.pre.transform_cat(feats)),
                                torch.from_numpy(self.pre.transform_num(feats)))
        return torch.sigmoid(logits).numpy()

    def n_params(self):
        return sum(p.numel() for p in self.model.parameters())


def tabnet_matrix(pre: Preprocessor, feats: pd.DataFrame) -> np.ndarray:
    """Kolom kategori (indeks) di depan, lalu numerik."""
    return np.hstack([pre.transform_cat(feats).astype(np.float32), pre.transform_num(feats)])


class TabNetPredictor(_Base):
    key, name, file = "tabnet", "TabNet", "tabnet.zip"

    def __init__(self, *a) -> None:
        super().__init__(*a)
        from pytorch_tabnet.tab_model import TabNetClassifier
        self.model = TabNetClassifier()
        self.model.load_model(str(self.dir / self.file))
        self.model.network.eval()
        # Ghost BatchNorm memecah batch per virtual_batch_size; di mode eval statistiknya
        # tetap (running mean/var), jadi potongan besar memberi hasil sama dan jauh lebih cepat.
        for m in self.model.network.modules():
            if hasattr(m, "virtual_batch_size"):
                m.virtual_batch_size = 1 << 20

    def _proba(self, feats):
        x = torch.from_numpy(tabnet_matrix(self.pre, feats)).to(self.model.device)
        with torch.no_grad():
            logits, _ = self.model.network(x)
        return torch.softmax(logits, dim=1)[:, 1].cpu().numpy()

    def n_params(self):
        return sum(p.numel() for p in self.model.network.parameters())

    def masks(self, df: pd.DataFrame) -> np.ndarray:
        """Bobot perhatian TabNet per fitur (dijumlah lintas step)."""
        explain, _ = self.model.explain(tabnet_matrix(self.pre, add_features(df)))
        return explain


class EnsemblePredictor(_Base):
    """Rata-rata peluang ketiga model (sama dengan 'Ensemble' di notebook evaluasi)."""
    key, name = "ensemble", "Ensemble"

    def __init__(self, models_dir: Path, pre: Preprocessor, metrics: dict, anggota: list[_Base]) -> None:
        super().__init__(models_dir, pre, metrics)
        self.anggota = anggota

    def _proba(self, feats):
        return np.mean([np.clip(m._proba(feats), 0.0, 1.0) for m in self.anggota], axis=0)

    def n_params(self):
        return sum(m.n_params() for m in self.anggota)

    def info(self) -> dict:
        size = sum((m.dir / m.file).stat().st_size for m in self.anggota) / 1024
        return {"key": self.key, "name": self.name, "n_params": int(self.n_params()),
                "size_kb": round(size, 1),
                "infer_ms": round(sum(m.metrics.get("infer_ms", 0) for m in self.anggota), 2),
                "last_ms": None if self.last_ms is None else round(self.last_ms, 2),
                **{k: v for k, v in self.metrics.items() if k not in ("n_params", "size_kb")}}


def load_predictors(models_dir: str | Path) -> dict[str, _Base]:
    models_dir = Path(models_dir)
    pre = Preprocessor.load(models_dir / "preprocess.json")
    mpath = models_dir / "metrics.json"
    metrics = json.loads(mpath.read_text()) if mpath.exists() else {}
    preds = [cls(models_dir, pre, metrics) for cls in (XGBPredictor, FFNNPredictor, TabNetPredictor)]
    preds.append(EnsemblePredictor(models_dir, pre, metrics, list(preds)))
    return {p.key: p for p in preds}
