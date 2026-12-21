"""Export the trained networks for the Stetho website.

    .venv\\Scripts\\python.exe -m scripts.export_models

Writes serve_models/: three ONNX files, meta.json (class names, thresholds, quoted metrics)
and a few sample images. Thresholds and the label-flip experiment use the VALIDATION split
only. The test split is never loaded. Adds two rows to results/summary_table.csv.
"""

import json
import warnings
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from PIL import Image

from app.inference import Models
from src.config import (CHECKPOINT_DIR, FINDINGS, ORGANS, RECALL_TARGET, RESULTS_DIR, ROOT,
                        SEED, TARGET_INDEX)
from src.data import load_split
from src.metrics import (binary_counts, label_flip_recall, log_result,
                         precision_recall_f1_by_hand, threshold_for_recall,
                         tune_label_thresholds)
from src.models import DenoisingAutoencoder, RefinedCNN, SmallCNN, predict_raw

OUT_DIR = ROOT / "serve_models"
NETWORKS = {  # served name -> (checkpoint, constructor)
    "organ": ("refined_cnn_seed42", RefinedCNN),
    "chest": ("chest_cnn_full", lambda: SmallCNN(len(FINDINGS))),
    "denoiser": ("denoiser", DenoisingAutoencoder),
}
FLIP_RATE, TOP_FRACTION, FLIP_SEEDS = 0.05, 0.10, (42, 43, 44)
QUOTED_ROWS = [  # (part, model) rows of summary_table.csv shown on the model card
    ("G", "Refined CNN, seed 42 (final)"),
    ("G", "SVC (tuned) (final)"),
    ("F1", "CNN (full training split)"),
    ("F2", "Autoencoder denoiser"),
    ("F2", "KNN denoiser"),
]
PUBLISHED = {"model": "ResNet-18 (28)", "accuracy": 0.935, "auc": 0.997,
             "source": "MedMNIST v2 paper, Table 3"}
CAVEATS = [
    "Validation accuracy (0.941) is well above test accuracy (0.863), and the test accuracy is "
    "below the published ResNet-18 baseline (0.935).",
    "Test slices from one CT scan are correlated, so the bootstrap interval is too narrow.",
    "The validation split was used for early stopping, the liver threshold, the chest thresholds "
    "and the label-flip experiment, so numbers measured on it are optimistic.",
    "The chest model is weak (mean ROC AUC about 0.73) and its output is experimental.",
    "The denoiser was trained only on added uniform noise (0 to 100). On clean images it may "
    "make things worse.",
    "Inputs should be 28x28 crops centred on the organ, like MedMNIST. Other images are outside "
    "what the models have seen.",
]


def load_checkpoint(name, make_model):
    """Load checkpoints/<name>.pt without ever training (unlike cached_network)."""
    path = CHECKPOINT_DIR / f"{name}.pt"
    if not path.exists():
        raise FileNotFoundError(f"{path} is missing. Run the notebooks first.")
    model = make_model()
    model.load_state_dict(torch.load(path, map_location="cpu", weights_only=True)["state"])
    return model.eval()


def export_onnx(model, path):
    """Export with a dynamic batch dimension; input 'image' float (n, 1, 28, 28)."""
    model = model.cpu().eval()
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        torch.onnx.export(model, (torch.rand(2, 1, 28, 28),), str(path),
                          input_names=["image"], output_names=["output"],
                          dynamic_shapes={"x": {0: torch.export.Dim("batch")}},
                          dynamo=True, external_data=False, verbose=False)


def quoted_metrics(table_path=RESULTS_DIR / "summary_table.csv"):
    table = pd.read_csv(table_path)
    rows = []
    for part, model in QUOTED_ROWS:
        match = table[(table["part"] == part) & (table["model"] == model)]
        if match.empty:
            raise KeyError(f"{(part, model)} is not in {table_path}")
        rows.append({k: (None if pd.isna(v) else v) for k, v in match.iloc[0].items()})
    return rows


def save_samples(folder, organ_X, organ_y, chest_X, chest_Y, per_class=2, n_chest=8, seed=SEED):
    """Random validation images (not chosen for being right) as PNGs, plus a manifest."""
    folder.mkdir(parents=True, exist_ok=True)
    for old in folder.glob("*.png"):
        old.unlink()
    rng = np.random.default_rng(seed)
    manifest = []
    for c in range(len(ORGANS)):
        for j, i in enumerate(rng.choice(np.flatnonzero(organ_y == c), per_class, replace=False)):
            name = f"organ_{c:02d}_{j}.png"
            Image.fromarray(organ_X[i]).save(folder / name)
            manifest.append({"file": name, "dataset": "organ", "label": ORGANS[c]})
    for j, i in enumerate(rng.choice(len(chest_X), n_chest, replace=False)):
        name = f"chest_{j:02d}.png"
        Image.fromarray(chest_X[i]).save(folder / name)
        manifest.append({"file": name, "dataset": "chest",
                         "findings": [FINDINGS[k] for k in np.flatnonzero(chest_Y[i])]})
    return manifest


def main(out_dir=OUT_DIR):
    out_dir = Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    nets = {name: load_checkpoint(ckpt, make) for name, (ckpt, make) in NETWORKS.items()}
    for name, net in nets.items():
        export_onnx(net, out_dir / f"{name}.onnx")
        print(f"Exported {name}.onnx")

    organ_X, organ_y = load_split("organ", "val")
    chest_X, chest_Y = load_split("chest", "val")

    # The served liver flag: p(liver) from the CNN, highest threshold with 95% recall.
    torch_probs = torch.softmax(predict_raw(nets["organ"], organ_X), 1).numpy()
    is_liver = organ_y == TARGET_INDEX
    liver_threshold = float(threshold_for_recall(is_liver, torch_probs[:, TARGET_INDEX],
                                                 RECALL_TARGET))
    counts = binary_counts(is_liver, torch_probs[:, TARGET_INDEX] >= liver_threshold)
    liver_precision, liver_recall, _ = precision_recall_f1_by_hand(**counts)

    # Chest thresholds, tuned on the same validation half as notebook F.
    tune_idx, _ = np.array_split(np.random.default_rng(SEED).permutation(len(chest_X)), 2)
    chest_probs = torch.sigmoid(predict_raw(nets["chest"], chest_X[tune_idx])).numpy()
    chest_thresholds = tune_label_thresholds(chest_Y[tune_idx], chest_probs)

    samples = save_samples(out_dir / "samples", organ_X, organ_y, chest_X, chest_Y)
    meta = {
        "name": "Stetho",
        "organ": {"classes": ORGANS, "liver_index": TARGET_INDEX,
                  "liver_threshold": liver_threshold,
                  "liver_validation": {"recall": liver_recall, "precision": liver_precision,
                                       "target_recall": RECALL_TARGET}},
        "chest": {"findings": FINDINGS, "thresholds": [float(t) for t in chest_thresholds],
                  "threshold_note": "Per-finding F1-maximising thresholds, tuned on one half "
                                    "of the chest validation split."},
        "denoiser": {"training_noise": "uniform integers 0 to 100, added and clipped to 255"},
        "metrics": quoted_metrics(),
        "published_baseline": PUBLISHED,
        "caveats": CAVEATS,
        "samples": samples,
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Everything from here on uses the exported ONNX files, exactly as the website does.
    served = Models(out_dir)
    onnx_probs = served.organ_proba(organ_X)
    gap = float(np.abs(onnx_probs - torch_probs).max())
    if gap > 1e-4:
        raise RuntimeError(f"ONNX and PyTorch disagree by {gap:.2e} on validation.")
    flip = [label_flip_recall(onnx_probs, organ_y, FLIP_RATE, TOP_FRACTION, s)
            for s in FLIP_SEEDS]
    meta["label_flip_experiment"] = {
        "flip_rate": FLIP_RATE, "top_fraction": TOP_FRACTION, "seeds": list(FLIP_SEEDS),
        "recall_in_top": flip, "mean": float(np.mean(flip)), "std": float(np.std(flip)),
        "random_baseline": TOP_FRACTION,
        "description": f"{FLIP_RATE:.0%} of validation labels flipped to a random other organ; "
                       f"share of them ranked in the top {TOP_FRACTION:.0%} by suspect score.",
    }
    (out_dir / "meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    log_result("Deploy", "Refined CNN (liver, 95% recall)",
               hyperparameters=f"threshold={liver_threshold:.4g}", data="validation",
               metric="precision at 95% recall", score=liver_precision)
    log_result("Deploy", "Refined CNN label-flip audit",
               hyperparameters=f"{FLIP_RATE:.0%} flipped, top {TOP_FRACTION:.0%}, "
                               f"seeds {list(FLIP_SEEDS)}",
               data="validation", metric=f"share of flipped labels in top {TOP_FRACTION:.0%}",
               score=float(np.mean(flip)), std=float(np.std(flip)))

    print(f"ONNX vs PyTorch, largest probability gap on validation: {gap:.2e}")
    print(f"Liver threshold {liver_threshold:.4g}: recall {liver_recall:.3f}, "
          f"precision {liver_precision:.3f} (validation)")
    print(f"Label-flip audit: {np.mean(flip):.3f} ± {np.std(flip):.3f} of flipped labels in "
          f"the top {TOP_FRACTION:.0%} (random ordering: {TOP_FRACTION:.2f})")
    print(f"Wrote {out_dir}")


if __name__ == "__main__":
    main()
