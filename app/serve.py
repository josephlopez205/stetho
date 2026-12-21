"""Stetho web service: the /api/* endpoints plus the static website, in one process.

    python -m app.serve                      http://127.0.0.1:8000
    HOST=0.0.0.0 PORT=80 python -m app.serve (as in the Docker image)

Uploads are processed in memory and never written to disk or logged.
"""

import csv
import io
import json
import os
from pathlib import Path

import numpy as np
from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles

from app.archive import MAX_ARCHIVE_BYTES, BadArchive, read_archive, read_labels_csv
from app.inference import Models, rank_suspects, suspect_scores, uniform_noise
from app.preprocess import MAX_BYTES, BadImage, decode_image, png_data_url

ROOT = Path(__file__).resolve().parents[1]
NOTICE = ("Not for clinical use. Stetho is a course project for checking dataset labels; "
          "it must not be used for diagnosis or any decision about a patient.")
MAX_FILES = 500


async def read_image(upload: UploadFile) -> np.ndarray:
    data = await upload.read(MAX_BYTES + 1)
    try:
        return decode_image(data)
    except BadImage as exc:
        raise HTTPException(422, f"{upload.filename}: {exc}") from exc


def create_app(models_dir=None, web_dir=None) -> FastAPI:
    models_dir = Path(models_dir or os.environ.get("STETHO_MODELS_DIR", ROOT / "serve_models"))
    web_dir = Path(web_dir or os.environ.get("STETHO_WEB_DIR", ROOT / "web" / "out"))
    app = FastAPI(title="Stetho", description=NOTICE, docs_url="/api/docs",
                  openapi_url="/api/openapi.json", redoc_url=None)
    dev_origin = os.environ.get("STETHO_DEV_ORIGIN")  # e.g. http://localhost:3000 for next dev
    if dev_origin:
        from fastapi.middleware.cors import CORSMiddleware

        app.add_middleware(CORSMiddleware, allow_origins=[dev_origin], allow_methods=["*"],
                           allow_headers=["*"])
    try:
        app.state.models = Models(models_dir)
    except FileNotFoundError:
        app.state.models = None
    samples_dir = models_dir / "samples"

    def models() -> Models:
        if app.state.models is None:
            raise HTTPException(503, "The models have not been exported. "
                                     "Run python -m scripts.export_models first.")
        return app.state.models

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, exc: HTTPException):
        return JSONResponse({"error": exc.detail}, status_code=exc.status_code)

    @app.get("/api/health")
    def health():
        ready = app.state.models is not None
        return {"status": "ok" if ready else "models missing", "models_loaded": ready}

    @app.get("/api/meta")
    def meta():
        return {**models().meta, "notice": NOTICE}

    @app.get("/api/samples")
    def samples():
        m = models()
        return [{**s, "url": f"/api/samples/{s['file']}"} for s in m.meta.get("samples", [])]

    @app.get("/api/samples/{name}")
    def sample_file(name: str):
        known = {s["file"] for s in models().meta.get("samples", [])}
        if name not in known:
            raise HTTPException(404, "No such sample.")
        return FileResponse(samples_dir / name, media_type="image/png")

    @app.post("/api/organ")
    async def organ(file: UploadFile = File(...), given_label: str | None = Form(None),
                    denoise: bool = Form(False)):
        m = models()
        image = (await read_image(file))[None]
        if denoise:
            image = m.denoise(image)
        probs = m.organ_proba(image)[0]
        result = m.describe_organ(probs)
        if given_label not in (None, ""):
            try:
                given = m.parse_organ(given_label)
            except ValueError as exc:
                raise HTTPException(422, str(exc)) from exc
            result["given"] = {"index": given, "name": m.organs[given],
                               "probability": float(probs[given]),
                               "suspect_score": float(1 - probs[given])}
        return {**result, "denoised": denoise, "notice": NOTICE}

    @app.post("/api/chest")
    async def chest(file: UploadFile = File(...), given: str = Form("")):
        m = models()
        tags = [t.strip().lower() for t in given.split(",") if t.strip()]
        unknown = sorted(set(tags) - set(m.findings))
        if unknown:
            raise HTTPException(422, f"Unknown findings {unknown}. Use names from {m.findings}.")
        probs = m.chest_proba((await read_image(file))[None])[0]
        return {**m.describe_chest(probs, tags), "notice": NOTICE}

    @app.post("/api/denoise")
    async def denoise(file: UploadFile = File(...), add_noise: bool = Form(False)):
        m = models()
        image = (await read_image(file))[None]
        out = {"input": png_data_url(image[0])}
        if add_noise:
            image = uniform_noise(image)
            out["noisy"] = png_data_url(image[0])
        out["denoised"] = png_data_url(m.denoise(image)[0])
        return out

    @app.post("/api/explain")
    async def explain(file: UploadFile = File(...)):
        """Occlusion map: how much p(predicted organ) drops when each 4x4 patch is covered."""
        m = models()
        cls, p, drops = m.occlusion_map(await read_image(file))
        return {"predicted": {"index": cls, "name": m.organs[cls], "probability": p},
                "patch": 4, "grid": drops.shape[0],
                "drops": [[round(float(v), 4) for v in row] for row in drops],
                "max_drop": round(float(drops.max()), 4), "notice": NOTICE}

    @app.post("/api/audit")
    async def audit(files: list[UploadFile] | None = File(None), labels: str | None = Form(None),
                    archive: UploadFile | None = File(None),
                    labels_csv: UploadFile | None = File(None),
                    denoise: bool = Form(False), format: str = Form("json")):
        """Rank images by how suspect their given organ label is.

        Images come either as several `files` or as one ZIP `archive`. Labels come either as
        `labels` (JSON object: file name -> organ) or as a `labels_csv` file (columns file,label).
        """
        m = models()
        if bool(files) == bool(archive):
            raise HTTPException(422, "Send either image files or one ZIP archive.")
        if (labels is None) == (labels_csv is None):
            raise HTTPException(422, "Send labels either as JSON or as a labels.csv file.")

        if archive is not None:
            try:
                items = read_archive(await archive.read(MAX_ARCHIVE_BYTES + 1), MAX_FILES)
            except BadArchive as exc:
                raise HTTPException(422, str(exc)) from exc
        else:
            if len(files) > MAX_FILES:
                raise HTTPException(413, f"At most {MAX_FILES} images per audit.")
            items = [(f.filename, await f.read(MAX_BYTES + 1)) for f in files]
        names = [name for name, _ in items]
        if len(set(names)) != len(names):
            raise HTTPException(422, "File names must be unique.")

        if labels_csv is not None:
            try:
                label_map = read_labels_csv(await labels_csv.read(MAX_BYTES + 1))
            except BadArchive as exc:
                raise HTTPException(422, str(exc)) from exc
        else:
            try:
                label_map = json.loads(labels)
                if not isinstance(label_map, dict):
                    raise ValueError
            except ValueError as exc:
                raise HTTPException(422, "labels must be a JSON object mapping each file "
                                         "name to its organ label.") from exc
        missing = [n for n in names if n not in label_map]
        if missing:
            raise HTTPException(422, f"No label given for {missing[:10]}.")
        try:
            given = np.array([m.parse_organ(label_map[n]) for n in names])
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc

        decoded = []
        for name, data in items:
            try:
                decoded.append(decode_image(data))
            except BadImage as exc:
                raise HTTPException(422, f"{name}: {exc}") from exc
        images = np.stack(decoded)
        if denoise:
            images = m.denoise(images)
        probs = m.organ_proba(images)
        scores = suspect_scores(probs, given)
        rows = []
        for rank, i in enumerate(rank_suspects(probs, given), start=1):
            pred = int(probs[i].argmax())
            p_liver = float(probs[i, m.liver_index])
            top = np.argsort(-probs[i])[:3]
            rows.append({"rank": rank, "index": int(i), "file": names[i],
                         "given_label": m.organs[given[i]],
                         "given_probability": round(float(probs[i, given[i]]), 4),
                         "predicted_label": m.organs[pred],
                         "predicted_probability": round(float(probs[i, pred]), 4),
                         "suspect_score": round(float(scores[i]), 4),
                         "disagrees": bool(pred != given[i]),
                         "liver_probability": round(p_liver, 4),
                         "liver_flag": bool(p_liver >= m.liver_threshold),
                         "top": [{"name": m.organs[k], "probability": round(float(probs[i, k]), 4)}
                                 for k in top],
                         "image": png_data_url(images[i])})

        if format == "csv":
            fields = [k for k in rows[0] if k not in ("top", "image")]
            buffer = io.StringIO()
            writer = csv.DictWriter(buffer, fieldnames=fields, extrasaction="ignore")
            writer.writeheader()
            writer.writerows(rows)
            return Response(buffer.getvalue(), media_type="text/csv", headers={
                "Content-Disposition": 'attachment; filename="stetho_audit.csv"'})
        return {"n_images": len(rows), "n_disagree": sum(r["disagrees"] for r in rows),
                "rows": rows, "denoised": denoise, "notice": NOTICE}

    if web_dir.is_dir():
        app.mount("/", StaticFiles(directory=web_dir, html=True), name="web")
    return app


def main():
    import uvicorn

    uvicorn.run(create_app(), host=os.environ.get("HOST", "127.0.0.1"),
                port=int(os.environ.get("PORT", "8000")))


if __name__ == "__main__":
    main()
