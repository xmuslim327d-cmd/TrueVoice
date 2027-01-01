import traceback
import runpod
from train_job import train

def handler(event):
    job = event.get("input") or {}
    try:
        return train(job)
    except Exception as error:
        print("TrueVoice training failed:", str(error), flush=True)
        traceback.print_exc()
        return {"ok": False, "error": str(error)[:4000]}

runpod.serverless.start({"handler": handler})
