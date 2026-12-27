// Post-build fix for the compiled backend. Injects a Node module-resolution
// patch at the top of dist/app.js so that on Vercel the single-file function
// layout (handler at /var/task/app.js, deps at /var/task/backend/node_modules)
// can still resolve npm packages like 'express'.
//
// IMPORTANT: Vercel's Express framework preset replaces the app.js content at
// runtime — so this patch must ALSO be applied to dist/index.js (which serves
// as the Lambda entrypoint when entrypoint=server.js). We patch both files so
// the Module._nodeModulePaths override runs before ANY require('express').
//
// Runs ONLY from the backend service buildCommand on Vercel.
const fs = require('fs');
const path = require('path');

const patch = [
  '/* vercel-node-paths */',
  'const Module = require("module");',
  'const __path = require("path");',
  'Module._nodeModulePaths = function(from) {',
  '  const base = __path.dirname(from);',
  '  return [',
  '    __path.join(base, "backend", "node_modules"),',
  '    __path.join(base, "node_modules"),',
  '    __path.join(base, "backend"),',
  '    base,',
  '  ];',
  '};',
  '/* vercel-node-paths-end */',
  '',
].join('\n');

const targets = [
  path.join(__dirname, 'dist', 'app.js'),
  path.join(__dirname, 'dist', 'index.js'),
];

const MARKER = '/* vercel-node-paths */';

for (const target of targets) {
  if (!fs.existsSync(target)) {
    console.log(`[fix-dist] ${path.basename(target)} not found — skipping.`);
    continue;
  }
  let src = fs.readFileSync(target, 'utf8');
  if (src.includes(MARKER)) {
    console.log(`[fix-dist] ${path.basename(target)} already patched, skipping.`);
    continue;
  }
  fs.writeFileSync(target, patch + src);
  console.log(`[fix-dist] patched ${path.basename(target)} for Vercel node resolution.`);
}