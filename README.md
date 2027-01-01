# TrueVoice

TrueVoice is a private-workspace voice-model training web app for the owner and invited friends. Version 0.1 starts with a Next.js studio interface and a separate on-demand GPU architecture.

> **Consent rule:** Train only on your own voice or recordings whose speaker has explicitly agreed to this use. Do not use models to impersonate someone or mislead listeners.

## Current status

**End-to-end application and worker code committed. External GPU endpoint setup and a real training test are still required.**

Implemented:
- Mobile-responsive Next.js studio dashboard.
- Private direct-to-Blob audio uploads for WAV, MP3, FLAC, M4A, OGG, and AAC, with a hard 120 MB (120,000,000 bytes) per-file limit and multipart transfer.
- Model name, sample-rate, version, epoch, and batch-size controls.
- Training job submission, RunPod status polling, live worker-stage progress, and private ZIP download route.
- A CUDA RVC Serverless worker that preprocesses audio, extracts pitch and HuBERT features, trains the model, builds the retrieval index, packages the model, and uploads the ZIP.
- Health endpoint that reports whether GPU and object storage credentials are configured.
- GitHub Actions workflow to build and publish the GPU worker container to GHCR.

Not implemented yet:
- RunPod Serverless job submission and status polling.
- A verified end-to-end RVC CLI training pipeline.
- Persistent job history and delivery of ZIP model downloads to the browser.
- Authentication or access control.

The application now contains the full code path: browser upload to private Blob, RunPod job submission, worker progress uploads, RunPod status polling, and a signed private ZIP download. Training is enabled only when RUNPOD_API_KEY and RUNPOD_ENDPOINT_ID are configured. The first real GPU run remains unverified until the worker image is built and the RunPod endpoint is created.

## Architecture

- **Frontend:** Next.js, hosted on Vercel.
- **GPU compute:** RunPod Serverless queue-based worker, configured to scale to zero.
- **Storage:** Private Vercel Blob for datasets, job state, progress, and downloadable ZIP exports. Dataset uploads expire after one day.
- **Training engine:** Upstream RVC CLI, initially.
- **Authentication:** intentionally postponed until after the first working training flow.

Vercel should host the web interface and lightweight API routes only. Model training must run on the separate GPU worker.

## Local development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000.

## Environment variables

See `.env.example`. Do not commit real API keys or storage credentials.

## Privacy warning

Login is intentionally absent in v0.1. Anyone who can reach a deployed URL may be able to open the app. Do not put sensitive audio datasets on a publicly accessible deployment until access control is added. Keep uploaded audio private and delete it when no longer needed.

## Upstream references

- [RVC project](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI)
- [RVC CLI training guide](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI/blob/main/docs/en/cli.md)
- [RunPod Serverless overview](https://docs.runpod.io/serverless/overview)
- [RunPod storage overview](https://docs.runpod.io/storage/overview)
