export type AudioPreprocessResult = {
  blob: Blob;
  durationSeconds: number;
  sourceSampleRate: number;
  sourceChannels: number;
  targetSampleRate: number;
  peak: number;
  rms: number;
  nearSilencePercent: number;
  clippedPercent: number;
};

const MAX_DURATION_SECONDS = 3 * 60;
const MAX_DECODED_SAMPLES = 22_000_000;

function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const audio = new Audio();
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      const duration = audio.duration;
      clearTimeout(timeout);
      audio.removeAttribute("src");
      audio.load();
      URL.revokeObjectURL(url);
      if (error) reject(error);
      else resolve(Number.isFinite(duration) && duration > 0 ? duration : null);
    };
    const timeout = window.setTimeout(() => finish(new Error("Could not read audio metadata. Try a WAV or M4A file.")), 12_000);
    audio.preload = "metadata";
    audio.onloadedmetadata = () => finish();
    audio.onerror = () => finish(new Error("This browser cannot read this audio format. Try converting it to WAV or M4A first."));
    audio.src = url;
  });
}

function encodeMonoPcm16(samples: Float32Array, sampleRate: number): Blob {
  const bytesPerSample = 2;
  const dataSize = samples.length * bytesPerSample;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };

  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * bytesPerSample, true);
  view.setUint16(32, bytesPerSample, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);

  for (let i = 0; i < samples.length; i++) {
    const sample = Math.max(-1, Math.min(1, samples[i]));
    const pcm = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
    view.setInt16(44 + i * 2, pcm, true);
  }

  return new Blob([buffer], { type: "audio/wav" });
}

export async function preprocessAudioFile(file: File, targetSampleRate: number): Promise<AudioPreprocessResult> {
  if (!Number.isInteger(targetSampleRate) || targetSampleRate < 16_000 || targetSampleRate > 48_000) {
    throw new Error("Choose a target sample rate between 16 kHz and 48 kHz.");
  }

  // Safari may report an unknown duration for some local audio containers.
  // Use metadata as an early size guard when available, then verify duration
  // from the decoded AudioBuffer below when metadata is unavailable.
  const metadataDuration = await readDuration(file);
  if (metadataDuration !== null && metadataDuration > MAX_DURATION_SECONDS) {
    throw new Error("For mobile safety, process files up to 3 minutes each. Split longer recordings into shorter clips first.");
  }

  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) throw new Error("Web Audio is not available in this browser.");

  const decodeContext = new AudioContextConstructor();
  try {
    const decoded = await decodeContext.decodeAudioData(await file.arrayBuffer());
    const sourceChannels = decoded.numberOfChannels;
    const sourceSampleRate = decoded.sampleRate;
    const frameCount = decoded.length;
    const decodedDuration = decoded.duration;

    if (!Number.isFinite(decodedDuration) || decodedDuration <= 0) {
      throw new Error("The browser decoded the file but could not determine a valid audio duration. Try exporting it as WAV or M4A.");
    }
    if (decodedDuration > MAX_DURATION_SECONDS) {
      throw new Error("For mobile safety, process files up to 3 minutes each. Split longer recordings into shorter clips first.");
    }

    if (frameCount * sourceChannels > MAX_DECODED_SAMPLES) {
      throw new Error("This audio expands beyond the mobile memory safety limit. Use a shorter or lower-sample-rate file.");
    }

    const mono = new Float32Array(frameCount);
    for (let channel = 0; channel < sourceChannels; channel++) {
      const channelData = decoded.getChannelData(channel);
      for (let i = 0; i < frameCount; i++) mono[i] += channelData[i] / sourceChannels;
    }

    const OfflineContext = window.OfflineAudioContext;
    if (!OfflineContext) throw new Error("Offline audio resampling is not supported by this browser.");
    const outputFrames = Math.ceil(frameCount * targetSampleRate / sourceSampleRate);
    const offline = new OfflineContext(1, outputFrames, targetSampleRate);
    const monoBuffer = offline.createBuffer(1, frameCount, sourceSampleRate);
    monoBuffer.copyToChannel(mono, 0);
    const source = offline.createBufferSource();
    source.buffer = monoBuffer;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const output = rendered.getChannelData(0);
    let peak = 0;
    let sumSquares = 0;
    let nearSilenceSamples = 0;
    let clippedSamples = 0;
    const nearSilenceThreshold = 0.0031623; // approximately -50 dBFS
    const clippingThreshold = 0.999;
    for (let i = 0; i < output.length; i++) {
      const raw = output[i];
      const value = Math.max(-1, Math.min(1, raw));
      const absolute = Math.abs(value);
      peak = Math.max(peak, absolute);
      sumSquares += value * value;
      if (absolute <= nearSilenceThreshold) nearSilenceSamples++;
      if (absolute >= clippingThreshold) clippedSamples++;
    }

    const blob = encodeMonoPcm16(output, targetSampleRate);
    const sampleCount = Math.max(1, output.length);
    const rms = Math.sqrt(sumSquares / sampleCount);
    return {
      blob,
      durationSeconds: output.length / targetSampleRate,
      sourceSampleRate,
      sourceChannels,
      targetSampleRate,
      peak,
      rms,
      nearSilencePercent: (nearSilenceSamples / sampleCount) * 100,
      clippedPercent: (clippedSamples / sampleCount) * 100,
    };
  } finally {
    await decodeContext.close().catch(() => undefined);
  }
}
