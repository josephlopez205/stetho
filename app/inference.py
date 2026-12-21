"""ONNX inference and label-QA logic. Needs only numpy and onnxruntime, not PyTorch."""

import json
from pathlib import Path

import numpy as np
import onnxruntime as ort

from app.preprocess import to_input

MODEL_FILES = {"organ": "organ.onnx", "chest": "chest.onnx", "denoiser": "denoiser.onnx"}
BATCH = 256


def softmax(logits):
    z = logits - logits.max(axis=1, keepdims=True)
    e = np.exp(z)
    return e / e.sum(axis=1, keepdims=True)


def sigmoid(logits):
    return 1.0 / (1.0 + np.exp(-logits))


def suspect_scores(probs, given):
    """1 - the model's probability of the given label. High means the label looks wrong."""
    probs, given = np.asarray(probs), np.asarray(given)
    return 1.0 - probs[np.arange(len(given)), given]


def rank_suspects(probs, given):
    """Indices ordered from most to least suspect, ties kept in upload order."""
    return np.argsort(-suspect_scores(probs, given), kind="stable")


def uniform_noise(images, high=100, seed=0):
    """The denoiser's training noise: uniform integers 0..high added, clipped to 255."""
    noise = np.random.default_rng(seed).integers(0, high + 1, size=np.shape(images))
    return np.clip(np.asarray(images, dtype=np.int32) + noise, 0, 255).astype(np.uint8)


class Models:
    """The three exported networks and their metadata, loaded from one folder."""

    def __init__(self, folder):
        folder = Path(folder)
        missing = [f for f in ["meta.json", *MODEL_FILES.values()] if not (folder / f).is_file()]
        if missing:
            raise FileNotFoundError(f"Missing in {folder}: {missing}")
        self.meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
        options = ort.SessionOptions()
        options.intra_op_num_threads = 1
        self.sessions = {
            name: ort.InferenceSession(str(folder / file), options,
                                       providers=["CPUExecutionProvider"])
            for name, file in MODEL_FILES.items()
        }
        self.organs = self.meta["organ"]["classes"]
        self.findings = self.meta["chest"]["findings"]
        self.liver_index = self.meta["organ"]["liver_index"]
        self.liver_threshold = self.meta["organ"]["liver_threshold"]
        self.chest_thresholds = np.asarray(self.meta["chest"]["thresholds"], dtype=np.float32)

    def _run(self, name, images):
        session = self.sessions[name]
        x = to_input(images)
        feed = session.get_inputs()[0].name
        return np.concatenate([session.run(None, {feed: x[i:i + BATCH]})[0]
                               for i in range(0, len(x), BATCH)])

    def organ_proba(self, images):
        return softmax(self._run("organ", images))

    def chest_proba(self, images):
        return sigmoid(self._run("chest", images))

    def denoise(self, images):
        """uint8 in, uint8 out, rounded the same way as src.models.denoise."""
        out = self._run("denoiser", images)[:, 0]
        return np.rint(out * 255).clip(0, 255).astype(np.uint8)

    def describe_organ(self, probs, k=3):
        """One probability row -> the prediction, the top k classes and the liver flag."""
        order = np.argsort(-probs)[:k]
        p_liver = float(probs[self.liver_index])
        return {
            "predicted": {"index": int(order[0]), "name": self.organs[order[0]],
                          "probability": float(probs[order[0]])},
            "top": [{"index": int(i), "name": self.organs[i], "probability": float(probs[i])}
                    for i in order],
            "liver": {"probability": p_liver, "threshold": self.liver_threshold,
                      "flagged": bool(p_liver >= self.liver_threshold)},
        }

    def occlusion_map(self, image, patch=4):
        """Where the organ model listened: cover each patch with the image's mean grey and
        measure how far p(predicted class) drops. Returns (class index, p, grid of drops)
        with drops clipped at 0, shape (28 // patch, 28 // patch)."""
        image = np.asarray(image, dtype=np.uint8)
        probs = self.organ_proba(image[None])[0]
        cls = int(probs.argmax())
        n = image.shape[0] // patch
        fill = int(round(float(image.mean())))
        covered = np.repeat(image[None], n * n, axis=0)
        for k in range(n * n):
            i, j = divmod(k, n)
            covered[k, i * patch:(i + 1) * patch, j * patch:(j + 1) * patch] = fill
        drops = probs[cls] - self.organ_proba(covered)[:, cls]
        return cls, float(probs[cls]), np.clip(drops, 0, None).reshape(n, n)

    def describe_chest(self, probs, given=()):
        flagged = probs >= self.chest_thresholds
        rows = [{"name": name, "probability": float(p), "threshold": float(t),
                 "flagged": bool(f)}
                for name, p, t, f in zip(self.findings, probs, self.chest_thresholds, flagged)]
        rows.sort(key=lambda r: -r["probability"])
        given = set(given)
        return {"findings": rows,
                "possibly_missing": [r["name"] for r in rows
                                     if r["flagged"] and r["name"] not in given],
                "experimental": True}

    def parse_organ(self, value):
        """An organ name or index (as text) -> its index. Raises ValueError if unknown."""
        text = str(value).strip().lower()
        if text.isdigit() and int(text) < len(self.organs):
            return int(text)
        if text in self.organs:
            return self.organs.index(text)
        raise ValueError(f"Unknown organ label {value!r}. Use a name from {self.organs} "
                         f"or an index from 0 to {len(self.organs) - 1}.")
