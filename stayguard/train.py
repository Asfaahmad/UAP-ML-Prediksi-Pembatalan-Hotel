"""Fungsi training yang dipanggil notebook Colab (dan dites di sini)."""
import copy
import json
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn

from .features import TARGET
from .models import FFNN, tabnet_matrix
from .preprocess import CAT_COLS, Preprocessor

SEED = 42


def set_seed(seed: int = SEED) -> None:
    np.random.seed(seed)
    torch.manual_seed(seed)


def train_xgb(pre: Preprocessor, train: pd.DataFrame, val: pd.DataFrame, params: dict):
    import xgboost as xgb
    p = {"n_estimators": 600, "max_depth": 6, "learning_rate": 0.05, "subsample": 0.9,
         "colsample_bytree": 0.8, "eval_metric": "logloss", "early_stopping_rounds": 50,
         "random_state": SEED, "n_jobs": -1, **params}
    model = xgb.XGBClassifier(**p)
    model.fit(pre.transform_onehot(train), train[TARGET],
              eval_set=[(pre.transform_onehot(val), val[TARGET])], verbose=False)
    return model


def _tensors(pre, df):
    return (torch.from_numpy(pre.transform_cat(df)), torch.from_numpy(pre.transform_num(df)),
            torch.tensor(df[TARGET].to_numpy(), dtype=torch.float32))


def train_ffnn(pre: Preprocessor, train: pd.DataFrame, val: pd.DataFrame, params: dict):
    """Mengembalikan (model terbaik menurut val loss, riwayat loss per epoch)."""
    p = {"epochs": 40, "batch_size": 512, "lr": 1e-3, "weight_decay": 1e-4,
         "hidden": (256, 128, 64), "dropout": 0.3, "patience": 5, **params}
    set_seed()
    model = FFNN(pre.cat_dims, len(pre.mean), tuple(p["hidden"]), p["dropout"])
    opt = torch.optim.AdamW(model.parameters(), lr=p["lr"], weight_decay=p["weight_decay"])
    loss_fn = nn.BCEWithLogitsLoss()
    tc, tn, ty = _tensors(pre, train)
    vc, vn, vy = _tensors(pre, val)
    hist = {"train_loss": [], "val_loss": []}
    best, best_loss, bad = copy.deepcopy(model.state_dict()), float("inf"), 0
    g = torch.Generator().manual_seed(SEED)
    for _ in range(p["epochs"]):
        model.train()
        order = torch.randperm(len(ty), generator=g)
        total = 0.0
        for i in range(0, len(ty), p["batch_size"]):
            idx = order[i:i + p["batch_size"]]
            if len(idx) < 2:  # BatchNorm butuh >1 baris
                continue
            opt.zero_grad()
            loss = loss_fn(model(tc[idx], tn[idx]), ty[idx])
            loss.backward()
            opt.step()
            total += loss.item() * len(idx)
        model.eval()
        with torch.no_grad():
            vloss = loss_fn(model(vc, vn), vy).item()
        hist["train_loss"].append(total / len(ty))
        hist["val_loss"].append(vloss)
        if vloss < best_loss - 1e-5:
            best, best_loss, bad = copy.deepcopy(model.state_dict()), vloss, 0
        else:
            bad += 1
            if bad >= p["patience"]:
                break
    model.load_state_dict(best)
    model.eval()
    return model, hist


def train_tabnet(pre: Preprocessor, train: pd.DataFrame, val: pd.DataFrame, params: dict):
    from pytorch_tabnet.tab_model import TabNetClassifier
    p = {"n_d": 16, "n_a": 16, "n_steps": 4, "gamma": 1.5, "lambda_sparse": 1e-4,
         "max_epochs": 60, "patience": 8, "batch_size": 2048, "virtual_batch_size": 256,
         "lr": 2e-2, **params}
    fit_keys = ("max_epochs", "patience", "batch_size", "virtual_batch_size")
    model = TabNetClassifier(
        n_d=p["n_d"], n_a=p["n_a"], n_steps=p["n_steps"], gamma=p["gamma"],
        lambda_sparse=p["lambda_sparse"], cat_idxs=list(range(len(CAT_COLS))),
        cat_dims=pre.cat_dims, cat_emb_dim=[min(10, (d + 1) // 2) for d in pre.cat_dims],
        optimizer_params={"lr": p["lr"]}, seed=SEED, verbose=0)
    model.fit(tabnet_matrix(pre, train), train[TARGET].to_numpy(),
              eval_set=[(tabnet_matrix(pre, val), val[TARGET].to_numpy())],
              eval_metric=["logloss"], **{k: p[k] for k in fit_keys})
    return model


def save_all(out: str | Path, pre: Preprocessor, xgb_model, ffnn: FFNN, tabnet, metrics: dict) -> None:
    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    pre.save(out / "preprocess.json")
    xgb_model.get_booster().save_model(str(out / "xgb.json"))
    torch.save({"config": ffnn.config, "state_dict": ffnn.state_dict()}, out / "ffnn.pt")
    tabnet.save_model(str(out / "tabnet"))  # menulis tabnet.zip
    (out / "metrics.json").write_text(json.dumps(metrics, indent=1))
