"""Shared settings: paths, seeds, subset sizes and the personalised target organ."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
RESULTS_DIR = ROOT / "results"
FIGURES_DIR = RESULTS_DIR / "figures"
CHECKPOINT_DIR = ROOT / "checkpoints"

SEED = 42
N_SPLITS = 3
RECALL_TARGET = 0.95

TARGET_INDEX = 6  # last digit of the student ID

ORGANS = [
    "bladder", "femur-left", "femur-right", "heart", "kidney-left", "kidney-right",
    "liver", "lung-left", "lung-right", "pancreas", "spleen",
]
TARGET_ORGAN = ORGANS[TARGET_INDEX]
LEFT_RIGHT_PAIRS = [(1, 2), (4, 5), (7, 8)]

FINDINGS = [
    "atelectasis", "cardiomegaly", "effusion", "infiltration", "mass", "nodule",
    "pneumonia", "pneumothorax", "consolidation", "edema", "emphysema", "fibrosis",
    "pleural", "hernia",
]

N_ORGAN_SUBSET = 10_000   # training images for kernel SVMs and grid search
N_CHEST_SUBSET = 20_000   # training images for the classical multilabel models
N_DENOISE_TRAIN = 10_000  # noisy/clean pairs for both denoisers
N_DENOISE_VAL = 2_000     # validation images used to score the denoisers
