import { DemoTrackVariant, Song } from '../types';
import { noteToSemitone } from '../utils/chords';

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
  const bassMidi = 36 + bassSemitone + (bassSemitone < 4 ? 12 : 0); // C2..E3 range

  const isMinor = /^m(?!aj)/.test(quality);
  const isSus4 = quality.includes('sus4') || quality.includes('sus');
  const isSus2 = quality.includes('sus2');
  const has7 = quality.includes('7');
  const isMaj7 = quality.includes('maj7');
  const hasAdd9 = quality.includes('add9') || quality.includes('9');

  const rootMid = 60 + rootSemitone - (rootSemitone >= 7 ? 12 : 0); // E3..F#4
  const third = isSus4 ? 5 : isSus2 ? 2 : isMinor ? 3 : 4;
  const fifth = 7;

  const voicing = [rootMid, rootMid + third, rootMid + fifth];
  if (has7) {
    voicing.push(rootMid + (isMaj7 ? 11 : 10));
  }
  if (hasAdd9) {
    voicing.push(rootMid + 14);
  }
  // Upper octave color note
  voicing.push(rootMid + 12);

  const lead = rootMid + 12 + (isMinor ? 3 : 4);
  return { bass: bassMidi, voicing, lead };
}

/**
 * Synthesizes a rich, musical stereo AudioBuffer matching the song's exact Key,
 * BPM, Time Signature, and chord progression so the SoundTouch Pitch Shifter,
 * Time Stretcher, and A-B Loop work immediately before the user even uploads MP3s.
 */
export async function synthesizeDemoTrackBuffer(
  song: Song,
  variant: DemoTrackVariant = 'original'
): Promise<AudioBuffer> {
  const sampleRate = 44100;
  const beatsPerBar = song.timeSignature === '6/8' ? 6 : song.timeSignature === '3/4' ? 3 : song.timeSignature === '2/4' ? 2 : 4;
  const beatDur = song.timeSignature === '6/8' ? 60 / song.bpm / 2 : 60 / song.bpm;
  const barDur = beatDur * beatsPerBar;

  const progression =
    song.demoProgression && song.demoProgression.length > 0
      ? song.demoProgression
      : [song.originalKey, song.originalKey, song.originalKey, song.originalKey];

  // Render 2 full cycles of the chord progression (typically 8 or 16 bars, ~24-36 sec)
  const totalBars = Math.max(8, progression.length * 2);
  const duration = Math.min(44, totalBars * barDur + 1.5);
  const totalSamples = Math.ceil(duration * sampleRate);

  const offlineCtx = new OfflineAudioContext(2, totalSamples, sampleRate);

  // Master bus with gentle warm lowpass + compressor
  const masterGain = offlineCtx.createGain();
  masterGain.gain.value = 0.72;

  const compressor = offlineCtx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.ratio.value = 3;
  compressor.connect(masterGain);
  masterGain.connect(offlineCtx.destination);

  // Create short stereo noise buffer for hi-hat / snare texture
  const noiseBuffer = offlineCtx.createBuffer(1, Math.floor(sampleRate * 0.25), sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i++) {
    noiseData[i] = Math.random() * 2 - 1;
  }

  const includeBand = variant === 'original' || variant === 'click';
  const includeClick = variant === 'click';
  const includePianoArp = variant === 'original' || variant === 'piano' || variant === 'vocal';
  const includeVocalGuide = variant === 'vocal';

  for (let bar = 0; bar < totalBars; bar++) {
    const barStart = bar * barDur;
    const chordSymbol = progression[bar % progression.length];
    const { bass, voicing, lead } = chordToMidiNotes(chordSymbol);

    // 1. Warm Worship Pad (sustained chords)
    if (includeBand || variant === 'piano') {
      voicing.slice(0, 4).forEach((midi, idx) => {
        const osc = offlineCtx.createOscillator();
        const filter = offlineCtx.createBiquadFilter();
        const gain = offlineCtx.createGain();
        const pan = offlineCtx.createStereoPanner();

        osc.type = idx % 2 === 0 ? 'triangle' : 'sawtooth';
        osc.frequency.value = midiToFreq(midi);
        osc.detune.value = idx % 2 === 0 ? -5 : 5;

        filter.type = 'lowpass';
        filter.frequency.value = variant === 'piano' ? 900 : 1250;

        const padAmp = variant === 'piano' ? 0.032 : 0.055;
        gain.gain.setValueAtTime(0.0001, barStart);
        gain.gain.linearRampToValueAtTime(padAmp, barStart + Math.min(0.45, barDur * 0.22));
        gain.gain.setValueAtTime(padAmp * 0.85, barStart + barDur - 0.15);
        gain.gain.exponentialRampToValueAtTime(0.0001, barStart + barDur + 0.35);

        pan.pan.value = (idx - 1.5) * 0.28;

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(pan);
        pan.connect(compressor);

        osc.start(barStart);
        osc.stop(barStart + barDur + 0.4);
      });
    }

    // 2. Electric Piano / Rhodes rhythmic comping
    if (includePianoArp) {
      const hits = song.bpm >= 105 ? [0, 1.5, 2, 3.5] : [0, 1, 2, 3];
      hits.forEach((beatOffset, hitIdx) => {
        if (beatOffset >= beatsPerBar) return;
        const t = barStart + beatOffset * beatDur;
        const notesToPlay = hitIdx === 0 ? voicing : [voicing[hitIdx % voicing.length], voicing[(hitIdx + 2) % voicing.length]];

        notesToPlay.forEach((midi, nIdx) => {
          const osc = offlineCtx.createOscillator();
          const oscHarm = offlineCtx.createOscillator();
          const gain = offlineCtx.createGain();
          const pan = offlineCtx.createStereoPanner();

          osc.type = 'sine';
          osc.frequency.value = midiToFreq(midi);
          oscHarm.type = 'triangle';
          oscHarm.frequency.value = midiToFreq(midi + 12);

          const harmGain = offlineCtx.createGain();
          harmGain.gain.setValueAtTime(0.16, t);
          harmGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);

          const baseAmp = variant === 'piano' ? 0.14 : 0.085;
          gain.gain.setValueAtTime(0.0001, t);
          gain.gain.linearRampToValueAtTime(baseAmp, t + 0.014);
          gain.gain.exponentialRampToValueAtTime(0.0008, t + Math.min(beatDur * 1.9, 1.6));

          pan.pan.value = (nIdx % 2 === 0 ? -0.22 : 0.22);

          osc.connect(gain);
          oscHarm.connect(harmGain);
          harmGain.connect(gain);
          gain.connect(pan);
          pan.connect(compressor);

          osc.start(t);
          oscHarm.start(t);
          osc.stop(t + Math.min(beatDur * 2, 1.7));
          oscHarm.stop(t + Math.min(beatDur * 2, 1.7));
        });
      });
    }

    // 3. Deep Warm Bass Root
    if (includeBand || variant === 'piano') {
      const bassOsc = offlineCtx.createOscillator();
      const bassFilter = offlineCtx.createBiquadFilter();
      const bassGain = offlineCtx.createGain();

      bassOsc.type = 'triangle';
      bassOsc.frequency.value = midiToFreq(bass);

      bassFilter.type = 'lowpass';
      bassFilter.frequency.value = 340;

      const amp = variant === 'piano' ? 0.14 : 0.28;
      bassGain.gain.setValueAtTime(0.0001, barStart);
      bassGain.gain.linearRampToValueAtTime(amp, barStart + 0.025);
      bassGain.gain.exponentialRampToValueAtTime(amp * 0.45, barStart + barDur * 0.85);
      bassGain.gain.exponentialRampToValueAtTime(0.0001, barStart + barDur + 0.08);

      bassOsc.connect(bassFilter);
      bassFilter.connect(bassGain);
      bassGain.connect(compressor);

      bassOsc.start(barStart);
      bassOsc.stop(barStart + barDur + 0.1);
    }

    // 4. Vocal Guide Melody (for 'vocal' track variant)
    if (includeVocalGuide) {
      const melodySteps = [0, 0.75, 1.5, 2.5];
      const intervals = [0, 2, 4, 2];
      melodySteps.forEach((bOff, i) => {
        if (bOff >= beatsPerBar) return;
        const t = barStart + bOff * beatDur;
        const osc = offlineCtx.createOscillator();
        const filter = offlineCtx.createBiquadFilter();
        const gain = offlineCtx.createGain();

        osc.type = 'triangle';
        osc.frequency.value = midiToFreq(lead + intervals[(bar + i) % intervals.length]);

        filter.type = 'bandpass';
        filter.frequency.value = 1100;
        filter.Q.value = 1.6;

        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.linearRampToValueAtTime(0.22, t + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.001, t + beatDur * 0.9);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(compressor);

        osc.start(t);
        osc.stop(t + beatDur);
      });
    }

    // 5. Subtle Acoustic Drum Groove & Optional Click Track
    for (let beat = 0; beat < beatsPerBar; beat++) {
      const t = barStart + beat * beatDur;

      // Kick drum on beat 1 (and beat 3 in upbeat 4/4)
      if (includeBand && (beat === 0 || (beatsPerBar === 4 && beat === 2 && song.bpm >= 95))) {
        const kickOsc = offlineCtx.createOscillator();
        const kickGain = offlineCtx.createGain();
        kickOsc.type = 'sine';
        kickOsc.frequency.setValueAtTime(125, t);
        kickOsc.frequency.exponentialRampToValueAtTime(42, t + 0.11);
        kickGain.gain.setValueAtTime(0.36, t);
        kickGain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
        kickOsc.connect(kickGain);
        kickGain.connect(compressor);
        kickOsc.start(t);
        kickOsc.stop(t + 0.26);
      }

      // Soft rim/snare on backbeats
      if (includeBand && ((beatsPerBar === 4 && (beat === 1 || beat === 3)) || (beatsPerBar === 6 && beat === 3))) {
        const snareSrc = offlineCtx.createBufferSource();
        snareSrc.buffer = noiseBuffer;
        const snareFilter = offlineCtx.createBiquadFilter();
        snareFilter.type = 'bandpass';
        snareFilter.frequency.value = 1800;
        const snareGain = offlineCtx.createGain();
        snareGain.gain.setValueAtTime(0.11, t);
        snareGain.gain.exponentialRampToValueAtTime(0.001, t + 0.11);
        snareSrc.connect(snareFilter);
        snareFilter.connect(snareGain);
        snareGain.connect(compressor);
        snareSrc.start(t);
        snareSrc.stop(t + 0.12);
      }

      // Subtle eighth-note hi-hat / shaker
      if (includeBand) {
        const hatSrc = offlineCtx.createBufferSource();
        hatSrc.buffer = noiseBuffer;
        const hatFilter = offlineCtx.createBiquadFilter();
        hatFilter.type = 'highpass';
        hatFilter.frequency.value = 7200;
        const hatGain = offlineCtx.createGain();
        hatGain.gain.setValueAtTime(beat % 2 === 0 ? 0.045 : 0.025, t);
        hatGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.05);
        hatSrc.connect(hatFilter);
        hatFilter.connect(hatGain);
        hatGain.connect(compressor);
        hatSrc.start(t);
        hatSrc.stop(t + 0.06);
      }

      // Crisp Woodblock Click Track for 'click' variant
      if (includeClick) {
        const clickOsc = offlineCtx.createOscillator();
        const clickGain = offlineCtx.createGain();
        clickOsc.type = 'sine';
        clickOsc.frequency.value = beat === 0 ? 1560 : 1040;
        clickGain.gain.setValueAtTime(beat === 0 ? 0.32 : 0.18, t);
        clickGain.gain.exponentialRampToValueAtTime(0.0005, t + 0.04);
        clickOsc.connect(clickGain);
        clickGain.connect(compressor);
        clickOsc.start(t);
        clickOsc.stop(t + 0.045);
      }
    }
  }

  return await offlineCtx.startRendering();
}
