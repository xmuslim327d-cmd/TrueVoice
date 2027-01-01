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

Not completed or not verified yet:
- The GitHub Actions image build must finish successfully and publish the worker container.
- A RunPod Serverless endpoint must be created with that image, then its API key and endpoint ID added to Vercel.
- A real GPU job must run successfully before the RVC output is considered verified.
- App-level accounts are postponed; keep Vercel Deployment Protection enabled until authentication is added.

## Architecture

- **Frontend:** Next.js, hosted on Vercel.
- **GPU compute:** Separate worker process; no compute provider is currently connected.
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

See `.env.example`. Do not commit real API keys or storage credentials. Do not configure a compute service unless its terms permit the account operator to use it.

## Privacy warning

App-level login is intentionally postponed. Keep Vercel Deployment Protection enabled so only authorized workspace members can reach the upload and training APIs. Do not disable that protection until app-level authentication and access controls exist. Train only on recordings with explicit speaker permission.

## Upstream references

- [RVC project](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI)
- [RVC CLI training guide](https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI/blob/main/docs/en/cli.md)
- [RunPod Serverless overview](https://docs.runpod.io/serverless/overview)
- [RunPod storage overview](https://docs.runpod.io/storage/overview)
