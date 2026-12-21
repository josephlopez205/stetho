"""Dataset loading, subsetting, pixel-level perturbations and the test-set guard.

Images are uint8 arrays of shape (n, 28, 28). Use `flat` for scikit-learn.
"""

import json
from datetime import datetime
from pathlib import Path

import numpy as np
from medmnist import ChestMNIST, OrganAMNIST
from sklearn.model_selection import train_test_split

from src.config import DATA_DIR, RESULTS_DIR, SEED

_DATASETS = {"organ": OrganAMNIST, "chest": ChestMNIST}
TEST_PREDICTIONS = "test_predictions.npz"
TEST_LOCK = "test_lock.json"


class LockedTestSetError(RuntimeError):
    """Raised when the test images are requested outside the final evaluation."""


def _load(dataset, split):
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    ds = _DATASETS[dataset](split=split, download=True, root=str(DATA_DIR))
    y = np.asarray(ds.labels).astype(np.int64)
    return np.asarray(ds.imgs), (y.ravel() if dataset == "organ" else y)


def load_split(dataset, split):
    """Return (images, labels) for "organ" or "chest" and split "train" or "val"."""
    if split == "test":
        raise LockedTestSetError(
            "The test split is used once, in notebook G, through evaluate_test_once()."
        )
    return _load(dataset, split)


def load_labels(dataset, split):
    """Labels only. Allowed for every split, so class counts can be reported."""
    return _load(dataset, split)[1]


def evaluate_test_once(predictors, results_dir=RESULTS_DIR, loader=None):
    """Predict the OrganAMNIST test split once and save the predictions.

    `predictors` maps a model name to a function from uint8 images to class labels.
    The first call runs every model, then writes the predictions and a lock file.
    Later calls return the saved predictions and never run the models again.
    """
    results_dir = Path(results_dir)
    lock_path, pred_path = results_dir / TEST_LOCK, results_dir / TEST_PREDICTIONS
    names = list(predictors)

    if lock_path.exists():
        lock = json.loads(lock_path.read_text(encoding="utf-8"))
        if lock["models"] != names:
            raise LockedTestSetError(
                f"The test set was already used on {lock['evaluated_at']} for "
                f"{lock['models']}. It cannot be used again for {names}."
            )
        print(f"Loading saved test predictions from {lock['evaluated_at']} (not re-scored).")
        with np.load(pred_path) as saved:
            return saved["y_test"], {n: saved[f"pred_{i}"] for i, n in enumerate(names)}

    X_test, y_test = (loader or (lambda: _load("organ", "test")))()
    preds = {n: np.asarray(f(X_test)).astype(np.int64) for n, f in predictors.items()}
    for name, p in preds.items():
        if p.shape != y_test.shape:
            raise ValueError(f"{name} returned shape {p.shape}, expected {y_test.shape}")

    results_dir.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        pred_path, y_test=y_test, **{f"pred_{i}": preds[n] for i, n in enumerate(names)}
    )
    lock = {"evaluated_at": datetime.now().isoformat(timespec="seconds"), "models": names}
    lock_path.write_text(json.dumps(lock, indent=2), encoding="utf-8")
    return y_test, preds


def flat(X):
    """(n, 28, 28) uint8 -> (n, 784) float32, values still 0 to 255."""
    return X.reshape(len(X), -1).astype(np.float32)


def stratified_subset(y, n, seed=SEED):
    """Sorted indices of a class-stratified subset of size n."""
    idx, _ = train_test_split(np.arange(len(y)), train_size=n, stratify=y, random_state=seed)
    return np.sort(idx)


def random_subset(n_total, n, seed=SEED):
    """Sorted indices of a simple random subset (used for multilabel data)."""
    return np.sort(np.random.default_rng(seed).choice(n_total, size=n, replace=False))


def shift_image_batch(X, dx, dy):
    """Shift each image by (dx[i], dy[i]) pixels, repeating the edge pixels."""
    n, h, w = X.shape
    rows = np.clip(np.arange(h)[None, :] - np.asarray(dy)[:, None], 0, h - 1)
    cols = np.clip(np.arange(w)[None, :] - np.asarray(dx)[:, None], 0, w - 1)
    return X[np.arange(n)[:, None, None], rows[:, :, None], cols[:, None, :]]


def augment_with_shifts(X, y, copies=2, max_shift=2, seed=SEED):
    """Originals plus `copies` randomly shifted versions. Apply to training data only."""
    rng = np.random.default_rng(seed)
    steps = range(-max_shift, max_shift + 1)
    # Only non-zero shifts, so no copy duplicates its original.
    options = np.array([(a, b) for a in steps for b in steps if (a, b) != (0, 0)])
    Xs, ys = [X], [y]
    for _ in range(copies):
        d = options[rng.integers(len(options), size=len(X))]
        Xs.append(shift_image_batch(X, d[:, 0], d[:, 1]))
        ys.append(y)
    return np.concatenate(Xs), np.concatenate(ys)


def add_integer_noise(X, high=100, seed=SEED):
    """Add uniform integer noise from 0 to `high` inclusive, clipped to 255."""
    noise = np.random.default_rng(seed).integers(0, high + 1, size=X.shape)
    return np.clip(X.astype(np.int32) + noise, 0, 255).astype(np.uint8)


def add_gaussian_noise(X, sigma=30.0, seed=SEED):
    """Add zero-mean Gaussian noise, clipped to 0-255."""
    noise = np.random.default_rng(seed).normal(0.0, sigma, size=X.shape)
    return np.clip(np.rint(X + noise), 0, 255).astype(np.uint8)
