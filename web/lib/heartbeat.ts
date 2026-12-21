// "Hear the heartbeat": one beat per slice. A calm lub-dub when the label sounds right,
// a high off-key double note when it is suspect. Nothing plays until the user asks.

export class Heartbeat {
  private ctx: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  private hit(f: number, at: number, gain: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.frequency.value = f;
    amp.gain.setValueAtTime(0.0001, t);
    amp.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.16);
  }

  beat(suspect: number) {
    if (!this.ctx) return;
    if (suspect > 0.5) { this.hit(466, 0, 0.12); this.hit(440, 0.13, 0.1); }
    else { this.hit(62, 0, 0.6); this.hit(50, 0.15, 0.45); }
  }

  start(scores: number[], onBeat: (i: number) => void, intervalMs = 520) {
    this.stop();
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx ??= new Ctx();
    void this.ctx.resume();
    let i = 0;
    this.timer = setInterval(() => {
      this.beat(scores[i]);
      onBeat(i);
      i = (i + 1) % scores.length;
    }, intervalMs);
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
}
