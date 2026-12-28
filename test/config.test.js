'use strict';
//Checks the calibration pulse, separators, time bar, measure and configuration panel of 2.2.0. Run with: npm test
const test = require('node:test');
const assert = require('node:assert');
const { near, checkScale, readExampleWaveform, SPLINE, ReadECG, DicomECGViewer, ConfigPanel, LEADS, fakeDom, drawWaveform, drawIn, syntheticWaveform, readExample } = require('./helpers');

const example = readExampleWaveform;
const set = (dom, id, value) => {
  const input = dom.get(id);
  input[typeof value === 'boolean' ? 'checked' : 'value'] = value;
  input.fire(typeof value === 'string' && value.startsWith('#') ? 'input' : 'change');
};
//Draws with the panel, as loadCanvas() does:
const open = (waveform = example(), options = { spline: false }) => {
  const view = drawWaveform(waveform, options);
  return { ...view, panel: new ConfigPanel(view.viewer) };
};
const box = (dom, x1, y1, x2, y2) => {
  const canvas = dom.get('canvas');
  dom.texts.length = 0;
  canvas.fire('mousedown', { offsetX: x1, offsetY: y1 });
  canvas.fire('mousemove', { offsetX: x2, offsetY: y2 });
  canvas.fire('mouseup');
  return dom.texts.filter(text => text.includes('  |  ')).pop().split('  |  ');
};

test('the spline is disabled when the view is opened', () => {
  assert.strictEqual(SPLINE.enable, false);
});

//------------------ CALIBRATION PULSE ------------------
test('the pulse measures 1 mV with any amplitude and square size, on the lines of the grid', () => {
  for (const cell of [4, 6, 8, 10]) {
    for (const mm of [5, 10, 20]) {
      const { viewer, drawn } = open();
      viewer.changeConfiguration({ CELL_SIZE: cell, AMPLITUDE: mm / 100 });
      assert.strictEqual(drawn().length, 12);
      drawn().forEach(({ position, paths: [trace, pulse] }) => {
        near(position.height - Math.min(...pulse.map(p => p.y)), mm * cell, 1e-6, () => 'pulse height');
        near(pulse[3].x - pulse[2].x, 5 * cell, 1e-6, () => 'pulse width');
        assert.ok(pulse[pulse.length - 1].x < trace[0].x, 'it does not touch the signal');
        near(position.pulse % cell, 0, 1e-6, () => 'on a vertical line');
        near((viewer.height - 1 - position.height) % cell, 0, 1e-6, () => 'on a horizontal line');
      });
    }
  }
});

test('without calibration there is no pulse and mV are not measured', () => {
  const waveform = example(false, elements => delete elements.WaveformSequence[0].ChannelDefinitionSequence[0].ChannelSensitivity);
  assert.strictEqual(waveform.leads.find(lead => lead.source === 'I').calibrated, false);
  const { dom, viewer, drawn } = open(waveform);
  assert.deepStrictEqual(drawn().filter(lead => lead.paths.length === 1).map(lead => lead.position.name), ['I']);
  dom.click('measureButton');
  const row = viewer.canvas.height / 6;
  assert.strictEqual(box(dom, 200, 40, 350, 100)[1], 'mV NOT CALIBRATED');
  assert.strictEqual(box(dom, 200, row + 40, 350, row + 100)[1], '1.00 mV');
});

test('mmHg are not measured in mV', () => {
  const waveform = example(false, elements =>
    elements.WaveformSequence[0].ChannelDefinitionSequence.forEach(channel => (channel.ChannelSensitivityUnitsSequence = [{ CodeValue: 'mmHg' }]))
  );
  assert.ok(waveform.leads.every(lead => lead.calibrated === false));
});

//------------------ TIME BAR ------------------
for (const samplingFrequency of [240, 500, 1000]) {
  test(`the time bar moves all the leads to the same second (${samplingFrequency} Hz)`, () => {
    const waveform = syntheticWaveform(samplingFrequency, 30, (lead, t) => t / 10 + LEADS.indexOf(lead));
    const { dom, viewer, read } = open(waveform);
    const range = dom.get('timeRange');
    for (const start of [0, 0.1, 7.3, 12]) {
      range.value = String(start);
      range.fire('input');
      const leads = read();
      LEADS.forEach((lead, n) => {
        near(leads[lead][0].up / 60, start / 10 + n, 0.0001 + 0.1 / samplingFrequency, () => `${lead} at ${start} s`);
        near(leads[lead][samplingFrequency].x, 150, 0.01, () => '1 second');
      });
    }
    //At the end the last sample is drawn:
    range.value = '9999';
    range.fire('input');
    near(viewer.timeBar.start, Number(range.max), 1e-9, () => 'maximum');
    const last = read().V6;
    near(last[last.length - 1].up / 60, waveform.leads[11].signal.at(-1), 1e-6, () => 'last sample');
  });
}

test('the time bar is disabled if everything fits, and RESET returns to the first second', () => {
  const short = open(syntheticWaveform(500, 2, () => 0));
  assert.strictEqual(short.dom.get('timeRange').disabled, true);
  const { dom, viewer } = open();
  assert.strictEqual(dom.get('timeRange').disabled, false);
  dom.get('timeRange').value = '3';
  dom.get('timeRange').fire('input');
  assert.match(dom.get('timeText').innerText, /^3\.0 - \d+\.\d s \/ 10\.0 s$/);
  dom.click('resetButton');
  assert.strictEqual(viewer.timeBar.start, 0);
});

test('at the end of the file, showing more seconds does not leave the view empty', () => {
  const { dom, viewer, read } = open();
  dom.get('timeRange').value = '9999';
  dom.get('timeRange').fire('input');
  for (let i = 0; i < 4; i++) dom.click('timeLeft'); //5 mm/s, everything fits.
  assert.strictEqual(viewer.timeBar.start, 0);
  assert.strictEqual(read().I.length, 5000);
});

test('recordings of several minutes can be read', () => {
  const samples = 500 * 60 * 5;
  const reader = new ReadECG(readExample(), '', {});
  const item = reader.elements.WaveformSequence[0];
  item.ChannelDefinitionSequence = item.ChannelDefinitionSequence.slice(0, 1);
  item.WaveformData = new Int16Array(samples).fill(100).fill(-300, 5, 6).buffer;
  Object.assign(item, { NumberOfWaveformChannels: 1, NumberOfWaveformSamples: samples, SamplingFrequency: 500 });
  const { leads } = reader.getWaveform();
  assert.strictEqual(leads[0].signal.length, samples);
  assert.ok(leads[0].min < 0 && leads[0].max > 0);
});

//------------------ MEASURE ------------------
test('measures seconds, mV and BPM with any scale, zoom and pan', () => {
  const { dom, viewer } = open();
  dom.click('measureButton');
  //150 px = 1 s and 60 px = 1 mV:
  assert.deepStrictEqual(box(dom, 200, 40, 350, 100), ['1.00 s', '1.00 mV', '60 BPM']);
  assert.deepStrictEqual(box(dom, 350, 100, 200, 40), ['1.00 s', '1.00 mV', '60 BPM']); //In any direction.
  dom.click('amplitudeUp');
  dom.click('amplitudeUp');
  for (let i = 0; i < 5; i++) dom.click('timeRight');
  assert.deepStrictEqual(box(dom, 200, 40, 350, 100), ['0.50 s', '0.50 mV', '120 BPM']);
  dom.click('resetButton');
  dom.click('plus'); //125%
  assert.deepStrictEqual(box(dom, 250, 50, 437.5, 125), ['1.00 s', '1.00 mV', '60 BPM']);
  viewer.pan.offset = { x: 40, y: 10 };
  assert.deepStrictEqual(box(dom, 300, 62.5, 487.5, 137.5), ['1.00 s', '1.00 mV', '60 BPM']);
  assert.deepStrictEqual(viewer.pan.offset, { x: 40, y: 10 }, 'measuring does not move the view');
});

test('the size of the canvas in the page does not change the measure', () => {
  const { dom, viewer } = open();
  Object.defineProperty(viewer.canvas, 'clientWidth', { value: viewer.canvas.width / 2 });
  Object.defineProperty(viewer.canvas, 'clientHeight', { value: viewer.canvas.height / 2 });
  dom.click('measureButton');
  assert.deepStrictEqual(box(dom, 100, 20, 175, 50), ['1.00 s', '1.00 mV', '60 BPM']);
});

test('the label is always inside the canvas and does not cover the area', () => {
  const { dom, viewer } = open();
  dom.click('measureButton');
  const { width, height } = viewer.canvas;
  for (const area of [[200, 5, 350, 60], [60, 400, 70, 420], [1700, 400, 1899, 500], [300, height - 60, 400, height - 5]]) {
    box(dom, ...area);
    const [[ax, ay, aw, ah], [x, y, w, h]] = dom.areas.slice(-2);
    assert.ok(x >= 0 && y >= 0 && x + w <= width && y + h <= height, 'inside');
    assert.ok(y + h < ay || y > ay + ah, 'without covering');
    assert.ok(aw > 0 && ax >= 0);
  }
});

test('a box cannot leave its column, and a distance below 0.2 s is not a heart rate', () => {
  const { dom, viewer } = open();
  dom.click('measureButton');
  box(dom, 800, 40, 1500, 100);
  assert.ok(viewer.measureTool.measure.x2 < 960);
  box(dom, 5, 40, 300, 100);
  near(viewer.measureTool.measure.x1, viewer.columnGeometry(0).start, 1e-9, () => 'starts at the signal');
  assert.deepStrictEqual(box(dom, 200, 40, 215, 100), ['0.10 s', '1.00 mV']);
});

test('the box is removed when the scale or the second change, and when the mode is closed', () => {
  for (const action of [d => d.click('amplitudeUp'), d => d.click('timeLeft'), d => d.get('timeRange').fire('input'), d => set(d, 'cfgLayout', '3'), d => d.click('measureButton')]) {
    const { dom, viewer } = open();
    dom.click('measureButton');
    box(dom, 200, 40, 350, 100);
    assert.ok(viewer.measureTool.measure);
    action(dom);
    assert.strictEqual(viewer.measureTool.measure, null);
  }
});

test('colors and widths do not remove the measure, since it is still correct', () => {
  const { dom, viewer } = open();
  dom.click('measureButton');
  box(dom, 200, 40, 350, 100);
  const before = { ...viewer.measureTool.measure };
  for (const [id, value] of [['cfgMeasureColor', '#ffcc00'], ['cfgLineColor', '#ff0000'], ['cfgLineWidth', '1'], ['cfgGridWidth', '2'], ['cfgRowSeparator', true]]) set(dom, id, value);
  assert.deepStrictEqual(viewer.measureTool.measure, before);
  assert.strictEqual(viewer.configuration.MEASURE_COLOR, '#ffcc00');
  assert.deepStrictEqual(viewer.measureTool.measureTexts(), ['1.00 s', '1.00 mV', '60 BPM']);
});

test('after closing the measure mode the mouse moves the view again', () => {
  const { dom, viewer } = open();
  dom.click('measureButton');
  dom.click('measureButton');
  dom.get('canvas').fire('mousedown', { clientX: 0, clientY: 0 });
  dom.get('canvas').fire('mousemove', { clientX: 30, clientY: 5 });
  assert.deepStrictEqual({ ...viewer.pan.offset }, { x: 30, y: 5 });
  assert.strictEqual(viewer.measureTool.measure, null);
});

//------------------ PANEL ------------------
test('every layout and order keeps the scale and the 12 leads', () => {
  const waveform = example();
  for (const rows of [6, 3, 12]) {
    for (const first of [false, true]) {
      for (const pulse of [true, false]) {
        const { dom, viewer, read } = open(waveform);
        set(dom, 'cfgLayout', String(rows));
        set(dom, 'cfgChestFirst', first);
        set(dom, 'cfgPulse', pulse);
        assert.strictEqual(viewer.columnsText[0][0], first ? 'V1' : 'I');
        assert.ok(viewer.canvas.height >= 190 * rows);
        checkScale(waveform, read(), 60, 150);
      }
    }
  }
});

test('in 3 x 4 no lead enters the next column', () => {
  for (const width of [1280, 1920]) {
    const { dom, viewer, drawn } = open(example(), { spline: false, width });
    set(dom, 'cfgLayout', '3');
    drawn().forEach(({ position, points }) => {
      const column = Math.floor(position.start / (width / 4));
      assert.ok(points[points.length - 2] <= (width / 4) * (column + 1), position.name);
      assert.strictEqual(viewer.columnsText[column].includes(position.name), true);
    });
  }
});

test('the square size changes the grid and the signal together', () => {
  const waveform = example();
  for (const px of [4, 8, 10]) {
    const { dom, viewer, read } = open(waveform);
    set(dom, 'cfgCellSize', String(px));
    assert.strictEqual(viewer.cellSize, px);
    checkScale(waveform, read(), 10 * px, 25 * px);
  }
});

test('amplitude and time: the panel, the buttons and the texts match', () => {
  const waveform = example();
  const { dom, read } = open(waveform);
  set(dom, 'cfgAmplitude', '0.2');
  set(dom, 'cfgTime', '0.5');
  assert.strictEqual(dom.get('textAmplitude').innerText.trim(), '20mm/mV');
  assert.strictEqual(dom.get('infoSPEED').innerText, '50 mm/sec');
  checkScale(waveform, read(), 120, 300);
  dom.click('amplitudeDown');
  assert.strictEqual(dom.get('cfgAmplitude').value, '0.15');
  dom.click('resetButton');
  assert.deepStrictEqual([dom.get('cfgAmplitude').value, dom.get('cfgTime').value], ['0.1', '0.25']);
});

test('spline from the panel, exact at every sample and only in its view', () => {
  const waveform = example();
  const one = open(waveform);
  const domTwo = one.dom.addView('other');
  const two = drawIn(domTwo, 'other', waveform);
  set(one.dom, 'cfgSpline', true);
  set(one.dom, 'cfgTension', '1');
  set(one.dom, 'cfgSegments', '32');
  two.viewer.draw();
  checkScale(waveform, one.read(), 60, 150);
  assert.ok(one.drawn()[0].paths[0].length > one.drawn()[0].points.length / 2);
  assert.strictEqual(two.drawn()[0].paths[0].length, two.drawn()[0].points.length / 2);
  assert.strictEqual(SPLINE.enable, false);
});

test('DEFAULT VALUES restores everything', () => {
  const { dom, viewer } = open();
  const before = { ...viewer.configuration };
  const changes = { cfgAmplitude: '0.5', cfgTime: '1', cfgPulse: false, cfgLineWidth: '2.5', cfgLineColor: '#ff0000', cfgSpline: true, cfgTension: '1', cfgSegments: '2', cfgMeasureColor: '#ffcc00', cfgGridWidth: '2', cfgGridColor: '#00ff00', cfgBackground: '#ffffff', cfgCellSize: '10', cfgLayout: '12', cfgChestFirst: true, cfgRowHeight: '310', cfgRowSeparator: true, cfgInfoHEARTRATE: false };
  Object.entries(changes).forEach(([id, value]) => set(dom, id, value));
  Object.entries(before).forEach(([key, value]) => {
    if (!['CELL_WIDTH', 'BLOCK_WIDTH', 'SAMPLING_RATE', 'FREQUENCY', 'SEPARATOR_COLOR', 'HEIGHT_USER_INFO'].includes(key)) assert.notDeepStrictEqual(viewer.configuration[key], value, key);
  });
  assert.strictEqual(dom.get('cellHEARTRATE').style.display, 'none');
  dom.click('configDefault');
  assert.deepStrictEqual({ ...viewer.configuration }, before);
  assert.strictEqual(dom.get('cellHEARTRATE').style.display, '');
  assert.strictEqual(dom.get('cfgCellSize').value, '6');
  assert.strictEqual(dom.get('cfgSpline').checked, false);
});

test('the changes are not kept when another ECG is opened', () => {
  const dom = fakeDom();
  new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  set(dom, 'cfgAmplitude', '0.5');
  assert.strictEqual(dom.get('textAmplitude').innerText.trim(), '50mm/mV');
  const other = fakeDom();
  new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  assert.strictEqual(other.get('cfgAmplitude').value, '0.1');
});

//------------------ NO COMPATIBLE ------------------
test('a class that is not supported never draws the ECG, whatever is pressed', () => {
  const dom = fakeDom();
  const getWaveform = ReadECG.prototype.getWaveform;
  ReadECG.prototype.getWaveform = function () {
    this.elements.SOPClassUID = '1.2.3';
    return getWaveform.call(this);
  };
  try {
    new DicomECGViewer(readExample(), 'view', '0').loadCanvas();
  } finally {
    ReadECG.prototype.getWaveform = getWaveform;
  }
  const buttons = ['amplitudeUp', 'amplitudeDown', 'timeLeft', 'timeRight', 'plus', 'minus', 'resetButton', 'centerButton', 'measureButton', 'contextCenter', 'contextReset'];
  const canvas = dom.get('canvas');
  const actions = [
    ...buttons.map(id => () => dom.click(id)),
    () => dom.get('timeRange').fire('input'),
    () => canvas.fire('mousedown', { clientX: 0, clientY: 0, offsetX: 200, offsetY: 40 }),
    () => canvas.fire('mousemove', { clientX: 9, clientY: 9, offsetX: 300, offsetY: 90 })
  ];
  assert.deepStrictEqual(dom.texts, ['ECG NO COMPATIBLE']);
  actions.forEach(action => action());
  assert.deepStrictEqual([...new Set(dom.texts)], ['ECG NO COMPATIBLE']);
  buttons.forEach(id => assert.strictEqual(dom.get(id).disabled, true, id));
});
