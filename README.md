# TrueVoice

TrueVoice is a Google Colab-based **voice-model training workspace**. The first version uses the open-source RVC (Retrieval-based Voice Conversion) training framework and focuses on preparing a dataset, training a model, building its retrieval index, and exporting the resulting model files.

> **Consent rule:** Train only on your own voice or on recordings whose speaker has explicitly given you permission for this use. Do not use this project to impersonate someone or mislead listeners.

## Getting started

1. Open [TrueVoice_Trainer.ipynb](notebooks/TrueVoice_Trainer.ipynb) in GitHub.
2. Choose **Open in Colab** (or upload the notebook to Google Colab).
3. In Colab, select **Runtime → Change runtime type → GPU**.
4. Run the notebook cells from top to bottom.
5. Open the generated RVC interface and use its **Training** tab.
6. After training, build the feature index and export an inference-ready model checkpoint.
7. Use the notebook's final export cell to copy the `.pth` and `.index` files into Google Drive.

## What the first version does

- Checks that Colab has a compatible Python runtime and NVIDIA GPU.
- Installs the pinned RVC training dependencies.
- Downloads the RVC v2 pretrained assets required for training.
- Starts the RVC interface through Colab.
- Keeps this repository focused on **training and model export**. Voice conversion is a separate future stage.

## Important notes

- Colab runtimes are temporary. Save exported files to Google Drive before disconnecting.
- GPU availability, runtime versions, installation time, and training speed depend on the Colab session.
- The notebook currently targets the RVC project's Python 3.12 / CUDA 12.8 dependency set. If Colab changes its runtime incompatibly, the environment-check cell will stop rather than silently install a mismatched stack.
- RVC's upstream project and training documentation are maintained at:
  - https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI
  - https://github.com/RVC-Project/Retrieval-based-Voice-Conversion-WebUI/blob/main/docs/en/training_tips_en.md

## Project status

**Prototype / first training notebook.** The notebook has been committed, but it still needs a real Google Colab GPU run before we can claim the full setup and training/export flow has been tested end to end.
