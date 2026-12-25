tesseract.js 5.1.1 (Apache-2.0, see LICENSE) — OCR for reading drawing numbers from title blocks when a PDF page has
no text layer (pwa-drawset.js). Loaded only on first use, then kept by the service worker's runtime cache.
- tesseract.min.js, worker.min.js — tesseract.js 5.1.1 dist
- tesseract-core-lstm.wasm.js — tesseract.js-core 5.1.1 (LSTM, no-SIMD build: works on every device)
- lang/eng.traineddata.gz, lang/tha.traineddata.gz — tessdata 4.0.0_best_int (npm @tesseract.js-data/eng, /tha 1.0.0);
  Thai is used for the sheet name only
