"""Metrik evaluasi klasifikasi biner (kelas positif = booking batal)."""
import numpy as np
from sklearn import metrics as skm


def evaluate(y_true: np.ndarray, prob: np.ndarray, threshold: float = 0.5) -> dict:
    y_true = np.asarray(y_true).astype(int)
    prob = np.asarray(prob, dtype=float)
    pred = (prob >= threshold).astype(int)
    return {
        "roc_auc": float(skm.roc_auc_score(y_true, prob)),
        "pr_auc": float(skm.average_precision_score(y_true, prob)),
        "f1": float(skm.f1_score(y_true, pred, zero_division=0)),
        "precision": float(skm.precision_score(y_true, pred, zero_division=0)),
        "recall": float(skm.recall_score(y_true, pred, zero_division=0)),
        "accuracy": float(skm.accuracy_score(y_true, pred)),
        "brier": float(skm.brier_score_loss(y_true, prob)),
        "threshold": float(threshold),
        "confusion": skm.confusion_matrix(y_true, pred, labels=[0, 1]).tolist(),
    }
