# PLY Twin Viewer

Mobile app (Expo Go) for the "Dispositivos Móveis" course (Engenharia Informática, Universidade
Lusófona do Porto). Individual project. It opens and explores PLY maps exported by a dynamic-SLAM
robot with low-cost sensors (final year project: digital twin baseline models). Current maps
are of simulated facilities.

## Hard constraints
- Must run in **Expo Go**: no custom native modules, no dev builds. Only Expo Go packages or pure JS.
- Install with `npx expo install <pkg>` so versions match the SDK.
- TypeScript. **Everything in English** (UI text, code, comments). The UI was switched from pt-PT
  to English at the student's request (2026-11-14).
- Node 24 via nvm (`source ~/.nvm/nvm.sh && nvm use 24`). The default shell node may be v14.
- WSL2: run the dev server with `npm run start:tunnel` so the phone can reach it.
- Network quirks on this machine: the global ~/.npmrc points to a private registry, so the repo
  `.npmrc` pins the public npm registry. A TLS-intercepting proxy means Expo CLI needs
  `NODE_USE_SYSTEM_CA=1` (already in the npm scripts; prefix `npx expo install` with it too).
- Installed versions: SDK 58, React 19.3, RN 0.88, fiber v9, three r187, gesture-handler 3
  (hook API: usePanGesture/usePinchGesture/useSimultaneousGestures with `runOnJS: true`).
- Expo Go has no Hermes TextDecoder guarantee: `src/polyfills.ts` (imported first in index.ts).
- `src/utils/ply.ts` is pure (header + geometry) and testable in Node. Expo I/O lives in `src/utils/files.ts`.

## Scope
IN: import PLY (ASCII/binary, points or mesh) from device storage; render with three.js; orbit
camera via touch or device tilt; HUD (camera X/Y/Z in m, azimuth, elevation, map dims); local
library (metadata + copied files); settings (point size, color mode, gyro sensitivity, smoothing).
OUT: robot connection, streaming, first-person walking, AR, any backend.

## Stack
Expo (latest SDK) + React Native + TS, React Navigation native stack, expo-gl + three +
@react-three/fiber (`@react-three/fiber/native`; v9 for React 19, v8 for React 18), PLYLoader from
three examples, expo-sensors DeviceMotion, expo-document-picker, expo-file-system (new `File` API,
use bytes/arrayBuffer; no base64, no fetch('file://')), AsyncStorage, expo-crypto (randomUUID),
react-native-gesture-handler v2.

## Screens
1. Library (initial): imported maps, bundled sample models, FAB "+ Import PLY", empty state.
2. MapDetails: preview placeholder, metadata, up-axis toggle, "Open in 3D", "Delete map" (confirm).
3. Viewer: full-screen canvas, loading indicator, HUD, toggle "Touch | Gyro", "Recenter", "Settings".
4. Settings: point size, colour (Original / By height), gyro control mode, sensitivity, smoothing,
   invert, sensor diagnostics, "Reset to defaults".
5. SensorDebug: raw DeviceMotion values + derived heading/pitch/roll.

## Data model
Map: id, name, filePath, importedAt (ISO), sizeBytes, format ('ascii'|'binary'), pointCount,
hasFaces, hasColor, upAxis ('z'|'y', default 'z'), dimensions {x,y,z} m, center {x,y,z}.
Settings defaults: pointSize 0.02, colorMode 'original', gyroEnabled false, gyroMode 'tilt',
gyroInvert false, gyroSensitivity 1.5, smoothing 0.1.
CameraState (memory only): position, azimuth, elevation (deg), distance (m).

## Design decisions
- **Up axis**: SLAM/ROS exports are usually Z-up and three.js is Y-up. Rotate -90° about X when
  upAxis = 'z', before computing the bbox and centering. Height coloring uses the Y axis after that.
- Parse the PLY header ourselves (format, counts, properties) because PLYLoader doesn't expose the
  format. Warn on huge files before the full parse.
- Full parse once at import to compute bbox/dims/center, then store it. Never re-parse for details.
- Parsing blocks the JS thread: show the loader, yield a frame, then parse.
- Camera: spherical coords, lookAt origin; x = r·cos(e)·sin(a), y = r·sin(e), z = r·cos(e)·cos(a).
  Gesture/sensor input writes to refs; useFrame reads the refs; HUD state is throttled to ~10 Hz.
- Gestures: RNGH Pan + Pinch (Simultaneous), `.runOnJS(true)`. Don't use drei OrbitControls.
- Gyro: DeviceMotion `rotation` (not raw Gyroscope), 20 ms interval. World-referenced Euler angles hit
  gimbal lock (upright) and blow up near flat, so `relativeRotation` (src/hooks/useDeviceOrientation.ts)
  decomposes R0ᵀ·R (rotation since the reference pose, in the phone's own frame) into turn/tilt/steer.
  horizontal = turn − steer → azimuth, tilt → elevation, relative to a base orbit pose captured on
  enable/recenter. Deadzone ~0.1°, lerp smoothing, elev clamp [0.1, 1.4], invert setting.
  Pinch still zooms in gyro mode.
- Rendering: Canvas frameloop="demand". Inputs call `invalidate()`; OrbitCamera keeps invalidating
  until the smoothed camera reaches its target. The HUD polls a ref at 10 Hz, so ViewerScreen
  doesn't re-render. expo-gl always renders at native DPR (fiber ignores a dpr prop on native).
- Color by height: cache the generated color buffer and keep the original colors so switching is instant.

## Structure
src/navigation, src/screens, src/three (PlyModel, OrbitCamera), src/hooks (useDeviceOrientation,
useSettings), src/storage (maps, settings), src/utils (ply, colors), src/types.ts.
Bundled models in assets/models/ (metro assetExts includes 'ply'; credits in assets/models/CREDITS.md):
facility_before/after (+ facility_trajectory.json; world frame, Z-up, per-point `class` property),
bundlefusion_copyroom (real scan, levelled, Z-up), icl_livingroom / icl_office (no colour, Y-up),
stanford_bunny (ASCII mesh, Y-up). Samples can have several layers (before/after); later layers
reuse the first layer's center (`buildPlyGeometry(..., center)`) so they stay aligned.
Scripts (shared reader in scripts/lib/ply-read.mjs): `prepare-maps.mjs` (voxel downsampling,
`--no-color`), `align-mesh.mjs` (levels tilted mesh scans), `prepare-compare.mjs` (twin-mapping
run → rgb + evaluation class in the world frame, map→world offset −10.5, −6.75; trajectory JSON),
`generate-samples.mjs` (synthetic files to test-maps/generated), `benchmark-parse.mjs` (`npm run bench`).
`test-maps/` is gitignored. Unit tests: `tests/*.test.mjs`, `npm test` (node:test importing the .ts
sources directly via type stripping; keep tested modules free of Expo/RN imports).

## Viewer features
Views panel (top/front/side/3D presets, auto-rotate), Tools panel (measure by tap + raycast,
height cut via clipping plane with renderer.localClippingEnabled, colour Original/Height/Errors,
robot path, share screenshot via GLView.takeSnapshotAsync + expo-sharing). Imported maps get a
thumbnail (`mapThumbnail(id)`) captured on first open. Light/dark/system theme (`useTheme`,
`makeStyles` in src/theme.ts). UI text avoids em dashes.

## Source maps (~/twin-mapping)
Final maps: `data/runs/<RUN>/map/map_clean.ply` (DUFOMap-cleaned, xyz+rgb, Z-up, ~1.2M points,
~24 × 16 × 2.6 m for the simulated facility). Raw RTAB-Map export: `export/rtabmap_cloud.ply`.

## Development order
0 env + scaffold → 1 navigation/structure → 2 3D spike (bundled PLYs) → 2b sensor logging spike →
3 library/import → 4 gesture orbit + HUD → 5 gyro → 6 settings + height colors → 7 real maps, perf.
