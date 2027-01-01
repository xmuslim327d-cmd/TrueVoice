#!/usr/bin/env python3
"""Execute a complete upstream RVC training run for one TrueVoice job."""

from __future__ import annotations

import json
import os
import re
import shutil
import subprocess
import sys
import time
import urllib.parse
from pathlib import Path

import requests
from package_model import create_model_zip

ROOT = Path("/opt/truevoice/rvc")
MAX_FILE_BYTES = 120 * 1000 * 1000
ALLOWED = {".wav", ".mp3", ".flac", ".m4a", ".ogg", ".aac"}


def report(job: dict, stage: str, progress: int, message: str = "") -> None:
    print(f"TRUEVOICE_PROGRESS={progress} STAGE={stage} {message}", flush=True)
    callback = job.get("_progressCallback")
    if callable(callback):
        try:
            callback(stage, progress, message)
        except Exception as error:
            print(f"Worker progress callback failed: {error}", flush=True)
    url = job.get("progressUploadUrl")
    if url:
        try:
            requests.put(
                url,
                json={"stage": stage, "progress": progress, "message": message[:300]},
                headers={"Content-Type": "application/json"},
                timeout=15,
            ).raise_for_status()
        except Exception as error:
            print(f"Progress update failed: {error}", flush=True)


def run_stage(job: dict, stage: str, progress: int, command: list[str]) -> None:
    report(job, stage, progress, "started")
    process = subprocess.Popen(
        command, cwd=str(ROOT), stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT, text=True, bufsize=1,
        env={**os.environ, "RVC_CUDA_GRAPH": "0", "CUDA_VISIBLE_DEVICES": "0"},
    )
    tail: list[str] = []
    last_report = time.monotonic()
    assert process.stdout is not None
    for line in process.stdout:
        value = line.rstrip()
        if value:
            print(value[-1200:], flush=True)
            tail.append(value[-1200:])
            tail = tail[-60:]
        if time.monotonic() - last_report > 20:
            report(job, stage, progress, "working")
            last_report = time.monotonic()
    code = process.wait()
    if code:
        raise RuntimeError(f"{stage} failed (exit {code}):\n" + "\n".join(tail[-20:]))


def download_datasets(items: list[dict], destination: Path) -> None:
    destination.mkdir(parents=True, exist_ok=False)
    for number, item in enumerate(items):
        url = str(item.get("url", ""))
        name = Path(urllib.parse.unquote(str(item.get("name", f"audio_{number}.wav")))).name
        if Path(name).suffix.lower() not in ALLOWED:
            raise ValueError(f"Unsupported audio format: {name}")
        target = destination / f"{number:04d}_{name}"
        with requests.get(url, stream=True, timeout=(30, 180)) as response:
            response.raise_for_status()
            declared = int(response.headers.get("content-length", "0") or 0)
            if declared > MAX_FILE_BYTES:
                raise ValueError(f"{name} exceeds the 120 MB file limit.")
            written = 0
            with target.open("wb") as output:
                for chunk in response.iter_content(chunk_size=1024 * 1024):
                    if not chunk:
                        continue
                    written += len(chunk)
                    if written > MAX_FILE_BYTES:
                        raise ValueError(f"{name} exceeds the 120 MB file limit.")
                    output.write(chunk)
        if written == 0:
            raise ValueError(f"Audio file is empty: {name}")


def execute(job: dict) -> dict:
    job_id = str(job["jobId"])
    model_name = str(job["modelName"])[:48]
    version = str(job["version"])
    sample_rate = str(job["sampleRate"])
    epochs = int(job["epochs"])
    batch_size = int(job["batchSize"])
    datasets = job.get("datasets")

    if version not in {"v1", "v2"} or sample_rate not in {"32k", "40k", "48k"}:
        raise ValueError("Unsupported RVC model configuration.")
    if version == "v2" and sample_rate == "40k":
        raise ValueError("RVC v2 supports 32 kHz or 48 kHz.")
    if epochs not in {100, 200, 300, 400} or batch_size not in {2, 4, 6, 8, 12, 16}:
        raise ValueError("Invalid training settings.")
    if not isinstance(datasets, list) or not datasets or len(datasets) > 80:
        raise ValueError("No dataset files were supplied.")

    exp = "tv_" + re.sub(r"[^a-zA-Z0-9]", "", job_id)[:28]
    exp_dir = ROOT / "logs" / exp
    upload_dir = ROOT / "truevoice_uploads" / exp
    archive_dir = Path("/tmp/truevoice-exports")
    exp_dir.mkdir(parents=True, exist_ok=False)

    try:
        report(job, "Downloading dataset", 3)
        download_datasets(datasets, upload_dir)

        sample_rate_hz = int(sample_rate[:-1]) * 1000
        run_stage(job, "Audio preprocessing", 10, [
            sys.executable, "-m", "train.preprocess",
            "--input", str(upload_dir), "--sr", str(sample_rate_hz),
            "--workers", "4", "--exp-dir", str(exp_dir), "--seconds", "3.7",
        ])
        run_stage(job, "Pitch extraction", 22, [
            sys.executable, "-m", "train.dataset.extract_f0",
            "--exp-dir", str(exp_dir),
        ])
        run_stage(job, "HuBERT feature extraction", 34, [
            sys.executable, "-m", "train.dataset.extract_hubert_feature",
            "--device", "cuda", "--gpu", "0", "--version", version,
            "--exp-dir", str(exp_dir), "--half", "true",
        ])

        report(job, "Preparing training files", 45)
        config_kind = "v1" if version == "v1" or sample_rate == "40k" else "v2"
        config_source = ROOT / "configs" / config_kind / f"{sample_rate}.json"
        if not config_source.is_file():
            raise RuntimeError(f"RVC config not found: {config_source}")
        config = json.loads(config_source.read_text(encoding="utf-8"))
        (exp_dir / "config.json").write_text(json.dumps(config, indent=2), encoding="utf-8")

        feature_dim = 256 if version == "v1" else 768
        gt_dir = exp_dir / "0_gt_wavs"
        feature_dir = exp_dir / f"3_feature{feature_dim}"
        f0_dir = exp_dir / "2a_f0"
        f0nsf_dir = exp_dir / "2b-f0nsf"
        rows = []
        for wav in sorted(gt_dir.glob("*.wav")):
            name = wav.name
            feature = feature_dir / f"{wav.stem}.npy"
            coarse = f0_dir / f"{name}.npy"
            continuous = f0nsf_dir / f"{name}.npy"
            if all(p.is_file() and p.stat().st_size for p in (feature, coarse, continuous)):
                rows.append("|".join(map(str, (wav, feature, coarse, continuous, 0))))
        if not rows:
            raise RuntimeError("RVC did not produce complete training features. Check that the recordings contain clear speech.")
        (exp_dir / "filelist.txt").write_text("\n".join(rows) + "\n", encoding="utf-8")

        pretrained = ROOT / "assets" / ("pretrained" if version == "v1" else "pretrained_v2")
        generator = pretrained / f"f0G{sample_rate}.pth"
        discriminator = pretrained / f"f0D{sample_rate}.pth"
        if not generator.is_file() or not discriminator.is_file():
            raise RuntimeError(f"Pretrained weights are missing for {version}/{sample_rate}.")

        run_stage(job, "Training voice model", 50, [
            sys.executable, "-m", "train.train",
            "-e", exp, "-sr", sample_rate, "-bs", str(batch_size),
            "-te", str(epochs), "-se", str(epochs),
            "-l", "1", "-c", "0", "-sw", "1", "-v", version,
            "-g", "0", "-pg", str(generator), "-pd", str(discriminator),
        ])

        run_stage(job, "Building retrieval index", 88, [
            sys.executable, "-m", "train.train_index",
            "--experiment", exp, "--version", version,
            "--output", str(ROOT / "assets" / "indices"),
            "--workers", "4", "--mode", "single",
        ])

        checkpoint = ROOT / "assets" / "weights" / f"{exp}.pth"
        if not checkpoint.is_file():
            candidates = sorted(
                (exp_dir).glob("G_*.pth"),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )
            if not candidates:
                raise RuntimeError("Training completed without producing an inference checkpoint.")
            checkpoint = candidates[0]

        indexes = sorted(
            exp_dir.glob("added*.index"),
            key=lambda p: p.stat().st_mtime,
            reverse=True,
        )
        if not indexes:
            indexes = sorted(
                (ROOT / "assets" / "indices").glob(f"*{exp}*.index"),
                key=lambda p: p.stat().st_mtime,
                reverse=True,
            )
        if not indexes:
            raise RuntimeError("Index training completed without producing an .index file.")

        report(job, "Packaging model ZIP", 95)
        archive = create_model_zip(checkpoint, indexes[0], model_name, archive_dir)
        size = archive.stat().st_size
        if size <= 0:
            raise RuntimeError("Generated ZIP is empty.")
        report(job, "Uploading model ZIP", 98)
        with archive.open("rb") as stream:
            response = requests.put(
                str(job["outputUploadUrl"]),
                data=stream,
                headers={"Content-Type": "application/zip", "Content-Length": str(size)},
                timeout=(30, 900),
            )
        response.raise_for_status()
        report(job, "Complete", 100)
        return {
            "ok": True,
            "zipPathname": str(job["outputPathname"]),
            "modelName": model_name,
            "zipSize": size,
        }
    finally:
        shutil.rmtree(upload_dir, ignore_errors=True)
        shutil.rmtree(exp_dir, ignore_errors=True)
        (ROOT / "assets" / "weights" / f"{exp}.pth").unlink(missing_ok=True)
        for index_file in (ROOT / "assets" / "indices").glob(f"*{exp}*.index"):
            index_file.unlink(missing_ok=True)
        shutil.rmtree(archive_dir, ignore_errors=True)


def train(job: dict) -> dict:
    return execute(job)
