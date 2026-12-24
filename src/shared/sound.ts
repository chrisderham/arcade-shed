// Sounds made on the spot with the Web Audio API, so there are no sound files to download.

export type SoundName = 'bat' | 'wall' | 'stone' | 'crack' | 'smash' | 'lost' | 'power' | 'cleared' | 'over' | 'fire' | 'shot' | 'net' | 'boom' | 'pop' | 'jump' | 'egg' | 'goat' | 'launch' | 'bang' | 'caw' | 'squirt' | 'hop' | 'splash';

const VOLUME = 0.4;

/** What the sounds and the music are both played through. */
export interface Audio {
  readonly ctx: AudioContext;
  readonly out: GainNode;
  readonly noise: AudioBuffer;
}

let audio: Audio | null = null;
let enabled = true;

export function setSoundOn(on: boolean): void {
  enabled = on;
}

/** Call from a tap or key press: browsers only let sound start from one. */
export function wakeSound(): void {
  if (!audio) {
    try {
      const ctx = new AudioContext();
      const out = ctx.createGain();
      out.gain.value = VOLUME;
      out.connect(ctx.destination);
      audio = { ctx, out, noise: makeNoise(ctx) };
    } catch {
      return;
    }
  }
  if (audio.ctx.state !== 'running') {
    void audio.ctx.resume();
  }
}

/** Null until the first tap has woken the sound. */
export function mixer(): Audio | null {
  return audio;
}

function makeNoise(ctx: AudioContext): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate / 2), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function envelope(a: Audio, start: number, length: number, peak: number): GainNode {
  const gain = a.ctx.createGain();
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  gain.connect(a.out);
  return gain;
}

function tone(a: Audio, delay: number, length: number, peak: number, from: number, to: number, type: OscillatorType): void {
  const start = a.ctx.currentTime + delay;
  const osc = a.ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(from, start);
  osc.frequency.exponentialRampToValueAtTime(to, start + length);
  osc.connect(envelope(a, start, length, peak));
  osc.start(start);
  osc.stop(start + length + 0.02);
}

function hiss(a: Audio, length: number, peak: number, pitch: number): void {
  const start = a.ctx.currentTime;
  const source = a.ctx.createBufferSource();
  source.buffer = a.noise;
  const filter = a.ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = 0.8;
  source.connect(filter).connect(envelope(a, start, length, peak));
  source.start(start, Math.random() * 0.2);
  source.stop(start + length + 0.02);
}

/** `combo` raises the pitch of a smash, so a long run of panes climbs. */
export function playSound(name: SoundName, combo = 1): void {
  if (!enabled || !audio || audio.ctx.state !== 'running') {
    return;
  }
  const a = audio;
  const lift = Math.pow(2, (combo - 1) / 12);
  switch (name) {
    case 'bat':
      hiss(a, 0.04, 0.35, 1500);
      tone(a, 0, 0.09, 0.5, 300, 170, 'triangle');
      break;
    case 'wall':
      tone(a, 0, 0.05, 0.16, 240, 190, 'sine');
      break;
    case 'stone':
      tone(a, 0, 0.09, 0.22, 900, 700, 'square');
      break;
    case 'crack':
      hiss(a, 0.06, 0.4, 5200);
      tone(a, 0, 0.07, 0.15, 1700, 1400, 'sine');
      break;
    case 'smash':
      hiss(a, 0.18, 0.4, 6000);
      tone(a, 0, 0.16, 0.16, 1400 * lift, 1350 * lift, 'sine');
      tone(a, 0.03, 0.2, 0.1, 2100 * lift, 2000 * lift, 'sine');
      break;
    case 'boom':
      hiss(a, 0.45, 0.9, 420);
      hiss(a, 0.2, 0.4, 2600);
      tone(a, 0, 0.42, 0.75, 150, 34, 'sine');
      break;
    case 'fire':
      hiss(a, 0.5, 0.4, 900);
      tone(a, 0, 0.4, 0.22, 180, 900, 'sawtooth');
      break;
    case 'shot':
      tone(a, 0, 0.07, 0.14, 880, 330, 'square');
      break;
    case 'net':
      tone(a, 0, 0.28, 0.35, 160, 520, 'triangle');
      break;
    case 'pop':
      hiss(a, 0.05, 0.6, 1800);
      tone(a, 0, 0.12, 0.3, 700, 1500, 'sine');
      break;
    case 'jump':
      tone(a, 0, 0.16, 0.22, 260, 620, 'square');
      break;
    case 'egg':
      tone(a, 0, 0.07, 0.22, 988, 988, 'triangle');
      tone(a, 0.07, 0.16, 0.22, 1319, 1319, 'triangle');
      break;
    case 'goat':
      // Four quick wobbles make a bleat.
      for (let i = 0; i < 4; i++) {
        tone(a, i * 0.07, 0.075, 0.13, 430 - i * 14, 350 - i * 14, 'sawtooth');
      }
      break;
    case 'hop':
      tone(a, 0, 0.07, 0.16, 420, 760, 'triangle');
      break;
    case 'splash':
      hiss(a, 0.4, 0.4, 1400);
      break;
    case 'squirt':
      hiss(a, 0.07, 0.07, 3800);
      break;
    case 'launch':
      hiss(a, 0.22, 0.22, 3000);
      tone(a, 0, 0.22, 0.09, 500, 1500, 'sine');
      break;
    case 'bang':
      hiss(a, 0.3, 0.5, 700);
      hiss(a, 0.4, 0.14, 5200);
      tone(a, 0, 0.2, 0.32, 170, 50, 'sine');
      break;
    case 'caw':
      tone(a, 0, 0.1, 0.1, 620, 430, 'sawtooth');
      tone(a, 0.12, 0.13, 0.1, 580, 380, 'sawtooth');
      break;
    case 'lost':
      tone(a, 0, 0.45, 0.35, 330, 90, 'triangle');
      break;
    case 'power':
      [523, 784, 1047].forEach((note, i) => tone(a, i * 0.06, 0.14, 0.2, note, note, 'triangle'));
      break;
    case 'cleared':
      [523, 659, 784, 1047, 1319].forEach((note, i) => tone(a, i * 0.1, 0.35, 0.24, note, note, 'triangle'));
      break;
    case 'over':
      [392, 330, 262, 196].forEach((note, i) => tone(a, i * 0.18, 0.4, 0.28, note, note, 'triangle'));
      break;
  }
}
