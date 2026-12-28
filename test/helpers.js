'use strict';
//Test helpers: compile the TypeScript sources and draw on a fake canvas that records every coordinate.
const assert = require('node:assert');
const fs = require('fs');
const Module = require('module');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

//Compile the sources to a temporary folder. It is inside node_modules so that dcmjs is found, and each test file has its own:
const OUT = path.join(ROOT, 'node_modules', '.cache', `ecg-test-${process.pid}`);
process.on('exit', () => fs.rmSync(OUT, { recursive: true, force: true }));
const TSC = path.join(path.dirname(require.resolve('typescript/package.json')), 'bin', 'tsc');
execFileSync(process.execPath, [TSC, '-p', ROOT, '--outDir', OUT, '--rootDir', path.join(ROOT, 'src'), '--sourceMap', 'false'], { stdio: 'inherit' });

//DOMPurify needs a real browser DOM, and the styles are not needed:
const load = Module._load;
Module._load = function (request, ...args) {
  if (request === 'dompurify') return { sanitize: text => text };
  if (request.endsWith('.css')) return {};
  return load.call(this, request, ...args);
};
console.debug = () => {};

const { SPLINE } = require(path.join(OUT, 'constants/Constants.js'));
const DrawECGCanvas = require(path.join(OUT, 'draw/DrawECGCanvas.js')).default;
const ReadECG = require(path.join(OUT, 'utils/ReadECG.js')).default;
const DicomECGViewer = require(path.join(OUT, 'viewer/DicomECGViewer.js')).default;
const ConfigPanel = require(path.join(OUT, 'viewer/ConfigPanel.js')).default;

const LEADS = ['I', 'II', 'III', 'aVR', 'aVL', 'aVF', 'V1', 'V2', 'V3', 'V4', 'V5', 'V6'];

//Fake DOM. Each beginPath() opens a path that keeps its points. addView() creates another viewer in the same page.
function fakeDom(width = 1920, height = 900) {
  const views = {};
  global.window = { innerWidth: width, innerHeight: height, devicePixelRatio: 1 };
  global.document = { addEventListener() {}, getElementById: id => views[id] || addView(id).root };
  global.alert = message => {
    throw new Error(message);
  };
  const addView = id => {
    const view = fakeView();
    views[id] = view.root;
    return view;
  };
  return Object.assign(addView('view'), { addView });
}

function fakeView() {
  const elements = {};
  const texts = [];
  const areas = [];
  let paths = [];
  const state = { scale: 1, x: 0, y: 0 };
  const ctx = {
    setTransform: () => Object.assign(state, { scale: 1, x: 0, y: 0 }),
    scale: s => (state.scale = s),
    translate: (x, y) => Object.assign(state, { x, y }),
    clearRect() {},
    fillText: text => texts.push(text),
    closePath() {},
    stroke() {},
    save() {},
    restore() {},
    setLineDash() {},
    fillRect: (...area) => areas.push(area),
    measureText: text => ({ width: text.length * 9 }),
    beginPath: () => paths.push([]),
    moveTo: (x, y) => paths[paths.length - 1].push({ x, y, move: true }),
    lineTo: (x, y) => paths[paths.length - 1].push({ x, y })
  };
  const element = () => {
    const listeners = {};
    return {
      style: {},
      get clientWidth() {
        return this.width; //The canvas is shown at its size.
      },
      get clientHeight() {
        return this.height || 0;
      },
      offsetHeight: 0,
      innerText: '',
      innerHTML: '',
      getContext: () => ctx,
      addEventListener: (type, fn) => (listeners[type] = listeners[type] || []).push(fn),
      removeEventListener: (type, fn) => (listeners[type] = (listeners[type] || []).filter(f => f !== fn)),
      fire: (type, event = {}) => (listeners[type] || []).slice().forEach(fn => fn(event)),
      listeners
    };
  };
  const get = id => (elements[id] = elements[id] || element());
  const root = Object.assign(element(), { querySelector: selector => get(selector.replace('#', '')), querySelectorAll: () => Object.values(elements) });
  ctx.canvas = get('canvas');
  return {
    root,
    state,
    texts,
    areas,
    get,
    click: id => get(id).fire('click'),
    newPaths: () => (paths = [])
  };
}

//Draws a waveform. read() returns the position drawn for each sample of each lead, in pixels, relative to the start of its row:
//{ II: [{ x, up }, ...], ... }, where x starts at the first sample and up is positive above the row.
function drawWaveform(waveform, { spline = true, width, height } = {}) {
  SPLINE.enable = spline;
  const dom = fakeDom(width, height);
  return { dom, ...drawIn(dom, 'view', waveform) };
}

function drawIn(dom, idView, waveform) {
  const viewer = new DrawECGCanvas('ecg', waveform, idView);
  //drawECG() asks for the position of each lead just before drawing it, so that call separates one lead from the next:
  let drawn = [];
  const readPosition = viewer.ReadObjPosition;
  viewer.ReadObjPosition = function (index) {
    if (index === 0) drawn = [];
    const position = readPosition.call(this, index);
    if (position) drawn.push({ position, paths: dom.newPaths() });
    return position;
  };
  //Samples sent to each path:
  for (const method of ['DrawLines', 'DrawSpline']) {
    const paint = viewer[method];
    viewer[method] = function (points) {
      drawn[drawn.length - 1].points = drawn[drawn.length - 1].points || points;
      return paint.call(this, points);
    };
  }
  viewer.draw();

  const read = () => {
    const leads = {};
    drawn.forEach(({ position, paths, points }) => {
      //The painted line has to go exactly through every sample, in order:
      const line = paths[0];
      const samples = [];
      let vertex = 0;
      for (let i = 0; i < points.length; i += 2) {
        while (vertex < line.length && (line[vertex].x !== points[i] || line[vertex].y !== points[i + 1])) vertex++;
        if (vertex === line.length) throw new Error(`${position.name}: the line does not go through sample ${i / 2}`);
        samples.push({ x: points[i] - position.start, up: position.height - points[i + 1] });
      }
      leads[position.name] = samples;
    });
    return leads;
  };
  return { viewer, read, drawn: () => drawn };
}

//Synthetic waveform already in mV. fn(lead, seconds) gives the value of each sample.
function syntheticWaveform(samplingFrequency, seconds, fn) {
  const samples = samplingFrequency * seconds;
  return {
    samplingFrequency,
    samples,
    duration: seconds,
    channelDefinitionSequence: LEADS.map(ChannelLabel => ({ ChannelLabel })),
    leads: LEADS.map(source => ({ source, signal: Array.from({ length: samples }, (_, i) => fn(source, i / samplingFrequency)) }))
  };
}

function readExample() {
  const file = fs.readFileSync(path.join(ROOT, 'example/test_ecg.dcm'));
  return file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
}

const near = (actual, expected, tolerance, message) => {
  if (!(Math.abs(actual - expected) <= tolerance)) assert.fail(`${message()}: ${actual}, expected ${expected} +- ${tolerance}`);
};

//Every sample of every lead has to be at its exact place, tolerance in pixels:
function checkScale(waveform, leads, pxPerMv, pxPerSecond, tolerance = 0.01) {
  assert.deepStrictEqual(Object.keys(leads).sort(), [...LEADS].sort());
  waveform.leads.forEach(({ source, signal }) => {
    assert.ok(leads[source].length > 100, `${source} is drawn`);
    leads[source].forEach(({ x, up }, i) => {
      near(up, signal[i] * pxPerMv, tolerance, () => `${source} height of sample ${i}`);
      near(x, (i / waveform.samplingFrequency) * pxPerSecond, tolerance, () => `${source} time of sample ${i}`);
    });
  });
}

//The example file. change(elements) allows altering it before reading.
function readExampleWaveform(applyLowPassFilter = false, change = () => {}) {
  const reader = new ReadECG(readExample(), '', { applyLowPassFilter });
  change(reader.elements);
  return reader.getWaveform();
}

module.exports = {
  near,
  checkScale,
  readExampleWaveform,
  SPLINE, DrawECGCanvas, ReadECG, DicomECGViewer, ConfigPanel, LEADS, fakeDom, drawWaveform, drawIn, syntheticWaveform, readExample };
