---
name: particle-logo-disintegration
description: >-
  Transform any 2D logo or raster image (PNG, JPG, WebP) into a studio-grade,
  60fps interactive 3D curl-noise GPU particle disintegration hero component
  (Igloo Inc. / memory-signal-threejs style) using Three.js and custom GLSL
  shaders at $0 cost. Use whenever the user asks for an interactive particle
  logo, cursor-reactive particle scatter/reform, Igloo-style WebGL particle
  disintegration, or animated 3D dust/curl-noise hero visuals on Web (React,
  Next.js, Vite, Expo Web) or React Native (iOS/Android WebView).
---

# Interactive 3D Particle Logo Disintegration Skill

Turn any normal 2D image or logo into tens of thousands of GPU-accelerated Three.js particles that look **100% razor-sharp, colour-accurate, and still at rest** (with automatic idle GPU sleep), burst into **organic 3D Simplex curl-noise swirls** along a decaying cursor/touch velocity wake, and **smoothly spring back** into the crisp original artwork.

Zero paid APIs, zero external 3D `.glb` modeling required (`three` MIT only).

---

## 1. End-to-End Agent Workflow

Follow these four steps in order whenever applying this effect to a user's logo or image:

### Step 1: Profile the Input Image
Run the bundled zero-dependency inspector to detect background mode (`light`, `dark`, or `alpha`), luminance bands, ground shadows, and particle counts:

```bash
python3 scripts/inspect_logo_image.py /path/to/logo.png
```

Use its output to set:
- **Light background (`#FFFFFF` JPEG/PNG)**: `THREE.NormalBlending`, discard `lum > 243`, optional pedestal shadow band `215 < lum <= 243`, and **mandatory white-matte fringe de-haloing** (Rule 2 below).
- **Dark background (`#000000` JPEG/PNG)**: `THREE.NormalBlending` (faithful colour) or `THREE.AdditiveBlending` (glowing neon), discard `lum < 14`, and black-matte fringe de-haloing.
- **Transparent PNG (`alpha`)**: `THREE.NormalBlending`, discard `alpha < 0.1`, preserve RGB verbatim (`a = data[o + 3] / 255`).

### Step 2: Install Minimal Open-Source Dependency
- **Web (`Next.js` / `Vite` / `Expo Web`)**: `npm install three` and `npm install -D @types/three`.
- **React Native (`iOS` / `Android`)**: Pair `.web.tsx` with `.native.tsx` using `react-native-webview` (loads `three@0.174.0` ES module or inlined script).

### Step 3: Copy & Adapt the Production Reference Files
Start directly from the battle-tested templates in `examples/`:
- [particleLogoShaders.ts](./examples/particleLogoShaders.ts) — Ashima 3D Simplex `curlNoise` vertex shader + antialiased grain fragment shader + full TypeScript prop interface.
- [ParticleLogoHero.web.tsx](./examples/ParticleLogoHero.web.tsx) — Offscreen `<canvas>` sampler, silhouette de-haloer, `128×128` decaying velocity-wake `CanvasTexture`, lazy-loaded `three` with instant `<img>` placeholder, on-demand `requestAnimationFrame` sleep/wake (`WAKE_IDLE_MS = 2200`), DPR-capped `WebGLRenderer`, `ResizeObserver`, `prefers-reduced-motion` fallback, and full GPU disposal.
- [ParticleLogoHero.native.tsx](./examples/ParticleLogoHero.native.tsx) — Touch-reactive WebGL `WebView` twin for iOS/Android.
- [WelcomeHeroExample.tsx](./examples/WelcomeHeroExample.tsx) — Balanced centered hero layout placing the logo in the top ~52% stage and vertically centering the brand title + subtitle between the logo bottom and bottom CTA card.
- [standalone-preview.html](./examples/standalone-preview.html) — Single-file zero-build HTML5 reference demo.

### Step 4: Verify Visual & Engineering Invariants
Before finishing, verify every item in **Section 3 (Eight Hard-Won Visual & Performance Invariants)** and run `tsc --noEmit` / bundle build.

---

## 2. Complete Tunable Variables Reference

Every visual characteristic is controlled by explicit, orthogonal parameters calibrated through 7 live visual iterations:

| Variable / Prop | Production Default | Recommended Range | Role & Tuning Guidance |
| :--- | :--- | :--- | :--- |
| `sampleGrid` | `360` (Web)<br>`260` (Native) | `240` – `2260` | Offscreen `<canvas>` width & height (`sampleGrid × sampleGrid`). At `360`, ~50k active GPU points render effortlessly on all devices with zero startup lag; increase up to `2260` only if ultra-fine hairline artwork requires it. |
| `pointSize` (`uPointSize`) | `2.6` (Web)<br>`2.8` (Native) | `1.0` – `3.4` | Base point size prior to DPR and camera-distance scaling. **Scale inversely with `sampleGrid`** (`2.6` at `360`, `2.8` at `260`, `1.05` at `2260`). Never clamp final `gl_PointSize` below `1.0` device px or resting edges will raster-flicker. |
| `scatterStrength` (`uScatterStrength`) | `0.40` | `0.20` – `0.75` | Peak 3D curl-noise + wake displacement amplitude. `0.25` = subtle breeze; **`0.40` = balanced tactile Igloo feel**; `> 0.85` = wide explosive shatter. |
| `curlSpeed` (`uCurlSpeed`) | `0.25` | `0.15` – `0.45` | Temporal evolution speed of the 3D curl-noise field (`uTime * uCurlSpeed`). Lowering by 30% (`0.175`) produces slow-motion underwater drift; `0.25` feels crisp and organic. |
| `noiseScale` (`uNoiseScale`) | `2.35` | `1.20` – `4.00` | Spatial turbulence frequency. Lower = broadribbon waves; higher = fine misty dust; `2.35` balances vortex cohesion with individual grain separation. |
| `wakeDecay` | `0.11` | `0.06` – `0.18` | Per-frame fade alpha (`rgba(128, 128, 0, wakeDecay)`) on the `128×128` offscreen pointer-wake canvas. Controls **reform / spring-back duration** (`0.11` ≈ `0.9s` reform; `0.075` ≈ `1.4s` lingering trail). |
| `wakeRadius` | `0.10` | `0.07` – `0.16` | Cursor/touch brush radius as a fraction of the `128×128` wake texture. `0.10` carves localized finger/cursor wakes without disturbing the entire mark at once. |
| `pointerLerp` | `0.10` | `0.06` – `0.20` | Smoothing factor for direct hover proximity force (`uPointerStrength`) and interactive 3D tilt (`uTilt`). |
| `introDurationSec` | `1.35` | `0.0` – `2.2` | Cubic ease-out entrance duration (`1 - (1 - t)^3`) coalescing particles from a 3D curl cloud into the crisp resting logo on mount (`0` disables intro). |
| `zDepth` (`aReliefZ`) | `0.06` | `0.03` – `0.15` | Luminance-driven 3D Z-relief depth applied **only** during intro and active scatter (`pos.z = 0` at rest). Keeps scattered clouds volumetric without warping resting edges. |
| `includeGroundShadow` | `true` | `boolean` | Preserves soft ambient/pedestal shadows (`215 < lum <= 243` on `#FFFFFF`) at full grid density with softened alpha (`<= 0.55`). Set `false` to isolate only the floating mark. |
| `bgCutoffLum` | `243` (light)<br>`14` (dark) | `235–250` / `8–20` | Discards background pixels cleanly so the transparent WebGL canvas merges invisibly into the host page background. |
| `baseCameraZ` | `2.75` (`fov: 34°`) | `2.4` – `3.6` | Framing distance for a `1.9 × 1.9` world plane. Always apply aspect compensation `baseCameraZ / Math.min(1, aspect)` so narrow mobile viewports never clip horizontal shadows/edges. |

---

## 3. Eight Hard-Won Visual & Performance Invariants (Never Violate)

1. **Resting `position.z` MUST Be `0.0` (Store Depth in `aReliefZ`)**:
   - Baking non-zero `z` relief into resting `position.z` under a `PerspectiveCamera` shifts closer dark interior pixels outward (`x_screen = x / (camZ - z)`) *past* further anti-aliased border pixels (`~12` grid columns on left/right edges!), trapping a pale vertical sliver inside a `1px` outer line. Apply `aReliefZ` **only** multiplied by `clamp(totalForce * 1.5 + introDispersion, 0.0, 1.0)`.
2. **Un-Matte (De-Halo) White/Black Background from Silhouette Fringe Pixels**:
   - In any JPEG or flattened PNG on `#FFFFFF`, anti-aliased border pixels (`lum` `90..242` sitting between dark body `< 110` and exterior `> 165`) are *pre-blended with white*. Rendering dense overlapping particles with those light-grey RGB values paints an opaque pale halo/sliver over dark neighbors. Always replace silhouette fringe RGB with the local interior `minNeighbor / 255` tone and set `alpha = ((maxNeighbor - lum) / (maxNeighbor - minNeighbor)) * 0.65`.
3. **Apply a `smoothstep(0.03, 1.0, touch.b)` Dead-Zone on `uTouchTexture`**:
   - Fading an 8-bit `HTMLCanvasElement` each frame via `fillStyle = 'rgba(128, 128, 0, 0.11)'` stalls permanently at `B = 1/255` (`round(1 * 0.89) = 1`), leaving perpetual residual displacement and shimmer at rest unless filtered out by a `0.03` shader dead-zone.
4. **Keep Resting Logo 100% Still (`idleOffset = vec3(0.0)`, Zero Autonomous Tilt)**:
   - Continuous idle curl-noise shimmer or sine-wave Z-tilt creates moiré creases across flat 3D faces and makes straight vertical edges look out-of-focus. Let the `1.35s` intro coalescence and cursor/touch scatter carry the motion; keep the resting mark razor-sharp.
5. **Solid Discs & Full Alpha at Rest, Soft Mist Only When Scattered**:
   - If resting particles use soft gaussian falloff (`smoothstep(0.18, 0.5, dist)`) or `< 1.0` alpha, `#FFFFFF` bleeds between dots and washes dark charcoal marks out into pale grey. Use `mix(0.36, 0.14, clamp(vScatter * 1.4, 0.0, 1.0))` in the fragment shader so resting dots pack solidly while scattered grains soften into slate mist.
6. **Never Checkerboard-Subsample Ground Shadows**:
   - Skipping `(x + y) % 2` pixels in soft shadows creates a visible screen-door grid. Keep full grid sampling and lower `aAlpha` instead.
7. **Compensate Camera Distance for Portrait / Mobile Aspect Ratios**:
   - On narrow mobile containers (`aspect = width / height < 1`), horizontal FOV shrinks proportionally. Always set `camera.position.z = baseCameraZ / Math.min(1, aspect)` inside `ResizeObserver` so left/right edges or oval shadows never clip against the frustum.
8. **Zero-Idle Render Loop, Shader Curl Early-Out & Lazy `three` Import**:
   - Never burn 60fps GPU/CPU when the logo is at rest: pause `requestAnimationFrame` once `introDone && !pointer.active && wakeIdleMs >= 2200 && settled`, resetting the wake canvas to `rgb(128, 128, 0)` and waking via `ensureLoop()` on `pointermove`/`pointerdown`.
   - In the vertex shader, gate `curlNoise(...)` behind `if (activeDepth > 0.001)` so resting particles skip the 18-tap 3D Simplex noise evaluation completely.
   - Dynamically `await import('three')` inside `img.onload` while displaying an instant `<img>` placeholder (`!webglReady`) so Three.js never blocks initial app startup.

---

## 4. Hero Page Layout Pattern

For centered landing/welcome screens (see [WelcomeHeroExample.tsx](./examples/WelcomeHeroExample.tsx)):
- Give the particle stage generous breathing room (`width: '100%'`, `height: '52%'`, `paddingTop: 28`) so swirling curl-noise grains never clip abruptly against container bounds.
- Place the brand wordmark and 1–2 line subtitle inside a `flex: 1, justifyContent: 'center', alignItems: 'center'` wrapper between the bottom of the logo stage and the top of the bottom CTA card so vertical rhythm is mathematically centered across all viewport heights.
