export interface Tone {
  readonly wave: OscillatorType;
  readonly from: number;
  /** Frequency at the end. The same as the first one if missing. */
  readonly to?: number;
  readonly start: number;
  readonly seconds: number;
  readonly volume: number;
  readonly attack?: number;
}

export interface Noise {
  readonly start: number;
  readonly seconds: number;
  readonly volume: number;
  readonly filter: BiquadFilterType;
  readonly frequency: number;
  /** Frequency of the filter at the end. */
  readonly to?: number;
}

const SILENCE = 0.0001;
const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();

/** One second of white noise, created once. */
export function whiteNoise(context: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    noiseBuffers.set(context, buffer);
  }
  return buffer;
}

export function playTone(context: BaseAudioContext, output: AudioNode, tone: Tone): void {
  const { start, seconds, volume, from, to = from, attack = 0.005 } = tone;
  const end = start + seconds;
  const oscillator = context.createOscillator();
  oscillator.type = tone.wave;
  oscillator.frequency.setValueAtTime(from, start);
  if (to !== from) oscillator.frequency.exponentialRampToValueAtTime(to, end);
  oscillator.connect(envelope(context, output, start, end, volume, attack));
  oscillator.start(start);
  oscillator.stop(end);
}

export function playNoise(context: BaseAudioContext, output: AudioNode, noise: Noise): void {
  const { start, seconds, volume, frequency, to = frequency } = noise;
  const end = start + seconds;
  const source = context.createBufferSource();
  source.buffer = whiteNoise(context);
  source.loop = true;
  const filter = context.createBiquadFilter();
  filter.type = noise.filter;
  filter.frequency.setValueAtTime(frequency, start);
  if (to !== frequency) filter.frequency.exponentialRampToValueAtTime(to, end);
  source.connect(filter).connect(envelope(context, output, start, end, volume, 0.003));
  source.start(start, Math.random() * 0.5);
  source.stop(end);
}

function envelope(
  context: BaseAudioContext,
  output: AudioNode,
  start: number,
  end: number,
  volume: number,
  attack: number,
): GainNode {
  const gain = context.createGain();
  gain.gain.setValueAtTime(SILENCE, start);
  gain.gain.exponentialRampToValueAtTime(volume, Math.min(end, start + attack));
  gain.gain.exponentialRampToValueAtTime(SILENCE, end);
  gain.connect(output);
  return gain;
}
