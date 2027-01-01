export type VoiceActivitySegment = {
  startSeconds: number;
  endSeconds: number;
  durationSeconds: number;
};

export type VoiceActivityResult = {
  speechSeconds: number;
  silenceSeconds: number;
  speechPercent: number;
  segmentCount: number;
  thresholdDbfs: number;
  segments: VoiceActivitySegment[];
};

/**
 * Lightweight, energy-based VAD for short local recordings.
 * This is a speech-activity estimate, not a neural speech recognizer.
 */
export async function analyzeVoiceActivity(blob: Blob): Promise<VoiceActivityResult> {
  const AudioContextConstructor = window.AudioContext;
  if (!AudioContextConstructor) {
    throw new Error("Web Audio is not available in this browser.");
  }

  const context = new AudioContextConstructor();
  try {
    const audio = await context.decodeAudioData(await blob.arrayBuffer());
    if (!Number.isFinite(audio.duration) || audio.duration <= 0) {
      throw new Error("The prepared WAV has an invalid duration.");
    }
    if (audio.duration > 180) {
      throw new Error("For mobile safety, VAD is limited to recordings up to 3 minutes.");
    }

    const channel = audio.getChannelData(0);
    const sampleRate = audio.sampleRate;
    const frameSize = Math.max(1, Math.round(sampleRate * 0.03));
    const hopSize = Math.max(1, Math.round(sampleRate * 0.01));
    const frameCount = Math.max(1, Math.ceil(Math.max(0, channel.length - frameSize) / hopSize) + 1);
    const levels = new Float32Array(frameCount);

    for (let frame = 0; frame < frameCount; frame++) {
      const start = frame * hopSize;
      const end = Math.min(channel.length, start + frameSize);
      let sumSquares = 0;
      for (let i = start; i < end; i++) sumSquares += channel[i] * channel[i];
      levels[frame] = Math.sqrt(sumSquares / Math.max(1, end - start));
    }

    const sortedLevels = Array.from(levels).sort((a, b) => a - b);
    const noiseFloor = sortedLevels[Math.floor((sortedLevels.length - 1) * 0.2)] ?? 0;
    const threshold = Math.max(0.006, noiseFloor * 2.5);
    const active = new Uint8Array(frameCount);
    for (let i = 0; i < frameCount; i++) active[i] = levels[i] >= threshold ? 1 : 0;

    // Bridge brief gaps (up to 200 ms) so syllable breaks do not split speech.
    const maxGapFrames = 20;
    let cursor = 0;
    while (cursor < active.length) {
      if (active[cursor]) {
        cursor++;
        continue;
      }
      const gapStart = cursor;
      while (cursor < active.length && !active[cursor]) cursor++;
      const gapLength = cursor - gapStart;
      if (gapStart > 0 && cursor < active.length && gapLength <= maxGapFrames) {
        active.fill(1, gapStart, cursor);
      }
    }

    const frameSeconds = hopSize / sampleRate;
    const padFrames = 8; // 80 ms context around each detected region.
    const minSegmentFrames = 18; // Ignore detections shorter than roughly 180 ms.
    const segments: VoiceActivitySegment[] = [];
    cursor = 0;
    while (cursor < active.length) {
      if (!active[cursor]) {
        cursor++;
        continue;
      }
      const rawStart = cursor;
      while (cursor < active.length && active[cursor]) cursor++;
      const rawEnd = cursor;
      if (rawEnd - rawStart < minSegmentFrames) continue;

      const startFrame = Math.max(0, rawStart - padFrames);
      const endFrame = Math.min(frameCount, rawEnd + padFrames);
      const startSeconds = Math.min(audio.duration, startFrame * frameSeconds);
      const endSeconds = Math.min(audio.duration, endFrame * frameSeconds);
      const previous = segments[segments.length - 1];

      if (previous && startSeconds - previous.endSeconds <= 0.15) {
        previous.endSeconds = endSeconds;
        previous.durationSeconds = previous.endSeconds - previous.startSeconds;
      } else {
        segments.push({
          startSeconds,
          endSeconds,
          durationSeconds: endSeconds - startSeconds,
        });
      }
    }

    const speechSeconds = Math.min(
      audio.duration,
      segments.reduce((total, segment) => total + segment.durationSeconds, 0),
    );

    return {
      speechSeconds,
      silenceSeconds: Math.max(0, audio.duration - speechSeconds),
      speechPercent: (speechSeconds / audio.duration) * 100,
      segmentCount: segments.length,
      thresholdDbfs: 20 * Math.log10(Math.max(threshold, 1e-8)),
      segments,
    };
  } finally {
    await context.close().catch(() => undefined);
  }
}
