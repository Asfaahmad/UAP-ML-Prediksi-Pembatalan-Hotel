import time

import pytest

from stayguard.explain import EXPLAIN_FEATURES, FEATURE_LABELS, explain_row
from stayguard.models import load_predictors
from tests.test_models import trained  # noqa: F401  (fixture model terlatih kecil)


@pytest.fixture(scope="module")
def setup(trained):  # noqa: F811
    models_dir, rows, _ = trained
    return load_predictors(models_dir), rows.iloc[[0]], rows


def test_labels_indonesian():
    assert set(EXPLAIN_FEATURES) <= set(FEATURE_LABELS)


@pytest.mark.parametrize("key", ["xgb", "ffnn", "tabnet"])
def test_shap_additivity(setup, key):
    preds, row, bg = setup
    out = explain_row(preds[key], row, bg)
    total = out["base"] + sum(f["shap"] for f in out["faktor"])
    assert total == pytest.approx(out["prob"], abs=0.02)
    assert out["prob"] == pytest.approx(float(preds[key].predict_proba(row)[0]), abs=1e-6)


def test_sorted_by_magnitude(setup):
    preds, row, bg = setup
    f = explain_row(preds["xgb"], row, bg)["faktor"]
    mags = [abs(x["shap"]) for x in f]
    assert mags == sorted(mags, reverse=True)
    assert {"fitur", "label", "nilai", "shap"} <= set(f[0])


def test_explain_under_2s(setup):
    preds, row, bg = setup
    for p in preds.values():
        explain_row(p, row, bg)  # pemanasan
        t0 = time.perf_counter()
        explain_row(p, row, bg)
        assert time.perf_counter() - t0 < 2.0, p.key
