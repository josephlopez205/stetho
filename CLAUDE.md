# CLAUDE.md

Graduate ML/DL course project: classifying organs in CT slices (OrganAMNIST) and findings in chest
X-rays (ChestMNIST). `PLAN.md` is the assignment brief and the source of truth for requirements.

Target organ for the binary parts: **liver, index 6** (`TARGET_INDEX` in `src/config.py`).

## Hard rules

1. **Never execute notebooks.** The user runs them. This covers `nbconvert --execute`, papermill
   and running the cells another way. Check notebooks statically, and test logic through `src/`.
2. **Never overwrite saved outputs.** Once a notebook has outputs, change single cells with
   NotebookEdit. Do not regenerate the file.
3. **The test split is used once,** in notebook G, through `evaluate_test_once()` in `src/data.py`.
   Do not call it, set `RUN_FINAL_TEST`, delete `results/test_lock.json` or
   `results/test_predictions.npz`, or read the test images another way. Test labels may be loaded
   with `load_labels()`, for class counts only.
4. **Never invent results.** Text that depends on results is marked "Fill in after running". Leave
   it until the outputs exist, then quote only numbers found in them. Report missed targets plainly.
5. **Not for clinical use.** Keep that notice in anything readers will see.

## Commands

Windows, Python 3.13, virtual environment in `.venv`:

```powershell
uv venv --python 3.13 .venv
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
.venv\Scripts\python.exe -m pytest -q            # synthetic data only, about 1 minute
.venv\Scripts\python.exe -m pyflakes src tests app scripts
.venv\Scripts\python.exe -m scripts.export_models   # after the notebooks; validation split only
.venv\Scripts\python.exe -m app.serve               # API on http://127.0.0.1:8000/api/docs
docker build -t stetho . ; docker run --rm -p 8000:80 stetho
cd web ; npm ci ; npm run build                  # static site to web/out, served by app.serve
# web dev: $env:NEXT_PUBLIC_API_BASE="http://127.0.0.1:8000" ; npm run dev
#          and run the API with $env:STETHO_DEV_ORIGIN="http://localhost:3000"
```

## Layout

- `src/config.py`: paths, seed, target organ, subset sizes
- `src/data.py`: loading, subsets, shifts, noise, the test-set guard
- `src/models.py`: classical models, networks, `train_network`, `cached_network`
- `src/metrics.py`: hand-computed metrics, thresholds, statistics, `log_result`
- `src/plots.py`: all figures and the shared style
- `notebooks/`: run in the order A, BC, D, E, F, G
- `results/`: `summary_table.csv`, figures and small JSON hand-offs (tracked in git)
- `data/`, `checkpoints/`: ignored by git
- Stetho website (`deploy/BUSINESS_CASE.md`): `scripts/export_models.py` writes `serve_models/`
  (ONNX files, `meta.json`, validation samples; tracked in git), `app/` serves them with FastAPI
  and onnxruntime, and the root `Dockerfile` plus `vercel.json` (`"framework": "container"`)
  deploy one container. The container never contains PyTorch, `data/` or `checkpoints/`.

Reusable logic goes in `src/` with a test. Notebooks hold the analysis and the explanation.

Hand-offs between notebooks:

- D writes `best_classical.json`, which E reads.
- E writes `shift_decision.json`, which G reads.
- D, E and F share the `small_cnn` checkpoint.

## Conventions

- Seed 42 everywhere. The seed study in G uses 42, 43 and 44, and seed 42 is the final model.
- 3-fold stratified CV on the training split to compare models. The validation split is for
  thresholds, early stopping and checking interventions.
- Images are `uint8 (n, 28, 28)`. Call `flat()` for scikit-learn. Networks scale to 0-1 themselves.
- Augment training data only, never validation images.
- Record every reported model with `log_result(part, model, ...)`. It replaces rows with the same key.
- `cached_network` is keyed by file name only. After changing an architecture, its data or its
  training settings, the matching file in `checkpoints/` must be deleted.

## Pitfalls

- `SVC` always trains one-vs-one (55 classifiers) but returns 11 columns by default. Use
  `decision_function_shape="ovo"` to see the 55 scores.
- Training slices come from only 115 CT scans and have no scan ID. Random CV folds share patients, so
  CV scores are optimistic. The official splits are separated by scan.
- Test slices from one scan are correlated, so the bootstrap interval is too narrow and McNemar's
  p-value too small. Say so wherever they are reported.
- Horizontal flips turn left organs into right ones. Use them only in the E4 experiment.
- Crops are centred on the organ, so position in the frame says little.
- Most chest labels are rare. F1 at a 0.5 threshold is close to zero for many of them, so tune
  thresholds on one half of validation and score on the other.
- The published ResNet-18 (28) result on OrganAMNIST is 0.935 accuracy and 0.997 AUC (MedMNIST v2
  paper, Table 3).

## Hardware

The laptop has an i5-1335U, 16 GB of RAM and no NVIDIA GPU, so everything runs on the CPU. Avoid
large in-memory copies and kernel SVMs on much more than 70,000 images. The code picks CUDA, then
XPU, then CPU. `README.md` describes the Colab route, which needs the repo to be pushed first.

## Course policy

`PLAN.md` requires following the course policy on AI assistants, disclosing any use in a report
appendix, and citing adapted code. Ask the user about the policy before drafting conclusions.
