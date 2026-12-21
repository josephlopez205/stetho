"""Classical models, small CNNs, the denoising autoencoder and one training loop."""

import copy
import time

import numpy as np
import pandas as pd
import torch
import torch.nn.functional as F
from sklearn.decomposition import PCA
from sklearn.dummy import DummyClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression, SGDClassifier
from sklearn.multiclass import OneVsRestClassifier
from sklearn.multioutput import ClassifierChain, MultiOutputClassifier
from sklearn.neighbors import KNeighborsClassifier
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.svm import SVC
from torch import nn

from src.config import CHECKPOINT_DIR, SEED

# ---------------------------------------------------------------- classical models


def make_dummy():
    return DummyClassifier(strategy="most_frequent")


def make_sgd(scale=True, max_iter=1000):
    sgd = SGDClassifier(max_iter=max_iter, random_state=SEED, n_jobs=-1)
    return make_pipeline(StandardScaler(), sgd) if scale else sgd


def make_forest(n_estimators=100):
    return RandomForestClassifier(n_estimators=n_estimators, n_jobs=-1, random_state=SEED)


def make_svc(C=1.0, shape="ovr"):
    """RBF SVC. It always trains one-vs-one; `shape` only changes decision_function.

    No scaler is needed: gamma="scale" adapts to the overall pixel variance.
    """
    return SVC(C=C, kernel="rbf", gamma="scale", decision_function_shape=shape, cache_size=1000)


def make_ovr_svc(C=1.0):
    return OneVsRestClassifier(make_svc(C))


def make_knn(n_neighbors=5):
    return KNeighborsClassifier(n_neighbors=n_neighbors, n_jobs=-1)


def make_multilabel_logreg(n_components=100):
    """Independent logistic regressions on PCA features."""
    return make_pipeline(StandardScaler(), PCA(n_components, random_state=SEED),
                         MultiOutputClassifier(LogisticRegression(max_iter=1000)))


def make_chain(order=None, n_components=100):
    """Classifier chain on the same PCA features, so only the chaining differs."""
    return make_pipeline(StandardScaler(), PCA(n_components, random_state=SEED),
                         ClassifierChain(LogisticRegression(max_iter=1000), order=order,
                                         random_state=SEED))


def stack_multioutput_proba(proba_list):
    """Turn the per-label list from predict_proba into an (n, labels) matrix of P(label=1)."""
    return np.column_stack([p[:, 1] if p.shape[1] == 2 else np.zeros(len(p))
                            for p in proba_list])


# ---------------------------------------------------------------- networks


def get_device():
    if torch.cuda.is_available():
        return torch.device("cuda")
    if hasattr(torch, "xpu") and torch.xpu.is_available():
        return torch.device("xpu")
    return torch.device("cpu")


def count_parameters(model):
    return sum(p.numel() for p in model.parameters() if p.requires_grad)


class SmallCNN(nn.Module):
    """Two convolutions, max pooling, dropout and one dense layer before the output."""

    def __init__(self, n_outputs=11):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(1, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 64, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Flatten(), nn.Dropout(0.25),
            nn.Linear(64 * 7 * 7, 64), nn.ReLU(), nn.Dropout(0.5),
            nn.Linear(64, n_outputs),
        )

    def forward(self, x):
        return self.net(x)


class RefinedCNN(nn.Module):
    """Three double-convolution blocks with batch normalization (Part G)."""

    def __init__(self, n_outputs=11, widths=(32, 64, 128), dropout=0.3):
        super().__init__()
        layers, previous = [], 1
        for i, width in enumerate(widths):
            for _ in range(2):
                layers += [nn.Conv2d(previous, width, 3, padding=1, bias=False),
                           nn.BatchNorm2d(width), nn.ReLU()]
                previous = width
            if i < len(widths) - 1:
                layers.append(nn.MaxPool2d(2))
        self.features = nn.Sequential(*layers)
        self.head = nn.Sequential(nn.Dropout(dropout), nn.Linear(2 * previous, n_outputs))

    def forward(self, x):
        x = self.features(x)
        # Average and max pooling together keep overall texture and the strongest response.
        return self.head(torch.cat([x.mean((2, 3)), x.amax((2, 3))], dim=1))


class DenoisingAutoencoder(nn.Module):
    """Convolutional encoder/decoder with outputs between 0 and 1."""

    def __init__(self):
        super().__init__()
        self.net = nn.Sequential(
            nn.Conv2d(1, 32, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.Conv2d(32, 64, 3, padding=1), nn.ReLU(), nn.MaxPool2d(2),
            nn.ConvTranspose2d(64, 32, 2, stride=2), nn.ReLU(),
            nn.ConvTranspose2d(32, 32, 2, stride=2), nn.ReLU(),
            nn.Conv2d(32, 1, 3, padding=1), nn.Sigmoid(),
        )

    def forward(self, x):
        return self.net(x)


# ---------------------------------------------------------------- training


def images_to_tensor(X):
    """uint8 (n, 28, 28) -> float (n, 1, 28, 28) between 0 and 1."""
    return torch.from_numpy(np.array(X)).float().div(255).unsqueeze(1)


def random_affine(max_shift=0, max_degrees=0.0, max_scale=0.0, flip_p=0.0):
    """Batch augmentation with an independent random transform for each image."""

    def augment(x):
        n, _, _, width = x.shape

        def uniform(limit):
            return (torch.rand(n, device=x.device) * 2 - 1) * limit

        angle = uniform(float(np.deg2rad(max_degrees)))
        scale = 1 + uniform(max_scale)
        flip = torch.where(torch.rand(n, device=x.device) < flip_p, -1.0, 1.0)
        # affine_grid maps output coordinates (-1 to 1) back to input coordinates.
        theta = torch.zeros(n, 2, 3, device=x.device)
        theta[:, 0, 0] = torch.cos(angle) * scale * flip
        theta[:, 0, 1] = -torch.sin(angle) * scale
        theta[:, 1, 0] = torch.sin(angle) * scale * flip
        theta[:, 1, 1] = torch.cos(angle) * scale
        if max_shift:
            shifts = torch.randint(-max_shift, max_shift + 1, (n, 2), device=x.device)
            theta[:, :, 2] = shifts * 2.0 / width
        grid = F.affine_grid(theta, list(x.shape), align_corners=False)
        return F.grid_sample(x, grid, padding_mode="border", align_corners=False)

    return augment


_LOSSES = {"multiclass": F.cross_entropy,
           "multilabel": F.binary_cross_entropy_with_logits,
           "denoise": F.mse_loss}


def _targets(y, task):
    if task == "multiclass":
        return torch.from_numpy(np.array(y)).long()
    if task == "multilabel":
        return torch.from_numpy(np.array(y)).float()
    return images_to_tensor(y)


def train_network(make_model, X, y, X_val, y_val, task="multiclass", epochs=30, batch_size=128,
                  lr=1e-3, weight_decay=0.0, patience=5, augment=None, schedule=False,
                  seed=SEED, verbose=True):
    """Train with AdamW and early stopping on validation loss.

    `make_model` is a class or function, called after seeding so that the initial weights
    depend only on `seed`. Returns the model with its best weights and a history table.
    Training metrics are measured with dropout and augmentation on; validation ones are not.
    """
    torch.manual_seed(seed)
    device = get_device()
    model = make_model().to(device)
    loss_fn = _LOSSES[task]
    Xt, yt = images_to_tensor(X), _targets(y, task)
    Xv, yv = images_to_tensor(X_val), _targets(y_val, task)
    optimizer = torch.optim.AdamW(model.parameters(), lr=lr, weight_decay=weight_decay)
    scheduler = (torch.optim.lr_scheduler.ReduceLROnPlateau(optimizer, factor=0.3, patience=2)
                 if schedule else None)
    shuffler = torch.Generator().manual_seed(seed)

    best_loss, best_state, best_epoch, history = float("inf"), None, 0, []
    for epoch in range(1, epochs + 1):
        start, total, correct = time.perf_counter(), 0.0, 0
        model.train()
        for idx in torch.randperm(len(Xt), generator=shuffler).split(batch_size):
            xb, yb = Xt[idx].to(device), yt[idx].to(device)
            if augment is not None:
                xb = augment(xb)
            optimizer.zero_grad()
            out = model(xb)
            loss = loss_fn(out, yb)
            loss.backward()
            optimizer.step()
            total += loss.item() * len(idx)
            if task == "multiclass":
                correct += (out.argmax(1) == yb).sum().item()

        out_val = predict_raw(model, Xv)
        val_loss = loss_fn(out_val, yv).item()
        row = {"epoch": epoch, "train_loss": total / len(Xt), "val_loss": val_loss,
               "lr": optimizer.param_groups[0]["lr"]}
        if task == "multiclass":
            row["train_accuracy"] = correct / len(Xt)
            row["val_accuracy"] = (out_val.argmax(1) == yv).float().mean().item()
        row["seconds"] = time.perf_counter() - start
        history.append(row)
        if verbose:
            print("  ".join(f"{k}={v:.4g}" for k, v in row.items()))
        if scheduler is not None:
            scheduler.step(val_loss)
        if val_loss < best_loss:
            best_loss, best_epoch = val_loss, epoch
            best_state = copy.deepcopy(model.state_dict())
        elif epoch - best_epoch >= patience:
            break

    if best_state is None:
        raise RuntimeError("Validation loss was never finite; training diverged.")
    model.load_state_dict(best_state)
    if verbose:
        print(f"Best epoch: {best_epoch} (validation loss {best_loss:.4f})")
    return model, pd.DataFrame(history)


@torch.no_grad()
def predict_raw(model, X, batch_size=1024):
    """Network outputs on the CPU, for uint8 images or a prepared tensor."""
    x = images_to_tensor(X) if isinstance(X, np.ndarray) else X
    device = next(model.parameters()).device
    model.eval()
    return torch.cat([model(b.to(device)).cpu() for b in x.split(batch_size)])


def predict_classes(model, X):
    return predict_raw(model, X).argmax(1).numpy()


def predict_label_proba(model, X):
    return torch.sigmoid(predict_raw(model, X)).numpy()


def denoise(model, X):
    return np.rint(predict_raw(model, X).squeeze(1).numpy() * 255).astype(np.uint8)


def cached_network(name, make_model, train):
    """Load checkpoints/<name>.pt if it exists, otherwise call `train()` and save the result.

    `train` returns (model, history), as train_network does. The cache is keyed by name only,
    so delete the file after changing the architecture, the data or the training settings.
    """
    path = CHECKPOINT_DIR / f"{name}.pt"
    if path.exists():
        print(f"Loaded {path.name}. Delete it to retrain.")
        saved = torch.load(path, map_location="cpu", weights_only=True)
        model = make_model()
        model.load_state_dict(saved["state"])
        return model.to(get_device()).eval(), pd.DataFrame(saved["history"])
    model, history = train()
    CHECKPOINT_DIR.mkdir(parents=True, exist_ok=True)
    torch.save({"state": {k: v.cpu() for k, v in model.state_dict().items()},
                "history": history.to_dict("list")}, path)
    return model, history


CLASSICAL = {"SGD": make_sgd, "KNN": make_knn, "Random forest": make_forest, "SVC": make_svc}
