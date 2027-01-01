# TrueVoice

TrueVoice is a private-workspace voice-model training web app for the owner and invited friends. Version 0.1 starts with a Next.js studio interface and a separate on-demand GPU architecture.

> **Consent rule:** Train only on your own voice or recordings whose speaker has explicitly agreed to this use. Do not use models to impersonate someone or mislead listeners.

## Current status

**Web interface foundation committed. Not production-ready.**

Implemented:
- Mobile-responsive Next.js studio dashboard.
- Private direct-to-Blob audio uploads for WAV, MP3, FLAC, M4A, OGG, and AAC, with a hard 120 MiB per-file limit and multipart transfer.
- Model name, sample-rate, version, epoch, and batch-size controls.
- Client-side training summary and a single-ZIP export placeholder.
- Worker-side ZIP packaging utility and unit tests for the expected `.pth`, `.index`, and `README.txt` bundle.
- Health endpoint that reports whether GPU and object storage credentials are configured.
- Worker architecture and RVC CLI implementation notes.

Not implemented yet:
- Uploading datasets to private Vercel Blob storage (temporary dataset objects expire after one day).
- RunPod Serverless job submission and status polling.
- A verified end-to-end RVC CLI training pipeline.
- Persistent job history and delivery of ZIP model downloads to the browser.
- Authentication or access control.

The interface uploads selected audio files directly to private Vercel Blob storage and enforces a 120 MiB maximum for each file. It does **not** start model training yet. The Start Training button remains disabled until the GPU worker and storage are configured. The worker can package verified training outputs into a ZIP, but delivery of that ZIP to the browser is not implemented yet.

## Architecture

- **Frontend:** Next.js, hosted on Vercel.
- **GPU compute:** RunPod Serverless queue-based worker, configured to scale to zero.
- **Storage:** Private Vercel Blob for temporary datasets; model artifact delivery still needs worker-side upload integration.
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
