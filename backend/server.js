// Vercel serverless entrypoint for the compiled Express app (backend/dist/app.js).
//
// Vercel places this entry at the function root but keeps traced dependencies
// under `<function>/backend/node_modules`. With a subdirectory service root the
// default Node resolution can't find those — so we register that path in
// Module.globalPaths before loading the app. The wrapper (non-trivial handler)
// also keeps the bundler from inlining this file away.
const Module = require('module');
const path = require('path');

Module.globalPaths.push(path.join(__dirname, 'backend', 'node_modules'));
Module.globalPaths.push(path.join(__dirname, 'node_modules'));

const appModule = require('./dist/app');
const app = appModule.default || appModule;

module.exports = function handler(req, res, next) {
  return app(req, res, next);
};