/** Dry hit of the pole going into the wall: a noise burst plus a short low thump. */
export function playImpact(context: AudioContext): void {
  if (context.state !== 'running') return;
  const now = context.currentTime;

  const length = Math.floor(context.sampleRate * 0.05);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
  const noise = context.createBufferSource();
  noise.buffer = buffer;
  const noiseGain = context.createGain();
  noiseGain.gain.value = 0.5;
  noise.connect(noiseGain).connect(context.destination);
  noise.start(now);

  const thump = context.createOscillator();
  thump.type = 'triangle';
  thump.frequency.setValueAtTime(190, now);
  thump.frequency.exponentialRampToValueAtTime(55, now + 0.09);
  const thumpGain = context.createGain();
  thumpGain.gain.setValueAtTime(0.7, now);
  thumpGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
  thump.connect(thumpGain).connect(context.destination);
  thump.start(now);
  thump.stop(now + 0.15);
}
