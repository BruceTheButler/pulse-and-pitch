import { test } from 'node:test';
import assert from 'node:assert/strict';
import {detectPitch,noteFor,beatDuration,pitchWindowSize} from '../pitch.js';
function tone(hz,sampleRate,harmonic=false) {
  return Float32Array.from({length:4096},(_,i) => {
    const t = 2*Math.PI*hz*i/sampleRate;
    return harmonic ? 0.10*Math.sin(t)+0.28*Math.sin(2*t)+0.15*Math.sin(3*t)+0.07*Math.sin(4*t) : 0.4*Math.sin(t);
  });
}
for (const rate of [44100,48000]) for (const hz of [82.41,116.54,164.81,233.08,261.626,440,466.164,523.251,932.328,1396.91]) for (const harmonic of [false,true]) {
  test(`${rate}Hz sample rate: ${hz}Hz ${harmonic?'brass harmonics':'sine'}`,()=> {
    const pitch = detectPitch(tone(hz,rate,harmonic),rate);
    assert.ok(pitch,'pitch detected');
    assert.ok(Math.abs(1200*Math.log2(pitch.hz/hz))<3,`detected ${pitch.hz}`);
  });
}
test('silence and deterministic white noise rejected',()=> {
  assert.equal(detectPitch(new Float32Array(4096),48000),null);
  let seed=42; const noise=Float32Array.from({length:4096},()=>{seed=(1664525*seed+1013904223)>>>0;return seed/2**32-.5;});
  assert.equal(detectPitch(noise,48000),null);
});
test('concert and written B-flat / E-flat pitches',()=> {
  assert.equal(noteFor(440).name,'A'); assert.equal(noteFor(440).octave,4);
  assert.equal(noteFor(233.08188,440,2).name,'C'); assert.equal(noteFor(233.08188,440,2).octave,4);
  assert.equal(noteFor(311.12698,440,9).name,'C'); assert.equal(noteFor(311.12698,440,9).octave,5);
});
test('calibration and cents',()=> {
  assert.ok(Math.abs(noteFor(442,442).cents)<.001);
  assert.ok(Math.abs(noteFor(440*2**(17/1200)).cents-17)<.001);
});
test('BPM measures the musical beat',()=> {
  assert.equal(beatDuration(120), .5);
  assert.equal(beatDuration(60), 1);
});

test('all instrument keys map their sounding pitch to written C', () => {
  for (let transpose = 0; transpose < 12; transpose++) {
    const hz = 440 * 2 ** ((72 - transpose - 69) / 12);
    const result = noteFor(hz,440,transpose);
    assert.equal(result.name,'C');
    assert.equal(result.octave,5);
    assert.ok(Math.abs(result.cents)<0.001);
  }
  assert.equal(noteFor(174.614116,440,7).name,'C'); // F3 -> written C4 (horn)
  assert.equal(noteFor(174.614116,440,7).octave,4);
});

for (const rate of [44100, 48000, 96000]) {
  for (const [name, octave, midi] of [['C',1,24],['E',1,28],['A',1,33],['D',2,38],['G',2,43]]) {
    test(`${rate} Hz: bass ${name}${octave} with a dominant second harmonic`, () => {
      for (const cents of [-25, 0, 25]) {
        const hz = 440 * 2 ** ((midi - 69 + cents / 100) / 12);
        const data = Float32Array.from({length:pitchWindowSize(rate)}, (_, i) => {
          const t = i / rate, phase = 2 * Math.PI * hz * t;
          return Math.exp(-4 * t) * (0.035 * Math.sin(phase) + 0.32 * Math.sin(2 * phase) +
            0.025 * Math.sin(3 * phase) + 0.08 * Math.sin(4 * phase));
        });
        const pitch = detectPitch(data, rate);
        assert.ok(pitch?.clarity > .85, 'accepted by tuner');
        const n = noteFor(pitch.hz);
        assert.equal(n.name + n.octave, name + octave);
        assert.ok(Math.abs(n.cents - cents) < 3, `expected ${cents}, got ${n.cents}`);
      }
    });
  }
}
