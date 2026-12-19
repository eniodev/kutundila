/**
 * PLY Twin Viewer: Dispositivos Móveis 2026/2027, Universidade Lusófona do Porto
 * Author: Énio Carlos Paulo, student no. a22601037
 *
 * Times the app's own PLY parser (src/utils/ply.ts) on real files, in Node on the computer.
 * The numbers are a relative guide: Hermes on a phone is slower than V8 on a desktop.
 *
 *   node scripts/benchmark-parse.mjs [file.ply ...]   (default: bundled models + test-maps/)
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join } from 'node:path';

import { buildPlyGeometry } from '../src/utils/ply.ts';

const RUNS = 3;
// Up axis per bundled model (see src/utils/samples.ts); everything else is a Z-up SLAM export.
const Y_UP = new Set(['icl_livingroom.ply', 'icl_office.ply', 'stanford_bunny.ply']);

let files = process.argv.slice(2);
if (files.length === 0) {
  for (const dir of ['assets/models', 'test-maps']) {
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).sort()) if (f.endsWith('.ply')) files.push(join(dir, f));
  }
}

const rows = [];
for (const file of files) {
  const bytes = new Uint8Array(readFileSync(file));
  const upAxis = Y_UP.has(basename(file)) ? 'y' : 'z';
  const times = [];
  let result;
  for (let i = 0; i < RUNS; i++) {
    const t0 = performance.now();
    result = buildPlyGeometry(bytes, upAxis);
    times.push(performance.now() - t0);
  }
  times.sort((a, b) => a - b);
  const { header, dimensions: d } = result;
  rows.push({
    file,
    format: header.format,
    points: header.vertexCount,
    faces: header.faceCount,
    mb: (statSync(file).size / 1048576).toFixed(1),
    ms: Math.round(times[Math.floor(RUNS / 2)]),
    dims: `${d.x.toFixed(1)} × ${d.z.toFixed(1)} × ${d.y.toFixed(1)}`,
  });
}

console.log(`Node ${process.version}, median of ${RUNS} runs\n`);
console.log(['file', 'format', 'points', 'faces', 'MB', 'parse ms', 'size W×D×H m'].join('\t'));
for (const r of rows) console.log([r.file, r.format, r.points, r.faces, r.mb, r.ms, r.dims].join('\t'));
