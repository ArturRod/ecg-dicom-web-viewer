# Contributing

Thanks for being willing to contribute!

**Working on your first Pull Request?** See the [GitHub guide](https://docs.github.com/en/get-started/exploring-projects-on-github/contributing-to-a-project).

## Project setup

Node 22.18 or later is needed.

1. Fork and clone the repo.
2. Install the packages with `npm ci`.
3. Create a new branch and make the changes.
4. Run `npm test`, all the tests have to pass.
5. Run `npm run build` and try the changes in `example/index.html` with `example/test_ecg.dcm`.
6. Push the branch and open a pull request. The tests run again on GitHub.

## Rules of the project

- It is a medical viewer, the measurements have to be exact. The scale is the same for all the leads and the trace is never shrunk to fit.
- If the change affects the drawing, the reading or the measurements, add a test.
- Do not change `DicomECGViewer(byteArray, idView, nameView)` and `loadCanvas()`, other projects use them.
- Never add files or screenshots with data of real patients, anonymize them first.

To report a vulnerability see [SECURITY.md](SECURITY.md).
