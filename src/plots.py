"""Figures. Every function returns the Matplotlib figure; use `save` to write it."""

import matplotlib.pyplot as plt
import numpy as np
from matplotlib.colors import LinearSegmentedColormap
from sklearn.metrics import (average_precision_score, precision_recall_curve, roc_auc_score,
                             roc_curve)

from src.config import FIGURES_DIR, ORGANS, SEED

# Colour-blind-safe order. Line styles repeat the same information without colour.
COLORS = ["#257de0", "#f47230", "#00b894"]
STYLES = ["-", "--", "-."]
INK, MUTED, GRID = "#191919", "#666666", "#e4e4e4"
BLUES = LinearSegmentedColormap.from_list(
    "blues", ["#ffffff", "#cce3fd", "#84b9f3", "#338ced", "#1b64be", "#0e3d7e"])

plt.rcParams.update({
    "figure.dpi": 110, "savefig.dpi": 200, "savefig.bbox": "tight",
    "axes.spines.top": False, "axes.spines.right": False, "axes.edgecolor": MUTED,
    "axes.grid": True, "axes.axisbelow": True, "grid.color": GRID, "grid.linewidth": 0.8,
    "axes.titlesize": 11, "axes.titlecolor": INK, "axes.labelcolor": MUTED,
    "xtick.color": MUTED, "ytick.color": MUTED, "text.color": INK,
    "lines.linewidth": 2, "legend.frameon": False,
})


def save(fig, name):
    FIGURES_DIR.mkdir(parents=True, exist_ok=True)
    fig.savefig(FIGURES_DIR / f"{name}.png")


def _show(ax, image):
    ax.imshow(image, cmap="gray", vmin=0, vmax=255)
    ax.set_xticks([])
    ax.set_yticks([])
    ax.grid(False)
    ax.spines[:].set_visible(False)


def image_rows(rows, row_labels, title=None, size=1.0):
    """One row of images per entry of `rows`."""
    n_cols = max(1, max(len(r) for r in rows))
    fig, axes = plt.subplots(len(rows), n_cols, squeeze=False, layout="constrained",
                             figsize=(n_cols * size + 1.6, len(rows) * size + 0.4))
    for i, (images, label) in enumerate(zip(rows, row_labels)):
        for j in range(n_cols):
            if j < len(images):
                _show(axes[i, j], images[j])
            else:
                axes[i, j].set_xticks([])
                axes[i, j].set_yticks([])
                axes[i, j].spines[:].set_visible(False)
        axes[i, 0].set_ylabel(label, rotation=0, ha="right", va="center", color=INK)
    if title:
        fig.suptitle(title)
    return fig


def labelled_images(images, labels, n_cols=6, title=None, size=1.5):
    """A grid of images with one caption each."""
    n_rows = int(np.ceil(len(images) / n_cols))
    fig, axes = plt.subplots(n_rows, n_cols, squeeze=False, layout="constrained",
                             figsize=(n_cols * size, n_rows * size + 0.4))
    for ax in axes.flat[len(images):]:
        ax.axis("off")
    for ax, image, label in zip(axes.flat, images, labels):
        _show(ax, image)
        ax.set_title(label, fontsize=9)
    if title:
        fig.suptitle(title)
    return fig


def bars(values, labels, xlabel, title, fmt="{:,.0f}"):
    """Horizontal bars with the value at the end of each bar."""
    fig, ax = plt.subplots(figsize=(7, 0.32 * len(labels) + 1), layout="constrained")
    drawn = ax.barh(np.arange(len(labels)), values, height=0.65, color=COLORS[0])
    ax.bar_label(drawn, [fmt.format(v) for v in values], padding=3, color=INK, fontsize=9)
    ax.set_yticks(np.arange(len(labels)), labels)
    ax.invert_yaxis()
    ax.grid(axis="y", visible=False)
    ax.margins(x=0.12)
    ax.set(xlabel=xlabel, title=title)
    return fig


def heatmap(matrix, labels, title, ax=None, fmt="{:.0f}", xlabel="Predicted", ylabel="True"):
    """Annotated single-hue heatmap. Cells that would print as zero are left blank."""
    if ax is None:
        _, ax = plt.subplots(figsize=(0.55 * len(labels) + 2, 0.5 * len(labels) + 1.5),
                             layout="constrained")
    matrix = np.asarray(matrix, dtype=float)
    top = np.nanmax(matrix) or 1.0
    ax.imshow(matrix, cmap=BLUES, vmin=0, vmax=top)
    ax.set_xticks(range(len(labels)), labels, rotation=45, ha="right", fontsize=8)
    ax.set_yticks(range(len(labels)), labels, fontsize=8)
    ax.grid(False)
    ax.spines[:].set_visible(False)
    for (i, j), v in np.ndenumerate(matrix):
        if np.isfinite(v) and fmt.format(v) != fmt.format(0):
            ax.text(j, i, fmt.format(v), ha="center", va="center", fontsize=7,
                    color="white" if v > 0.55 * top else INK)
    ax.set(xlabel=xlabel, ylabel=ylabel, title=title)
    return ax.figure


def confusion_views(cm, labels=ORGANS, title=""):
    """Raw counts, row percentages, and row percentages without the diagonal."""
    cm = np.asarray(cm)
    share = 100 * cm / cm.sum(axis=1, keepdims=True)
    errors = share.copy()
    np.fill_diagonal(errors, 0)
    fig, axes = plt.subplots(1, 3, figsize=(19, 6.4), layout="constrained")
    heatmap(cm, labels, "Counts", axes[0])
    heatmap(share, labels, "Share of true class (%)", axes[1], fmt="{:.1f}")
    heatmap(errors, labels, "Errors only (% of true class)", axes[2], fmt="{:.1f}")
    fig.suptitle(title)
    return fig


def confusion_examples(X, y_true, y_pred, a, b, names=ORGANS, n=5, seed=SEED):
    """Example images from the four cells of a class pair."""
    rng = np.random.default_rng(seed)
    rows, labels = [], []
    for t, p in [(a, a), (a, b), (b, a), (b, b)]:
        idx = np.flatnonzero((y_true == t) & (y_pred == p))
        rows.append(X[rng.choice(idx, size=min(n, len(idx)), replace=False)])
        labels.append(f"true {names[t]}\npred {names[p]}\n(n={len(idx)})")
    return image_rows(rows, labels, f"{names[a]} and {names[b]}", size=1.2)


def threshold_curves(y_true, scores_by_model):
    """Precision and recall against threshold, one panel per model."""
    fig, axes = plt.subplots(1, len(scores_by_model), squeeze=False, layout="constrained",
                             figsize=(5.5 * len(scores_by_model), 3.8))
    for ax, (name, scores) in zip(axes[0], scores_by_model.items()):
        precision, recall, thresholds = precision_recall_curve(y_true, scores)
        n = len(thresholds)
        ax.plot(thresholds, precision[:n], COLORS[0], label="precision")
        ax.plot(thresholds, recall[:n], COLORS[1], ls="--", label="recall")
        ax.set_xlim(np.quantile(scores, [0.001, 0.999]))
        ax.set(xlabel="Threshold", ylabel="Score", title=name, ylim=(0, 1.02))
        ax.legend()
    return fig


def pr_curves(y_true, scores_by_model, points=None, title="Precision against recall", ax=None):
    """PR curves. `points` maps a model name to a (recall, precision) marker."""
    if ax is None:
        _, ax = plt.subplots(figsize=(5.5, 4.5), layout="constrained")
    for i, (name, scores) in enumerate(scores_by_model.items()):
        precision, recall, _ = precision_recall_curve(y_true, scores)
        ax.plot(recall, precision, COLORS[i], ls=STYLES[i],
                label=f"{name} (AP {average_precision_score(y_true, scores):.3f})")
        if points and name in points:
            ax.plot(*points[name], "o", ms=9, color=COLORS[i], mec="white", mew=2)
    ax.axhline(np.mean(y_true), color=MUTED, lw=1, ls=":", label="no skill")
    ax.set(xlabel="Recall", ylabel="Precision", title=title, xlim=(0, 1.01), ylim=(0, 1.02))
    ax.legend(loc="lower left")
    return ax.figure


def roc_curves(y_true, scores_by_model, points=None, title="ROC curve", ax=None):
    """ROC curves. `points` maps a model name to a (false positive rate, recall) marker."""
    if ax is None:
        _, ax = plt.subplots(figsize=(5.5, 4.5), layout="constrained")
    for i, (name, scores) in enumerate(scores_by_model.items()):
        fpr, tpr, _ = roc_curve(y_true, scores)
        ax.plot(fpr, tpr, COLORS[i], ls=STYLES[i],
                label=f"{name} (AUC {roc_auc_score(y_true, scores):.3f})")
        if points and name in points:
            ax.plot(*points[name], "o", ms=9, color=COLORS[i], mec="white", mew=2)
    ax.plot([0, 1], [0, 1], color=MUTED, lw=1, ls=":", label="no skill")
    ax.set(xlabel="False positive rate", ylabel="Recall (true positive rate)", title=title,
           xlim=(-0.01, 1), ylim=(0, 1.02))
    ax.legend(loc="lower right")
    return ax.figure


def training_curves(histories, metrics=("loss", "accuracy")):
    """Training (solid) and validation (dashed) curves, one colour per run."""
    fig, axes = plt.subplots(1, len(metrics), squeeze=False, layout="constrained",
                             figsize=(5.5 * len(metrics), 3.8))
    for ax, metric in zip(axes[0], metrics):
        for i, (name, h) in enumerate(histories.items()):
            prefix = f"{name}, " if len(histories) > 1 else ""
            ax.plot(h["epoch"], h[f"train_{metric}"], COLORS[i], label=f"{prefix}train")
            ax.plot(h["epoch"], h[f"val_{metric}"], COLORS[i], ls="--",
                    label=f"{prefix}validation")
        ax.set(xlabel="Epoch", ylabel=metric.capitalize())
        ax.legend()
    return fig
