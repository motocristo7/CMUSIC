declare module 'soundtouchjs' {
  export class SoundTouch {
    pitch: number;
    pitchSemitones: number;
    rate: number;
    tempo: number;
    clear(): void;
  }

  export class WebAudioBufferSource {
    buffer: AudioBuffer;
    position: number;
    readonly dualChannel: boolean;
    constructor(buffer: AudioBuffer);
    extract(target: Float32Array, numFrames?: number, position?: number): number;
  }

  export class SimpleFilter {
    sourcePosition: number;
    onEnd: () => void;
    constructor(
      source: WebAudioBufferSource,
      pipe: SoundTouch,
      onEnd?: () => void
    );
    extract(target: Float32Array, numFrames: number): number;
    clear(): void;
  }

  export class PitchShifter {
    timePlayed: number;
    sourcePosition: number;
    duration: number;
    sampleRate: number;
    tempo: number;
    rate: number;
    pitch: number;
    pitchSemitones: number;
    percentagePlayed: number;
    readonly formattedDuration: string;
    readonly formattedTimePlayed: string;
    readonly node: ScriptProcessorNode;
    constructor(
      context: AudioContext,
      buffer: AudioBuffer,
      bufferSize: number,
      onEnd?: () => void
    );
    connect(toNode: AudioNode): void;
    disconnect(): void;
    on(eventName: string, cb: (detail: { timePlayed: number; formattedTimePlayed: string; percentagePlayed: number }) => void): void;
    off(eventName?: string | null): void;
  }
}
