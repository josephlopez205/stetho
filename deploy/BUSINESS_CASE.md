# Stetho: business case

**Stetho: listen closely to your labels.** Label QA for small medical-image datasets.

> **Not for clinical use.** This is a course project. It must not be used for diagnosis,
> triage or any decision about a patient. The healthcare name refers to checking the
> *dataset*, not patients.

## 1. Problem

Teams that build medical-imaging models spend much of their budget on labels, and the labels are
still noisy. A wrong organ tag on a CT slice, or a missing finding on a chest X-ray, teaches a model
the wrong thing and makes its reported accuracy unreliable. Re-reviewing every image by hand is slow
and costly, and most of that time goes on images whose labels were already right.

## 2. Users

- **ML engineers** who curate or check training data in the MedMNIST style: 28×28 grayscale CT
  organ slices and chest X-rays.
- **Annotation leads** who decide which images go back to a reviewer.

Clinicians and patients are not users.

## 3. Proposed solution

A web tool that **ranks images by how likely their label is wrong**, so reviewers check the
riskiest ones first. The model never relabels anything: it orders a queue, and a person makes every
decision.

| Feature | What the user sees | Model behind it |
| --- | --- | --- |
| Organ label audit | Upload images with their given organ labels. A table, ranked by suspect score (1 − the model's probability of the given label), shows the predicted organ and the top 3 classes. CSV export. | Refined CNN, seed 42 (Part G) |
| Single-image check | The predicted organ, the top 3 classes with probabilities, and the flags below. | Refined CNN |
| Liver screen | A high-recall "possible liver" flag, set to catch about 95% of liver slices. It raised no false alarms on validation, but expect some on new scans. | Refined CNN, p(liver) with a threshold set on the validation split |
| Chest findings (experimental) | Findings the model thinks may be missing from an X-ray's tags. | Chest CNN (Part F) |
| Denoise preview | The image before and after denoising, with an option to add the training noise first. It suits only that noise (uniform, 0 to 100), so it is off by default before classification. | Denoising autoencoder (Part F2) |

## 4. Why this framing fits the evidence

The numbers below come from `results/summary_table.csv`:

| Model | Validation accuracy | Test accuracy (95% bootstrap CI) |
| --- | --- | --- |
| Refined CNN, seed 42 (served) | 0.941 | 0.863 (0.858–0.869) |
| SVC, tuned | 0.959 | 0.824 (0.818–0.830) |
| Published ResNet-18 (28), MedMNIST v2 | — | 0.935 |

- The served CNN falls **about 8 points from validation to test**, and it is below the published
  baseline. A model like that should not make decisions on its own. Ranking a review queue only
  needs it to put wrong labels nearer the top than right ones.
- The bootstrap interval is **too narrow**. Test slices from the same CT scan are correlated, so
  the real uncertainty is larger.
- The chest model is weak: **mean ROC AUC 0.730** on the held-out half of validation. Its output is
  a suggestion and is labelled experimental.
- The autoencoder denoiser reached **18.7 dB PSNR**, against 12.5 dB for the KNN denoiser, on
  2,000 validation images with synthetic noise. Real scanner noise may behave differently.

## 5. How success would be measured

We have no real noisy-label data, so the claim is tested with a controlled experiment on the
**validation split** (the test split stays locked):

1. Flip 5% of validation labels to a random other organ.
2. Rank all images by suspect score.
3. Report the share of flipped labels found in the top 10% of the ranking, against 10% for a
   random order. Repeat with seeds 42, 43 and 44.

The CNN used the validation split for early stopping, so this result is somewhat optimistic.

**Result:** 0.992 ± 0.001 of the flipped labels landed in the top 10% (0.991, 0.991 and 0.994
for the three seeds), against 0.10 for a random order. A reviewer who checked only the top tenth
of the queue would have found almost every planted error. Real label errors are likely subtler
than random flips (for example a left/right mix-up), and the validation split is optimistic,
so expect lower numbers in practice.

**Liver screen:** threshold 0.997 on p(liver), with recall 0.951 and precision 1.000 on the
validation split. The threshold was chosen and scored on the same split, so recall on new scans
may be lower.

## 6. Privacy and safety

- A "not for clinical use" banner on every page.
- Uploads are processed in memory and never stored or logged.
- Only PNG and JPG files are accepted. No DICOM, so no embedded patient metadata.
- The website shows sample images from the **validation** split only, never the test split.

## 7. Out of scope

User accounts, storing datasets, retraining from user feedback, input above 28×28 resolution,
and any clinical claim.

## 8. Deployment

One Docker container (a Python API on onnxruntime plus the static Next.js site), deployed to Vercel
with `"framework": "container"`. The same image runs locally with `docker run`.

## 9. Risks

| Risk | Mitigation |
| --- | --- |
| Users treat predictions as ground truth | The tool ranks and never relabels. Caveats appear next to every result. |
| Uploads from other scanners or crops fall outside the training distribution | State the expected input (MedMNIST-style crops centred on the organ) and show the model's confidence. |
| Training slices came from only 115 CT scans, so cross-validation scores were optimistic | Quote only the validation and test figures, plus the validation–test gap. |
| Left/right organ confusion | Show the top 3 classes, so the mirrored organ is visible. |
