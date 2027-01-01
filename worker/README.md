# TrueVoice GPU worker

This is a provider-neutral, authenticated HTTP worker for a CUDA-capable machine. It is separate from the Vercel web app and exposes only the small API needed by TrueVoice.

## API

- `GET /health` — authenticated GPU availability check.
- `POST /jobs` — authenticated job submission (returns HTTP 202).
- `GET /jobs/{jobId}` — authenticated status/progress lookup.

The worker binds to port `8080`. Set `WORKER_API_TOKEN` to a long random secret before starting it. Expose it only over HTTPS and keep the token private. Do not put the token in browser code.

## Run with Docker

Build the image from the repository root:

```bash
docker build -f worker/Dockerfile -t truevoice-gpu-worker .
```

Start it on a CUDA-capable host with the NVIDIA container runtime:

```bash
docker run --gpus all -p 8080:8080 \
  -e WORKER_API_TOKEN="replace-with-a-long-random-secret" \
  truevoice-gpu-worker
```

The machine must have a compatible NVIDIA driver and GPU. Use a compute environment whose terms explicitly allow this workload and web-triggered jobs. GPU compute may incur charges; this worker does not provide free compute.

## Vercel environment variables

Set these server-side variables in the TrueVoice Vercel project:

- `WORKER_API_URL`: the HTTPS base URL of this worker (no trailing slash).
- `WORKER_API_TOKEN`: the same secret configured on the worker.
- `BLOB_READ_WRITE_TOKEN`: managed by Vercel Blob.

Redeploy the web app after setting the variables. The health card should report the GPU as connected only when the worker responds and CUDA is available.

## Runtime behavior and limitations

- One GPU job runs at a time by default; the queue is held in worker memory.
- Job status is lost if the worker process restarts. Do not restart it during a training run.
- The web app stores durable job metadata and private datasets/exports in Vercel Blob.
- The worker downloads datasets from short-lived private URLs and uploads the ZIP directly to a short-lived private URL.
- Train only on your own voice or recordings whose speaker explicitly agreed. Never use generated models to impersonate someone or mislead listeners.
