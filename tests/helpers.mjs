/**
 * PLY Twin Viewer: Dispositivos Móveis 2026/2027, Universidade Lusófona do Porto
 * Author: Énio Carlos Paulo, student no. a22601037
 *
 * Builds small PLY files in memory for the unit tests.
 */

function headerLines(format, count, { color, normals, errorClass, faces }) {
  const lines = ['ply', `format ${format} 1.0`, `element vertex ${count}`, 'property float x', 'property float y', 'property float z'];
  if (normals) lines.push('property float nx', 'property float ny', 'property float nz');
  if (color) lines.push('property uchar red', 'property uchar green', 'property uchar blue');
  if (errorClass) lines.push('property uchar class');
  if (faces) lines.push(`element face ${faces.length}`, 'property list uchar int vertex_indices');
  lines.push('end_header');
  return lines;
}

const colorOf = i => [(i * 40) % 256, (i * 80) % 256, (i * 120) % 256];

/** ASCII PLY from points [[x, y, z], ...]. */
export function asciiPly(points, opts = {}) {
  const lines = headerLines('ascii', points.length, opts);
  points.forEach((p, i) => {
    const row = [...p];
    if (opts.normals) row.push(0, 0, 1);
    if (opts.color) row.push(...colorOf(i));
    if (opts.errorClass) row.push(opts.errorClass[i]);
    lines.push(row.join(' '));
  });
  for (const f of opts.faces ?? []) lines.push([f.length, ...f].join(' '));
  return new TextEncoder().encode(lines.join('\n') + '\n');
}

/** binary_little_endian PLY with the same layout as asciiPly (no faces). */
export function binaryPly(points, opts = {}) {
  const header = new TextEncoder().encode(headerLines('binary_little_endian', points.length, opts).join('\n') + '\n');
  const stride = 12 + (opts.normals ? 12 : 0) + (opts.color ? 3 : 0) + (opts.errorClass ? 1 : 0);
  const out = new Uint8Array(header.length + stride * points.length);
  out.set(header);
  const view = new DataView(out.buffer);
  let o = header.length;
  points.forEach((p, i) => {
    for (const v of p) (view.setFloat32(o, v, true), (o += 4));
    if (opts.normals) for (const v of [0, 0, 1]) (view.setFloat32(o, v, true), (o += 4));
    if (opts.color) for (const v of colorOf(i)) view.setUint8(o++, v);
    if (opts.errorClass) view.setUint8(o++, opts.errorClass[i]);
  });
  return out;
}
