# Unit 3 Project Plan: Classification

**Reading the Abdomen: Classifying Organs in CT Images with MedMNIST**

Graduate Course in Machine Learning and Deep Learning

| | |
|---|---|
| **Unit coverage** | Binary classifiers, cross-validation, confusion matrices, precision and recall, the precision/recall trade-off, ROC curves, multiclass classification, error analysis, multilabel and multioutput classification |
| **Datasets** | OrganAMNIST (main) and ChestMNIST (multilabel part), both from MedMNIST v2 |
| **Format** | Individual (or pairs, with instructor approval) |
| **Duration** | 4 weeks (suggested) |
| **Weight** | Suggested 20% of the final course grade |
| **Tools** | Python 3.10+, NumPy, pandas, Matplotlib, scikit-learn 1.3+, `medmnist`, PyTorch or TensorFlow/Keras |

> [!WARNING]
> MedMNIST is a research and teaching benchmark. Its creators state that it is **not intended for clinical use**. Nothing in this repository is a diagnostic tool.

---

## Contents

1. [Overview](#1-overview)
2. [Business Use Case](#2-business-use-case)
3. [Learning Outcomes](#3-learning-outcomes)
4. [Datasets](#4-datasets)
5. [Setup](#5-setup)
6. [Repository Structure](#6-repository-structure)
7. [Personalised Target Organ](#7-personalised-target-organ)
8. [Project Tasks](#8-project-tasks)
9. [Deliverables](#9-deliverables)
10. [Timeline](#10-timeline)
11. [Grading Rubric](#11-grading-rubric)
12. [Rules and Practical Notes](#12-rules-and-practical-notes)
13. [References](#13-references)

---

## 1. Overview

The textbook teaches classification on handwritten digits. This project applies the same ideas to **medical imaging**, where each kind of error has a real and different cost. The images are small CT slices of abdominal organs and chest X-rays. They are harder than digits: classes are imbalanced, some organs look almost the same, and a missed finding costs far more than a false alarm.

The project is a full, reproducible classification study:

- Start with a binary detector for one organ.
- Evaluate it with every performance measure from the unit.
- Extend it to all eleven organs.
- Carry out a structured error analysis.
- Finish with a multilabel task (several findings per chest X-ray) and a multioutput task (image denoising).

At several points, classical models are compared with a small convolutional neural network (CNN), linking this unit to the deep learning part of the course.

---

## 2. Business Use Case

The project is framed around **AI support for radiology work**: tools that help hospitals, imaging centres and teleradiology providers keep up with growing scan volumes when there aren't enough radiologists. Each part of the project stands in for a real business problem.

| Project part | Business problem | Who benefits |
|---|---|---|
| **B–D. Organ classification** (OrganAMNIST) | Automatic labeling of body parts and organs in image archives, where stored labels are often missing or wrong | Hospitals, AI vendors, research groups |
| **C. Threshold choice** | Picking the operating point that balances missed findings against radiologist review time | Product managers, hospital buyers |
| **E. Error analysis** | Finding and reducing left/right (laterality) errors, a known patient-safety risk | Risk and quality teams, regulators |
| **F1. Multilabel** (ChestMNIST) | Worklist triage: moving urgent chest X-rays to the top of the reading queue | Emergency departments, teleradiology providers |
| **F2. Denoising** | Lower-dose CT: cleaning up noisier images so scanners can use less radiation | Patients, scanner makers, hospitals |
| **G. Final evaluation** | Evidence that buyers and regulators expect before a model can be sold | Regulatory and procurement teams |

### 2.1 Automatic organ and body-part labeling

Hospitals store millions of scans in their image archives (PACS), and the body-part labels attached to them are often missing or wrong. A model that recognizes which organ a slice shows lets the business:

- **Search and retrieve** images by anatomy, for teaching files, research groups or follow-up comparisons.
- **Send scans to the right specialized AI tool.** For example, liver slices go to a liver-lesion detector and kidney slices to a kidney-stone model.
- **Check data quality** by flagging scans whose stored label disagrees with what the image shows.
- **Cut labeling costs** for AI companies building training datasets, where expert annotation is very expensive.

### 2.2 Choosing the decision threshold is a cost trade-off

The 95% recall requirement in Part C is a business decision in technical form. A missed finding can mean patient harm and legal exposure. A false alarm costs a few minutes of radiologist time. The precision at 95% recall tells a hospital how much extra review work it buys in exchange for safety. That number decides whether the product saves money or creates work.

### 2.3 Left/right errors are a patient-safety issue

Wrong-side errors are a well-known category of serious medical mistakes. A team that can show how its model confuses left and right, and why some ways of adding training data make it worse, is doing the kind of failure analysis that regulators and hospital risk teams ask for.

### 2.4 Worklist triage

Chest X-rays are among the most common imaging exams, and one image can show several conditions. Multilabel models are the basis of tools that move likely urgent studies (for example, collapsed lung or fluid around the lungs) up the reading queue. That shortens time to diagnosis and helps hospitals meet turnaround-time targets.

### 2.5 Denoising and lower radiation doses

If software can clean up noisier images, scanners can use less radiation. This helps patient safety, supports dose limits and reduces wear on the scanner. AI-based image reconstruction is already a commercial product area for scanner makers.

### 2.6 Limits of this project

At 28 x 28 pixels this is a teaching stand-in, not a product. Real systems use full-resolution 3D scans and work at the patient level, not on single images. They also need testing on data from other hospitals and clearance from regulators such as the US FDA or the Philippine FDA. Discuss this in the limitations section of the report.

---

## 3. Learning Outcomes

On completing the project, you should be able to:

1. Explain why accuracy is misleading on imbalanced problems, and show it with a baseline classifier.
2. Compute confusion matrices, precision, recall, F1, ROC curves and ROC AUC from cross-validated predictions, and verify the library numbers by hand.
3. Choose a decision threshold that meets a stated clinical operating requirement, and justify it with a PR or ROC curve.
4. Compare one-versus-rest (OvR) and one-versus-one (OvO) strategies for multiclass classification.
5. Diagnose a classifier's errors from a normalized confusion matrix and misclassified examples, and test a targeted fix.
6. Formulate and evaluate multilabel and multioutput problems, including an image-denoising task.
7. Report results honestly, with variance estimates, a significance test and a reproducible codebase.

---

## 4. Datasets

**MedMNIST v2** is a collection of standardized biomedical image datasets, pre-processed to 28 x 28 pixels with official train, validation and test splits. Both subsets used here are released under a **CC BY 4.0** licence.

| Subset | Content | Task | Train / Val / Test |
|---|---|---|---|
| **OrganAMNIST** | Axial CT slices of the abdomen, grayscale, 28 x 28. 11 organs: bladder, femur-left, femur-right, heart, kidney-left, kidney-right, liver, lung-left, lung-right, pancreas, spleen | Multiclass (11) | 34,561 / 6,491 / 17,778 |
| **ChestMNIST** | Frontal chest X-rays, grayscale, 28 x 28, derived from NIH ChestX-ray14. 14 findings per image | Multilabel (14) | 78,468 / 11,219 / 22,433 |

### Links

- Home page: <https://medmnist.com/>
- Data files (`.npz`) on Zenodo: <https://zenodo.org/records/10519652>
- Code and documentation: <https://github.com/MedMNIST/MedMNIST>
- Paper: Yang et al., *Scientific Data* 10, 41 (2023): <https://doi.org/10.1038/s41597-022-01721-8>

---

## 5. Setup

```bash
git clone <your-repo-url>
cd <your-repo>
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```

Suggested `requirements.txt`:

```text
numpy
pandas
matplotlib
scikit-learn>=1.3
medmnist
torch            # or tensorflow
torchvision      # if using PyTorch
statsmodels      # McNemar's test
jupyter
```

Load OrganAMNIST as flat feature vectors for scikit-learn:

```python
from medmnist import OrganAMNIST, ChestMNIST, INFO

def load(cls, split):
    ds = cls(split=split, download=True)
    X = ds.imgs.reshape(len(ds.imgs), -1).astype("float32")  # 784 features, 0-255
    return X, ds.labels

X_train, y_train = load(OrganAMNIST, "train"); y_train = y_train.ravel()
X_val,   y_val   = load(OrganAMNIST, "val");   y_val   = y_val.ravel()
X_test,  y_test  = load(OrganAMNIST, "test");  y_test  = y_test.ravel()

print(INFO["organamnist"]["label"])  # class index -> organ name
```

> [!IMPORTANT]
> **Test-set rule.** The official test split is used **exactly once**, at the end of Part G, for the final model(s). Use cross-validation on the training split for model comparison, and the validation split for threshold choice and early stopping. Tuning on the test set loses the marks for Part G.

---

## 6. Repository Structure

```text
.
├── PLAN.md                  # this file
├── README.md                # how to run everything
├── requirements.txt
├── data/                    # downloaded .npz files (git-ignored)
├── notebooks/
│   ├── A_exploration.ipynb
│   ├── BC_binary_and_metrics.ipynb
│   ├── D_multiclass.ipynb
│   ├── E_error_analysis.ipynb
│   ├── F_multilabel_multioutput.ipynb
│   └── G_final_evaluation.ipynb
├── src/
│   ├── data.py              # loading and preprocessing
│   ├── models.py            # classical models and CNNs
│   ├── metrics.py           # hand-computed metrics, bootstrap CI, McNemar
│   └── plots.py             # confusion matrices, PR/ROC curves, image grids
├── results/
│   ├── figures/
│   └── summary_table.csv
└── report/
    ├── report.pdf
    └── slides.pdf
```

Add `data/` and any large model checkpoints to `.gitignore`.

---

## 7. Personalised Target Organ

For the binary parts, each student's **target organ** is the class whose index equals the **last digit of their student ID**:

| Index | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|---|
| Organ | bladder | femur-left | femur-right | heart | kidney-left | kidney-right | liver | lung-left | lung-right | pancreas |

Spleen (index 10) is not assigned. Check the index-to-name mapping with `INFO["organamnist"]["label"]`, and name your target organ at the top of your notebook and report.

**My target organ:** `__________` (index `__`)

---

## 8. Project Tasks

Fix `random_state=42` everywhere unless a task asks you to vary it. Use 3-fold stratified cross-validation unless stated otherwise.

### Part A: Exploring the data

- [ ] Plot a grid of 5 random images per organ with labels, and the **mean image** for each organ.
- [ ] Report the class distribution in all three splits. How imbalanced is the dataset? Which organs are rarest?
- [ ] Compare the mean images for left/right pairs (femur, kidney, lung). What visual cue separates them? (Needed for Part E.)

### Part B: Binary classifier for your target organ

*Book section: Training a Binary Classifier*

- [ ] Create binary labels (1 = target organ, 0 = other). Report the positive-class rate.
- [ ] Train an `SGDClassifier` (with `StandardScaler`) and a `RandomForestClassifier`.
- [ ] Train a `DummyClassifier` (most-frequent strategy) as a baseline.

### Part C: Performance measures

*Book sections: Measuring Accuracy Using Cross-Validation, Confusion Matrices, Precision and Recall, The Precision/Recall Trade-Off, The ROC Curve*

- [ ] **C1. Accuracy with CV.** Mean and standard deviation of 3-fold and 10-fold CV accuracy for all three models. Explain the dummy model's score using your positive-class rate.
- [ ] **C2. Confusion matrix.** Build it with `cross_val_predict`. Compute precision, recall and F1 **by hand** from TN, FP, FN and TP, and confirm they match scikit-learn.
- [ ] **C3. Your own CV.** Write a stratified K-fold loop with `StratifiedKFold` and `clone` that reproduces `cross_val_score`.
- [ ] **C4. Precision/recall trade-off.** Use decision scores (SGD, `method="decision_function"`) and probabilities (random forest, `method="predict_proba"`). Plot precision and recall against threshold, and precision against recall.
- [ ] **C5. Clinical operating requirement.** The detector flags slices for radiologist review, so misses are costly and extra flags cost review time. On the **validation split**, pick the **highest threshold that gives at least 95% recall**. Report the precision there and explain what it means for radiologist workload. (This reverses the book's example, which fixed precision.)
- [ ] **C6. ROC curve.** Plot both models' ROC curves on one figure, mark your chosen threshold, and report ROC AUC.
- [ ] **C7. PR or ROC?** Argue which curve is more informative for your organ. Support the answer by repeating the comparison with the positive class subsampled to 1%.

### Part D: Multiclass classification

*Book section: Multiclass Classification*

- [ ] Train an `SVC` on a 10,000-image training subset. Confirm OvO from the `decision_function` output shape, and explain how many binary classifiers are trained for 11 classes.
- [ ] Force OvR with `OneVsRestClassifier(SVC())`. Compare accuracy and training time with OvO.
- [ ] Train an `SGDClassifier` on the full training split with and without `StandardScaler`. Explain the difference in CV accuracy.
- [ ] Report **accuracy** and **balanced accuracy**. Which is more honest here, and why?
- [ ] **Deep learning baseline.** Train a small CNN (two convolutional layers, max pooling, dropout, one dense layer; under about 250,000 parameters), using the validation split for early stopping. Plot training and validation curves.

### Part E: Error analysis

*Book section: Error Analysis*

- [ ] **E1.** For the best classical model, plot the confusion matrix three ways: raw counts, row-normalized, and row-normalized with the diagonal set to zero.
- [ ] **E2.** Find the **three most frequent confusion pairs**. For each, show example grids from all four cells (for example true liver/predicted liver, true liver/predicted spleen, and so on).
- [ ] **E3.** Form a hypothesis for each error type, especially **left/right confusions** and organs that appear in the same slice. Design **one targeted intervention** (small-shift augmentation, contrast normalization, a horizontal-position feature, or a different model).
- [ ] **E4. The flip trap.** Train the CNN with and without random horizontal-flip augmentation. Explain the result using Part A. Which other common augmentations would be harmful here?
- [ ] **E5.** Measure each intervention with CV or the validation split. Did the targeted errors go down? Did new ones appear? Compare the CNN's error pattern with the classical model's.

### Part F: Multilabel and multioutput classification

*Book sections: Multilabel Classification, Multioutput Classification*

**F1. Multilabel (ChestMNIST).** Use a 20,000-image training subset for classical models.

- [ ] Report how many images have zero, one, two or more findings, the frequency of each label, and which labels co-occur most.
- [ ] Train a `KNeighborsClassifier`, independent logistic regressions via `MultiOutputClassifier`, and a `ClassifierChain`. Try at least two chain orders, one based on co-occurrence.
- [ ] Report per-label ROC AUC, macro and micro F1, and Hamming loss. Explain why exact-match accuracy is a poor headline metric.
- [ ] Train a CNN with 14 sigmoid outputs and binary cross-entropy loss. Compare its mean AUC with the classical models.

**F2. Multioutput: image denoising (OrganAMNIST).**

- [ ] Add random integer noise from 0 to 100 to every pixel, clipped to 255. Targets are the clean images (784 outputs, each with 256 possible values).
- [ ] Train a `KNeighborsClassifier` (noisy to clean) and a **convolutional denoising autoencoder**.
- [ ] Compare with MSE and PSNR on the validation split, and show before/after images for 10 examples.
- [ ] Test both on a different noise distribution (for example Gaussian) and comment on generalization.
- [ ] Check whether the best organ classifier is more accurate on denoised images than on noisy ones.

### Part G: Final models and test-set evaluation

*Book section: Exercises*

- [ ] **Classical model:** tune the best classical model (for example KNN or SVC) with `GridSearchCV`. The Part E intervention may be included.
- [ ] **Deep model:** refine the CNN (sensible augmentation, batch normalization, learning-rate scheduling).
- [ ] **Benchmark:** compare with the OrganAMNIST baselines in the MedMNIST v2 paper. Aim to match or beat the published ResNet-18 (28) result.
- [ ] Evaluate both final models on the test split **once**. Report accuracy, balanced accuracy, macro F1 and a 95% bootstrap confidence interval for accuracy.
- [ ] Run **McNemar's test** on the two models' test predictions. Is the difference statistically significant?
- [ ] Report the variance of CNN test accuracy across at least 3 random seeds.

### Part H: Optional extension (up to +5 bonus)

Choose one:

- [ ] (a) Repeat Parts C to E on **OrganCMNIST** or **OrganSMNIST** (same organs, coronal and sagittal views) and discuss which conclusions carry over.
- [ ] (b) Calibrate the binary classifier with `CalibratedClassifierCV` and show reliability diagrams before and after.
- [ ] (c) Build a **reject option** that refers low-confidence images to a human, and plot accuracy against coverage.

---

## 9. Deliverables

| Deliverable | Requirements |
|---|---|
| **1. Code** | This repository: notebooks or scripts that run end to end, `requirements.txt`, and a README with run instructions. Fixed random seeds. Notebook outputs saved. |
| **2. Technical report** | 8 to 12 pages, IEEE two-column or similar (references excluded): introduction, business context, data, methods, results per part, error analysis, discussion, limitations (including why this is not a clinical tool) and conclusion. Every figure captioned and referenced in the text. |
| **3. Results summary table** | `results/summary_table.csv`: every model, key hyperparameters, CV or validation score, and (final models only) test score with confidence interval. |
| **4. Presentation** | 10-minute talk plus 5 minutes of questions. Focus on error analysis and threshold choice. |

---

## 10. Timeline

| Week | Milestone | Status |
|---|---|---|
| 1 | Parts A and B; Part C items 1 to 3. **Checkpoint:** one-page progress note with your confusion matrix | ☐ |
| 2 | Part C items 4 to 7; Part D | ☐ |
| 3 | Part E; Part F | ☐ |
| 4 | Part G; optional Part H; report; presentation | ☐ |

---

## 11. Grading Rubric

**100 points + 5 bonus**

| Component | Points | What earns full marks |
|---|---:|---|
| A. Exploration | 5 | Clear plots; correct observations on imbalance and the left/right cue |
| B–C. Binary classifier and performance measures | 25 | All measures correct and verified by hand; custom CV matches; threshold meets 95% recall on validation data; PR vs ROC argued with evidence |
| D. Multiclass | 12 | Correct OvO/OvR explanation and comparison; scaling effect explained; balanced accuracy discussed; working CNN baseline |
| E. Error analysis | 18 | Clear diagnosis; testable hypotheses; flip experiment explained; interventions measured properly |
| F. Multilabel and multioutput | 15 | Correct multilabel metrics; chain-order study; denoiser comparison with generalization test |
| G. Final evaluation | 10 | Test set used once; benchmark comparison; confidence interval, McNemar test and seed variance reported |
| Report and code quality | 10 | Reproducible, clean code; clear, honest writing; good figures |
| Presentation | 5 | Clear, on time, answers questions well |
| H. Extension (bonus) | +5 | Thoughtful, well-executed extension |

---

## 12. Rules and Practical Notes

- **Compute.** SVC and KNN on tens of thousands of images are slow. Subsample where the task allows it and say so in the report. A free GPU (for example Google Colab) is enough for the CNN parts.
- **Reproducibility.** Every number in the report must be reproducible from this repository.
- **Licensing and citation.** Cite the MedMNIST v1 and v2 papers, and the source datasets listed on the MedMNIST website.
- **Academic integrity.** Documentation, the textbook and public tutorials may be consulted, but adapted code must be cited. Follow the course policy on AI assistants and disclose any use in an appendix.
- **Honesty.** Missing a target is acceptable. Hiding it, or tuning on the test set, is not.

---

## 13. References

1. A. Géron, *Hands-On Machine Learning with Scikit-Learn, Keras, and TensorFlow*, Chapter 3: Classification. O'Reilly.
2. J. Yang, R. Shi, D. Wei, Z. Liu, L. Zhao, B. Ke, H. Pfister and B. Ni, "MedMNIST v2 – A large-scale lightweight benchmark for 2D and 3D biomedical image classification," *Scientific Data*, 10, 41, 2023. <https://doi.org/10.1038/s41597-022-01721-8>
3. J. Yang, R. Shi and B. Ni, "MedMNIST classification decathlon: A lightweight AutoML benchmark for medical image analysis," *IEEE ISBI*, 2021.
4. T. Fawcett, "An introduction to ROC analysis," *Pattern Recognition Letters*, 27(8), 2006.
5. T. Saito and M. Rehmsmeier, "The precision-recall plot is more informative than the ROC plot when evaluating binary classifiers on imbalanced datasets," *PLOS ONE*, 10(3), 2015.
6. T. G. Dietterich, "Approximate statistical tests for comparing supervised classification learning algorithms," *Neural Computation*, 10(7), 1998.
7. G. Tsoumakas and I. Katakis, "Multi-label classification: An overview," *International Journal of Data Warehousing and Mining*, 3(3), 2007.
8. scikit-learn user guide, model evaluation: <https://scikit-learn.org/stable/modules/model_evaluation.html>
