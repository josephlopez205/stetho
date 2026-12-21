# Classifying organs in CT images with MedMNIST

A classification study on two medical imaging benchmarks. It starts with a liver detector, extends
to all eleven abdominal organs, analyses the errors, and ends with multilabel chest X-rays and image
denoising. The full brief is in [PLAN.md](PLAN.md).

> **Not for clinical use.** MedMNIST is a research and teaching benchmark. Nothing here is a
> diagnostic tool.

**Target organ for the binary parts:** liver (index 6)

## Setup

Python 3.13 on Windows, using [uv](https://docs.astral.sh/uv/):

```powershell
uv venv --python 3.13 .venv
uv pip install --python .venv\Scripts\python.exe -r requirements.txt
.venv\Scripts\python.exe -m pytest -q
```

On macOS or Linux, use `.venv/bin/python` instead. The data (about 120 MB) downloads into `data/` on
first use.

## Running the notebooks

Open them in VS Code or Jupyter with the `.venv` kernel, and run them in this order:

| Order | Notebook | Content | Rough CPU time |
|---|---|---|---|
| 1 | `A_exploration` | Example and mean images, class balance, left/right cue | 1 min |
| 2 | `BC_binary_and_metrics` | Liver detector, metrics by hand, 95% recall threshold, PR and ROC | 20 min |
| 3 | `D_multiclass` | One-vs-one and one-vs-rest, scaling, small CNN | 20 min |
| 4 | `E_error_analysis` | Confusion pairs, shift augmentation, the flip trap | 20 min |
| 5 | `F_multilabel_multioutput` | Chest X-ray findings, denoising | 30 min |
| 6 | `G_final_evaluation` | Tuning, refined CNN with three seeds, single test evaluation | 2 to 2.5 h |

The times are estimates for an Intel i5-1335U without a GPU. They are based on timing the main
training steps, not on full notebook runs. Early stopping can shorten the CNN parts.

- **Order matters.** E needs a file written by D, and G needs one written by E.
- **Trained networks are saved in `checkpoints/`** and reused. Delete a file there to retrain it.
- **The test split is used once.** In G, the test cell stays off until `RUN_FINAL_TEST` is set to
  `True`. The predictions are then saved and locked, and later runs reload them.

## Using a GPU (optional)

The code uses an NVIDIA GPU automatically if PyTorch can see one. Without one, Google's Colab
extension for VS Code can run a notebook on a Colab GPU:

1. Push this repository to GitHub. The setup cell clones it, so it must be public.
2. Install the **Google Colab** extension, then select a Colab GPU runtime as the notebook's kernel.
3. Before the session ends, download the new files in `results/` and `checkpoints/`. The remote
   machine cannot see your local files, and its storage is temporary.

Notebooks E and G also need the JSON files written by earlier notebooks. Commit and push `results/`
first. Only the CNN cells benefit from a GPU.

## Layout

```text
src/          shared code: data, models, metrics, plots
notebooks/    the analysis
tests/        checks on synthetic data
results/      summary_table.csv, figures, saved test predictions
```

## Data and references

OrganAMNIST and ChestMNIST are part of MedMNIST v2, released under CC BY 4.0.

- J. Yang et al., "MedMNIST v2: A large-scale lightweight benchmark for 2D and 3D biomedical image
  classification," *Scientific Data* 10, 41 (2023). <https://doi.org/10.1038/s41597-022-01721-8>
- J. Yang, R. Shi and B. Ni, "MedMNIST classification decathlon," *IEEE ISBI* (2021).
- OrganAMNIST source: the Liver Tumor Segmentation Benchmark (LiTS).
- ChestMNIST source: NIH ChestX-ray14.

## Stetho website (label QA demo)

`deploy/BUSINESS_CASE.md` explains the product. The site ranks uploaded CT slices by how likely
their given label is wrong. **Not for clinical use.**

```powershell
.venv\Scripts\python.exe -m scripts.export_models   # once, after the notebooks (validation split only)
cd web ; npm ci ; npm run build ; cd ..             # static site to web/out
.venv\Scripts\python.exe -m app.serve               # site and API on http://127.0.0.1:8000
docker build -t stetho . ; docker run --rm -p 8000:80 stetho
```

Pages: `/` (landing with a live sample audit), `/audit/` (batch review), `/check/` (one image),
`/model-card/`. To deploy, push the repo and import it in Vercel. `vercel.json` sets
`"framework": "container"`, so Vercel builds the root `Dockerfile`.

## AI assistance

The code and notebook scaffolding were written with Claude Code.
