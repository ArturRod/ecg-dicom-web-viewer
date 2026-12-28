# Change Log

All notable changes to this project will be documented in this file.
See [Conventional Commits](https://conventionalcommits.org) for commit guideline
s.
## [Unreleased]

The example file is now an invented ECG with known measurements, created with example/create_test_ecg.js. It does not belong to any patient.
Two new tests: PR, QRS and QT of the example, and the file is the one created by the script.

## [2.2.2](https://github.com/ArturRod/ecg-dicom-web-viewer) (2026-12-28)

**Note:** Types of TypeScript and maintenance of the project. The view does not change.

Package:
The types of TypeScript are included. The identifier of the view accepts any text, the type only allowed '0'.
Remove the module field of package.json, it pointed to a file that is not in the package.
Update the description and the keywords.
Remove a repeated class in SOP_CLASS_UIDS. Cardiac Electrophysiology is still not supported.

Project:
The tests and the build run on GitHub with each push and pull request.
Add SECURITY.md and update CONTRIBUTING.md and the bug report.

## [2.2.1](https://github.com/ArturRod/ecg-dicom-web-viewer) (2026-12-28)

**Note:** Credits of the projects this library is based on. The library does not change.

Add THIRD-PARTY-NOTICES.md with the license of dcmjs-ecg, it is also included in the NPM package.
Add the credits to the README.

## [2.2.0](https://github.com/ArturRod/ecg-dicom-web-viewer) (2026-12-28)

**Note:** Configuration panel, calibration pulse, time bar and measure tool. The public API does not change.

New in the view:
Configuration button, it opens a panel to change the scale, trace, spline, measure color, grid, layout (6x2, 3x4 or 12x1) and header. The changes are only for that view and are not kept when another ECG is opened. DEFAULT VALUES restores them.
Calibration pulse of 1 mV at the beginning of each lead, with the same scale as the signal. It is not drawn if the file has no sensitivity in uV or mV.
Time bar to see all the seconds of the file, before only the first ones that fit in the column could be seen.
MEASURE button, draw a box to measure seconds, mV and BPM. The box cannot leave its column, and the mV are not shown if the lead is not calibrated.
Line between the columns of leads. The lines between rows are optional.

Changes when opening an ECG:
SPLINE.enable is now false by default, so that only recorded samples are seen. It can be enabled in the panel or with SPLINE.enable = true before loadCanvas(). Each view copies the values of SPLINE when it is opened.
The buttons are ordered in two zones: tools on the left (MEASURE), and the rest on the right with the configuration at the end.
The signal starts after the calibration pulse, and 0 mV of each lead is on a line of the grid.

Fixes:
Recordings of several minutes could not be read (Maximum call stack size exceeded).
The information of the patient made the page wider than the window.
With a class that is not compatible, pressing any button removed the message ECG NO COMPATIBLE and drew the ECG.
Add tests of all the new functions.

## [2.1.6](https://github.com/ArturRod/ecg-dicom-web-viewer) (2026-12-28)

**Note:** Version 2.1.5 was published to NPM without the dist folder, so it cannot be imported. This version contains the same code as 2.1.5, with the library included. Use 2.1.6 instead of 2.1.5.
npm publish now runs the tests and builds the library before publishing (prepublishOnly).

## [2.1.5](https://github.com/ArturRod/ecg-dicom-web-viewer) (2026-12-28)

**Note:** IMPORTANT - Fix the drawing scale. All previous versions drew the amplitude and the time with a wrong scale. Do not take measurements on ECGs drawn with versions earlier than 2.1.5.
Amplitude: the signal was multiplied by the vertical position of its row, so each lead had a different scale (from 5 px to 58 px per mV in the same view). Now 1 mV measures the same in all leads: 10 squares (60 px) at 10mm/mV.
Time: the horizontal advance depended on the number of samples of the file (1 second measured 96 px at 240 Hz and 200 px at 500 Hz). Now 1 second always measures 25 squares (150 px) at 25mm/s, for any sampling frequency and duration.
With the correct scale fewer seconds may fit in each column. The trace is not shrunk to fit.
Each row is now at least 190 px high (MIN_ROW_HEIGHT), so that high voltage leads are not cut or overlapped on low height screens. If the rows do not fit, the canvas has vertical scroll.

Signal reading (ReadECG):
Channel Baseline (003A,0213) is now added after applying the sensitivity, since the DICOM standard defines it in Channel Sensitivity Units.
Channel Sensitivity is applied even if the correction factor is missing.
Units are converted to mV channel by channel, accepting both micro signs (U+00B5 and U+03BC) and padded values.
Microvolts labelled as mV are detected from a calibrated sensitivity of 1 or more, before 1 and 10 were read 1000 times higher.

Leads:
Each signal is now drawn with its own name. If the channels of the file were not in the usual order (I, II, III, aVR, aVL, aVF, V1-V6), or their names were in capital letters (AVR, AVL, AVF), previous versions could draw a lead with the name of another one.
An unknown lead no longer stops the drawing of the others, the view shows LEADS NOT DRAWN.

Filter:
The view no longer applies the 40Hz low pass filter, it lowered the QRS peaks between 9% and 14% in the example file. It is still available in ReadECG with applyLowPassFilter.

Other improvements:
The SEX field of the header was always empty, it now reads PatientSex (0010,0040).
SPEED and AMPLITUDE of the header now follow the TIME, AMPLITUDE and RESET buttons.
VRATE calculated from the RR interval was wrong, RR is in ms and not in samples.
Values equal to 0 (for example an axis of 0 degrees) are now shown in the header. Values without measurement (0 ms or an axis of 999 degrees) are hidden.
If the ECG cannot be read the view shows the reason, before it was empty or kept the previous ECG. loadCanvas() still throws the error.
Zoom out to 100% now redraws the view.
Dragging no longer accumulates mouse listeners, which made the view slower after each drag.
Several views in the same page are now independent (buttons, texts and pan).
With SPLINE.enable = false the samples are joined with a continuous line.
Faster drawing: the spline only calculates the points that can be seen, SPLINE.numOfSegments is now the maximum, and each lead is a single line.
Update packages. dcmjs from ^0.37.0 to ^1.1.1, the errors with the new versions are fixed (sequences with one item are no longer arrays). In ReadECG.elements some values keep the new dcmjs format, for example PatientName is an object. TypeScript 7, ts-loader 10 and webpack-cli 8 require Node 22.18 or higher to build.
The code is compiled to ES2020 instead of ES5 and dcmjs 1 uses ES2021, so a browser from 2021 or later is needed.
Update the GitHub actions of the CodeQL analysis (checkout v7, codeql-action v4).
Add automatic scale tests (npm test, no new dependencies).
Rewrite the README with the scale, the options, the requirements and the known messages.

## [2.1.4](https://github.com/ArturRod/ecg-dicom-web-viewer) (2025-11-06)

**Note:** Issues identified:
The lines were not visible at startup because the thicknesses (0.1, 0.2) were less than 1 physical pixel → they were either anti-aliased or disappeared.
When zooming, the browser increased the device Pixel Ratio (DPR) → the subpixel lines then occupied actual pixels and became visible.
The line thicknesses (CELL_WIDTH, BLOCK_WIDTH) were defined in canvas pixels, not in actual millimeters, so there was no consistency across screens.

Solution: The ECG grid appears complete from the first render, without waiting for zooming.
The actual 1 mm / 5 mm cell/block ratio is maintained.
The thin/thick thicknesses are visibly distinct and consistent.
The grid looks the same on standard displays, Retina displays, and at different zoom levels.

Other improvements:
Commit 740a9ff (https://github.com/ArturRod/ecg-dicom-web-viewer/commit/740a9ff7aff77589bd6a605aba9260a4f72ed8b0)
Add .prettierrc for consistent formatting
Add reset and center buttons
Add context menu for canvas
Package update
Dcmjs needs updating from ^0.37.0 to ^0.45.0, as it's causing errors with the new version and needs fixing. (Future update)

## [2.1.3](https://github.com/ArturRod/ecg-dicom-web-viewer) (2025-10-04)

**Note:** Improve waveform parsing and silent failures (#19) (https://github.com/ArturRod/ecg-dicom-web-viewer/pull/19 by @MomenAbdelwadoud)
Improve part 10 parsing and waveform sequence handling
Fix overlapping for zoom controls for big headers
Fix unit detection for ECG signal conversion
Updated the handling of units to correctly interpret "mv" as microvolt based on sensitivity values.
Added checks for channel sensitivity to determine if "mv" should be treated as microvolt or millivolt.
Ensured proper conversion from microvolt to millivolt when necessary.

## [2.1.2](https://github.com/ArturRod/ecg-dicom-web-viewer) (2025-01-08)

**Note:** Added in constants SPLINE - Generates interpolation in the ECG view with a spline, enabled by default, may affect performance.
Advantages of Using Splines in an ECG:
Smoothness: Splines can make ECG lines look smoother and more continuous, which can be more pleasing to the eye and easier to interpret.
Interpolation: If the sample data has large intervals, splines can interpolate the points in between, providing a more continuous representation of the signal.
Zoom: When zooming, splines can help maintain the continuity of the lines, preventing individual points from being seen.
Disadvantages of Using Splines in an ECG
Accuracy: In some cases, splines can over-smooth the signal, obscuring important details that could be clinically relevant.
Complexity: Implementing splines adds complexity to the code and can require more computational resources.

Tension (tension = 0.5)
The tension in a cardinal spline controls the stiffness of the curve. A tension value of 0.5 is a good middle ground that provides a smooth curve without being too stiff or too loose.
Low Tension (close to 0): The curve will be looser and smoother, but may deviate more from the control points.
High Tension (close to 1): The curve will be stiffer and will fit closer to the control points, but may appear more angular.
A value of 0.5 is chosen as a compromise between smoothness and accuracy, providing a curve that is visually pleasing and follows the control points reasonably well.
Number of Segments (numOfSegments = 16)
The number of segments determines how many intermediate points are calculated between each pair of control points. A value of 16 is a good balance between curve accuracy and performance.
Fewer Segments (low value): The curve will be less accurate and more angular, but the calculation will be faster.
More Segments (high value): The curve will be more accurate and smoother, but the calculation will be slower.
A value of 16 provides a smooth and accurate curve without requiring too many computational resources, which is important to maintain good performance, especially in real-time applications such as ECG visualization.

## [2.1.1](https://github.com/ArturRod/ecg-dicom-web-viewer) (2025-01-02)

**Note:** Added in constants KEY_UNIT_INFO - These are the data to be displayed/read from the ECG. Only the data that has values ​​will be shown, otherwise nothing will appear. They must always be in capital letters so that they are detected well. It can be customized according to the needs to be displayed in the ECG view. 

## [2.1.0](https://github.com/ArturRod/ecg-dicom-web-viewer) (2025-01-02)

**Note:** Added in constants WAVE_FORM_BITS_STORED - ECG bits (Accuracy and quality of the recorded signal), can be 8 (missing test), 12 (missing test), 16 (OK) and 24 (missing test). This is done to support different ECG qualities. Update packages.

## [2.0.9](https://github.com/ArturRod/ecg-dicom-web-viewer) (2024-11-19)

**Note:** Update packages and correct small error when analyzing millivolts.

## [2.0.8](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-06-30)

**Note:** Resolve fix: https://github.com/ArturRod/ecg-dicom-web-viewer/issues/9, If the data information arrives in the appropriate format, it is controlled, that is: I, II... without spaces without text Lead... If the dicom format does not arrive correctly for any reason, an alert will appear indicating this. This for the data format I, II, aVR...

## [2.0.7](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-06-21)

**Note:** New information is displayed, PR Interval, QRS Duration, QT/QTC...

## [2.0.6](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-06-21)

**Note:** Resolve fix: https://github.com/ArturRod/ecg-dicom-web-viewer/issues/8#issue-1765695154, remove white spaces and special characters: u\0000, \x00..., and update packages.

## [2.0.5](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-06-20)

**Note:** The DOMPurify library is implemented to prevent XSS attacks on information div.

## [2.0.4](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-06-19)

**Note:** It corrects errors, a new way of displaying the data is generated based on dcmjs instead of dicom-parse. More data is shown and legibility is more complete.
Part of the project code is implemented: (https://github.com/PantelisGeorgiadis/dcmjs-ecg) whose author is: (PantelisGeorgiadis)

## [2.0.3](https://github.com/ArturRod/ecg-dicom-web-viewer) (2023-05-29)

**Note:** Update packages.

## [2.0.2](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-10-06)

**Note:** The DOMPurify library is implemented to prevent XSS attacks on data entry idView and nameView.

## [2.0.1](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-24)

**Note:** Repair bug -> https://github.com/ArturRod/ecg-dicom-web-viewer/issues/2

## [2.0.0](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-24)

**Note:** The view and rendering with canvas is implemented. This allows to change the amplitude and the time (mm/mV, mm/s) It is also allowed to pan, and zoom.
Rendering is faster and allows more options for the future. The project is passed to Typescript.

## [1.0.6](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-09)

**Note:** It is no longer necessary to pass the user data, these will be read from the arraybyte file itself.

## [1.0.5](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-04)

**Note:** Add Documentation.

## [1.0.4](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-04)

**Note:** Bug Fix Render View.

## [1.0.3](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-03)

**Note:** Bug Fix Render View.

## [1.0.2](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-03)

**Note:** Bug Fix Render View.

## [1.0.1](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-03)

**Note:** Bug Fix.

## [1.0.0](https://github.com/ArturRod/ecg-dicom-web-viewer) (2022-08-03)

**Note:** Create proyect.
