# TrueVoice

TrueVoice is a mobile-first, installable web app for preparing voice-model datasets and checking on-device compute capabilities.

> **Consent rule:** Use only your own recordings or recordings whose speaker has explicitly agreed to this use. Do not use models to impersonate someone or mislead listeners.

## Current implementation

- Responsive Next.js studio for iPhone, Android, and desktop browsers.
- PWA manifest, app icon, standalone display mode, and a minimal offline navigation fallback.
- Browser-side WebGPU capability detection using `navigator.gpu.requestAdapter()`.
- Device diagnostics for secure-context status, mobile/desktop classification, CPU thread hint, and memory hint when the browser exposes them.
- Audio file selection remains in browser memory. The current interface does not upload selected audio to cloud storage.
- 120 MB per-file selection limit and supported audio extensions: WAV, MP3, FLAC, M4A, OGG, and AAC.
- Consent confirmation before any future training workflow.

## Local engine foundation — RVC training is not implemented yet

A first WebGPU compute smoke test is available at `/engine-test`. It dispatches a WGSL compute shader, reads back the output, and verifies 256 values. This tests real GPU compute rather than adapter detection alone.

Passing that test does **not** mean RVC training can run in a browser. The existing RVC training pipeline is based on Python/PyTorch and CUDA. It has not been ported to WebGPU or WebAssembly, and no mobile RVC training job can be started from this version of TrueVoice. The Start training control remains disabled intentionally.

A real local training implementation needs a compatible model/runtime port, mobile memory and thermal testing, browser lifecycle handling, and end-to-end tests on representative iPhones and Android devices. Do not treat CPU thread count or browser memory hints as reliable performance benchmarks.

## Device support notes

- iPhone/iPad: WebGPU is available in Safari on iOS/iPadOS 26 and later, subject to device and browser limitations.
- Android: WebGPU availability depends on the Android version, Chrome version, GPU, drivers, and browser allow-list. The app detects the actual adapter rather than assuming support from the OS version.
- The app must be served over HTTPS for WebGPU and service-worker functionality in normal deployments.
- If WebGPU is unavailable, the workspace and file selection still load, but local GPU training is not available.

## PWA installation

- **iPhone:** Open the site in Safari, tap Share, then choose **Add to Home Screen**.
- **Android:** Open the site in Chrome and use **Install app** or **Add to Home screen** when offered.

The service worker currently provides an offline navigation fallback only. It does not cache datasets, model weights, or training assets.

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. For realistic WebGPU and service-worker testing, use an HTTPS deployment; localhost is treated as a secure context by modern browsers.

## Privacy and safety

Selected audio is held in the page's in-memory state and is not uploaded by this UI. Refreshing or closing the tab clears the selected file list. Keep speaker consent explicit and do not use generated models to deceive listeners.


## Local audio preprocessing — first milestone

The Studio dataset list now includes **Prepare WAV** for each selected recording. Processing runs in the browser and does not upload audio.

- Reads supported audio through the browser's media decoder; actual codec support depends on the browser.
- Enforces a 3-minute per-file duration limit and a decoded-memory guard for mobile devices.
- Downmixes multi-channel audio to mono.
- Resamples to the sample rate selected in Studio (16–48 kHz supported by the utility).
- Exports mono, 16-bit PCM WAV for download.
- Keeps the generated WAV in a temporary browser object URL until it is downloaded or the file is removed.

This is dataset format preparation only. It does not denoise, separate speakers, detect/remove silence, extract HuBERT or F0 features, build an RVC index, or train a model. The browser's audio decoder and memory limits vary by device. Use only recordings with explicit speaker permission.


## Local audio signal analysis — first pass

After preparing a WAV, TrueVoice reports basic signal statistics from the resampled mono audio:

- Peak amplitude and RMS level.
- Percentage of samples at or below approximately -50 dBFS (near-silent sample ratio).
- Percentage of samples at or above 99.9% full scale (clipped sample ratio).

These are sample-level diagnostics only. They do not identify speech, speakers, words, or voice activity, and they cannot determine whether a dataset is suitable for training by themselves. Thresholds are descriptive rather than automatic pass/fail judgments. All analysis remains in the browser; no audio is uploaded.


## Local voice activity detection (VAD) — first pass

After preparing a mono WAV, **Analyze speech** runs locally in the browser. The current implementation is a lightweight energy-based detector using short audio frames, an adaptive noise-floor estimate, brief-gap bridging, and segment padding. It reports estimated speech time, low-activity time, speech percentage, segment count, and the detection threshold.

This is not a neural VAD model or speech recognition. Music, noise, and quiet speech can affect its estimates, so review the recording rather than treating the percentages as a pass/fail score. It does not edit, trim, or upload the source audio. VAD is dataset analysis only; RVC feature extraction and training are still not implemented.


## Local dataset validation — first pass

After preparing a WAV and running Analyze speech, **Validate dataset** checks each analyzed recording for simple review signals: clips shorter than 10 seconds, very low peak level, near-silent sample ratio above 35%, clipped sample ratio above 0.1%, little estimated speech activity, and near-continuous activity that may indicate background noise or music. It reports review notes per file and does not alter audio.

These are transparent heuristics, not an RVC acceptance score or a guarantee of training quality. The energy-based VAD can mistake noise/music for speech and miss quiet speech. A recording with no flags still needs listening and human review. All checks run locally in the browser; no audio is uploaded. Dataset validation is not feature extraction or training.


## Local exploratory pitch tracking

After preparing a mono WAV, **Extract pitch** runs a lightweight normalized-autocorrelation pitch estimator in the browser. It reports a median estimated fundamental frequency and voiced-frame percentage, and can export the frame-by-frame estimates as CSV. Audio remains local to the browser session.

This is a diagnostic pitch track only. It is not speaker identity extraction, HuBERT content embedding extraction, or an RVC-compatible production F0 pipeline (such as Harvest, RMVPE, or CREPE). Autocorrelation can make octave errors and can mistake music or noise for voiced speech. Review the CSV as exploratory data; do not use it as a substitute for the actual RVC feature-extraction stage. The actual HuBERT/F0 RVC pipeline and training engine remain unimplemented.
