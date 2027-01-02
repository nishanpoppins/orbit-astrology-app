#!/usr/bin/env python3
"""Download Orbit self-hosted voice models from Hugging Face.

Models (both gated: you must accept the conditions on the model page
while logged in, then provide a read token via HF_TOKEN or `hf auth login`):
  - ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large  (MIT, gated)
  - ai4bharat/indic-parler-tts                             (Apache-2.0, gated)

This script never bypasses gated access. Checksums use the etag/sha
metadata Hugging Face returns for each file where available.
"""
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MODELS = {
    "ai4bharat/indicconformer_stt_ml_hybrid_ctc_rnnt_large": "indicconformer-ml",
    "ai4bharat/indic-parler-tts": "indic-parler-tts",
}


def main() -> int:
    try:
        from huggingface_hub import HfApi, snapshot_download
        from huggingface_hub.utils import GatedRepoError, HfHubHTTPError
    except ImportError:
        print("huggingface_hub not installed. Run scripts/setup.sh first, or:")
        print("  pip install huggingface_hub")
        return 2

    model_dir = Path(os.environ.get("MODEL_DIRECTORY", ROOT / "models"))
    model_dir.mkdir(parents=True, exist_ok=True)
    token = os.environ.get("HF_TOKEN") or None
    api = HfApi(token=token)

    for repo, folder in MODELS.items():
        dest = model_dir / folder
        print(f"\n== {repo} -> {dest}")
        try:
            info = api.model_info(repo, files_metadata=True)
            for sibling in info.siblings or []:
                etag = getattr(sibling, "etag", None) or getattr(
                    getattr(sibling, "lfs", None), "sha256", None)
                print(f"   {sibling.rfilename}  etag/sha256={etag or 'n/a'}")
            snapshot_download(repo_id=repo, local_dir=str(dest), token=token)
            print(f"   OK: {dest}")
        except GatedRepoError:
            print(f"   GATED: accept the conditions at https://huggingface.co/{repo}")
            print("   while logged in, then set HF_TOKEN to a read token and re-run.")
            return 3
        except HfHubHTTPError as exc:
            print(f"   FAILED: {exc}")
            print(f"   If this is a 401/403, accept conditions at https://huggingface.co/{repo}")
            print("   and provide HF_TOKEN (read token). Access is never bypassed.")
            return 4
    print("\nAll models present in", model_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
