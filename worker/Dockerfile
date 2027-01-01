FROM nvidia/cuda:12.8.1-cudnn-devel-ubuntu24.04

ENV DEBIAN_FRONTEND=noninteractive \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    HF_HOME=/opt/huggingface \
    RVC_CUDA_GRAPH=0

RUN apt-get update && apt-get install -y --no-install-recommends \
    python3.12 python3.12-dev python3-pip python3-venv git ffmpeg curl libsndfile1 \
    build-essential pkg-config libgl1 libglib2.0-0 && \
    rm -rf /var/lib/apt/lists/*

RUN ln -sf /usr/bin/python3.12 /usr/local/bin/python && \
    ln -sf /usr/bin/python3.12 /usr/local/bin/python3 && \
    python -m pip install --break-system-packages --upgrade pip setuptools wheel

WORKDIR /opt/truevoice
RUN git clone --depth 1 https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI.git rvc

COPY worker/requirements.txt /opt/truevoice/worker-requirements.txt
WORKDIR /opt/truevoice/rvc
RUN python -m pip install --break-system-packages torch==2.7.1+cu128 torchaudio==2.7.1+cu128 \
    --index-url https://download.pytorch.org/whl/cu128
RUN python -m pip install --break-system-packages -r requirments_cu128_py312.txt
RUN python -m pip install --break-system-packages -r /opt/truevoice/worker-requirements.txt

RUN mkdir -p assets/weights assets/indices assets/pretrained assets/pretrained_v2 assets/hubert_base logs /opt/truevoice/worker
RUN python -m pip install --break-system-packages --upgrade huggingface_hub
RUN hf download lj1995/VoiceConversionWebUI --revision main \
    --include "hubert_base/*" "pretrained/*" "pretrained_v2/*" --local-dir assets
RUN curl -fsSL \
    https://raw.githubusercontent.com/KdaiP/AstraF0/f1b4d62dc9e71cae825133b83aad1dfa58d81478/astraf0/astraf0.pt \
    -o assets/astraf0.pt

COPY worker/handler.py worker/train_job.py worker/package_model.py /opt/truevoice/worker/
ENV PYTHONPATH=/opt/truevoice/rvc:/opt/truevoice/worker
WORKDIR /opt/truevoice
EXPOSE 8080
CMD ["uvicorn", "handler:app", "--host", "0.0.0.0", "--port", "8080"]
