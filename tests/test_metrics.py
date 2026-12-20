import numpy as np
import pytest

from stayguard.metrics import evaluate


def test_evaluate_perfect():
    y = np.array([0, 0, 1, 1])
    m = evaluate(y, np.array([0.1, 0.2, 0.8, 0.9]))
    assert m["roc_auc"] == 1.0 and m["f1"] == 1.0 and m["accuracy"] == 1.0
    assert m["confusion"] == [[2, 0], [0, 2]]


def test_evaluate_threshold_changes_recall():
    y = np.array([0, 1, 1, 1])
    p = np.array([0.1, 0.4, 0.6, 0.9])
    assert evaluate(y, p, 0.5)["recall"] == pytest.approx(2 / 3)
    assert evaluate(y, p, 0.3)["recall"] == 1.0


def test_evaluate_brier():
    m = evaluate(np.array([0, 1]), np.array([0.0, 0.5]))
    assert m["brier"] == pytest.approx(0.125)
