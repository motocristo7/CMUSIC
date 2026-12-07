import { TimeSignature } from '../types';

type BeatCallback = (beatIndex: number, totalBeats: number, isAccent: boolean) => void;

/**
 * Precision Web Audio API lookahead metronome supporting audible click and
 * silent visual LED pulse for live stage use.
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private isRunning = false;
  private bpm = 76;
  private beatsPerBar = 4;
  private muted = false;
  private currentBeat = 0;
  private nextNoteTime = 0;
  private timerId: number | null = null;
  private listeners = new Set<BeatCallback>();

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    return this.ctx;
  }

  public onBeat(cb: BeatCallback): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  public configure(bpm: number, timeSignature: TimeSignature, muted?: boolean): void {
    this.bpm = Math.max(40, Math.min(220, Math.round(bpm)));
    this.beatsPerBar =
      timeSignature === '6/8' ? 6 : timeSignature === '3/4' ? 3 : timeSignature === '2/4' ? 2 : 4;
    if (muted !== undefined) {
      this.muted = muted;
    }
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
  }

  public async start(): Promise<void> {
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (this.isRunning) return;
    this.isRunning = true;
    this.currentBeat = 0;
    this.nextNoteTime = ctx.currentTime + 0.04;
    this.timerId = window.setInterval(() => this.scheduler(), 25);
  }

  public stop(): void {
    this.isRunning = false;
    if (this.timerId !== null) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
    this.currentBeat = 0;
  }

  public getIsRunning(): boolean {
    return this.isRunning;
  }

  private scheduler(): void {
    if (!this.ctx || !this.isRunning) return;
    const lookahead = 0.1;
    while (this.nextNoteTime < this.ctx.currentTime + lookahead) {
      this.scheduleNote(this.currentBeat, this.nextNoteTime);
      const secondsPerBeat = this.beatsPerBar === 6 ? 60 / this.bpm / 2 : 60 / this.bpm;
      this.nextNoteTime += secondsPerBeat;
      this.currentBeat = (this.currentBeat + 1) % this.beatsPerBar;
    }
  }

  private scheduleNote(beatIndex: number, time: number): void {
    if (!this.ctx) return;
    const isAccent = beatIndex === 0;

    if (!this.muted) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(isAccent ? 1480 : 980, time);
      gain.gain.setValueAtTime(isAccent ? 0.35 : 0.2, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.045);

      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(time);
      osc.stop(time + 0.05);
    }

    const delayMs = Math.max(0, (time - this.ctx.currentTime) * 1000);
    const total = this.beatsPerBar;
    window.setTimeout(() => {
      if (this.isRunning) {
        this.listeners.forEach((cb) => cb(beatIndex, total, isAccent));
      }
    }, delayMs);
  }
}

export const metronomeEngine = new MetronomeEngine();
