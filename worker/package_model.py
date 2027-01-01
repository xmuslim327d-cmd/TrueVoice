#!/usr/bin/env python3
"""Package verified RVC outputs into one portable ZIP archive."""

from __future__ import annotations

import argparse
import os
import re
import tempfile
import zipfile
from datetime import datetime, timezone
from pathlib import Path


def safe_model_name(value: str) -> str:
    slug = re.sub(r"[^A-Za-z0-9._-]+", "-", value.strip()).strip(".-_")
    return (slug or "TrueVoice-Model")[:64]


def create_model_zip(checkpoint: Path, index: Path, model_name: str, output_dir: Path) -> Path:
    for path in (checkpoint, index):
        if path.is_symlink():
            raise ValueError(f"Symlinks are not accepted: {path.name}")
        path = path.resolve(strict=True)
        if not path.is_file() or path.stat().st_size == 0:
            raise ValueError(f"Expected a non-empty regular file: {path.name}")

    output_dir.mkdir(parents=True, exist_ok=True)
    archive_path = output_dir / f"{safe_model_name(model_name)}.zip"
    readme = (
        "TrueVoice model export\n"
        "======================\n\n"
        f"Model: {model_name.strip() or 'TrueVoice Model'}\n"
        f"Created (UTC): {datetime.now(timezone.utc).isoformat()}\n\n"
        "Contents:\n"
        "- model.pth: RVC model checkpoint\n"
        "- model.index: RVC feature retrieval index\n\n"
        "Use this model only with the speaker's explicit permission.\n"
        "Do not use it to impersonate someone or mislead listeners.\n"
    )

    fd, temp_name = tempfile.mkstemp(prefix=".truevoice-", suffix=".zip", dir=output_dir)
    os.close(fd)
    temp_path = Path(temp_name)
    try:
        with zipfile.ZipFile(temp_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as bundle:
            bundle.write(checkpoint, arcname="model.pth")
            bundle.write(index, arcname="model.index")
            bundle.writestr("README.txt", readme)
        os.replace(temp_path, archive_path)
    finally:
        temp_path.unlink(missing_ok=True)

    return archive_path


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--checkpoint", required=True, type=Path, help="Trained RVC .pth checkpoint")
    parser.add_argument("--index", required=True, type=Path, help="Generated RVC .index file")
    parser.add_argument("--model-name", default="TrueVoice-Model")
    parser.add_argument("--output-dir", default="/tmp/truevoice-exports", type=Path)
    args = parser.parse_args()

    archive = create_model_zip(args.checkpoint, args.index, args.model_name, args.output_dir)
    print(f"ZIP_READY={archive}")
    print(f"ZIP_SIZE={archive.stat().st_size}")


if __name__ == "__main__":
    main()
