import { ChartSection, TimeSignature } from '../types';
import { noteToSemitone, shouldUseFlats, transposeChord, transposeKey } from '../utils/chords';

export interface ChartTimelineBar {
  index: number;
  sectionId: string;
  sectionName: string;
  rehearsalMark: string;
  repeatPass: number;
  totalPasses: number;
  barId: string;
  barIndexInSection: number;
  chords: string[];
  cue?: string;
  dynamic: string;
  startTime: number;
  endTime: number;
  beatDuration: number;
  beatsPerBar: number;
}

export interface ChartPlaybackPlan {
  timeline: ChartTimelineBar[];
  countInDuration: number;
  totalDuration: number;
  beatsPerBar: number;
  beatDuration: number;
  barDuration: number;
  displayKey: string;
}

export interface ActiveChartPosition {
  isCountIn: boolean;
  countInBeat: number;
  activeBar: ChartTimelineBar | null;
  beatInBar: number;
  /** 0..1 continuous progress within the active measure for smooth playhead animation */
  barProgress: number;
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

function chordToMidiNotes(chordName: string): { bass: number; voicing: number[]; lead: number } {
  const clean = chordName.trim();
  const [mainPart, slashBass] = clean.split('/');
  const match = mainPart.match(/^([A-G][#b]?)(.*)$/);
  const rootSemitone = match ? noteToSemitone(match[1]) : 0;
  const quality = match ? match[2] : '';

  const bassSemitone = slashBass ? noteToSemitone(slashBass) : rootSemitone;
  const bassMidi = 36 + bassSemitone + (bassSemitone < 4 ? 12 : 0);

  const isDim = quality.includes('dim') || quality.includes('°');
  const isAug = quality.includes('aug') || quality.includes('+');
  const isMinor = !isDim && /^m(?!aj)/.test(quality);
  const isSus4 = quality.includes('sus4') || (quality.includes('sus') && !quality.includes('sus2'));
  const isSus2 = quality.includes('sus2');
  const has7 = quality.includes('7');
  const isMaj7 = quality.includes('maj7') || quality.includes('M7');
  const hasAdd9 = quality.includes('add9') || quality.includes('9');

  const rootMid = 60 + rootSemitone - (rootSemitone >= 7 ? 12 : 0);
  const third = isSus4 ? 5 : isSus2 ? 2 : isMinor || isDim ? 3 : 4;
  const fifth = isDim ? 6 : isAug ? 8 : 7;

  const voicing = [rootMid, rootMid + third, rootMid + fifth];
  if (has7) {
    voicing.push(rootMid + (isDim ? 9 : isMaj7 ? 11 : 10));
  }
  if (hasAdd9) {
    voicing.push(rootMid + 14);
  }
  voicing.push(rootMid + 12);

  const lead = rootMid + 12 + (isMinor || isDim ? 3 : 4);
  return { bass: bassMidi, voicing, lead };
}

function dynamicToIntensity(dynamic?: string): number {
  switch (dynamic) {
    case 'pp':
      return 0.48;
    case 'p':
      return 0.62;
    case 'mp':
      return 0.74;
    case 'mf':
      return 0.86;
    case 'f':
      return 1.0;
    case 'ff':
      return 1.12;
    default:
      return 0.85;
  }
}

/**
 * Flattens a structured ChartSection[] into an exact playback timeline honoring
 * section order, repeats (x2, x3...), 1st/2nd volta endings, and active transposition.
 */
export function buildChartPlaybackPlan(params: {
  sections: ChartSection[];
  originalKey: string;
  semitones: number;
  forceFlats?: boolean;
  bpm: number;
  timeSignature: TimeSignature;
  includeCountIn: boolean;
}): ChartPlaybackPlan {
  const { sections, originalKey, semitones, forceFlats, bpm, timeSignature, includeCountIn } =
    params;

  const clampedBpm = Math.max(40, Math.min(220, bpm || 84));
  const beatsPerBar =
    timeSignature === '6/8' ? 6 : timeSignature === '3/4' ? 3 : timeSignature === '2/4' ? 2 : 4;
  const beatDuration = timeSignature === '6/8' ? 60 / clampedBpm / 2 : 60 / clampedBpm;
  const barDuration = beatDuration * beatsPerBar;
  const countInDuration = includeCountIn ? barDuration : 0;

  const displayKey = transposeKey(originalKey, semitones, forceFlats);
  const preferFlats = forceFlats !== undefined ? forceFlats : shouldUseFlats(displayKey);

  const timeline: ChartTimelineBar[] = [];
  let cursorTime = countInDuration;
  let lastValidChord = displayKey;

  sections.forEach((section) => {
    if (!section.bars.length) return;
    const totalPasses = Math.max(1, Math.min(8, section.repeatCount || 1));

    for (let pass = 1; pass <= totalPasses; pass++) {
      section.bars.forEach((bar, barIdx) => {
        // Honor 1st and 2nd volta endings when repeating
        if (totalPasses > 1) {
          if (bar.volta === '1' && pass === totalPasses) return;
          if (bar.volta === '2' && pass < totalPasses) return;
        }

        const resolvedChords = bar.chords.map((raw) => {
          const t = raw.trim();
          if (t === '%') return lastValidChord;
          if (t.toUpperCase() === 'N.C.' || t === '-') return 'N.C.';
          const transposed = transposeChord(t, semitones, preferFlats);
          lastValidChord = transposed;
          return transposed;
        });

        timeline.push({
          index: timeline.length,
          sectionId: section.id,
          sectionName: section.name,
          rehearsalMark: section.rehearsalMark || 'A',
          repeatPass: pass,
          totalPasses,
          barId: bar.id,
          barIndexInSection: barIdx,
          chords: resolvedChords,
          cue: bar.cue,
          dynamic: section.dynamic || 'mf',
          startTime: cursorTime,
          endTime: cursorTime + barDuration,
          beatDuration,
          beatsPerBar,
        });

        cursorTime += barDuration;
      });
    }
  });

  // Add gentle reverb/release tail at the end of the song
  const totalDuration = cursorTime + 1.8;

  return {
    timeline,
    countInDuration,
    totalDuration,
    beatsPerBar,
    beatDuration,
    barDuration,
    displayKey,
  };
}

/**
 * Finds the exact active measure, beat, and smooth intra-measure cursor progress (0..1)
 * for any playback timestamp in seconds.
 */
export function findActiveChartPosition(
  plan: ChartPlaybackPlan,
  currentTimeSec: number
): ActiveChartPosition {
  if (plan.countInDuration > 0 && currentTimeSec < plan.countInDuration) {
    const countInBeat = Math.min(
      plan.beatsPerBar - 1,
      Math.max(0, Math.floor(currentTimeSec / plan.beatDuration))
    );
    return {
      isCountIn: true,
      countInBeat,
      activeBar: plan.timeline[0] ?? null,
      beatInBar: countInBeat,
      barProgress: 0,
    };
  }

  for (let i = 0; i < plan.timeline.length; i++) {
    const bar = plan.timeline[i];
    if (currentTimeSec >= bar.startTime && currentTimeSec < bar.endTime) {
      const elapsed = currentTimeSec - bar.startTime;
      const barProgress = Math.max(0, Math.min(1, elapsed / (bar.endTime - bar.startTime)));
      const beatInBar = Math.min(
        bar.beatsPerBar - 1,
        Math.max(0, Math.floor(elapsed / bar.beatDuration))
      );
      return {
        isCountIn: false,
        countInBeat: -1,
        activeBar: bar,
        beatInBar,
        barProgress,
      };
    }
  }

  const last = plan.timeline[plan.timeline.length - 1] ?? null;
  return {
    isCountIn: false,
    countInBeat: -1,
    activeBar: last,
    beatInBar: last ? last.beatsPerBar - 1 : 0,
    barProgress: 1,
  };
}

/**
 * Synthesizes a high-quality 44.1 kHz stereo arrangement AudioBuffer following every
 * measure, split chord, section repeat, volta ending, dynamic level, and musical cue in the chart.
 */
export async function synthesizeChartAudioBuffer(params: {
  plan: ChartPlaybackPlan;
  bpm: number;
  timeSignature: TimeSignature;
  includeClick: boolean;
}): Promise<AudioBuffer> {
  const { plan, bpm, timeSignature, includeClick } = params;
  const sampleRate = 44100;
  // Cap at 7 minutes to stay memory-safe in mobile browsers
  const safeDuration = Math.min(420, Math.max(4, plan.totalDuration));
  const totalSamples = Math.ceil(safeDuration * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

  // Mastering chain: gentle warm high-shelf + dynamics compressor + master gain
  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = 0.82;

  const compressor = offlineCtx.createDynamicsCompressor();
  compressor.threshold.value = -12;
  compressor.knee.value = 12;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.008;
  compressor.release.value = 0.16;

  compressor.connect(masterGain);
  masterGain.connect(offlineCtx.destination);

  // Stereo percussion noise source
  const noiseBuffer = offlineCtx.createBuffer(1, Math.floor(sampleRate * 0.25), sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const scheduleClick = (time: number, accent: boolean, loud = false) => {
    const osc = offlineCtx.createOscillator();
    const gain = offlineCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = accent ? 1620 : 1080;
    const peak = accent ? (loud ? 0.42 : 0.28) : loud ? 0.24 : 0.15;
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0005, time + 0.042);
    osc.connect(gain);
    gain.connect(compressor);
    osc.start(time);
    osc.stop(time + 0.05);
  };

  // Optional 1-bar Count-In (1-2-3-4)
  if (plan.countInDuration > 0) {
    for (let b = 0; b < plan.beatsPerBar; b++) {
      scheduleClick(b * plan.beatDuration, b === 0, true);
    }
  }

  // Render every measure in the flattened playback timeline
  for (const bar of plan.timeline) {
    if (bar.startTime >= safeDuration - 0.5) break;

    const intensity = dynamicToIntensity(bar.dynamic);
    const barDur = bar.endTime - bar.startTime;
    const cueLower = (bar.cue ?? '').toLowerCase();
    const isTacet = cueLower.includes('tacet');
    const isBreak = cueLower.includes('break') || cueLower.includes('hit');
    const isFermata = cueLower.includes('fermata');

    const chords = bar.chords.length > 0 ? bar.chords : ['N.C.'];
    const sliceDur = barDur / chords.length;

    // 1. Harmony (Pad + Rhodes Piano + Electric Bass) per chord slice inside the measure
    chords.forEach((chordSymbol, sliceIdx) => {
      if (isTacet || chordSymbol === 'N.C.' || chordSymbol === '-') return;
      const sliceStart = bar.startTime + sliceIdx * sliceDur;
      const effectiveDur = isBreak
        ? Math.min(sliceDur, bar.beatDuration * 0.85)
        : isFermata
          ? sliceDur + 0.9
          : sliceDur;

      const { bass, voicing } = chordToMidiNotes(chordSymbol);

      // Warm Stereo Pad
      voicing.slice(0, 4).forEach((midi, idx) => {
        const osc = offlineCtx.createOscillator();
        const filter = offlineCtx.createBiquadFilter();
        const gain = offlineCtx.createGain();
        const pan = offlineCtx.createStereoPanner();

        osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = idx % 2 === 0 ? -4.5 : 4.5;

        filter.type = 'lowpass';
        filter.frequency.value = 950 + intensity * 650;

        const padAmp = 0.048 * intensity;
        gain.gain.setValueAtTime(0.0001, sliceStart);
        gain.gain.linearRampToValueAtTime(
          padAmp,
          sliceStart + Math.min(0.28, effectiveDur * 0.22)
        );
        gain.gain.setValueAtTime(
          padAmp * 0.88,
          Math.max(sliceStart + 0.05, sliceStart + effectiveDur - 0.12)
        );
        gain.gain.exponentialRampToValueAtTime(0.0001, sliceStart + effectiveDur + 0.25);

        pan.pan.value = (idx - 1.5) * 0.26;

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(pan);
        pan.connect(compressor);

        osc.start(sliceStart);
        osc.stop(sliceStart + effectiveDur + 0.3);
      });

      // Rhodes / Acoustic-Electric Piano Rhythmic Comping
      const beatsInSlice = Math.max(1, Math.round(sliceDur / bar.beatDuration));
      const hitOffsets = isBreak ? [0] : Array.from({ length: beatsInSlice }, (_, k) => k);

      hitOffsets.forEach((bOff, hitIdx) => {
        const t = sliceStart + bOff * bar.beatDuration;
        if (t >= sliceStart + effectiveDur) return;
        const notes =
          hitIdx === 0
            ? voicing
            : [voicing[hitIdx % voicing.length], voicing[(hitIdx + 2) % voicing.length]];

        notes.forEach((midi, nIdx) => {
          const osc = offlineCtx.createOscillator();
          const oscHarm = offlineCtx.createOscillator();
          const gain = offlineCtx.createGain();
          const harmGain = offlineCtx.createGain();
          const pan = offlineCtx.createStereoPanner();

          osc.type = 'sine';
          osc.frequency.value = midiToFreq(midi);
          oscHarm.type = 'triangle';
          oscHarm.frequency.value = midiToFreq(midi + 12);

          harmGain.gain.setValueAtTime(0.16, t);
          harmGain.gain.exponentialRampToValueAtTime(0.001, t + 0.18);

          const amp = (hitIdx === 0 ? 0.098 : 0.068) * intensity;
          const decay = isBreak
            ? Math.min(0.45, bar.beatDuration * 0.9)
            : Math.min(bar.beatDuration * 1.9, 1.5);

          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(amp, t + 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0008, t + decay);

          pan.pan.value = nIdx % 2 === 0 ? -0.22 : 0.22;

          osc.connect(gain);
          oscHarm.connect(harmGain);
          harmGain.connect(gain);
          gain.connect(pan);
          pan.connect(compressor);

          osc.start(t);
          oscHarm.start(t);
          osc.stop(t + decay + 0.08);
          oscHarm.stop(t + decay + 0.08);
        });
      });

      // Warm Electric Bass Root (honors slash chord bass)
      const bassOsc = offlineCtx.createOscillator();
      const bassFilter = offlineCtx.createBiquadFilter();
      const bassGain = offlineCtx.createGain();

      bassOsc.type = 'triangle';
      bassOsc.frequency.value = midiToFreq(bass);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 340 + intensity * 120;

      const bassAmp = 0.27 * intensity;
      bassGain.gain.setValueAtTime(0.0001, sliceStart);
      bassGain.gain.linearRampToValueAtTime(bassAmp, sliceStart + 0.02);
      bassGain.gain.exponentialRampToValueAtTime(
        bassAmp * 0.45,
        Math.max(sliceStart + 0.06, sliceStart + effectiveDur * 0.85)
      );
      bassGain.gain.exponentialRampToValueAtTime(0.0001, sliceStart + effectiveDur + 0.08);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(compressor);

      bassOsc.start(sliceStart);
      bassOsc.stop(sliceStart + effectiveDur + 0.12);
    });

    // 2. Acoustic Groove + Optional Click Track per Beat
    const playGroove = !isTacet && !isFermata && intensity >= 0.6;
    for (let beat = 0; beat < bar.beatsPerBar; beat++) {
      const t = bar.startTime + beat * bar.beatDuration;
      if (t >= safeDuration - 0.1) break;

      if (includeClick) {
        scheduleClick(t, beat === 0, false);
      }

      if (!playGroove) continue;
      if (isBreak && beat > 0) continue;

      // Kick drum
      const isKickBeat =
        beat === 0 ||
        (bar.beatsPerBar === 4 && beat === 2 && (bpm >= 92 || intensity >= 0.95)) ||
        (bar.beatsPerBar === 6 && beat === 3 && intensity >= 0.9);

      if (isKickBeat) {
        const kickOsc = offlineCtx.createOscillator();
        const kickGain = offlineCtx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(128, t);
        kickOsc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        kickGain.gain.setValueAtTime(0.34 * intensity, t);
        kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.23);
        kickOsc.connect(kickGain);
        kickGain.connect(compressor);
        kickOsc.start(t);
        kickOsc.stop(t + 0.25);
      }

      // Snare / Rim backbeat
      const isBackbeat =
        (bar.beatsPerBar === 4 && (beat === 1 || beat === 3)) ||
        (bar.beatsPerBar === 6 && beat === 3) ||
        (bar.beatsPerBar === 3 && beat === 2);

      if (isBackbeat && !isBreak) {
        const snareSrc = offlineCtx.createBufferSource();
        snareSrc.buffer = noiseBuffer;
        const snareFilter = offlineCtx.createBiquadFilter();
        snareFilter.type = 'bandpass';
        snareFilter.frequency.value = 1850;
        const snareGain = offlineCtx.createGain();
        snareGain.gain.setValueAtTime(0.11 * intensity, t);
        snareGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        snareSrc.connect(snareFilter);
        snareFilter.connect(snareGain);
        snareGain.connect(compressor);
        snareSrc.start(t);
        snareSrc.stop(t + 0.12);
      }

      // Subtle Hi-Hat pulse
      if (!isBreak) {
        const hatSrc = offlineCtx.createBufferSource();
        hatSrc.buffer = noiseBuffer;
        const hatFilter = offlineCtx.createBiquadFilter();
        hatFilter.type = 'highpass';
        hatFilter.frequency.value = 7400;
        const hatGain = offlineCtx.createGain();
        hatGain.gain.setValueAtTime((beat % 2 === 0 ? 0.042 : 0.024) * intensity, t);
        hatGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
        hatSrc.connect(hatFilter);
        hatFilter.connect(hatGain);
        hatGain.connect(compressor);
        hatSrc.start(t);
        hatSrc.stop(t + 0.06);
      }
    }
  }

  return await offlineCtx.startRendering();
}
