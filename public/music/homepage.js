import { createEndlessLoop } from "./endless-loop.js";

// Original synthesized composition from the endless-loop-music homepage example.
// MIT, Jonas Qiao. No third-party recordings or game assets.
export async function createHomepageLoop() {
  const sampleRate = 44100;
  const beat = 60 / 96;
  const duration = 16 * beat;
  const hz = midi => 440 * 2 ** ((midi - 69) / 12);
  function tone(ctx, at, frequency, length, type, peak) {
    const oscillator = ctx.createOscillator(), gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(peak, at + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(at); oscillator.stop(at + length + 0.05);
  }
  async function render(write) {
    const ctx = new OfflineAudioContext(2, Math.round((duration + 2) * sampleRate), sampleRate);
    write(ctx);
    return ctx.startRendering();
  }
  const chords = [[57,60,64],[53,57,60],[48,55,64],[55,59,62]];
  const pad = await render(ctx => chords.forEach((chord,i) =>
    chord.forEach(midi => tone(ctx,i*4*beat,hz(midi),4*beat+1.5,"triangle",0.06))));
  const notes = [69,72,74,76,79,81];
  const sparkle = await render(ctx => {
    for (let i=0;i<32;i++)
      tone(ctx,i*beat/2,hz(notes[(i*5)%6]+12),0.7,"sine",0.025);
  });
  return createEndlessLoop({
    stems: [{buffer:pad,loopSeconds:duration},{buffer:sparkle,loopSeconds:duration,gain:0.15}],
    rate:0.9,volume:0.28,range:200,deadZone:0.32,
  });
}
