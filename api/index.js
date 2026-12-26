'use strict';

// Vercel Serverless Function entrypoint for Express API routes.
let app;
let bootError = null;

try {
  app = require('../server');
} catch (err) {
  bootError = err;
  console.error('Fatal server initialization error:', err);
}

if (bootError) {
  module.exports = (req, res) => {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({
      error: bootError.message || 'Server initialization failed',
      code: bootError.code || 'SERVER_BOOT_FAILED',
      name: bootError.name || 'Error'
    }));
  };
} else {
  module.exports = app;
}
