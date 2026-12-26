'use strict';

/**
 * src/resumeParser.js
 * Extracts raw textual content from uploaded PDF buffers or plain text resumes.
 * Lazily loads pdf-parse at call time so serverless cold starts on Linux
 * do not fail initializing PDF.js / canvas globals on unrelated API routes.
 */

let _cachedPdfModule = null;

function loadPdfModule() {
  if (!_cachedPdfModule) {
    _cachedPdfModule = require('pdf-parse');
  }
  return _cachedPdfModule;
}

function loadCanvasFactory() {
  try {
    const workerModule = require('pdf-parse/worker');
    return workerModule?.CanvasFactory || null;
  } catch {
    return null;
  }
}

/**
 * Parse an uploaded PDF buffer into plain text.
 * Compatible with both pdf-parse v2 (PDFParse class) and v1 (function).
 * @param {Buffer} buffer
 * @returns {Promise<string>}
 */
async function extractTextFromPDF(buffer) {
  try {
    const pdfModule = loadPdfModule();
    let rawText = '';

    if (typeof pdfModule === 'function') {
      // pdf-parse v1 compatibility
      const data = await pdfModule(buffer);
      rawText = data?.text || '';
    } else if (pdfModule && typeof pdfModule.PDFParse === 'function') {
      // pdf-parse v2 compatibility (with optional CanvasFactory for Vercel Linux)
      const options = { data: new Uint8Array(buffer) };
      const CanvasFactory = loadCanvasFactory();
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
      throw new Error('Unsupported pdf-parse module format');
    }

    const cleanText = (rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/[ \t]+/g, ' ')
      .trim();

    if (!cleanText || cleanText.length < 20) {
      throw new Error('The uploaded PDF does not contain sufficient extractable text.');
    }

    return cleanText;
  } catch (error) {
    console.error('PDF parsing error:', error);
    throw new Error('Failed to parse PDF document: ' + error.message);
  }
}

module.exports = { extractTextFromPDF };
