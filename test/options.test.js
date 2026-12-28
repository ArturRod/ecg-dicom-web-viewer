'use strict';
//Checks every option (SPLINE, buttons, zoom, pan, several views) and the errors fixed in 2.1.5. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const { near, checkScale, readExampleWaveform, SPLINE, ReadECG, DicomECGViewer, LEADS, fakeDom, drawWaveform, drawIn, syntheticWaveform, readExample } = require('./helpers');

const DEFAULTS = { ...SPLINE };
test.afterEach(() => Object.assign(SPLINE, DEFAULTS));

//------------------ SPLINE ------------------
for (const tension of [0, 0.25, 0.5, 1]) {
  for (const numOfSegments of [1, 2, 16, 64]) {
    test(`SPLINE tension ${tension}, numOfSegments ${numOfSegments}: exact at every sample`, () => {
      Object.assign(SPLINE, { tension, numOfSegments });
      const waveform = readExampleWaveform();
      const { read, drawn } = drawWaveform(waveform);
      checkScale(waveform, read(), 60, 150);
      drawn().forEach(({ paths, points }) => {
        assert.ok(paths[0].length <= (points.length / 2 - 1) * numOfSegments + 1, 'numOfSegments is the maximum');
        assert.ok(paths[0].every(p => Number.isFinite(p.x) && Number.isFinite(p.y)));
      });
    });
  }
}

//Curve of 2.1.4, always with 16 segments:
function reference(points, segments, tension) {
  const p = [points[0], points[1], ...points, points[points.length - 2], points[points.length - 1]];
  const curve = [];
  for (let i = 2; i < p.length - 4; i += 2) {
    for (let t = 0; t <= segments; t++) {
      const s = t / segments;
      const c = [2 * s ** 3 - 3 * s ** 2 + 1, -2 * s ** 3 + 3 * s ** 2, s ** 3 - 2 * s ** 2 + s, s ** 3 - s ** 2];
      const at = k => c[0] * p[i + k] + c[1] * p[i + 2 + k] + c[2] * (p[i + 2 + k] - p[i - 2 + k]) * tension + c[3] * (p[i + 4 + k] - p[i + k]) * tension;
      curve.push({ x: at(0), y: at(1) });
    }
  }
  return curve;
}

for (const samplingFrequency of [100, 240, 1000]) {
  test(`SPLINE: fewer points than 2.1.4 but the same curve, below 0.1 px (${samplingFrequency} Hz)`, () => {
    const waveform = syntheticWaveform(samplingFrequency, 10, (_, t) => 2 * Math.exp(-(((t % 1) - 0.5) ** 2) / 0.0002));
    const { points, paths } = drawWaveform(waveform).drawn()[0];
    const old = reference(points, 16, SPLINE.tension);
    assert.ok(paths[0].length < old.length);
    let k = 1;
    old.forEach(({ x, y }) => {
      while (k < paths[0].length - 1 && paths[0][k].x < x) k++;
      const [a, b] = [paths[0][k - 1], paths[0][k]];
      //Distance to the line, not only vertical because the QRS is almost a vertical line:
      const length = Math.hypot(b.x - a.x, b.y - a.y);
      near(Math.abs((b.x - a.x) * (a.y - y) - (a.x - x) * (b.y - a.y)) / length, 0, 0.1, () => `x ${x}`);
    });
  });
}

//------------------ BUTTONS ------------------
for (const spline of [true, false]) {
  test(`all the values of AMPLITUDE, 5 to 100 mm/mV, and their limits (spline ${spline})`, () => {
    const waveform = readExampleWaveform();
    const { dom, read } = drawWaveform(waveform, { spline });
    dom.click('amplitudeDown');
    dom.click('amplitudeDown'); //Minimum 5.
    for (let mm = 5; mm <= 100; mm += 5) {
      assert.strictEqual(dom.get('textAmplitude').innerText.trim(), `${mm}mm/mV`);
      checkScale(waveform, read(), mm * 6, 150);
      dom.click('amplitudeUp');
    }
    assert.strictEqual(dom.get('textAmplitude').innerText.trim(), '100mm/mV');
  });

  test(`all the values of TIME, 5 to 100 mm/s, and their limits (spline ${spline})`, () => {
    const waveform = readExampleWaveform();
    const { dom, read } = drawWaveform(waveform, { spline });
    for (let i = 0; i < 6; i++) dom.click('timeLeft'); //Minimum 5.
    for (let mm = 5; mm <= 100; mm += 5) {
      assert.strictEqual(dom.get('textTime').innerText.trim(), `${mm}mm/s`);
      checkScale(waveform, read(), 60, mm * 6);
      dom.click('timeRight');
    }
    assert.strictEqual(dom.get('textTime').innerText.trim(), '100mm/s');
  });
}

test('zoom out returns to 100% and redraws', () => {
  const { dom, viewer } = drawWaveform(readExampleWaveform());
  for (let i = 0; i < 4; i++) dom.click('plus');
  near(dom.state.scale, 1.25 ** 4, 1e-9, () => 'zoom in');
  for (let i = 0; i < 5; i++) dom.click('minus');
  assert.strictEqual(viewer.scale, 1);
  assert.strictEqual(dom.state.scale, 1);
});

test('drag redraws once for each movement and stops when the button is released', () => {
  const { dom, viewer } = drawWaveform(readExampleWaveform());
  const canvas = dom.get('canvas');
  let draws = 0;
  viewer.draw = () => draws++;
  for (let i = 0; i < 5; i++) {
    canvas.fire('mousedown', { clientX: 0, clientY: 0 });
    canvas.fire('mousemove', { clientX: 10, clientY: 4 });
    canvas.fire('mouseup');
  }
  assert.strictEqual(draws, 5);
  canvas.fire('mousemove', { clientX: 99, clientY: 99 });
  assert.strictEqual(draws, 5);
  assert.deepStrictEqual({ ...viewer.pan.offset }, { x: 50, y: 20 });
});

test('several views in the same page are independent', () => {
  const waveform = readExampleWaveform();
  const one = drawWaveform(waveform);
  const domTwo = one.dom.addView('other');
  const two = drawIn(domTwo, 'other', waveform);

  one.dom.click('amplitudeUp');
  domTwo.click('timeLeft');
  one.dom.get('canvas').fire('mousedown', { clientX: 0, clientY: 0 });
  one.dom.get('canvas').fire('mousemove', { clientX: 30, clientY: 0 });

  checkScale(waveform, one.read(), 90, 150);
  checkScale(waveform, two.read(), 60, 120);
  assert.strictEqual(one.viewer.pan.offset.x, 30);
  assert.strictEqual(two.viewer.pan.offset.x, 0);
});

//------------------ HEIGHT ------------------
test('on low screens the rows keep 190 px and the example is not cut or overlapped', () => {
  for (const height of [300, 633, 768, 1080]) {
    const { viewer, read } = drawWaveform(readExampleWaveform(), { height });
    assert.strictEqual(viewer.canvas.height, 1140);
    const row = viewer.canvas.height / 6;
    const leads = read();
    for (const column of [LEADS.slice(0, 6), LEADS.slice(6)]) {
      const top = column.map(lead => Math.max(...leads[lead].map(p => p.up)));
      const bottom = column.map(lead => Math.max(...leads[lead].map(p => -p.up)));
      assert.ok(top[0] < row / 2, `${column[0]} is not cut`);
      assert.ok(bottom[5] < row / 2, `${column[5]} is not cut`);
      for (let i = 1; i < 6; i++) assert.ok(bottom[i - 1] + top[i] < row, `${column[i - 1]} and ${column[i]} do not overlap`);
    }
  }
  assert.strictEqual(drawWaveform(readExampleWaveform(), { height: 1600 }).viewer.canvas.height, 1600);
});

//------------------ LEADS ------------------
test('each signal is drawn with its own name, whatever the order in the file', () => {
  const expected = drawWaveform(readExampleWaveform()).read();
  const shuffled = [7, 5, 0, 11, 3, 9, 1, 4, 10, 2, 8, 6];
  const waveform = readExampleWaveform(false, elements => {
    const item = elements.WaveformSequence[0];
    const raw = Array.isArray(item.WaveformData) ? item.WaveformData[0] : item.WaveformData;
    const source = new Int16Array(raw.buffer ? raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) : raw);
    item.WaveformData = source.map((_, i) => source[i - (i % 12) + shuffled[i % 12]]).buffer;
    item.ChannelDefinitionSequence = shuffled.map(i => item.ChannelDefinitionSequence[i]);
  });
  assert.deepStrictEqual(drawWaveform(waveform).read(), expected);
});

test('an unknown lead does not stop the others and the view warns about it', () => {
  const waveform = readExampleWaveform(false, elements => {
    elements.WaveformSequence[0].ChannelDefinitionSequence[2].ChannelSourceSequence = [{ CodeMeaning: 'Lead X' }];
  });
  const { dom, read } = drawWaveform(waveform);
  assert.deepStrictEqual(Object.keys(read()).sort(), LEADS.filter(lead => lead !== 'III').sort());
  assert.ok(dom.texts.includes('LEADS NOT DRAWN: X'));
});

test('channels only with the code of the lead, without meaning', () => {
  const waveform = readExampleWaveform(false, elements => {
    elements.WaveformSequence[0].ChannelDefinitionSequence.forEach(channel => delete channel.ChannelSourceSequence[0].CodeMeaning);
  });
  checkScale(waveform, drawWaveform(waveform).read(), 60, 150);
});

//------------------ HEADER AND FILTER ------------------
test('VRATE from the RR interval in ms, and values 0 are shown', () => {
  const reader = new ReadECG(readExample(), '', {});
  const annotation = (CodeMeaning, NumericValue) => ({ ConceptNameCodeSequence: [{ CodeMeaning }], NumericValue });
  reader.elements.WaveformAnnotationSequence = [annotation('RR Interval', 870), annotation('P Axis', 0)];
  assert.strictEqual(reader.getInfo().find(i => i.key === 'VRATE').value, 69);

  const dom = fakeDom();
  const getInfo = ReadECG.prototype.getInfo;
  ReadECG.prototype.getInfo = () => reader.constructor === ReadECG && getInfo.call(reader);
  try {
    new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  } finally {
    ReadECG.prototype.getInfo = getInfo;
  }
  assert.match(dom.root.innerHTML, /P AXIS: <i>0 °<\/i>/);
});

test('values without measurement are hidden: 0 ms and axis of 999 degrees', () => {
  const reader = new ReadECG(readExample(), '', {});
  const annotation = (CodeMeaning, NumericValue) => ({ ConceptNameCodeSequence: [{ CodeMeaning }], NumericValue });
  reader.elements.WaveformAnnotationSequence = [
    annotation('P Duration', 0),
    annotation('PR Interval', [0]),
    annotation('P Axis', 999),
    annotation('QRS Axis', -90),
    annotation('T Axis', 0),
    annotation('QRS Duration', 86)
  ];
  const measured = reader.getInfo().filter(i => ['ms', '°'].includes(i.unit));
  assert.deepStrictEqual(measured.map(i => [i.key, i.value]), [['QRS AXIS', -90], ['T AXIS', 0], ['QRS DURATION', 86]]);
});

test('an ECG that cannot be read shows the reason and removes the previous one', () => {
  const dom = fakeDom();
  dom.root.innerHTML = 'PREVIOUS PATIENT';
  const getWaveform = ReadECG.prototype.getWaveform;
  ReadECG.prototype.getWaveform = () => {
    throw new Error('not supported [13]');
  };
  try {
    assert.throws(() => new DicomECGViewer(readExample(), 'view', '0').loadCanvas(), /not supported/);
  } finally {
    ReadECG.prototype.getWaveform = getWaveform;
  }
  assert.doesNotMatch(dom.root.innerHTML, /PREVIOUS/);
  assert.strictEqual(dom.get('.ecgError').textContent, 'THIS ECG CANNOT BE DISPLAYED: not supported [13]');
});

test('leads in capital letters keep their name', () => {
  const expected = drawWaveform(readExampleWaveform()).read();
  const waveform = readExampleWaveform(false, elements =>
    elements.WaveformSequence[0].ChannelDefinitionSequence.forEach(channel => {
      channel.ChannelSourceSequence[0].CodeMeaning = channel.ChannelSourceSequence[0].CodeMeaning.toUpperCase();
    })
  );
  assert.deepStrictEqual(drawWaveform(waveform).read(), expected);
});

test('sequences with one item and numbers are read the same with any version of dcmjs', () => {
  const reader = new ReadECG(readExample(), '', {});
  assert.ok(Array.isArray(reader.elements.WaveformSequence));
  assert.ok(Array.isArray(reader.elements.WaveformSequence[0].ChannelDefinitionSequence[0].ChannelSourceSequence));
  assert.strictEqual(reader.getInfo().find(i => i.key === 'HEART RATE').value, 69);
  assert.strictEqual(reader.getWaveform().leads[0].signal.length, 2400);
  reader.elements.WaveformAnnotationSequence[0].NumericValue = null; //Empty in the file.
  assert.strictEqual(reader.getInfo().find(i => i.key === 'HEART RATE'), undefined);
});

test('loadCanvas() draws the signal without filter', () => {
  const getWaveform = ReadECG.prototype.getWaveform;
  let drawn;
  ReadECG.prototype.getWaveform = function () {
    return (drawn = getWaveform.call(this));
  };
  fakeDom();
  try {
    new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  } finally {
    ReadECG.prototype.getWaveform = getWaveform;
  }
  assert.strictEqual(drawn.max, readExampleWaveform(false).max);
});
