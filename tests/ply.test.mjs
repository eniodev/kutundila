/**
 * PLY Twin Viewer: Dispositivos Móveis 2026/2027, Universidade Lusófona do Porto
 * Author: Énio Carlos Paulo, student no. a22601037
 *
 * Unit tests for the PLY header parser and geometry builder (src/utils/ply.ts).
 * Run with `npm test` (Node's built-in test runner, TypeScript type stripping).
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { buildPlyGeometry, parsePlyHeader } from '../src/utils/ply.ts';
import { asciiPly, binaryPly } from './helpers.mjs';

const CUBE = [
  [0, 0, 0],
  [2, 0, 0],
  [0, 4, 0],
  [0, 0, 6],
];

describe('parsePlyHeader', () => {
  test('reads an ASCII point cloud with colour', () => {
    const h = parsePlyHeader(asciiPly(CUBE, { color: true }));
    assert.equal(h.format, 'ascii');
    assert.equal(h.vertexCount, 4);
    assert.equal(h.faceCount, 0);
    assert.equal(h.hasColor, true);
    assert.equal(h.hasErrorClass, false);
  });

  test('reads a binary little-endian file and its header length', () => {
    const bytes = binaryPly(CUBE);
    const h = parsePlyHeader(bytes);
    assert.equal(h.format, 'binary');
    assert.equal(h.vertexCount, 4);
    assert.equal(h.hasColor, false);
    // The header ends right after the newline of "end_header".
    const text = new TextDecoder().decode(bytes.subarray(0, h.headerLength));
    assert.ok(text.endsWith('end_header\n'));
    assert.equal(bytes.length - h.headerLength, 4 * 3 * 4);
  });

  test('detects faces and the evaluation class property', () => {
    const h = parsePlyHeader(asciiPly(CUBE, { faces: [[0, 1, 2]], errorClass: [0, 1, 2, 3] }));
    assert.equal(h.faceCount, 1);
    assert.equal(h.hasErrorClass, true);
  });

  test('rejects files that are not PLY', () => {
    assert.throws(() => parsePlyHeader(new TextEncoder().encode('OFF\n3 1 0\n')), /not a valid PLY/);
  });

  test('rejects a header without end_header', () => {
    const bytes = new TextEncoder().encode('ply\nformat ascii 1.0\nelement vertex 1\n');
    assert.throws(() => parsePlyHeader(bytes), /Incomplete PLY header/);
  });

  test('rejects a header without format', () => {
    const bytes = new TextEncoder().encode('ply\nelement vertex 0\nend_header\n');
    assert.throws(() => parsePlyHeader(bytes), /format not specified/);
  });
});

describe('buildPlyGeometry', () => {
  test('Z-up maps are rotated to Y-up before measuring', () => {
    // Extents in the file: x 2 m, y 4 m, z 6 m (z is up).
    const { dimensions, geometry } = buildPlyGeometry(asciiPly(CUBE), 'z');
    assert.equal(geometry.getAttribute('position').count, 4);
    assert.ok(Math.abs(dimensions.x - 2) < 1e-6);
    assert.ok(Math.abs(dimensions.y - 6) < 1e-6, 'file Z becomes three.js Y');
    assert.ok(Math.abs(dimensions.z - 4) < 1e-6);
  });

  test('Y-up maps are left as they are', () => {
    const { dimensions } = buildPlyGeometry(asciiPly(CUBE), 'y');
    assert.ok(Math.abs(dimensions.y - 4) < 1e-6);
    assert.ok(Math.abs(dimensions.z - 6) < 1e-6);
  });

  test('the model is centred on the origin', () => {
    const { geometry, center } = buildPlyGeometry(asciiPly(CUBE), 'y');
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    for (const axis of ['x', 'y', 'z']) assert.ok(Math.abs(min[axis] + max[axis]) < 1e-6);
    assert.deepEqual(center, { x: 1, y: 2, z: 3 });
  });

  test('a given centre overrides the bounding-box centre (aligned layers)', () => {
    const { geometry, center } = buildPlyGeometry(asciiPly(CUBE), 'y', { x: 0, y: 0, z: 0 });
    assert.deepEqual(center, { x: 0, y: 0, z: 0 });
    geometry.computeBoundingBox();
    assert.equal(geometry.boundingBox.min.x, 0);
  });

  test('ASCII and binary files give the same geometry', () => {
    const a = buildPlyGeometry(asciiPly(CUBE, { color: true }), 'z');
    const b = buildPlyGeometry(binaryPly(CUBE, { color: true }), 'z');
    assert.deepEqual(Array.from(b.geometry.getAttribute('position').array), Array.from(a.geometry.getAttribute('position').array));
    assert.deepEqual(Array.from(b.geometry.getAttribute('color').array), Array.from(a.geometry.getAttribute('color').array));
  });

  test('meshes get vertex normals and an index', () => {
    const { geometry, header } = buildPlyGeometry(asciiPly(CUBE, { faces: [[0, 1, 2], [0, 2, 3]] }), 'y');
    assert.equal(header.faceCount, 2);
    assert.ok(geometry.getAttribute('normal'));
    assert.equal(geometry.getIndex().count, 6);
  });

  test('point clouds drop normals they do not need', () => {
    const { geometry } = buildPlyGeometry(asciiPly(CUBE, { normals: true }), 'y');
    assert.equal(geometry.getAttribute('normal'), undefined);
  });

  test('the evaluation class attribute only exists when the file has it', () => {
    const without = buildPlyGeometry(asciiPly(CUBE), 'y');
    assert.equal(without.geometry.getAttribute('errorClass'), undefined);
    const withClass = buildPlyGeometry(asciiPly(CUBE, { errorClass: [0, 1, 2, 3] }), 'y');
    assert.deepEqual(Array.from(withClass.geometry.getAttribute('errorClass').array), [0, 1, 2, 3]);
  });

  test('accepts a Uint8Array that is a view into a larger buffer', () => {
    const file = binaryPly(CUBE);
    const big = new Uint8Array(file.length + 16);
    big.set(file, 8);
    const view = big.subarray(8, 8 + file.length);
    const { geometry } = buildPlyGeometry(view, 'y');
    assert.equal(geometry.getAttribute('position').count, 4);
  });
});
