'use strict';

/**
 * src/resumeParser.js
 * Serverless-safe PDF text extraction using pdf-parse v2 (in-memory buffers only).
 * Configures the embedded pdf.js worker data URI so serverless runtimes do not
 * need to resolve pdf.worker.mjs from disk.
 */

const MAX_PDF_BYTES = 10 * 1024 * 1024; // 10MB
const MIN_TEXT_CHARS = 30;

class PdfParseError extends Error {
  constructor(message, { statusCode = 422, code = 'PDF_PARSE_FAILED', cause = null } = {}) {
    super(message);
    this.name = 'PdfParseError';
    this.statusCode = statusCode;
    this.code = code;
    if (cause) this.cause = cause;
  }
}

let _cachedPdfModule = null;
let _cachedCanvasFactory = null;
let _workerInitialized = false;

function initPdfRuntime() {
  if (!_cachedPdfModule) {
    // Load worker helper first so CanvasFactory polyfills (DOMMatrix/Path2D/ImageData)
    // and embedded worker data URI are available before instantiating PDFParse.
    let workerModule = null;
    try {
      workerModule = require('pdf-parse/worker');
      _cachedCanvasFactory = workerModule?.CanvasFactory || null;
    } catch (err) {
      console.warn('pdf-parse/worker failed to load:', err?.name || 'Error');
    }

    _cachedPdfModule = require('pdf-parse');

    if (!_workerInitialized && _cachedPdfModule?.PDFParse?.setWorker && workerModule?.getData) {
      try {
        _cachedPdfModule.PDFParse.setWorker(workerModule.getData());
        _workerInitialized = true;
      } catch (err) {
        console.warn('Failed to register embedded pdf-parse worker:', err?.name || 'Error');
      }
    }
  }

  return {
    pdfModule: _cachedPdfModule,
    CanvasFactory: _cachedCanvasFactory
  };
}

function hasPdfSignature(buffer) {
  // PDF spec allows the %PDF- header anywhere within the first 1024 bytes.
  const head = buffer.subarray(0, Math.min(buffer.length, 1024)).toString('latin1');
  return head.includes('%PDF-');
}

function stripPageMarkers(text) {
  return String(text || '')
    .replace(/^\s*--\s*\d+\s+of\s+\d+\s*--\s*$/gm, '')
    .replace(/\r\n/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function classifyPdfError(error) {
  if (error instanceof PdfParseError) return error;

  const name = String(error?.name || '');
  const message = String(error?.message || '').toLowerCase();

  if (name === 'PasswordException' || message.includes('password') || message.includes('encrypted')) {
    return new PdfParseError(
      'This PDF is password-protected or encrypted. Please upload an unlocked PDF or paste your resume text.',
      { statusCode: 422, code: 'PDF_ENCRYPTED', cause: error }
    );
  }

  if (
    name === 'InvalidPDFException' ||
    name === 'FormatError' ||
    message.includes('invalid pdf') ||
    message.includes('corrupt')
  ) {
    return new PdfParseError(
      'The uploaded PDF appears to be invalid or corrupted. Please re-export it as a standard PDF or paste your resume text.',
      { statusCode: 422, code: 'PDF_INVALID', cause: error }
    );
  }

  return new PdfParseError(
    `Could not extract text from the uploaded PDF (${name || 'ParseError'}). Please try re-exporting it or paste your resume text instead.`,
    { statusCode: 500, code: 'PDF_PARSE_FAILED', cause: error }
  );
}

/**
 * Parse an uploaded PDF buffer into plain text.
 * Never logs or persists uploaded resume contents.
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function extractTextFromPDF(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new PdfParseError(
      'The uploaded PDF file is empty. Please select a valid PDF resume or paste your resume text.',
      { statusCode: 400, code: 'PDF_EMPTY' }
    );
  }

  if (buffer.length > MAX_PDF_BYTES) {
    throw new PdfParseError(
      'The uploaded PDF exceeds the 10MB file size limit.',
      { statusCode: 413, code: 'FILE_TOO_LARGE' }
    );
  }

  if (!hasPdfSignature(buffer)) {
    throw new PdfParseError(
      'The uploaded file is not a valid PDF document. Please upload a real .pdf file or paste your resume text.',
      { statusCode: 415, code: 'INVALID_PDF_TYPE' }
    );
  }

  try {
    const { pdfModule, CanvasFactory } = initPdfRuntime();
    let rawText = '';

    if (typeof pdfModule === 'function') {
      // pdf-parse v1 compatibility
      const data = await pdfModule(buffer);
      rawText = data?.text || '';
    } else if (pdfModule && typeof pdfModule.PDFParse === 'function') {
      // pdf-parse v2 compatibility (in-memory Uint8Array + embedded worker)
      const options = { data: new Uint8Array(buffer) };
      if (CanvasFactory) {
        options.CanvasFactory = CanvasFactory;
      }
      const parser = new pdfModule.PDFParse(options);
      try {
        const result = await parser.getText();
        rawText = result?.text || '';
      } finally {
        if (typeof parser.destroy === 'function') {
          await parser.destroy().catch(() => {});
        }
      }
    } else if (pdfModule && typeof pdfModule.default === 'function') {
      // ESM default export fallback
      const data = await pdfModule.default(buffer);
      rawText = data?.text || '';
    } else {
      throw new PdfParseError(
        'PDF parsing service is misconfigured on the server.',
        { statusCode: 500, code: 'PDF_ENGINE_ERROR' }
      );
    }

    const cleanText = stripPageMarkers(rawText);

    if (!cleanText || cleanText.length < MIN_TEXT_CHARS) {
      throw new PdfParseError(
        'No readable text was found in this PDF (it may be blank, scanned, or image-only). Please upload a text-based PDF or paste your resume text.',
        { statusCode: 422, code: 'PDF_NO_TEXT' }
      );
    }

    return cleanText;
  } catch (error) {
    const classified = classifyPdfError(error);
    // Log only metadata (never private resume contents).
    console.error(`PDF parsing error [${classified.code}]:`, error?.name || 'Error');
    throw classified;
  }
}

module.exports = {
  extractTextFromPDF,
  PdfParseError
};
