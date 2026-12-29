# EditForge AI

**[Open the live editing studio](https://harireddyyella.github.io/editforge-ai/)**

A free, browser-based file editing suite. Uploaded content is processed locally rather than sent to an editing API. No subscription or API key is required. The built app serves its OCR model, worker and PDF libraries from the same origin.

## Studios

- **Image:** Open PNG/JPEG/WebP, run English OCR or drag a custom rectangle, select existing text, replace or erase it, choose font/color/background treatment, undo/redo edits, export PNG or JPG. Use the fictional workshop demo.
- **PDF:** Open one or multiple PDFs, detect selectable text through PDF.js, use OCR on scans, replace visual text, navigate or remove pages, export the whole combined document or current page as a flattened PDF. Use the fictional sample.
- **Audio:** Decode supported audio formats locally, select a time range through waveform or input fields, reduce steady noise using spectral subtraction in a Web Worker, adjust gain, fade and normalize, preview original or processed clips and export 16-bit PCM WAV.
- **Video:** Play a supported video, preview and export a trimmed segment using MediaRecorder where supported, or save a frame as PNG.

## Setup

Node.js 22+:

```sh
npm install
npm run build
npm start
```

Open http://localhost:3000. Or run `docker compose up --build`.

## DevOps

```sh
npm run check
npm test
```

GitHub Actions performs syntax checks and unit tests, installs the pinned libraries, builds assets, builds and health-checks the Docker image, then publishes the static site to GitHub Pages. The site has no editing backend.

## Limitations and responsible use

- Only edit content you own or have permission to modify. Do not use edited documents to misrepresent identities, records, qualifications, signatures or authorizations.
- **PDF text edits are visual replacements, not a rewrite of PDF content streams.** Edited PDFs are reconstructed as flattened image-based pages. Searchability, hyperlinks, forms, annotations, accessibility tags and vector fidelity are not preserved. PDF inputs are limited to 15 combined pages and 35 MB each.
- OCR is English-only in this release; OCR accuracy and font/color estimates vary. PDF font metadata and image pixel matching preselect approximate family, weight, italic style, font size and baseline; heavy text is supported. Embedded/subset or unavailable fonts may require manual adjustment. Background filling uses sampled colors or simple interpolation rather than generative inpainting. Complex backgrounds cannot be perfectly restored. Images larger than 2600 px on the long edge are scaled down.
- Audio noise reduction uses signal processing, not a neural voice-isolation model. It is most useful for relatively steady noise, and may introduce artifacts. Inputs are limited to 5 minutes; processing is limited to a 3-minute selection. Export is WAV.
- Video export is real-time, browser-dependent, capped at two minutes and scaled to 1280 px width when needed. Keep the browser tab visible. No video compression-quality selector or audio extraction in this release.
- The app does not preserve uploaded files after reload. Undo and redo apply to text replacements, not removed PDF pages. Export original files separately.
- Image OCR uses a locally served Tesseract recognition model, PDF rendering uses PDF.js, and PDF export uses pdf-lib. No cloud generative AI is required.

## Architecture

HTML/CSS/ES modules, Canvas API, PDF.js, pdf-lib, Tesseract.js WebAssembly, Web Audio API, custom FFT-based noise attenuation, Web Workers, MediaRecorder and GitHub Pages. The npm build copies browser assets to `dist/`; Docker serves the same files. Dependencies are version-pinned in package.json.
