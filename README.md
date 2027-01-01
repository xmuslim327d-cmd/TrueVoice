# TrueVoice

TrueVoice is a private-workspace voice-model training web app for the owner and invited friends. It uses a Next.js studio interface and a separate, provider-neutral GPU worker.

> **Consent rule:** Train only on your own voice or recordings whose speaker has explicitly agreed to this use. Do not use models to impersonate someone or mislead listeners.

## Current status

Implemented:
- Mobile-responsive Next.js studio dashboard.
- Private direct-to-Blob audio uploads for WAV, MP3, FLAC, M4A, OGG, and AAC, with a hard 120 MB (120,000,000 bytes) per-file limit and multipart transfer.
- Model name, sample-rate, version, epoch, and batch-size controls.
- Training job submission, worker status polling, live stage progress, and private ZIP download route.
- A CUDA RVC worker with an authenticated HTTP API; it preprocesses audio, extracts pitch and HuBERT features, trains the model, builds the retrieval index, packages the model, and uploads the ZIP.
- Health endpoint that checks worker connectivity and CUDA availability.

Not yet verified:
- The GPU worker image has not been built and run on a real CUDA machine in this environment.
- A real GPU training job has not completed end-to-end.
- The worker needs to be deployed on a compute environment whose terms allow this workload and web-triggered processing.
- Vercel server-side environment variables must be configured before training can start.

## Architecture

- **Frontend:** Next.js, hosted on Vercel.
- **API and job metadata:** Next.js route handlers and private Vercel Blob.
- **GPU compute:** Separate authenticated HTTP worker in `worker/`, listening on port 8080.
- **Storage:** Private Vercel Blob for datasets, job state, progress, and downloadable ZIP exports.
- **Training engine:** Upstream RVC CLI.

Vercel hosts only the web interface and lightweight API routes. Model training runs on the separate CUDA worker.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## GPU worker setup

See [worker/README.md](worker/README.md) for the Docker build/run commands and required Vercel environment variables. Do not expose the worker without HTTPS and a strong secret token. Keep Vercel Deployment Protection enabled until app-level authentication and access controls are implemented.

## Environment variables

- `WORKER_API_URL`: HTTPS URL for the worker API (server-side only).
- `WORKER_API_TOKEN`: shared secret for the web app and worker (server-side only).
- `BLOB_READ_WRITE_TOKEN`: managed by Vercel Blob.

Never commit real API keys or storage credentials.

## Privacy and safety

App-level login is intentionally postponed. Keep Vercel Deployment Protection enabled so only authorized workspace members can reach upload and training APIs. Train only on recordings with explicit speaker permission. Dataset and export links are short-lived and private.
