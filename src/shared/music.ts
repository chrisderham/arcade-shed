// A driving loop played by a small synthesiser, so there is no music file to download. It builds: the bass and drum
// are always there, and more parts join as the excitement rises. Eight bars long, sixteen steps to the bar.

import { mixer } from './sound';

export type Part = 'kick' | 'snare' | 'hat' | 'bass' | 'arp' | 'lead';

export interface Note {
  readonly part: Part;
  /** A MIDI note number; 0 for drums. */
  readonly pitch: number;
  /** Length in steps. */
  readonly length: number;
}

export const STEPS_PER_BAR = 16;
export const BARS = 8;
export const TOP_INTENSITY = 4;

const SLOWEST = 122;
const FASTEST = 146;
const VOLUME = 0.3;
/** Notes are handed to the sound card this far ahead, so a busy frame can't make the beat stumble. */
const AHEAD_SECONDS = 0.14;
const TICK_MS = 30;

/** The root of each bar's chord (A minor, F, C, G, then a climb back round), with its third and fifth above. */
const CHORDS: readonly (readonly [number, number, number])[] = [
  [45, 48, 52],
  [45, 48, 52],
  [41, 45, 48],
  [43, 47, 50],
  [45, 48, 52],
  [48, 52, 55],
  [41, 45, 48],
  [40, 44, 47],
];

/** Octave jumps that push the bass along: 0 is the root, 1 the octave above, null a rest. */
const BASS = [0, null, 0, 1, null, 0, 0, 1, 0, null, 0, 1, null, 0, 1, 1] as const;
const ARP = [0, 1, 2, 3, 2, 1, 2, 3] as const;

/** The tune: bar, step in the bar, pitch, length. */
const LEAD: readonly (readonly [number, number, number, number])[] = [
  [0, 0, 76, 3], [0, 3, 74, 3], [0, 6, 72, 2], [0, 8, 69, 6],
  [1, 4, 72, 2], [1, 6, 74, 2], [1, 8, 76, 3], [1, 11, 79, 5],
  [2, 0, 77, 3], [2, 3, 76, 3], [2, 6, 72, 2], [2, 8, 69, 6],
  [3, 4, 71, 2], [3, 6, 72, 2], [3, 8, 74, 8],
  [4, 0, 76, 3], [4, 3, 76, 3], [4, 6, 81, 2], [4, 8, 79, 6],
  [5, 4, 76, 2], [5, 6, 79, 2], [5, 8, 84, 3], [5, 11, 83, 5],
  [6, 0, 81, 3], [6, 3, 79, 3], [6, 6, 77, 2], [6, 8, 76, 4], [6, 12, 74, 4],
  [7, 0, 71, 4], [7, 4, 74, 4], [7, 8, 76, 4], [7, 12, 80, 4],
];

/** What sounds on one step of the loop. Intensity 0 is bass and drum; each level up to 4 adds a part. */
export function notesAt(position: number, intensity: number): Note[] {
  const bar = Math.floor(position / STEPS_PER_BAR) % BARS;
  const at = position % STEPS_PER_BAR;
  const chord = CHORDS[bar];
  const notes: Note[] = [];

  if (at % 4 === 0) {
    notes.push({ part: 'kick', pitch: 0, length: 1 });
  }
  const jump = BASS[at];
  if (jump !== null) {
    notes.push({ part: 'bass', pitch: chord[0] - 12 + jump * 12, length: 1 });
  }
  if (intensity >= 1 && at % 4 === 2) {
    notes.push({ part: 'hat', pitch: 0, length: 1 });
  }
  if (intensity >= 2) {
    // A little roll at the end of every fourth bar.
    const roll = bar % 4 === 3 && at >= 12;
    if (at === 4 || at === 12 || roll) {
      notes.push({ part: 'snare', pitch: 0, length: 1 });
    }
  }
  if (intensity >= 3) {
    const tone = ARP[at % ARP.length];
    notes.push({ part: 'arp', pitch: tone === 3 ? chord[0] + 36 : chord[tone] + 24, length: 1 });
  }
  if (intensity >= 4) {
    for (const [leadBar, leadStep, pitch, length] of LEAD) {
      if (leadBar === bar && leadStep === at) {
        notes.push({ part: 'lead', pitch, length });
      }
    }
  }
  return notes;
}

/** `progress` is how much of the level is done, 0 to 1. A good combo lifts the music at once, wherever you are. */
export function intensityFor(progress: number, combo: number): number {
  const fromProgress = Math.floor(progress * 3.4);
  const fromCombo = Math.floor(combo / 3);
  return Math.min(TOP_INTENSITY, fromProgress + fromCombo);
}

export function tempoFor(progress: number): number {
  return SLOWEST + (FASTEST - SLOWEST) * Math.min(1, Math.max(0, progress));
}

let enabled = true;
let timer = 0;
let output: GainNode | null = null;
let position = 0;
let nextAt = 0;
let intensity = 0;
let wanted = 0;
let tempo = SLOWEST;

export function setMusicOn(on: boolean): void {
  enabled = on;
  if (!on) {
    stopMusic();
  }
}

/** Call as often as you like; it does nothing while the music is already playing. */
export function startMusic(): void {
  const mix = mixer();
  if (!enabled || timer !== 0 || !mix) {
    return;
  }
  output = mix.ctx.createGain();
  output.gain.value = VOLUME;
  output.connect(mix.ctx.destination);
  nextAt = mix.ctx.currentTime + 0.06;
  // Carries on from the start of the bar it was in.
  position -= position % STEPS_PER_BAR;
  timer = window.setInterval(schedule, TICK_MS);
}

export function stopMusic(): void {
  window.clearInterval(timer);
  timer = 0;
  const mix = mixer();
  if (output && mix) {
    const fading = output;
    fading.gain.setTargetAtTime(0, mix.ctx.currentTime, 0.06);
    window.setTimeout(() => fading.disconnect(), 500);
  }
  output = null;
}

/** From the top, for a new game. */
export function rewindMusic(): void {
  position = 0;
  intensity = 0;
  wanted = 0;
}

export function feelMusic(progress: number, combo: number): void {
  wanted = intensityFor(progress, combo);
  tempo = tempoFor(progress);
}

function schedule(): void {
  const mix = mixer();
  if (!mix || !output || mix.ctx.state !== 'running') {
    return;
  }
  const now = mix.ctx.currentTime;
  if (nextAt < now - 0.2) {
    // The page was held up. Pick up from here rather than playing everything that was missed at once.
    nextAt = now + 0.05;
  }
  while (nextAt < now + AHEAD_SECONDS) {
    // Parts join on the next beat, but only leave at the end of a bar, so it never flickers.
    const beat = position % 4 === 0;
    const bar = position % STEPS_PER_BAR === 0;
    if ((beat && wanted > intensity) || bar) {
      intensity = wanted;
    }
    const seconds = 60 / tempo / 4;
    for (const note of notesAt(position, intensity)) {
      play(mix.ctx, mix.noise, output, note, nextAt, note.length * seconds);
    }
    nextAt += seconds;
    position = (position + 1) % (STEPS_PER_BAR * BARS);
  }
}

function play(ctx: AudioContext, noise: AudioBuffer, out: GainNode, note: Note, at: number, seconds: number): void {
  const frequency = 440 * Math.pow(2, (note.pitch - 69) / 12);
  switch (note.part) {
    case 'kick': {
      const osc = voice(ctx, out, 'sine', 150, at, 0.16, 0.9);
      osc.frequency.exponentialRampToValueAtTime(42, at + 0.11);
      break;
    }
    case 'snare':
      brush(ctx, noise, out, 'bandpass', 1900, at, 0.13, 0.5);
      voice(ctx, out, 'triangle', 190, at, 0.08, 0.25);
      break;
    case 'hat':
      brush(ctx, noise, out, 'highpass', 7500, at, 0.05, 0.28);
      break;
    case 'bass': {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 5;
      filter.frequency.setValueAtTime(950, at);
      filter.frequency.exponentialRampToValueAtTime(220, at + seconds);
      filter.connect(out);
      voice(ctx, filter, 'sawtooth', frequency, at, seconds * 0.95, 0.5);
      break;
    }
    case 'arp':
      voice(ctx, out, 'square', frequency, at, seconds * 0.9, 0.09);
      break;
    case 'lead':
      voice(ctx, out, 'square', frequency, at, seconds, 0.15);
      voice(ctx, out, 'sawtooth', frequency * 1.006, at, seconds, 0.09);
      break;
  }
}

function voice(ctx: AudioContext, out: AudioNode, type: OscillatorType, frequency: number, at: number, seconds: number, peak: number): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, at);
  osc.connect(fade(ctx, out, at, seconds, peak));
  osc.start(at);
  osc.stop(at + seconds + 0.02);
  return osc;
}

function brush(ctx: AudioContext, noise: AudioBuffer, out: AudioNode, type: BiquadFilterType, frequency: number, at: number, seconds: number, peak: number): void {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  const filter = ctx.createBiquadFilter();
  filter.type = type;
  filter.frequency.value = frequency;
  source.connect(filter).connect(fade(ctx, out, at, seconds, peak));
  source.start(at, Math.random() * 0.2);
  source.stop(at + seconds + 0.02);
}

function fade(ctx: AudioContext, out: AudioNode, at: number, seconds: number, peak: number): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(peak, at + 0.005);
  gain.gain.exponentialRampToValueAtTime(peak * 0.5, at + seconds * 0.7);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
  gain.connect(out);
  return gain;
}
