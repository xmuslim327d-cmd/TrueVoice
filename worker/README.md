# TrueVoice GPU worker

This directory contains the RVC training pipeline and ZIP packaging code. It is not currently connected to an active GPU provider, and no automated image publishing workflow is enabled.

The worker expects:
- Audio dataset URLs supplied by the web API.
- RVC settings (model version, sample rate, epochs, and batch size).
- A short-lived private Blob URL for the ZIP export.
- A CUDA-capable runtime with the upstream RVC assets installed.

The pipeline preprocesses audio, extracts F0 and HuBERT features, trains the RVC model, builds the retrieval index, verifies the checkpoint and index, packages model.pth, model.index and README.txt, then uploads the ZIP.

The pipeline code has not yet been verified on a real GPU. Only use a compute environment whose terms allow the account operator to use it. GPU compute may incur charges.
