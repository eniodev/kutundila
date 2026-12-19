/**
 * PLY Twin Viewer: Dispositivos Móveis 2026/2027, Universidade Lusófona do Porto
 * Author: Énio Carlos Paulo, student no. a22601037
 *
 * Unit tests for the orbit camera maths, colour modes and formatting helpers.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'node:test';

import { ELEVATION_MAX, ELEVATION_MIN, clamp, createOrbitState, orbitToPosition, presetAngles } from '../src/three/orbit.ts';
import { applyColorMode, heightColorAttribute } from '../src/utils/colors.ts';
import { fmtBytes, fmtInt } from '../src/utils/format.ts';
import { buildPlyGeometry } from '../src/utils/ply.ts';
import { asciiPly } from './helpers.mjs';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

describe('orbit camera', () => {
  test('spherical to Cartesian follows x = r·cos(e)·sin(a), y = r·sin(e), z = r·cos(e)·cos(a)', () => {
    const p = orbitToPosition({ azimuth: 0, elevation: 0, distance: 5 });
    near(p.x, 0), near(p.y, 0), near(p.z, 5);
    const side = orbitToPosition({ azimuth: Math.PI / 2, elevation: 0, distance: 5 });
    near(side.x, 5), near(side.z, 0);
    const up = orbitToPosition({ azimuth: 0, elevation: Math.PI / 2, distance: 5 });
    near(up.y, 5), near(up.z, 0);
  });

  test('the camera distance is preserved for any angle', () => {
    for (const [a, e] of [[0.3, 0.2], [2, 1.2], [-1, 0.5]]) near(orbitToPosition({ azimuth: a, elevation: e, distance: 7 }).length(), 7);
  });

  test('the initial orbit frames the model from its bounding radius', () => {
    const s = createOrbitState(10);
    assert.equal(s.distance, 22);
    assert.ok(s.minDistance < s.distance && s.distance < s.maxDistance);
    assert.ok(s.elevation >= ELEVATION_MIN && s.elevation <= ELEVATION_MAX);
  });

  test('view presets stay inside the allowed elevation range except the top view', () => {
    for (const p of ['front', 'side', 'iso']) {
      const { elevation } = presetAngles(p);
      assert.ok(elevation >= 0 && elevation <= ELEVATION_MAX);
    }
    assert.ok(presetAngles('top').elevation < Math.PI / 2, 'top view stays short of 90°');
  });

  test('clamp', () => {
    assert.equal(clamp(5, 0, 1), 1);
    assert.equal(clamp(-5, 0, 1), 0);
    assert.equal(clamp(0.5, 0, 1), 0.5);
  });
});

describe('colour modes', () => {
  const POINTS = [[0, 0, 0], [1, 0, 1], [0, 0, 2]];

  test('height colours go from blue at the floor to red at the top', () => {
    const { geometry } = buildPlyGeometry(asciiPly(POINTS), 'z');
    const c = heightColorAttribute(geometry);
    // Lowest point → first stop (blue), highest → last stop (red).
    assert.ok(c.getZ(0) > c.getX(0), 'floor is blue');
    assert.ok(c.getX(2) > c.getZ(2), 'top is red');
  });

  test('switching modes keeps the original colours and caches the others', () => {
    const { geometry } = buildPlyGeometry(asciiPly(POINTS, { color: true }), 'z');
    const original = geometry.getAttribute('color');
    assert.equal(applyColorMode(geometry, 'height'), true);
    const height = geometry.getAttribute('color');
    assert.notEqual(height, original);
    applyColorMode(geometry, 'original');
    assert.equal(geometry.getAttribute('color'), original);
    applyColorMode(geometry, 'height');
    assert.equal(geometry.getAttribute('color'), height, 'height colours are cached');
  });

  test('errors mode colours dynamic residue red and falls back without evaluation data', () => {
    const withClass = buildPlyGeometry(asciiPly(POINTS, { errorClass: [0, 3, 1] }), 'z').geometry;
    assert.equal(applyColorMode(withClass, 'errors'), true);
    const c = withClass.getAttribute('color');
    // Float32 storage: compare to 1e-6.
    near(c.getX(1), 0.9, 1e-6), near(c.getY(1), 0.08, 1e-6);

    const plain = buildPlyGeometry(asciiPly(POINTS, { color: true }), 'z').geometry;
    const original = plain.getAttribute('color');
    applyColorMode(plain, 'errors');
    assert.equal(plain.getAttribute('color'), original);
  });

  test('a map without colours has none in original mode', () => {
    const { geometry } = buildPlyGeometry(asciiPly(POINTS), 'z');
    assert.equal(applyColorMode(geometry, 'original'), false);
  });
});

describe('formatting', () => {
  test('point counts use thousands separators', () => {
    assert.equal(fmtInt(469067), '469,067');
    assert.equal(fmtInt(12), '12');
  });

  test('file sizes', () => {
    assert.equal(fmtBytes(512), '512 B');
    assert.equal(fmtBytes(2048), '2.0 KB');
    assert.equal(fmtBytes(7.5 * 1024 * 1024), '7.5 MB');
  });
});
