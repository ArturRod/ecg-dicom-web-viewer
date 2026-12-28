# ecg-dicom-web-viewer

Library to view ECG files in DICOM format in the browser. It reads the waveform with [dcmjs](https://www.npmjs.com/package/dcmjs) and draws the 12 leads on a canvas, over a millimeter grid, with controls for amplitude, time, zoom and pan, a time bar, a tool to measure and a configuration panel.

- NPM: https://www.npmjs.com/package/ecg-dicom-web-viewer
- Changes of each version: [CHANGELOG.md](CHANGELOG.md)

> **IMPORTANT:** versions earlier than 2.1.5 drew the amplitude and the time with a wrong scale, and with some files they could show a lead with the name of another one. Do not take measurements on ECGs drawn with those versions. Version 2.1.5 was published to NPM without the library, so use 2.1.6 or later.

> This library is not a certified medical device. Validate it with files from your own equipment before using it for diagnosis.

![12 lead ECG drawn at 10 mm/mV and 25 mm/s](https://raw.githubusercontent.com/ArturRod/ecg-dicom-web-viewer/main/example/screenshot.jpg)

What it can do:

- Draw the 12 leads with an exact scale and a calibration pulse of 1 mV.
- Show all the seconds of the file with a time bar.
- Measure seconds, mV and BPM with the mouse.
- Change the scale, colors, grid, layout (6 x 2, 3 x 4 or 12 x 1) and header from a configuration panel.
- Show several ECGs in the same page.
- Read the signal in mV without drawing it.

---

# Project structure

```
src/
  index.ts                  Exports of the library
  constants/Constants.ts    SOP classes, bits, header fields and spline options
  utils/ReadECG.ts          Reads the DICOM file and converts the signal to mV
  draw/GenericCanvas.ts     Canvas size, rows, columns, grid and default scale
  draw/DrawECGCanvas.ts     Draws the grid and the leads, events of the buttons
  draw/tools/TimeBar.ts     Time bar
  draw/tools/MeasureTool.ts Measure of seconds, mV and BPM
  viewer/DicomECGViewer.ts  Main class, creates the view
  viewer/ConfigPanel.ts     Configuration panel
  viewer/Style.css          Styles of the view
example/                    Page to try the library, with a test file
test/                       Automatic tests
.github/workflows/          Tests and security analysis on GitHub
.webpack/                   Build configuration
```

---

# Requirements

| Use | Requirement |
|---|---|
| View ECGs | Browser from 2021 or later |
| Build the library | Node 22.18 or later |

DICOM classes:

| Class | SOP Class UID | Supported |
|---|---|---|
| 12-lead ECG Waveform Storage | 1.2.840.10008.5.1.4.1.1.9.1.1 | Yes |
| General ECG Waveform Storage | 1.2.840.10008.5.1.4.1.1.9.1.2 | Yes |
| Ambulatory ECG Waveform Storage | 1.2.840.10008.5.1.4.1.1.9.1.3 | Yes |
| Hemodynamic Waveform Storage | 1.2.840.10008.5.1.4.1.1.9.2.1 | Yes |
| Cardiac Electrophysiology Waveform Storage | 1.2.840.10008.5.1.4.1.1.9.3.1 | No |

The samples must be signed 16 bit integers (`SS`), with 8, 12, 16 or 24 bits stored. Only the leads I, II, III, aVR, aVL, aVF and V1 to V6 are drawn.

---

# Installation

```bash
npm install --save ecg-dicom-web-viewer
```

The types of TypeScript are included.

---

# Configuration

Complete example:

```html
<input type="file" id="file" />
<div id="ecgView"></div>
```

```js
import { DicomECGViewer } from "ecg-dicom-web-viewer";

document.getElementById("file").addEventListener("change", async event => {
  const byteArray = await event.target.files[0].arrayBuffer();
  const viewer = new DicomECGViewer(
    byteArray, // ArrayBuffer of the DICOM file
    "ecgView", // ID of the div where the view is drawn
    "0" // View identifier
  );
  try {
    viewer.loadCanvas();
  } catch (error) {
    // The view already shows the reason
    console.error(error);
  }
});
```

By default the samples are joined with straight lines. To open the views with a smooth curve, change `SPLINE` before `loadCanvas()`:

```js
import { SPLINE } from "ecg-dicom-web-viewer";

SPLINE.enable = true; // Default false
SPLINE.tension = 0.5;
SPLINE.numOfSegments = 16; // Maximum number of lines between two samples
```

The spline goes exactly through every sample, but the curve between two samples is an estimate. In the example file (500 Hz) it goes up to 0.01 mV beyond the samples with `tension` 0.5, and the double with 1. With fewer samples per second the difference is bigger. That is why it is disabled by default: the view only shows recorded data, and it is also faster.

To show several ECGs in the same page, use a different div for each one.

| Export | Description |
|---|---|
| `DicomECGViewer` | Main class: `new DicomECGViewer(byteArray, idView, nameView)` and `loadCanvas()` |
| `ReadECG` | Only reads the file, without drawing it |
| `SPLINE` | Curve between samples: `enable`, `tension` and `numOfSegments` |
| `KEY_UNIT_INFO` | Fields that can appear in the header and their units |
| `SOP_CLASS_UIDS` | DICOM classes accepted by the viewer |
| `WAVE_FORM_BITS_STORED` | Accepted values of bits stored |

Read the data without drawing it:

```js
import { ReadECG } from "ecg-dicom-web-viewer";

const reader = new ReadECG(byteArray, "", { speed: 25, amplitude: 10, applyLowPassFilter: false });
const waveform = reader.getWaveform(); // waveform.leads[i].source and .signal, in mV
const info = reader.getInfo(); // [{ key, value, unit }]
```

`applyLowPassFilter: true` applies a 40 Hz filter that lowers the QRS peaks. Do not use it to measure. The viewer does not apply it.

## Configuration panel

The gear button of the view opens a panel to change:

![Configuration panel with the layout of 3 rows x 4 columns](https://raw.githubusercontent.com/ArturRod/ecg-dicom-web-viewer/main/example/screenshot-config.jpg)

| Group | Options |
|---|---|
| SCALE | Amplitude, time and calibration pulse |
| TRACE | Line width and color, spline, tension and segments |
| MEASURE | Color of the measure |
| GRID | Width, color, background and square size |
| LAYOUT | 6 x 2, 3 x 4 or 12 x 1, V1-V6 first, row height and lines between rows |
| HEADER | Measurements shown in the header |

The changes are only for that view and are not kept when another ECG is opened. DEFAULT VALUES restores all of them. RESET only restores the amplitude, time, zoom, position and first second.

## Measure

1. Press MEASURE, on the left of the buttons.
2. Drag the mouse over the ECG, for example from the peak of one beat to the peak of the next one.
3. The label shows the seconds, the mV and the BPM. The BPM are only correct if the box goes from one beat to the next one.

A click removes the box, and MEASURE again returns to moving the view with the mouse. It measures the box that is drawn, it does not detect the waves. It needs a mouse, it does not work with touch.

---

# How it works

1. `ReadECG` reads the file and takes the 16 bit waveform with the most samples.
2. Each sample is converted to mV: `sample * sensitivity * correction factor + baseline`, and then from uV to mV if needed.
3. `DrawECGCanvas` draws each lead in its row, with the same scale for all of them.

Scale, where 1 small square of the grid = 1 mm = 6 px of the canvas (the size of the square can be changed in the panel, and the signal changes with it):

| Control | Default | Range | Measure |
|---|---|---|---|
| AMPLITUDE | 10 mm/mV | 5 to 100 mm/mV | 1 mV = 10 squares (60 px) |
| TIME | 25 mm/s | 5 to 100 mm/s | 1 second = 25 squares (150 px) |

- The scale does not depend on the lead, the sampling frequency, the duration or the size of the window.
- The browser can resize the canvas, so measure with the squares of the grid and not with a ruler on the screen.
- If the whole signal does not fit in the column, the time bar shows the rest. The trace is never shrunk.
- Each row is at least 190 px high by default. On low screens the canvas has vertical scroll.
- The pulse at the beginning of each lead measures 1 mV, with the same scale as the signal. It is not drawn if the file has no sensitivity in uV or mV, since the height cannot be measured.
- The time bar moves all the leads to the same second.
- MEASURE divides the size of the box by the same scale: with the default values, seconds = width / 150, mV = height / 60 and BPM = 60 / seconds.
- RESET returns to the default values, CENTER only moves the view, and the right button of the mouse opens the same options.

---

# Troubleshooting

| What you see | Reason |
|---|---|
| `THIS ECG CANNOT BE DISPLAYED: ...` | The file cannot be read, the text says why. `loadCanvas()` also throws the error |
| `Waveform bits stored definition is not supported [N]` | The file uses a number of bits that is not in `WAVE_FORM_BITS_STORED` |
| `ECG NO COMPATIBLE` | The class of the file is not in `SOP_CLASS_UIDS` |
| `LEADS NOT DRAWN: ...` | Those leads are not one of the 12 of the view, the others are correct |
| A field is missing in the header | The file does not have it, it was not measured (0 ms or an axis of 999 degrees), or it is hidden in the panel |
| Two leads overlap | High voltages: lower AMPLITUDE or use a higher row in the panel |
| There is no calibration pulse, or `mV NOT CALIBRATED` | The file does not say how many mV each bit is. Do not measure the height |
| Heights that make no sense | Check Channel Sensitivity and its units in the file. Without sensitivity the signal is not calibrated |

---

# Security

- The file is processed in the browser, the library does not send it anywhere.
- The data of the file and the ids of the view are sanitized with [DOMPurify](https://www.npmjs.com/package/dompurify) to prevent XSS attacks.
- To report a vulnerability see [SECURITY.md](SECURITY.md).
- DICOM files contain patient data. Do not attach real files to the issues of GitHub, anonymize them first.

---

# Build and development

```bash
npm ci          # Install the packages
npm test        # Check the scale, the options, the tools and the reading of the signal
npm run build   # Create dist/index.umd.js, dist/types and example/index.umd.js
```

To try it, open `example/index.html` in the browser and select `example/test_ecg.dcm`. It is an invented ECG that does not belong to any patient, created with `node example/create_test_ecg.js`. All its beats are the same, so it can be used to check the viewer:

| Measurement | Value |
|---|---|
| Heart rate | 75 BPM (0.8 seconds between beats) |
| P duration | 100 ms |
| PR interval | 160 ms |
| QRS duration | 90 ms |
| QT interval | 380 ms |
| Height of the R in lead II | 1 mV |

`npm publish` runs the tests and the build before publishing. The tests measure the coordinates that are drawn: 60 px per mV and 150 px per second in all the leads, II = I + III, and 75 BPM in the example file.

The tests also run on GitHub with each push and pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute.

---

# Credits and license

- [dcmjs-ecg](https://github.com/PantelisGeorgiadis/dcmjs-ecg) by Pantelis Georgiadis (MIT): the reading of the file is an adaptation of this project. Its license is in [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).
- [dcm-waveform](https://github.com/jap1968/dcm-waveform) by Jose Antonio Perez: the first version of this library was based on it.

License: [MIT](LICENSE).
