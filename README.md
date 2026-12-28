# ecg-dicom-web-viewer

Library to view ECG files in DICOM format in the browser. It reads the waveform with [dcmjs](https://www.npmjs.com/package/dcmjs) and draws the 12 leads on a canvas, over a millimeter grid, with controls for amplitude, time, zoom and pan.

- NPM: https://www.npmjs.com/package/ecg-dicom-web-viewer
- Changes of each version: [CHANGELOG.md](CHANGELOG.md)

> **IMPORTANT:** versions earlier than 2.1.5 drew the amplitude and the time with a wrong scale, and with some files they could show a lead with the name of another one. Do not take measurements on ECGs drawn with those versions. Update to 2.1.5 or later.

> This library is not a certified medical device. Validate it with files from your own equipment before using it for diagnosis.

![12 lead ECG drawn at 10 mm/mV and 25 mm/s](https://raw.githubusercontent.com/ArturRod/ecg-dicom-web-viewer/main/example/screenshot.jpg)

---

# Project structure

```
src/
  index.ts                  Exports of the library
  constants/Constants.ts    SOP classes, bits, header fields and spline options
  utils/ReadECG.ts          Reads the DICOM file and converts the signal to mV
  draw/GenericCanvas.ts     Canvas size, rows, columns, grid and default scale
  draw/DrawECGCanvas.ts     Draws the grid and the leads, events of the buttons
  viewer/DicomECGViewer.ts  Main class, creates the view
  viewer/Style.css          Styles of the view
example/                    Page to try the library, with a test file
test/                       Automatic tests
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

---

# Configuration

Complete example:

```html
<input type="file" id="file" />
<div id="ecgView"></div>
```

```js
import { DicomECGViewer, SPLINE } from "ecg-dicom-web-viewer";

// Optional, before loadCanvas():
SPLINE.enable = true; // false joins the samples with straight lines
SPLINE.tension = 0.5;
SPLINE.numOfSegments = 16; // Maximum number of lines between two samples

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

The spline goes exactly through every sample, but the curve between two samples is an estimate. In the example file (240 Hz) it goes up to 0.06 mV beyond the samples with `tension` 0.5, and the double with 1. To see only recorded data use `SPLINE.enable = false`, which is also faster.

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

---

# How it works

1. `ReadECG` reads the file and takes the 16 bit waveform with the most samples.
2. Each sample is converted to mV: `sample * sensitivity * correction factor + baseline`, and then from uV to mV if needed.
3. `DrawECGCanvas` draws each lead in its row, with the same scale for all of them.

Scale, where 1 small square of the grid = 1 mm = 6 px of the canvas:

| Control | Default | Range | Measure |
|---|---|---|---|
| AMPLITUDE | 10 mm/mV | 5 to 100 mm/mV | 1 mV = 10 squares (60 px) |
| TIME | 25 mm/s | 5 to 100 mm/s | 1 second = 25 squares (150 px) |

- The scale does not depend on the lead, the sampling frequency, the duration or the size of the window.
- The browser can resize the canvas, so measure with the squares of the grid and not with a ruler on the screen.
- If the whole signal does not fit in the column, only the first seconds are drawn. The trace is never shrunk.
- Each row is at least 190 px high. On low screens the canvas has vertical scroll.
- RESET returns to the default values, CENTER only moves the view, and the right button of the mouse opens the same options.

---

# Troubleshooting

| What you see | Reason |
|---|---|
| `THIS ECG CANNOT BE DISPLAYED: ...` | The file cannot be read, the text says why. `loadCanvas()` also throws the error |
| `Waveform bits stored definition is not supported [N]` | The file uses a number of bits that is not in `WAVE_FORM_BITS_STORED` |
| `ECG NO COMPATIBLE` | The class of the file is not in `SOP_CLASS_UIDS` |
| `LEADS NOT DRAWN: ...` | Those leads are not one of the 12 of the view, the others are correct |
| A field is missing in the header | The file does not have it, or it was not measured (0 ms or an axis of 999 degrees) |
| Two leads overlap | High voltages: lower AMPLITUDE |
| Heights that make no sense | Check Channel Sensitivity and its units in the file. Without sensitivity the signal is not calibrated |

---

# Security

- The file is processed in the browser, the library does not send it anywhere.
- The data of the file and the ids of the view are sanitized with [DOMPurify](https://www.npmjs.com/package/dompurify) to prevent XSS attacks.
- DICOM files contain patient data. Do not attach real files to the issues of GitHub, anonymize them first.

---

# Build and development

```bash
npm ci          # Install the packages
npm test        # Check the scale, the options and the reading of the signal
npm run build   # Create dist/index.umd.js and example/index.umd.js
```

To try it, open `example/index.html` in the browser and select `example/test_ecg.dcm`.

`npm publish` runs the tests and the build before publishing. The tests measure the coordinates that are drawn: 60 px per mV and 150 px per second in all the leads, II = I + III, and 69 BPM in the example file.

See [CONTRIBUTING.md](CONTRIBUTING.md) to contribute. License: [MIT](LICENSE).
