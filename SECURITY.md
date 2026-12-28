# Security policy

## Supported versions

Only the last version published on NPM receives fixes. Do not use versions earlier than 2.1.5, they drew the ECG with a wrong scale.

## Report a vulnerability

Do not open a public issue. Use [Report a vulnerability](https://github.com/ArturRod/ecg-dicom-web-viewer/security/advisories/new), only the maintainers can see it. Include:

- The version of the library and the browser.
- The steps to reproduce it.
- What could happen.

An error in the measurements (scale, seconds, mV or names of the leads) is also important: open an issue and explain the expected value.

## Patient data

Never attach DICOM files or screenshots with data of real patients, neither in an issue nor in a private report. Anonymize them first.
