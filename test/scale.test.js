'use strict';
//Checks the scale by measuring the coordinates sent to the canvas. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const { near, checkScale, readExampleWaveform, SPLINE, ReadECG, DicomECGViewer, LEADS, fakeDom, drawWaveform, syntheticWaveform, readExample } = require('./helpers');
const { create } = require('../example/create_test_ecg');

const example = readExampleWaveform;
const pxPerSecond = (points, samplingFrequency) => ((points[points.length - 1].x - points[0].x) / (points.length - 1)) * samplingFrequency;

for (const spline of [true, false]) {
  test(`example: 60 px/mV and 150 px/s in all leads, any canvas height (spline ${spline})`, () => {
    const waveform = example(true);
    for (const height of [400, 633, 1200]) {
      checkScale(waveform, drawWaveform(waveform, { spline, height }).read(), 60, 150);
    }
  });

  test(`example: AMPLITUDE, TIME, RESET and CENTER buttons match the text (spline ${spline})`, () => {
    const waveform = example(true);
    const { dom, read } = drawWaveform(waveform, { spline });
    const text = id => dom.get(id).innerText.trim();
    const header = () => [text('infoAMPLITUDE'), text('infoSPEED')];

    dom.click('amplitudeUp');
    dom.click('amplitudeUp');
    assert.strictEqual(text('textAmplitude'), '20mm/mV');
    checkScale(waveform, read(), 120, 150);

    for (let i = 0; i < 5; i++) dom.click('timeRight');
    assert.strictEqual(text('textTime'), '50mm/s');
    assert.deepStrictEqual(header(), ['20 mm/mV', '50 mm/sec']);
    checkScale(waveform, read(), 120, 300);

    dom.click('centerButton'); //Only moves the view.
    checkScale(waveform, read(), 120, 300);

    dom.click('resetButton');
    assert.strictEqual(text('textAmplitude'), '10mm/mV');
    assert.strictEqual(text('textTime'), '25mm/s');
    assert.deepStrictEqual(header(), ['10 mm/mV', '25 mm/sec']);
    checkScale(waveform, read(), 60, 150);

    dom.click('amplitudeDown');
    dom.click('timeLeft');
    assert.strictEqual(text('textAmplitude'), '5mm/mV');
    assert.strictEqual(text('textTime'), '20mm/s');
    checkScale(waveform, read(), 30, 120);
  });

  test(`example: zoom scales grid and trace together (spline ${spline})`, () => {
    const waveform = example(true);
    const { dom, read } = drawWaveform(waveform, { spline });
    dom.click('plus');
    near(dom.state.scale, 1.25, 1e-9, () => 'canvas scale');
    checkScale(waveform, read(), 60, 150);
  });

  for (const samplingFrequency of [240, 500, 1000]) {
    test(`synthetic ${samplingFrequency} Hz: same scale (spline ${spline})`, () => {
      const waveform = syntheticWaveform(samplingFrequency, 10, (lead, t) => Math.sin(2 * Math.PI * t) + LEADS.indexOf(lead) / 10);
      checkScale(waveform, drawWaveform(waveform, { spline }).read(), 60, 150);
    });
  }
}

test('duration does not change the time scale', () => {
  for (const seconds of [5, 10, 30]) {
    const { read } = drawWaveform(syntheticWaveform(500, seconds, () => 1));
    near(pxPerSecond(read().I, 500), 150, 0.01, () => `${seconds} s`);
  }
});

test('the trace of each lead is a single continuous line', () => {
  for (const spline of [true, false]) {
    drawWaveform(example(), { spline })
      .drawn()
      .forEach(({ paths }) => {
        assert.strictEqual(paths.length, 2); //The trace and the calibration pulse.
        assert.strictEqual(paths[0].filter(p => p.move).length, 1);
      });
  }
});

test('example: II = I + III and aVF = (II + III) / 2 in the drawn heights', () => {
  for (const filter of [true, false]) {
    const { I, II, III, aVF } = drawWaveform(example(filter)).read();
    II.forEach(({ up }, i) => {
      near(up, I[i].up + III[i].up, 0.1, () => `II sample ${i}`); //1 bit of the file = 0.06 px
      near(aVF[i].up, (up + III[i].up) / 2, 0.1, () => `aVF sample ${i}`);
    });
  }
});

test('example: the distance between beats gives exactly 75 BPM', () => {
  const { V5 } = drawWaveform(example(true)).read();
  const top = Math.max(...V5.map(p => p.up));
  const beats = V5.filter((p, i) => i > 0 && i < V5.length - 1 && p.up > top * 0.6 && p.up >= V5[i - 1].up && p.up > V5[i + 1].up);
  assert.ok(beats.length >= 5);
  const rr = (beats[beats.length - 1].x - beats[0].x) / (beats.length - 1);
  near((60 * 150) / rr, 75, 0.01, () => 'BPM');
});

test('example: PR, QRS and QT of the drawing are the ones of the file', () => {
  const waveform = example();
  const reader = new ReadECG(readExample(), '', {});
  const value = key => reader.getInfo().find(i => i.key === key).value;
  const leads = Object.values(drawWaveform(waveform, { spline: false }).read());
  //Position in ms where any lead leaves the baseline or returns to it, in the first beat:
  const moving = leads[0].map((_, i) => leads.some(lead => lead[i].up !== 0));
  const changes = moving.map((m, i) => (i > 0 && m !== moving[i - 1] ? (leads[0][i].x / 150) * 1000 : -1)).filter(ms => ms >= 0);
  const [startP, endP, startQRS, endQRS, , endT] = changes;
  const tolerance = 10; //The waves start and end very slowly, below 1 bit.
  near(endP - startP, value('P DURATION'), tolerance, () => 'P');
  near(startQRS - startP, value('PR INTERVAL'), tolerance, () => 'PR');
  near(endQRS - startQRS, value('QRS DURATION'), tolerance, () => 'QRS');
  near(endT - startQRS, value('QT INTERVAL'), tolerance, () => 'QT');
});

test('example: the file is the one created by create_test_ecg.js', () => {
  assert.ok(create().equals(Buffer.from(readExample())));
});

//Raw samples of 12 channels to mV:
function readSample(raw, channel) {
  const data = new Int16Array(24).fill(raw);
  const elements = {
    WaveformSequence: [
      {
        WaveformSampleInterpretation: 'SS',
        WaveformBitsAllocated: 16,
        NumberOfWaveformChannels: 12,
        NumberOfWaveformSamples: 2,
        SamplingFrequency: 500,
        WaveformData: data.buffer,
        ChannelDefinitionSequence: LEADS.map((lead, i) => {
          const { unit, ...attributes } = typeof channel === 'function' ? channel(i) : channel;
          return {
            WaveformBitsStored: 16,
            ChannelSourceSequence: [{ CodeMeaning: `Lead ${lead}` }],
            ...(unit === undefined ? {} : { ChannelSensitivityUnitsSequence: [{ CodeValue: unit }] }),
            ...attributes
          };
        })
      }
    ]
  };
  return new ReadECG(elements, '', {}).getWaveform().leads.map(lead => lead.signal[0]);
}

test('signal is always in mV, from uV or mV', () => {
  const full = { ChannelSensitivityCorrectionFactor: 1, ChannelBaseline: 0 };
  const cases = [
    { unit: 'mV', ChannelSensitivity: 0.005, ...full },
    { unit: 'uV', ChannelSensitivity: 5, ...full },
    { unit: '\u00b5V', ChannelSensitivity: 5, ...full },
    { unit: '\u03bcV', ChannelSensitivity: 5, ...full },
    { unit: 'uV\0', ChannelSensitivity: 5, ...full },
    { unit: 'uV', ChannelSensitivity: 2.5, ChannelSensitivityCorrectionFactor: 2, ChannelBaseline: 0 },
    { unit: 'uV', ChannelSensitivity: 5 }, //Without correction factor.
    { unit: 'mV', ChannelSensitivity: 5, ...full }, //uV labelled as mV (2.1.3).
    { unit: 'mV', ChannelSensitivity: 1, ChannelSensitivityCorrectionFactor: 5, ChannelBaseline: 0 },
    { unit: 'mV', ChannelSensitivity: 1, ChannelSensitivityCorrectionFactor: 0.005, ChannelBaseline: 0 } //Real mV, calibrated.
  ];
  cases.forEach(channel => readSample(200, channel).forEach(mv => near(mv, 1, 1e-9, () => JSON.stringify(channel))));
});

test('uV labelled as mV with sensitivity 1 and 10', () => {
  for (const ChannelSensitivity of [1, 10]) {
    readSample(200, { unit: 'mV', ChannelSensitivity }).forEach(mv => near(mv, (200 * ChannelSensitivity) / 1000, 1e-9, () => 'mV'));
  }
});

test('a channel without units does not change the others', () => {
  const values = readSample(200, i => ({ unit: i === 3 ? undefined : 'uV', ChannelSensitivity: i === 3 ? 0.005 : 5 }));
  values.forEach((mv, i) => near(mv, 1, 1e-9, () => LEADS[i]));
});

test('Channel Baseline is added in sensitivity units', () => {
  readSample(200, { unit: 'uV', ChannelSensitivity: 5, ChannelSensitivityCorrectionFactor: 1, ChannelBaseline: 500 }).forEach(mv => near(mv, 1.5, 1e-9, () => 'uV'));
  readSample(200, { unit: 'mV', ChannelSensitivity: 0.005, ChannelSensitivityCorrectionFactor: 1, ChannelBaseline: 0.5 }).forEach(mv => near(mv, 1.5, 1e-9, () => 'mV'));
});

test('header shows the sex of the patient', () => {
  SPLINE.enable = true;
  const dom = fakeDom();
  new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  assert.match(dom.root.innerHTML, /SEX: <i>M<\/i>/);
});
