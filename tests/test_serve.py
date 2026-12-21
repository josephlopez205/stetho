"""Checks for the Stetho web service. Synthetic images and randomly initialised networks only."""

import csv
import io
import json

import numpy as np
import pytest
import torch
from fastapi.testclient import TestClient
from PIL import Image

from app.inference import Models, rank_suspects, suspect_scores, uniform_noise
from app.preprocess import BadImage, decode_image, to_input
from app.serve import create_app
from scripts.export_models import NETWORKS, OUT_DIR, export_onnx, load_checkpoint
from src.config import CHECKPOINT_DIR, FINDINGS, ORGANS
from src.metrics import label_flip_recall


def png_bytes(array, fmt="PNG"):
    buffer = io.BytesIO()
    Image.fromarray(np.asarray(array, dtype=np.uint8)).save(buffer, format=fmt)
    return buffer.getvalue()


def random_image(seed=0, shape=(28, 28)):
    return np.random.default_rng(seed).integers(0, 256, size=shape, dtype=np.uint8)


@pytest.fixture(scope="module")
def models_dir(tmp_path_factory):
    folder = tmp_path_factory.mktemp("serve_models")
    torch.manual_seed(0)
    for name, (_, make) in NETWORKS.items():
        export_onnx(make(), folder / f"{name}.onnx")
    (folder / "samples").mkdir()
    Image.fromarray(random_image()).save(folder / "samples" / "organ_00_0.png")
    meta = {"organ": {"classes": ORGANS, "liver_index": 6, "liver_threshold": 0.5},
            "chest": {"findings": FINDINGS, "thresholds": [0.5] * len(FINDINGS)},
            "samples": [{"file": "organ_00_0.png", "dataset": "organ", "label": "bladder"}]}
    (folder / "meta.json").write_text(json.dumps(meta), encoding="utf-8")
    return folder


@pytest.fixture(scope="module")
def client(models_dir, tmp_path_factory):
    no_web = tmp_path_factory.mktemp("empty") / "missing"
    return TestClient(create_app(models_dir, no_web))


# ---------------------------------------------------------------- export and preprocessing


@pytest.mark.parametrize("name", list(NETWORKS))
def test_onnx_matches_torch(name, tmp_path):
    torch.manual_seed(1)
    model = NETWORKS[name][1]().eval()
    export_onnx(model, tmp_path / "m.onnx")
    import onnxruntime as ort

    x = torch.rand(5, 1, 28, 28)
    session = ort.InferenceSession(str(tmp_path / "m.onnx"), providers=["CPUExecutionProvider"])
    out = session.run(None, {"image": x.numpy()})[0]
    np.testing.assert_allclose(out, model(x).detach().numpy(), atol=1e-5)


@pytest.mark.skipif(not (OUT_DIR / "meta.json").exists()
                    or not (CHECKPOINT_DIR / "refined_cnn_seed42.pt").exists(),
                    reason="needs serve_models/ and checkpoints/")
def test_real_export_matches_checkpoints():
    served = Models(OUT_DIR)
    X = np.stack([random_image(s) for s in range(8)])
    net = load_checkpoint(*NETWORKS["organ"])
    expected = torch.softmax(net(torch.from_numpy(to_input(X))), 1).detach().numpy()
    np.testing.assert_allclose(served.organ_proba(X), expected, atol=1e-4)


def test_decode_keeps_28x28_grayscale_exactly():
    image = random_image()
    np.testing.assert_array_equal(decode_image(png_bytes(image)), image)


def test_decode_resizes_colour_jpeg():
    rgb = np.random.default_rng(0).integers(0, 256, size=(56, 70, 3), dtype=np.uint8)
    out = decode_image(png_bytes(rgb, "JPEG"))
    assert out.shape == (28, 28) and out.dtype == np.uint8


@pytest.mark.parametrize("data", [b"", b"not an image", png_bytes(random_image(), "GIF")])
def test_decode_rejects_bad_files(data):
    with pytest.raises(BadImage):
        decode_image(data)


def test_to_input_matches_training_scaling():
    x = to_input(np.full((2, 28, 28), 255, dtype=np.uint8))
    assert x.shape == (2, 1, 28, 28) and x.dtype == np.float32 and x.max() == 1.0


def test_uniform_noise_only_brightens():
    clean = np.full((3, 28, 28), 200, dtype=np.uint8)
    noisy = uniform_noise(clean)
    assert (noisy >= clean).all() and noisy.max() == 255


# ---------------------------------------------------------------- ranking logic


def test_rank_suspects_orders_by_given_label_probability():
    probs = np.array([[0.9, 0.1], [0.2, 0.8], [0.5, 0.5]])
    given = np.array([0, 0, 1])
    np.testing.assert_allclose(suspect_scores(probs, given), [0.1, 0.8, 0.5])
    assert list(rank_suspects(probs, given)) == [1, 2, 0]


def test_label_flip_recall_perfect_and_random():
    rng = np.random.default_rng(0)
    y = rng.integers(0, 11, size=2000)
    assert label_flip_recall(np.eye(11)[y], y) == 1.0
    random_probs = rng.dirichlet(np.ones(11), size=2000)
    assert label_flip_recall(random_probs, y) < 0.25


def test_parse_organ(models_dir):
    m = Models(models_dir)
    assert m.parse_organ("Liver") == 6 and m.parse_organ("6") == 6
    with pytest.raises(ValueError):
        m.parse_organ("brain")


# ---------------------------------------------------------------- endpoints


def test_health_meta_and_samples(client):
    assert client.get("/api/health").json()["models_loaded"] is True
    meta = client.get("/api/meta").json()
    assert "Not for clinical use" in meta["notice"]
    samples = client.get("/api/samples").json()
    assert client.get(samples[0]["url"]).headers["content-type"] == "image/png"
    assert client.get("/api/samples/../meta.json").status_code == 404
    assert client.get("/api/samples/other.png").status_code == 404


def test_organ_endpoint(client):
    files = {"file": ("a.png", png_bytes(random_image()), "image/png")}
    body = client.post("/api/organ", files=files, data={"given_label": "liver"}).json()
    assert len(body["top"]) == 3 and body["top"][0] == body["predicted"]
    assert body["given"]["name"] == "liver"
    assert body["given"]["suspect_score"] == pytest.approx(1 - body["given"]["probability"])
    assert set(body["liver"]) == {"probability", "threshold", "flagged"}
    assert client.post("/api/organ", files=files, data={"denoise": "true"}).json()["denoised"]


def test_organ_endpoint_errors(client):
    good = {"file": ("a.png", png_bytes(random_image()), "image/png")}
    assert client.post("/api/organ", files=good, data={"given_label": "brain"}).status_code == 422
    bad = {"file": ("a.gif", png_bytes(random_image(), "GIF"), "image/gif")}
    response = client.post("/api/organ", files=bad)
    assert response.status_code == 422 and "PNG" in response.json()["error"]


def test_chest_endpoint(client):
    files = {"file": ("x.png", png_bytes(random_image()), "image/png")}
    body = client.post("/api/chest", files=files, data={"given": "effusion"}).json()
    assert len(body["findings"]) == len(FINDINGS) and body["experimental"] is True
    assert "effusion" not in body["possibly_missing"]
    assert client.post("/api/chest", files=files, data={"given": "flu"}).status_code == 422


def test_denoise_endpoint(client):
    files = {"file": ("a.png", png_bytes(random_image()), "image/png")}
    body = client.post("/api/denoise", files=files, data={"add_noise": "true"}).json()
    assert all(body[k].startswith("data:image/png;base64,")
               for k in ("input", "noisy", "denoised"))


def audit_request(n=6):
    files = [("files", (f"img{i}.png", png_bytes(random_image(i)), "image/png"))
             for i in range(n)]
    labels = {f"img{i}.png": ORGANS[i % len(ORGANS)] for i in range(n)}
    return files, labels


def test_audit_json_is_ranked(client):
    files, labels = audit_request()
    body = client.post("/api/audit", files=files, data={"labels": json.dumps(labels)}).json()
    scores = [r["suspect_score"] for r in body["rows"]]
    assert body["n_images"] == 6 and scores == sorted(scores, reverse=True)
    assert [r["rank"] for r in body["rows"]] == list(range(1, 7))
    assert {r["file"] for r in body["rows"]} == set(labels)


def test_audit_csv(client):
    files, labels = audit_request(3)
    response = client.post("/api/audit", files=files,
                           data={"labels": json.dumps(labels), "format": "csv"})
    assert response.headers["content-type"].startswith("text/csv")
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert len(rows) == 3 and rows[0]["rank"] == "1"


def test_audit_errors(client):
    files, labels = audit_request(3)
    del labels["img0.png"]
    assert client.post("/api/audit", files=files,
                       data={"labels": json.dumps(labels)}).status_code == 422
    assert client.post("/api/audit", files=files, data={"labels": "[1]"}).status_code == 422
    dup = [files[0], files[0]]
    assert client.post("/api/audit", files=dup,
                       data={"labels": json.dumps({"img0.png": "liver"})}).status_code == 422


def test_missing_models_give_503(tmp_path):
    client = TestClient(create_app(tmp_path / "none", tmp_path / "none"))
    assert client.get("/api/health").json()["models_loaded"] is False
    files = {"file": ("a.png", png_bytes(random_image()), "image/png")}
    assert client.post("/api/organ", files=files).status_code == 503


def test_static_site_is_served_beside_api(models_dir, tmp_path):
    (tmp_path / "index.html").write_text("<h1>Stetho</h1>", encoding="utf-8")
    client = TestClient(create_app(models_dir, tmp_path))
    assert "Stetho" in client.get("/").text
    assert client.get("/api/health").status_code == 200


# ---------------------------------------------------------------- explain, ZIP and labels.csv


def zip_bytes(entries):
    import zipfile

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in entries:
            archive.writestr(name, data)
    return buffer.getvalue()


def test_occlusion_map_shape_and_sign(models_dir):
    m = Models(models_dir)
    cls, p, drops = m.occlusion_map(random_image())
    assert drops.shape == (7, 7) and (drops >= 0).all()
    assert 0 <= cls < len(ORGANS) and 0 <= p <= 1


def test_explain_endpoint(client):
    files = {"file": ("a.png", png_bytes(random_image()), "image/png")}
    body = client.post("/api/explain", files=files).json()
    assert body["grid"] == 7 and len(body["drops"]) == 7 and len(body["drops"][0]) == 7
    assert body["max_drop"] == pytest.approx(max(max(r) for r in body["drops"]), abs=1e-4)


def test_audit_from_zip_and_labels_csv(client):
    entries = [(f"slices/img{i}.png", png_bytes(random_image(i))) for i in range(4)]
    entries += [("__MACOSX/slices/._img0.png", b"junk"), ("notes.txt", b"ignored")]
    labels = "file,label\n" + "\n".join(f"img{i}.png,{ORGANS[i]}" for i in range(4))
    response = client.post("/api/audit", files={
        "archive": ("batch.zip", zip_bytes(entries), "application/zip"),
        "labels_csv": ("labels.csv", labels.encode(), "text/csv")})
    body = response.json()
    assert response.status_code == 200 and body["n_images"] == 4
    row = body["rows"][0]
    assert row["image"].startswith("data:image/png;base64,") and len(row["top"]) == 3
    assert sorted(r["index"] for r in body["rows"]) == [0, 1, 2, 3]


def test_audit_csv_output_leaves_out_images(client):
    files, labels = audit_request(2)
    response = client.post("/api/audit", files=files,
                           data={"labels": json.dumps(labels), "format": "csv"})
    header = response.text.splitlines()[0]
    assert "image" not in header.split(",") and "top" not in header.split(",")


def test_audit_needs_exactly_one_source_of_images_and_labels(client):
    files, labels = audit_request(2)
    archive = ("archive", ("b.zip", zip_bytes([("img0.png", png_bytes(random_image()))]),
                           "application/zip"))
    both = client.post("/api/audit", files=files + [archive], data={"labels": json.dumps(labels)})
    assert both.status_code == 422
    neither = client.post("/api/audit", data={"labels": json.dumps(labels)})
    assert neither.status_code == 422
    no_labels = client.post("/api/audit", files=files)
    assert no_labels.status_code == 422


def test_read_archive_guards():
    from app.archive import BadArchive, read_archive, read_labels_csv

    with pytest.raises(BadArchive):
        read_archive(b"not a zip", 10)
    bomb = zip_bytes([("big.png", b"\0" * 1_000_000)])
    with pytest.raises(BadArchive, match="suspiciously"):
        read_archive(bomb, 10)
    many = zip_bytes([(f"i{i}.png", png_bytes(random_image(i))) for i in range(3)])
    with pytest.raises(BadArchive, match="more than 2"):
        read_archive(many, 2)
    dup = zip_bytes([("a/x.png", png_bytes(random_image())), ("b/x.png", png_bytes(random_image(1)))])
    with pytest.raises(BadArchive, match="unique"):
        read_archive(dup, 10)
    with pytest.raises(BadArchive, match="no PNG"):
        read_archive(zip_bytes([("readme.txt", b"hi")]), 10)
    assert read_labels_csv("\ufeffFile,Label\nsub/a.png, liver \n".encode()) == {"a.png": "liver"}
    with pytest.raises(BadArchive, match="header"):
        read_labels_csv(b"name,organ\na.png,liver\n")
