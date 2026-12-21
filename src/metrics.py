"""Hand-computed metrics, manual cross-validation, statistics and the results table."""

import numpy as np
import pandas as pd
from sklearn.base import clone
from sklearn.metrics import (accuracy_score, balanced_accuracy_score, f1_score, hamming_loss,
                             roc_auc_score)
from sklearn.model_selection import StratifiedKFold
from statsmodels.stats.contingency_tables import mcnemar

from src.config import N_SPLITS, RESULTS_DIR, SEED

RESULT_COLUMNS = ["part", "model", "hyperparameters", "data", "metric", "score", "std",
                  "test_accuracy", "test_ci_low", "test_ci_high"]


def binary_counts(y_true, y_pred):
    """TN, FP, FN and TP, counted directly."""
    t, p = np.asarray(y_true).astype(bool), np.asarray(y_pred).astype(bool)
    return {"tn": int((~t & ~p).sum()), "fp": int((~t & p).sum()),
            "fn": int((t & ~p).sum()), "tp": int((t & p).sum())}


def precision_recall_f1_by_hand(tn, fp, fn, tp):
    """Precision, recall and F1 from the four counts (0 when undefined)."""
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return precision, recall, f1


def manual_cv_accuracy(estimator, X, y, n_splits=N_SPLITS):
    """Stratified K-fold accuracy, written out. Matches cross_val_score(cv=n_splits)."""
    scores = []
    for train_idx, val_idx in StratifiedKFold(n_splits=n_splits).split(X, y):
        model = clone(estimator)
        model.fit(X[train_idx], y[train_idx])
        scores.append(np.mean(model.predict(X[val_idx]) == y[val_idx]))
    return np.array(scores)


def threshold_for_recall(y_true, scores, target):
    """Highest threshold t such that predicting `score >= t` gives recall >= target."""
    positives = np.sort(np.asarray(scores)[np.asarray(y_true).astype(bool)])[::-1]
    needed = max(int(np.ceil(target * len(positives) - 1e-9)), 1)
    return positives[needed - 1]


def subsample_positives(y_true, rate, rng):
    """Indices keeping all negatives and enough positives for prevalence `rate`."""
    y = np.asarray(y_true).astype(bool)
    pos, neg = np.flatnonzero(y), np.flatnonzero(~y)
    n_pos = max(int(round(rate * len(neg) / (1 - rate))), 1)
    if n_pos > len(pos):
        raise ValueError("The requested prevalence is higher than the original one.")
    return np.concatenate([neg, rng.choice(pos, size=n_pos, replace=False)])


def multiclass_scores(y_true, y_pred):
    return {"accuracy": accuracy_score(y_true, y_pred),
            "balanced_accuracy": balanced_accuracy_score(y_true, y_pred),
            "macro_f1": f1_score(y_true, y_pred, average="macro")}


def bootstrap_accuracy_ci(y_true, y_pred, n_boot=5000, level=0.95, seed=SEED):
    """Percentile bootstrap interval for accuracy, resampling images."""
    correct = (np.asarray(y_true) == np.asarray(y_pred)).astype(np.float64)
    rng = np.random.default_rng(seed)
    n = len(correct)
    means = np.array([correct[rng.integers(n, size=n)].mean() for _ in range(n_boot)])
    tail = (1 - level) / 2
    low, high = np.quantile(means, [tail, 1 - tail])
    return float(low), float(high)


def mcnemar_test(y_true, pred_a, pred_b):
    """McNemar's test on paired predictions: the 2x2 table, statistic and p-value.

    Rows are model A (right, wrong) and columns are model B (right, wrong).
    """
    a = np.asarray(pred_a) == np.asarray(y_true)
    b = np.asarray(pred_b) == np.asarray(y_true)
    table = np.array([[np.sum(a & b), np.sum(a & ~b)], [np.sum(~a & b), np.sum(~a & ~b)]])
    exact = bool(table[0, 1] + table[1, 0] < 25)
    result = mcnemar(table, exact=exact, correction=True)
    return {"table": table, "statistic": float(result.statistic), "p_value": float(result.pvalue)}


def top_confused_pairs(cm, k=3):
    """The k most confused class pairs (a, b, count), adding both error directions."""
    cm = np.asarray(cm)
    both = np.triu(cm + cm.T, k=1)
    order = np.argsort(both, axis=None)[::-1][:k]
    return [(int(i), int(j), int(both[i, j]))
            for i, j in zip(*np.unravel_index(order, cm.shape))]


def per_label_auc(Y_true, Y_prob):
    """ROC AUC per label; NaN where only one class is present."""
    return np.array([roc_auc_score(Y_true[:, j], Y_prob[:, j])
                     if 0 < Y_true[:, j].sum() < len(Y_true) else np.nan
                     for j in range(Y_true.shape[1])])


def tune_label_thresholds(Y_true, Y_prob, grid_size=50):
    """Per-label threshold maximising F1. Tune and score on different images."""
    out = np.zeros(Y_true.shape[1])
    for j in range(Y_true.shape[1]):
        candidates = np.unique(np.quantile(Y_prob[:, j], np.linspace(0.02, 0.999, grid_size)))
        f1s = [f1_score(Y_true[:, j], Y_prob[:, j] >= t, zero_division=0) for t in candidates]
        out[j] = candidates[int(np.argmax(f1s))]
    return out


def multilabel_scores(Y_true, Y_prob, thresholds=0.5):
    Y_pred = (Y_prob >= thresholds).astype(int)
    return {"mean_auc": float(np.nanmean(per_label_auc(Y_true, Y_prob))),
            "macro_f1": f1_score(Y_true, Y_pred, average="macro", zero_division=0),
            "micro_f1": f1_score(Y_true, Y_pred, average="micro", zero_division=0),
            "hamming_loss": hamming_loss(Y_true, Y_pred),
            "exact_match": accuracy_score(Y_true, Y_pred)}


def label_flip_recall(probs, y, rate=0.05, top_fraction=0.10, seed=SEED):
    """Share of deliberately wrong labels that a suspect-score ranking puts near the top.

    Flips `rate` of the labels in `y` to a random other class, scores every image by
    1 - probs[i, given label] and returns the share of flipped images that land in the top
    `top_fraction` of the ranking. A random ranking would find about `top_fraction` of them.
    """
    probs, y = np.asarray(probs), np.asarray(y)
    n, k = probs.shape
    rng = np.random.default_rng(seed)
    flipped = rng.choice(n, size=max(int(round(rate * n)), 1), replace=False)
    given = y.copy()
    given[flipped] = (y[flipped] + rng.integers(1, k, size=len(flipped))) % k
    suspect = 1 - probs[np.arange(n), given]
    top = np.argsort(-suspect, kind="stable")[: int(np.ceil(top_fraction * n))]
    return float(np.isin(flipped, top).mean())


def mse_psnr(clean, restored):
    """Overall MSE on the 0-255 scale, and PSNR averaged over images."""
    diff = clean.astype(np.float64) - restored.astype(np.float64)
    per_image = (diff ** 2).reshape(len(diff), -1).mean(axis=1)
    psnr = 10 * np.log10(255.0 ** 2 / np.maximum(per_image, 1e-12))
    return float(per_image.mean()), float(psnr.mean())


def log_result(part, model, results_dir=RESULTS_DIR, **fields):
    """Insert or replace one row of results/summary_table.csv, keyed by (part, model)."""
    unknown = set(fields) - set(RESULT_COLUMNS)
    if unknown:
        raise ValueError(f"Unknown columns: {sorted(unknown)}")
    results_dir.mkdir(parents=True, exist_ok=True)
    path = results_dir / "summary_table.csv"
    rows = pd.read_csv(path).to_dict("records") if path.exists() else []
    rows = [r for r in rows if (r["part"], r["model"]) != (part, model)]
    rows.append({"part": part, "model": model, **fields})
    table = pd.DataFrame(rows, columns=RESULT_COLUMNS)
    table = table.sort_values("part", kind="stable").reset_index(drop=True)
    table.to_csv(path, index=False)
    return table
