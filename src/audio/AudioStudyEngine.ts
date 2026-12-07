import { SimpleFilter, SoundTouch, WebAudioBufferSource } from 'soundtouchjs';

export interface AudioEngineSnapshot {
  isLoaded: boolean;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  pitchSemitones: number;
  tempo: number;
  volume: number;
  loopA: number | null;
  loopB: number | null;
  loopEnabled: boolean;
  peaks: number[];
}

type Listener = (snapshot: AudioEngineSnapshot) => void;

/**
 * Real-time browser DSP engine using SoundTouchJS (WSOLA Time-Stretch + Pitch-Shift)
 * over Web Audio API. Processes both user-uploaded audio files (MP3/WAV/OGG/M4A)
 * and synthesized demo AudioBuffers with independent pitch and tempo control.
 */
export class AudioStudyEngine {
  private ctx: AudioContext | null = null;
  private gainNode: GainNode | null = null;
  private scriptNode: ScriptProcessorNode | null = null;
  private soundtouch: SoundTouch | null = null;
  private filter: SimpleFilter | null = null;
  private buffer: AudioBuffer | null = null;

  private isPlaying = false;
  private currentTime = 0;
  private duration = 0;
  private pitchSemitones = 0;
  private tempo = 1.0;
  private volume = 0.9;
  private loopA: number | null = null;
  private loopB: number | null = null;
  private loopEnabled = false;
  private peaks: number[] = [];

  private listeners = new Set<Listener>();
  private lastEmitTs = 0;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.gainNode = this.ctx.createGain();
      this.gainNode.gain.value = this.volume;
      this.gainNode.connect(this.ctx.destination);
    }
    return this.ctx;
  }

  public getAudioContext(): AudioContext {
    return this.ensureContext();
  }

  public subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): AudioEngineSnapshot {
    return {
      isLoaded: this.buffer !== null,
      isPlaying: this.isPlaying,
      currentTime: this.currentTime,
      duration: this.duration,
      pitchSemitones: this.pitchSemitones,
      tempo: this.tempo,
      volume: this.volume,
      loopA: this.loopA,
      loopB: this.loopB,
      loopEnabled: this.loopEnabled,
      peaks: this.peaks,
    };
  }

  private emit(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTs < 33) return;
    this.lastEmitTs = now;
    const snap = this.getSnapshot();
    this.listeners.forEach((cb) => cb(snap));
  }

  public getCurrentBuffer(): AudioBuffer | null {
    return this.buffer;
  }

  /**
   * Produces an AudioBuffer ready for high-quality MP3 export.
   * When Pitch or Tempo adjustments are active, applies SoundTouch offline so the downloaded MP3
   * matches the exact practice key & speed the musician configured.
   */
  public renderProcessedBufferOffline(applyDsp = true): AudioBuffer | null {
    if (!this.buffer) return null;
    const hasDsp =
      applyDsp && (this.pitchSemitones !== 0 || Math.abs(this.tempo - 1.0) > 0.005);
    if (!hasDsp) {
      return this.buffer;
    }

    const ctx = this.ensureContext();
    const sampleRate = this.buffer.sampleRate;
    const st = new SoundTouch();
    st.tempo = this.tempo;
    st.pitchSemitones = this.pitchSemitones;
    st.rate = 1.0;

    const src = new WebAudioBufferSource(this.buffer);
    const flt = new SimpleFilter(src, st);

    const blockSize = 4096;
    const interleaved = new Float32Array(blockSize * 2);
    const leftChunks: Float32Array[] = [];
    const rightChunks: Float32Array[] = [];
    let totalFrames = 0;
    const maxFrames = Math.ceil((this.buffer.length / Math.max(0.45, this.tempo)) + sampleRate * 2);

    while (totalFrames < maxFrames) {
      const frames = flt.extract(interleaved, blockSize);
      if (frames <= 0) break;
      const l = new Float32Array(frames);
      const r = new Float32Array(frames);
      for (let i = 0; i < frames; i++) {
        l[i] = interleaved[i * 2];
        r[i] = interleaved[i * 2 + 1];
      }
      leftChunks.push(l);
      rightChunks.push(r);
      totalFrames += frames;
    }

    if (totalFrames === 0) return this.buffer;

    const rendered = ctx.createBuffer(2, totalFrames, sampleRate);
    const outL = rendered.getChannelData(0);
    const outR = rendered.getChannelData(1);
    let offset = 0;
    for (let i = 0; i < leftChunks.length; i++) {
      outL.set(leftChunks[i], offset);
      outR.set(rightChunks[i], offset);
      offset += leftChunks[i].length;
    }
    return rendered;
  }

  public async loadFromBlob(blob: Blob): Promise<AudioBuffer> {
    const ctx = this.ensureContext();
    const arrayBuffer = await blob.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    this.loadAudioBuffer(decoded);
    return decoded;
  }

  public loadAudioBuffer(audioBuffer: AudioBuffer): void {
    this.stopInternal(false);
    this.buffer = audioBuffer;
    this.duration = audioBuffer.duration;
    this.currentTime = 0;
    this.loopA = null;
    this.loopB = null;
    this.loopEnabled = false;
    this.peaks = this.extractPeaks(audioBuffer, 88);
    this.setupPipeline();
    this.emit(true);
  }

  private extractPeaks(buffer: AudioBuffer, bars: number): number[] {
    const channel = buffer.getChannelData(0);
    const step = Math.max(1, Math.floor(channel.length / bars));
    const peaks: number[] = [];
    let maxPeak = 0.01;
    for (let i = 0; i < bars; i++) {
      let peak = 0;
      const start = i * step;
      const end = Math.min(channel.length, start + step);
      const stride = Math.max(1, Math.floor((end - start) / 64));
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(channel[j]);
        if (v > peak) peak = v;
      }
      peaks.push(peak);
      if (peak > maxPeak) maxPeak = peak;
    }
    return peaks.map((p) => Math.max(0.12, p / maxPeak));
  }

  private setupPipeline(): void {
    if (!this.buffer) return;
    const ctx = this.ensureContext();

    if (this.scriptNode) {
      try {
        this.scriptNode.disconnect();
      } catch {
        // ignore
      }
      this.scriptNode.onaudioprocess = null;
      this.scriptNode = null;
    }

    const soundtouch = new SoundTouch();
    soundtouch.tempo = this.tempo;
    soundtouch.pitchSemitones = this.pitchSemitones;
    soundtouch.rate = 1.0;

    const source = new WebAudioBufferSource(this.buffer);
    const filter = new SimpleFilter(source, soundtouch, () => {
      if (this.loopEnabled && this.loopA !== null && this.buffer) {
        filter.sourcePosition = Math.floor(this.loopA * this.buffer.sampleRate);
        soundtouch.clear();
        this.currentTime = this.loopA;
      } else {
        this.pause();
        this.seek(0);
      }
    });

    const bufferSize = 2048;
    const scriptNode = ctx.createScriptProcessor(bufferSize, 2, 2);
    const interleaved = new Float32Array(bufferSize * 2);
    const sampleRateRatio = this.buffer.sampleRate / ctx.sampleRate;

    scriptNode.onaudioprocess = (event) => {
      const outL = event.outputBuffer.getChannelData(0);
      const outR = event.outputBuffer.getChannelData(1);

      if (!this.isPlaying || !this.buffer) {
        outL.fill(0);
        outR.fill(0);
        return;
      }

      // Compensate if decoded buffer sample rate differs from AudioContext sample rate
      if (Math.abs(sampleRateRatio - 1) > 0.001) {
        soundtouch.rate = sampleRateRatio;
      }

      const framesExtracted = filter.extract(interleaved, bufferSize);
      const sourceSec = filter.sourcePosition / this.buffer.sampleRate;
      this.currentTime = Math.min(this.duration, Math.max(0, sourceSec));

      // Check A-B loop boundary
      if (
        this.loopEnabled &&
        this.loopA !== null &&
        this.loopB !== null &&
        this.loopB > this.loopA + 0.15 &&
        this.currentTime >= this.loopB
      ) {
        filter.sourcePosition = Math.floor(this.loopA * this.buffer.sampleRate);
        soundtouch.clear();
        this.currentTime = this.loopA;
      }

      for (let i = 0; i < framesExtracted; i++) {
        outL[i] = interleaved[i * 2];
        outR[i] = interleaved[i * 2 + 1];
      }
      for (let i = framesExtracted; i < bufferSize; i++) {
        outL[i] = 0;
        outR[i] = 0;
      }

      if (framesExtracted === 0) {
        filter.onEnd();
      }

      this.emit(false);
    };

    this.soundtouch = soundtouch;
    this.filter = filter;
    this.scriptNode = scriptNode;
  }

  public async play(): Promise<void> {
    if (!this.buffer) return;
    const ctx = this.ensureContext();
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    if (!this.scriptNode) {
      this.setupPipeline();
    }
    if (this.scriptNode && this.gainNode && !this.isPlaying) {
      try {
        this.scriptNode.connect(this.gainNode);
      } catch {
        // already connected
      }
      this.isPlaying = true;
      this.emit(true);
    }
  }

  public pause(): void {
    this.stopInternal(true);
  }

  private stopInternal(emitEvent: boolean): void {
    this.isPlaying = false;
    if (this.scriptNode) {
      try {
        this.scriptNode.disconnect();
      } catch {
        // already disconnected
      }
    }
    if (emitEvent) {
      this.emit(true);
    }
  }

  public async togglePlay(): Promise<void> {
    if (this.isPlaying) {
      this.pause();
    } else {
      await this.play();
    }
  }

  public seek(seconds: number): void {
    if (!this.buffer || !this.filter || !this.soundtouch) return;
    const clamped = Math.max(0, Math.min(this.duration, seconds));
    this.filter.sourcePosition = Math.floor(clamped * this.buffer.sampleRate);
    this.soundtouch.clear();
    this.currentTime = clamped;
    this.emit(true);
  }

  public setPitchSemitones(semitones: number): void {
    const clamped = Math.max(-6, Math.min(6, Math.round(semitones)));
    this.pitchSemitones = clamped;
    if (this.soundtouch) {
      this.soundtouch.pitchSemitones = clamped;
    }
    this.emit(true);
  }

  public setTempo(tempo: number): void {
    const clamped = Math.max(0.5, Math.min(1.25, Math.round(tempo * 100) / 100));
    this.tempo = clamped;
    if (this.soundtouch) {
      this.soundtouch.tempo = clamped;
    }
    this.emit(true);
  }

  public setVolume(volume: number): void {
    const clamped = Math.max(0, Math.min(1, volume));
    this.volume = clamped;
    if (this.gainNode) {
      this.gainNode.gain.value = clamped;
    }
    this.emit(true);
  }

  public setLoopPointA(seconds?: number): void {
    const target = seconds !== undefined ? seconds : this.currentTime;
    this.loopA = Math.max(0, Math.min(this.duration, target));
    if (this.loopB !== null && this.loopB <= this.loopA + 0.2) {
      this.loopB = null;
      this.loopEnabled = false;
    } else if (this.loopB !== null) {
      this.loopEnabled = true;
    }
    this.emit(true);
  }

  public setLoopPointB(seconds?: number): void {
    const target = seconds !== undefined ? seconds : this.currentTime;
    const clamped = Math.max(0, Math.min(this.duration, target));
    if (this.loopA === null) {
      this.loopA = Math.max(0, clamped - 4);
    }
    if (clamped > this.loopA + 0.2) {
      this.loopB = clamped;
      this.loopEnabled = true;
    }
    this.emit(true);
  }

  public clearLoop(): void {
    this.loopA = null;
    this.loopB = null;
    this.loopEnabled = false;
    this.emit(true);
  }

  public toggleLoopEnabled(): void {
    if (this.loopA !== null && this.loopB !== null && this.loopB > this.loopA + 0.2) {
      this.loopEnabled = !this.loopEnabled;
      this.emit(true);
    }
  }

  public dispose(): void {
    this.stopInternal(false);
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}

export const audioStudyEngine = new AudioStudyEngine();
