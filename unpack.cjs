// Run with Node.js from any directory. Files in an existing folder are never overwritten.
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, 'model.js'), 'utf8').replaceAll('\r\n', '\n');

function readData(name) {
  const prefix = 'window.' + name + ' = ';
  const start = source.indexOf(prefix);
  if (start < 0) throw new Error('Missing data for ' + name);
  return JSON.parse(source.slice(start + prefix.length, source.indexOf(';\n', start)));
}

const model = readData('MORGAN_MODEL');
const layers = readData('MORGAN_ASSETS');
const out = process.argv[2] ? path.resolve(process.argv[2]) : path.join(__dirname, 'layers');
fs.mkdirSync(out);
model.layers = {};
for (const [key, layer] of Object.entries(layers)) {
  const { x, y, w, h, dataUrl } = layer;
  if (!/^[A-Za-z0-9_]+$/.test(key) || !dataUrl.startsWith('data:image/png;base64,')) {
    throw new Error('Invalid image entry');
  }
  const file = key + '.png';
  fs.writeFileSync(path.join(out, file), Buffer.from(dataUrl.split(',')[1], 'base64'), { flag: 'wx' });
  model.layers[key] = { file, x, y, w, h };
}
fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(model, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
console.log(Object.keys(layers).length + ' PNG layers and manifest.json saved in ' + out);

