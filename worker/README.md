# TrueVoice GPU worker — implementation plan

The web app is intentionally separate from the GPU process. Vercel must never run model training inside a serverless web function.

## Target runtime

Use a queue-based RunPod Serverless endpoint with scale-to-zero. Queue-based jobs expose asynchronous `/run` and `/status/{job_id}` operations. A worker is billed while it is active; zero active workers avoids idle GPU compute charges.

## Required worker contract

Input:
- A short-lived, signed dataset download URL (or object key resolved using worker-side storage credentials).
- A generated experiment ID.
- RVC version, sample rate, epoch count, batch size, and pitch setting.
- An explicit confirmation that the speaker consented to training.

Output:
- Job state and stage updates.
- Sanitized logs.
- Object keys for the exported `.pth` and `.index` artifacts.

## Training pipeline

The current RVC CLI documents these stages:
1. `python -m train.preprocess --input DATASET --sr 40000 --workers N --exp-dir logs/EXPERIMENT --seconds 3.7`
2. `python -m train.dataset.extract_f0 --exp-dir logs/EXPERIMENT`
3. `python -m train.dataset.extract_hubert_feature --device cuda --gpu 0 --version v2 --exp-dir logs/EXPERIMENT --half true`
4. Generate and validate the experiment `config.json` and `filelist.txt`.
5. `python -m train.train -e EXPERIMENT -sr 40k -bs BATCH -g 0 -te EPOCHS -se 5 -pg assets/pretrained_v2/f0G40k.pth -pd assets/pretrained_v2/f0D40k.pth -l 0 -c 0 -sw 1 -v v2`
6. `python -m train.train_index --experiment EXPERIMENT --version v2 --output assets/indices --workers N --mode single`

The upstream CLI notes that `config.json` and `filelist.txt` are required before model training. Do not mark a job complete until both the inference-ready checkpoint and index have been verified and uploaded to persistent object storage.

## ZIP model export

After RVC training and index generation have both succeeded, package the two verified files into one archive:

```bash
python worker/package_model.py \
  --checkpoint /path/to/trained-model.pth \
  --index /path/to/trained-model.index \
  --model-name "My Voice Model" \
  --output-dir /tmp/truevoice-exports
```

The script creates one ZIP containing exactly:
- `model.pth`
- `model.index`
- `README.txt`

It rejects missing, empty, or symlink inputs and writes the archive atomically. Unit tests are in `worker/test_package_model.py` and can be run with `python -m unittest discover -s worker -p 'test_*.py'`.

**Important delivery limitation:** a ZIP created on the worker's temporary disk disappears when that worker is removed. RunPod Serverless job results are retained for a limited period and the standard job API has payload limits; large binary artifacts should not be returned as base64 JSON. A real download flow still needs a transfer destination that can serve the ZIP (for example, an approved object-storage target or a suitable RunPod storage option) and a short-lived download URL. Until that is implemented, this is packaging support only—not an end-to-end downloadable export.

## Security and reliability

- Never expose RunPod or object-storage credentials to the browser.
- Restrict accepted archive formats and extract files safely (reject path traversal and symlinks).
- Enforce upload size, duration, and archive expansion limits.
- Keep datasets private and delete them when the owner requests deletion.
- Use a bounded execution timeout and persist logs/checkpoints outside the worker's ephemeral disk.
- Train only on the user's own voice or a speaker's recordings with explicit permission.

## Current status

The frontend and health-check API are the first milestone. The RunPod endpoint, object storage, and verified RVC CLI orchestration are not configured yet. No real training job can be submitted until those parts are implemented and credentials are supplied.
