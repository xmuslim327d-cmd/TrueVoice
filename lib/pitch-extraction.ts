export type PitchFrame = { timeSeconds: number; frequencyHz: number | null; confidence: number };
export type PitchTrackResult = { frames: PitchFrame[]; medianHz: number | null; voicedPercent: number; voicedFrames: number; totalFrames: number };

const TARGET_RATE = 10_000;
const FRAME_SIZE = 400; // 40 ms at 10 kHz
const HOP_SIZE = 400; // 40 ms
const MIN_F0 = 65;
const MAX_F0 = 500;
const MIN_CONFIDENCE = 0.62;

/**
 * Lightweight normalized-autocorrelation pitch estimate for local review.
 * This is NOT RVC's Harvest/CREPE/RMVPE F0 extraction and is not a training
 * feature. It is a browser-side diagnostic pitch track only.
 */
export async function extractPitchTrack(blob: Blob): Promise<PitchTrackResult> {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) throw new Error("Web Audio is not available in this browser.");
  const context = new AudioContextConstructor();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    if (!Number.isFinite(audio.duration) || audio.duration <= 0 || audio.duration > 180) {
      throw new Error("Pitch analysis supports prepared recordings up to 3 minutes.");
    }
    const source = audio.getChannelData(0);
    const ratio = audio.sampleRate / TARGET_RATE;
    const length = Math.floor(source.length / ratio);
    const samples = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const position = i * ratio;
      const left = Math.floor(position);
      const fraction = position - left;
      const right = Math.min(source.length - 1, left + 1);
      samples[i] = source[left] * (1 - fraction) + source[right] * fraction;
    }

    const minLag = Math.floor(TARGET_RATE / MAX_F0);
    const maxLag = Math.ceil(TARGET_RATE / MIN_F0);
    const frames: PitchFrame[] = [];
    const voiced: number[] = [];
    const totalFrames = Math.max(0, Math.floor((samples.length - FRAME_SIZE) / HOP_SIZE) + 1);

    for (let frame = 0; frame < totalFrames; frame++) {
      const start = frame * HOP_SIZE;
      let energy = 0;
      for (let i = 0; i < FRAME_SIZE; i++) energy += samples[start + i] ** 2;
      const rms = Math.sqrt(energy / FRAME_SIZE);
      if (rms < 0.008) {
        frames.push({ timeSeconds: start / TARGET_RATE, frequencyHz: null, confidence: 0 });
        continue;
      }

      let bestLag = -1;
      let bestScore = -1;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let cross = 0;
        let leftEnergy = 0;
        let rightEnergy = 0;
        for (let i = 0; i < FRAME_SIZE - lag; i++) {
          const a = samples[start + i];
          const b = samples[start + i + lag];
          cross += a * b;
          leftEnergy += a * a;
          rightEnergy += b * b;
        }
        const score = cross / Math.sqrt(Math.max(1e-12, leftEnergy * rightEnergy));
        if (score > bestScore) { bestScore = score; bestLag = lag; }
      }

      if (bestLag < 0 || bestScore < MIN_CONFIDENCE) {
        frames.push({ timeSeconds: start / TARGET_RATE, frequencyHz: null, confidence: Math.max(0, bestScore) });
        continue;
      }

      let refinedLag = bestLag;
      if (bestLag > minLag && bestLag < maxLag) {
        const correlation = (lag: number) => {
          let cross = 0, a2 = 0, b2 = 0;
          for (let i = 0; i < FRAME_SIZE - lag; i++) {
            const a = samples[start + i], b = samples[start + i + lag];
            cross += a * b; a2 += a * a; b2 += b * b;
          }
          return cross / Math.sqrt(Math.max(1e-12, a2 * b2));
        };
        const left = correlation(bestLag - 1);
        const center = bestScore;
        const right = correlation(bestLag + 1);
        const denominator = left - 2 * center + right;
        if (Math.abs(denominator) > 1e-9) refinedLag += 0.5 * (left - right) / denominator;
      }
      const frequencyHz = TARGET_RATE / refinedLag;
      const valid = frequencyHz >= MIN_F0 && frequencyHz <= MAX_F0;
      const result = { timeSeconds: start / TARGET_RATE, frequencyHz: valid ? frequencyHz : null, confidence: bestScore };
      frames.push(result);
      if (valid) voiced.push(frequencyHz);
    }

    voiced.sort((a, b) => a - b);
    const middle = Math.floor(voiced.length / 2);
    const medianHz = voiced.length ? (voiced.length % 2 ? voiced[middle] : (voiced[middle - 1] + voiced[middle]) / 2) : null;
    return { frames, medianHz, voicedFrames: voiced.length, totalFrames, voicedPercent: totalFrames ? voiced.length / totalFrames * 100 : 0 };
  } finally {
    await context.close().catch(() => undefined);
  }
}

export function pitchTrackToCsv(result: PitchTrackResult): string {
  return ["time_seconds,estimated_f0_hz,confidence", ...result.frames.map(frame =>
    [frame.timeSeconds.toFixed(3), frame.frequencyHz?.toFixed(2) ?? "", frame.confidence.toFixed(3)].join(",")
  )].join("\n");
}
