// Generates Sightroute's alert sounds: original sine-tone chimes, 44.1 kHz 16-bit mono WAV.
// Run from apps/mobile:  node scripts/make-chimes.mjs
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SAMPLE_RATE = 44100;
const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'assets', 'sounds');

/**
 * One bell-like note: a sine with two quiet overtones, a 6 ms attack (no click) and an
 * exponential decay.
 */
function addNote(samples, { freq, start, length, gain }) {
  const first = Math.round(start * SAMPLE_RATE);
  const count = Math.round(length * SAMPLE_RATE);
  for (let i = 0; i < count && first + i < samples.length; i++) {
    const t = i / SAMPLE_RATE;
    const attack = Math.min(1, t / 0.006);
    const decay = Math.exp((-5 * t) / length);
    const release = Math.min(1, (count - i) / (0.01 * SAMPLE_RATE));
    const tone =
      Math.sin(2 * Math.PI * freq * t) +
      0.22 * Math.sin(2 * Math.PI * freq * 2 * t) +
      0.08 * Math.sin(2 * Math.PI * freq * 3 * t);
    samples[first + i] += gain * attack * decay * release * tone;
  }
}

function render(durationSeconds, notes) {
  const samples = new Float64Array(Math.round(durationSeconds * SAMPLE_RATE));
  for (const note of notes) addNote(samples, note);
  let peak = 0;
  for (const s of samples) peak = Math.max(peak, Math.abs(s));
  const scale = peak > 0.89 ? 0.89 / peak : 1;
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((s, i) => data.writeInt16LE(Math.round(s * scale * 32767), i * 2));

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + data.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM chunk size
  header.writeUInt16LE(1, 20); // PCM
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28); // byte rate
  header.writeUInt16LE(2, 32); // block align
  header.writeUInt16LE(16, 34); // bits per sample
  header.write('data', 36);
  header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

mkdirSync(outDir, { recursive: true });

// Approach: a rising two-note chime (E5 then A5), clear over road noise without being harsh.
writeFileSync(
  join(outDir, 'chime.wav'),
  render(0.7, [
    { freq: 659.25, start: 0, length: 0.32, gain: 0.8 },
    { freq: 880.0, start: 0.16, length: 0.54, gain: 0.8 },
  ]),
);

// Reminder: one short, quieter note (A5).
writeFileSync(
  join(outDir, 'soft.wav'),
  render(0.35, [{ freq: 880.0, start: 0, length: 0.35, gain: 0.45 }]),
);
