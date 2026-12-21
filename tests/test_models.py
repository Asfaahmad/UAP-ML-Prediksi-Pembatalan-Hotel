import numpy as np
import pytest
import torch

from stayguard.features import add_features, clean, split_by_time
from stayguard.models import FFNN, load_predictors
from stayguard.preprocess import Preprocessor
from stayguard.train import save_all, train_ffnn, train_tabnet, train_xgb


@pytest.fixture(scope="module")
def trained(tmp_path_factory):
    import pandas as pd
    from tests.conftest import FIXTURE

    raw = clean(pd.read_csv(FIXTURE))
    train, val, test = split_by_time(add_features(raw))
    pre = Preprocessor().fit(train)
    xgb = train_xgb(pre, train, val, {"n_estimators": 20, "max_depth": 3})
    ffnn, hist = train_ffnn(pre, train, val, {"epochs": 2, "batch_size": 64})
    tab = train_tabnet(pre, train, val, {"max_epochs": 2, "batch_size": 64, "virtual_batch_size": 32})
    out = tmp_path_factory.mktemp("models")
    save_all(out, pre, xgb, ffnn, tab, metrics={})
    return out, raw.head(40), hist  # booking mentah (sebelum add_features)


def test_ffnn_output_shape():
    m = FFNN(cat_dims=[3, 5], n_num=4)
    out = m(torch.zeros(8, 2, dtype=torch.long), torch.zeros(8, 4))
    assert out.shape == (8,)


def test_predict_proba_range(trained):
    models_dir, rows, _ = trained
    preds = load_predictors(models_dir)
    assert set(preds) == {"xgb", "ffnn", "tabnet", "ensemble"}
    for p in preds.values():
        prob = p.predict_proba(rows)
        assert prob.shape == (len(rows),)
        assert ((prob >= 0) & (prob <= 1)).all()


def test_ffnn_eval_deterministic(trained):
    models_dir, rows, _ = trained
    p = load_predictors(models_dir)["ffnn"]
    np.testing.assert_array_equal(p.predict_proba(rows), p.predict_proba(rows))


def test_history_recorded(trained):
    _, _, hist = trained
    assert len(hist["train_loss"]) == len(hist["val_loss"]) >= 1


def test_info_fields(trained):
    models_dir, _, _ = trained
    info = load_predictors(models_dir)["tabnet"].info()
    assert {"key", "name", "n_params", "size_kb"} <= set(info)
    assert info["n_params"] > 0


def test_ensemble_is_mean_of_three(trained):
    models_dir, rows, _ = trained
    p = load_predictors(models_dir)
    rata = np.mean([p[k].predict_proba(rows) for k in ("xgb", "ffnn", "tabnet")], axis=0)
    np.testing.assert_allclose(p["ensemble"].predict_proba(rows), rata, atol=1e-6)  # float32


def test_ensemble_info_sums_members(trained):
    models_dir, _, _ = trained
    p = load_predictors(models_dir)
    info = p["ensemble"].info()
    assert info["n_params"] == sum(p[k].info()["n_params"] for k in ("xgb", "ffnn", "tabnet"))
    assert info["size_kb"] > max(p[k].info()["size_kb"] for k in ("xgb", "ffnn", "tabnet"))
