"""Fast checks on synthetic data. No downloads and no real test-set access."""

import matplotlib

matplotlib.use("Agg")

import numpy as np
import pytest
import torch
from sklearn.datasets import make_classification
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score
from sklearn.model_selection import cross_val_score

from src import data, metrics, models, plots


@pytest.fixture
def images():
    rng = np.random.default_rng(0)
    y = np.repeat(np.arange(11), 12)
    X = rng.integers(0, 80, size=(len(y), 28, 28), dtype=np.uint8)
    for i, label in enumerate(y):
        X[i, 2 * label : 2 * label + 4] = 220
    return X, y


@pytest.fixture
def binary():
    X, y = make_classification(600, 10, weights=[0.8], flip_y=0.1, random_state=0)
    return X, y


# ---------------------------------------------------------------- metrics


def test_hand_metrics_match_sklearn(binary):
    _, y = binary
    pred = np.where(np.random.default_rng(1).random(len(y)) < 0.2, 1 - y, y)
    counts = metrics.binary_counts(y, pred)
    tn, fp, fn, tp = confusion_matrix(y, pred).ravel()
    assert counts == {"tn": tn, "fp": fp, "fn": fn, "tp": tp}
    expected = (precision_score(y, pred), recall_score(y, pred), f1_score(y, pred))
    assert metrics.precision_recall_f1_by_hand(**counts) == pytest.approx(expected)


def test_hand_metrics_are_zero_when_nothing_is_flagged():
    assert metrics.precision_recall_f1_by_hand(tn=9, fp=0, fn=1, tp=0) == (0.0, 0.0, 0.0)


@pytest.mark.parametrize("n_splits", [3, 10])
def test_manual_cv_matches_cross_val_score(binary, n_splits):
    X, y = binary
    expected = cross_val_score(models.make_sgd(), X, y, cv=n_splits)
    np.testing.assert_allclose(
        metrics.manual_cv_accuracy(models.make_sgd(), X, y, n_splits), expected)


@pytest.mark.parametrize("decimals", [1, 6])  # 1 decimal creates many tied scores
def test_threshold_is_highest_meeting_recall(decimals):
    rng = np.random.default_rng(2)
    y = rng.random(400) < 0.3
    scores = np.round(rng.normal(size=400) + y, decimals)
    t = metrics.threshold_for_recall(y, scores, 0.95)
    assert recall_score(y, scores >= t) >= 0.95
    higher = np.unique(scores[scores > t])
    assert all(recall_score(y, scores >= h) < 0.95 for h in higher)


def test_subsample_positives_hits_the_rate():
    y = np.array([1] * 300 + [0] * 1700)
    idx = metrics.subsample_positives(y, 0.01, np.random.default_rng(0))
    assert y[idx].mean() == pytest.approx(0.01, abs=0.001)
    assert (y[idx] == 0).sum() == 1700


def test_mcnemar_table_and_direction():
    y = np.zeros(100, int)
    a, b = y.copy(), y.copy()
    b[:40] = 1
    a[40:45] = 1
    result = metrics.mcnemar_test(y, a, b)
    assert result["table"].tolist() == [[55, 40], [5, 0]]
    assert result["p_value"] < 0.001


def test_bootstrap_interval_contains_accuracy():
    y = np.zeros(1000, int)
    pred = (np.arange(1000) < 100).astype(int)
    low, high = metrics.bootstrap_accuracy_ci(y, pred, n_boot=500)
    assert low < 0.9 < high


def test_top_confused_pairs_adds_both_directions():
    cm = np.array([[50, 3, 4], [5, 50, 1], [2, 0, 50]])
    assert metrics.top_confused_pairs(cm, k=2) == [(0, 1, 8), (0, 2, 6)]


def test_mse_psnr():
    clean = np.full((2, 28, 28), 100, np.uint8)
    mse, psnr = metrics.mse_psnr(clean, clean + 10)
    assert mse == 100
    assert psnr == pytest.approx(10 * np.log10(255**2 / 100))


def test_log_result_replaces_the_same_model(tmp_path):
    metrics.log_result("D", "cnn", tmp_path, score=0.5)
    metrics.log_result("B", "sgd", tmp_path, score=0.7)
    table = metrics.log_result("D", "cnn", tmp_path, score=0.9)
    assert table[["part", "model", "score"]].values.tolist() == [["B", "sgd", 0.7],
                                                                 ["D", "cnn", 0.9]]
    with pytest.raises(ValueError):
        metrics.log_result("D", "cnn", tmp_path, scroe=1)


# ---------------------------------------------------------------- data


def test_shift_moves_content_right_and_down():
    X = np.zeros((1, 28, 28), np.uint8)
    X[0, 10, 10] = 255
    shifted = data.shift_image_batch(X, [2], [1])
    assert np.argwhere(shifted[0]).tolist() == [[11, 12]]


def test_augmentation_keeps_originals_and_labels(images):
    X, y = images
    Xa, ya = data.augment_with_shifts(X, y, copies=2)
    assert len(Xa) == 3 * len(X)
    np.testing.assert_array_equal(Xa[: len(X)], X)
    np.testing.assert_array_equal(ya, np.tile(y, 3))


def test_noise_stays_in_range(images):
    X, _ = images
    noisy = data.add_integer_noise(X)
    change = noisy.astype(int) - X
    assert noisy.dtype == np.uint8 and change.min() >= 0 and change.max() <= 100
    assert data.add_gaussian_noise(X).dtype == np.uint8


def test_test_split_is_blocked():
    with pytest.raises(data.LockedTestSetError):
        data.load_split("organ", "test")


def test_final_evaluation_runs_only_once(images, tmp_path):
    X, y = images
    calls = []

    def model(x):
        calls.append(1)
        return np.zeros(len(x), int)

    for _ in range(2):
        y_test, preds = data.evaluate_test_once({"m": model}, tmp_path, lambda: (X, y))
        np.testing.assert_array_equal(y_test, y)
        assert preds["m"].shape == y.shape
    assert len(calls) == 1
    with pytest.raises(data.LockedTestSetError):
        data.evaluate_test_once({"another": model}, tmp_path, lambda: (X, y))


# ---------------------------------------------------------------- models


def test_small_cnn_is_within_the_parameter_budget():
    assert models.count_parameters(models.SmallCNN()) < 250_000
    assert models.count_parameters(models.SmallCNN(14)) < 250_000


def test_flip_and_identity_augmentation():
    x = torch.rand(4, 1, 28, 28)
    torch.testing.assert_close(models.random_affine()(x), x, atol=1e-4, rtol=0)
    torch.testing.assert_close(models.random_affine(flip_p=1.0)(x), x.flip(3), atol=1e-4, rtol=0)


@pytest.mark.parametrize("network", [models.SmallCNN, models.RefinedCNN])
def test_multiclass_training_learns_and_is_reproducible(images, network):
    X, y = images

    def run():
        return models.train_network(network, X, y, X, y, epochs=8, batch_size=16, verbose=False,
                                    augment=models.random_affine(max_shift=1), schedule=True)

    (model, history), (_, again) = run(), run()
    assert history["val_loss"].min() < history["val_loss"].iloc[0]
    np.testing.assert_allclose(history["val_loss"], again["val_loss"], rtol=1e-3)
    assert models.predict_classes(model, X).shape == y.shape


def test_multilabel_network_and_classical_models(images):
    X, y = images
    Y = np.column_stack([(y % 2), (y > 5), (y % 3 == 0)]).astype(int)
    net, _ = models.train_network(lambda: models.SmallCNN(3), X, Y, X, Y, task="multilabel",
                                  epochs=1, verbose=False)
    knn = models.make_knn(3).fit(data.flat(X), Y)
    logreg = models.make_multilabel_logreg(10).fit(data.flat(X), Y)
    chain = models.make_chain([2, 0, 1], 10).fit(data.flat(X), Y)
    for prob in [models.predict_label_proba(net, X),
                 models.stack_multioutput_proba(knn.predict_proba(data.flat(X))),
                 models.stack_multioutput_proba(logreg.predict_proba(data.flat(X))),
                 chain.predict_proba(data.flat(X))]:
        assert prob.shape == Y.shape
        scores = metrics.multilabel_scores(Y, prob, metrics.tune_label_thresholds(Y, prob))
        assert all(0 <= v <= 1 for v in scores.values())


def test_denoisers(images):
    X, _ = images
    noisy = data.add_integer_noise(X)
    net, _ = models.train_network(models.DenoisingAutoencoder, noisy, X, noisy, X,
                                  task="denoise", epochs=1, verbose=False)
    assert models.denoise(net, noisy).shape == X.shape
    knn = models.make_knn(1).fit(data.flat(noisy), X.reshape(len(X), -1))
    np.testing.assert_array_equal(knn.predict(data.flat(noisy)).reshape(X.shape), X)


def test_svc_decision_shapes(images):
    X, y = images
    assert models.make_svc(shape="ovo").fit(data.flat(X), y).decision_function(
        data.flat(X)).shape[1] == 55
    ovr = models.make_ovr_svc().fit(data.flat(X), y)
    assert len(ovr.estimators_) == 11


# ---------------------------------------------------------------- plots


def test_plots_draw(images):
    X, y = images
    pred = np.roll(y, 5)
    binary = (y == 6).astype(int)
    scores = {"a": np.random.default_rng(0).random(len(y)), "b": binary + 0.1}
    history = models.train_network(models.SmallCNN, X, y, X, y, epochs=2, verbose=False)[1]
    figs = [plots.image_rows([X[:3], X[:0]], ["one", "none"]),
            plots.labelled_images(X[:7], list("abcdefg")),
            plots.bars([3, 5], ["x", "y"], "count", "t"),
            plots.confusion_views(confusion_matrix(y, pred)),
            plots.confusion_examples(X, y, pred, 0, 1),
            plots.threshold_curves(binary, scores),
            plots.pr_curves(binary, scores, {"a": (0.5, 0.5)}),
            plots.roc_curves(binary, scores, {"a": (0.5, 0.5)}),
            plots.training_curves({"p": history, "q": history})]
    for fig in figs:
        fig.canvas.draw()


def test_cached_network_trains_once(images, tmp_path, monkeypatch):
    X, y = images
    monkeypatch.setattr(models, "CHECKPOINT_DIR", tmp_path)
    calls = []

    def train():
        calls.append(1)
        return models.train_network(models.SmallCNN, X, y, X, y, epochs=1, verbose=False)

    first, h1 = models.cached_network("net", models.SmallCNN, train)
    second, h2 = models.cached_network("net", models.SmallCNN, train)
    assert len(calls) == 1
    np.testing.assert_allclose(h1["val_loss"], h2["val_loss"])
    torch.testing.assert_close(models.predict_raw(first, X), models.predict_raw(second, X))
