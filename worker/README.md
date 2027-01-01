# TrueVoice RunPod Serverless worker

This GPU worker executes the upstream RVC training pipeline and stores exports in the connected private Vercel Blob store.

## Container image

GitHub Actions builds and publishes ghcr.io/xmuslim327d-cmd/truevoice-worker:latest when worker files change on main. The image contains CUDA-enabled PyTorch, upstream RVC source, pretrained weights, HuBERT and AstraF0 assets.

## RunPod endpoint

Create a queue-based Serverless endpoint using that image. Set minimum workers to 0 and maximum workers to 1 for the first test. Allow a long enough execution timeout for 100–400 epochs. The web app submits jobs to /run and polls /status/{job_id}.

The worker receives short-lived private Blob download URLs for each dataset and a single-use, size-limited private Blob upload URL for the final ZIP. It does not need the store's read/write token.

## Pipeline

1. Download audio files and enforce the 120 MB per-file ceiling.
2. Preprocess and slice recordings with upstream RVC.
3. Extract pitch and HuBERT features.
4. Create the RVC config and training file list.
5. Train using the matching pretrained weights.
6. Build the FAISS retrieval index.
7. Verify the checkpoint and index, then create a ZIP containing model.pth, model.index and README.txt.
8. Upload the ZIP directly to private Blob storage.

Training inputs and intermediate files are removed from the worker after the job. The exported ZIP remains in private Blob storage.

## Required Vercel environment variables

- RUNPOD_API_KEY
- RUNPOD_ENDPOINT_ID

Do not commit credentials. GPU execution is billed by RunPod while a worker is running. Only train on the user's own voice or recordings whose speaker explicitly consented.