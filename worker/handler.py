#!/usr/bin/env python3
"""Authenticated HTTP API for the TrueVoice GPU worker."""
from __future__ import annotations
import hmac
import os
import threading
import traceback
import uuid
from concurrent.futures import ThreadPoolExecutor
from typing import Any
import torch
from fastapi import FastAPI, Header, HTTPException
from train_job import train

app = FastAPI(title="TrueVoice GPU Worker", version="1.0.0")
TOKEN = os.environ.get("WORKER_API_TOKEN", "")
MAX_WORKERS = max(1, min(int(os.environ.get("WORKER_CONCURRENCY", "1")), 2))
executor = ThreadPoolExecutor(max_workers=MAX_WORKERS, thread_name_prefix="truevoice")
jobs: dict[str, dict[str, Any]] = {}
jobs_lock = threading.Lock()

def require_token(authorization: str | None) -> None:
    if len(TOKEN) < 32:
        raise HTTPException(status_code=503, detail="Set WORKER_API_TOKEN to a random secret with at least 32 characters.")
    supplied = authorization.removeprefix("Bearer ").strip() if authorization else ""
    if not hmac.compare_digest(supplied, TOKEN):
        raise HTTPException(status_code=401, detail="Unauthorized.")

def run_job(job_id: str, payload: dict[str, Any]) -> None:
    def progress(stage: str, percent: int, message: str) -> None:
        with jobs_lock:
            current = jobs.get(job_id)
            if current:
                current.update({"stage": stage, "progress": percent, "message": message[:300]})
    with jobs_lock:
        jobs[job_id].update({"status": "IN_PROGRESS", "stage": "Starting GPU training", "progress": 1})
    try:
        payload["_progressCallback"] = progress
        output = train(payload)
        if output.get("ok") is not True:
            raise RuntimeError(str(output.get("error") or "Training did not complete."))
        with jobs_lock:
            jobs[job_id].update({"status": "COMPLETED", "stage": "Model ZIP ready", "progress": 100, "output": output})
    except Exception as error:
        print("TrueVoice training failed:", str(error), flush=True)
        traceback.print_exc()
        with jobs_lock:
            jobs[job_id].update({"status": "FAILED", "stage": "Training failed", "error": str(error)[:4000]})

@app.get("/health")
def health(authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_token(authorization)
    available = torch.cuda.is_available()
    return {
        "ok": True,
        "gpuAvailable": available,
        "gpuName": torch.cuda.get_device_name(0) if available else None,
        "concurrency": MAX_WORKERS,
    }

@app.post("/jobs", status_code=202)
def submit_job(payload: dict[str, Any], authorization: str | None = Header(default=None)) -> dict[str, str]:
    require_token(authorization)
    if not torch.cuda.is_available():
        raise HTTPException(status_code=503, detail="No CUDA GPU is available on this worker.")
    job_id = str(payload.get("jobId", ""))
    try:
        uuid.UUID(job_id)
    except (ValueError, TypeError, AttributeError):
        raise HTTPException(status_code=400, detail="A valid jobId is required.")
    with jobs_lock:
        if job_id in jobs:
            raise HTTPException(status_code=409, detail="This job has already been submitted.")
        active = sum(item["status"] in {"IN_QUEUE", "IN_PROGRESS"} for item in jobs.values())
        if active >= MAX_WORKERS + 1:
            raise HTTPException(status_code=429, detail="Worker queue is full. Try again later.")
        jobs[job_id] = {"jobId": job_id, "status": "IN_QUEUE", "stage": "Queued for GPU", "progress": 0}
    executor.submit(run_job, job_id, dict(payload))
    return {"jobId": job_id, "status": "IN_QUEUE", "stage": "Queued for GPU"}

@app.get("/jobs/{job_id}")
def get_job(job_id: str, authorization: str | None = Header(default=None)) -> dict[str, Any]:
    require_token(authorization)
    with jobs_lock:
        job = jobs.get(job_id)
        if not job:
            raise HTTPException(status_code=404, detail="Training job not found on this worker.")
        return dict(job)
