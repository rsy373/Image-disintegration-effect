export type BackgroundMatteMode = 'light' | 'dark' | 'alpha';

export interface ParticleLogoHeroProps {
  /** Image URL, Next.js static import ({ src }), or Expo/RN asset require(). */
  imageSrc?: unknown;
  /** Matte extraction mode: 'light' (#FFFFFF bg), 'dark' (#000000 bg), or 'alpha' (transparent PNG). */
  backgroundMode?: BackgroundMatteMode;
  /** Offscreen sampling grid width & height (particle count scales with sampleGrid^2). Default: 2260 (web), 1280 (native). */
  sampleGrid?: number;
  /** Resting base point size prior to DPR and camera-depth scaling. Default: 1.05 (web), 1.15 (native). */
  pointSize?: number;
  /** Peak 3D curl-noise + pointer wake scatter strength. Default: 0.40. */
  scatterStrength?: number;
  /** Speed of 3D Simplex curl-noise temporal evolution. Default: 0.25. */
  curlSpeed?: number;
  /** Spatial frequency of 3D curl-noise vortices. Default: 2.35. */
  noiseScale?: number;
  /** Per-frame decay alpha (0.04..0.22) on the 128x128 pointer wake canvas (controls reform speed). Default: 0.11. */
  wakeDecay?: number;
  /** Pointer brush radius as fraction of the 128x128 wake canvas. Default: 0.10. */
  wakeRadius?: number;
  /** Smoothing factor for hover proximity & interactive 3D tilt. Default: 0.10. */
  pointerLerp?: number;
  /** Entrance coalescence duration in seconds (0 disables intro). Default: 1.35. */
  introDurationSec?: number;
  /** Luminance-mapped 3D Z-relief depth applied ONLY during intro & scatter (resting Z is 0). Default: 0.06. */
  zDepth?: number;
  /** Retain subtle ground/pedestal shadow band (215 < lum <= 243) in 'light' mode. Default: true. */
  includeGroundShadow?: boolean;
  /** Background luminance cutoff (243 for 'light' white bg, 14 for 'dark' black bg). */
  bgCutoffLum?: number;
  /** Base PerspectiveCamera Z distance (auto-scales on narrow portrait aspect < 1). Default: 2.75. */
  baseCameraZ?: number;
  /** Host container background color. Default: '#FFFFFF' in 'light'/'alpha', '#000000' in 'dark'. */
  stageBackground?: string;
  /** Optional test identifier. */
  testID?: string;
}

export const PARTICLE_VERTEX_SHADER = /* glsl */ `
precision highp float;

attribute vec3 aColor;
attribute float aAlpha;
attribute float aEdgeFactor;
attribute float aSeed;
attribute float aShadow;
attribute float aReliefZ;

uniform float uTime;
uniform float uIntro;
uniform float uPixelRatio;
uniform float uPointSize;
uniform float uNoiseScale;
uniform float uCurlSpeed;
uniform float uScatterStrength;
uniform vec2 uPlaneSize;
uniform vec2 uPointer;
uniform float uPointerStrength;
uniform vec2 uTilt;
uniform sampler2D uTouchTexture;

varying vec3 vColor;
varying float vAlpha;
varying float vScatter;
varying float vShadow;

// Ashima 3D Simplex Noise
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

  vec3 i  = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);

  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);

  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;

  i = mod289(i);
  vec4 p = permute(
    permute(
      permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)
    )
    + i.x + vec4(0.0, i1.x, i2.x, 1.0)
  );

  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;

  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);

  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);

  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);

  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));

  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);

  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x;
  p1 *= norm.y;
  p2 *= norm.z;
  p3 *= norm.w;

  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}

vec3 snoiseVec3(vec3 x) {
  float s  = snoise(x);
  float s1 = snoise(vec3(x.y - 19.1, x.z + 33.4, x.x + 47.2));
  float s2 = snoise(vec3(x.z + 74.2, x.x - 12.4, x.y + 94.4));
  return vec3(s, s1, s2);
}

vec3 curlNoise(vec3 p) {
  const float e = 0.12;
  vec3 dx = vec3(e, 0.0, 0.0);
  vec3 dy = vec3(0.0, e, 0.0);
  vec3 dz = vec3(0.0, 0.0, e);

  vec3 p_x0 = snoiseVec3(p - dx);
  vec3 p_x1 = snoiseVec3(p + dx);
  vec3 p_y0 = snoiseVec3(p - dy);
  vec3 p_y1 = snoiseVec3(p + dy);
  vec3 p_z0 = snoiseVec3(p - dz);
  vec3 p_z1 = snoiseVec3(p + dz);

  float x = p_y1.z - p_y0.z - p_z1.y + p_z0.y;
  float y = p_z1.x - p_z0.x - p_x1.z + p_x0.z;
  float z = p_x1.y - p_x0.y - p_y1.x + p_y0.x;

  vec3 res = vec3(x, y, z);
  float len = length(res);
  return len > 0.0001 ? res / len : vec3(0.0, 1.0, 0.0);
}

void main() {
  vColor = aColor;
  vAlpha = aAlpha;
  vShadow = aShadow;

  vec3 pos = position;

  vec2 touchUv = vec2(
    (pos.x / max(uPlaneSize.x, 0.001)) + 0.5,
    (pos.y / max(uPlaneSize.y, 0.001)) + 0.5
  );
  vec3 touch = texture2D(uTouchTexture, clamp(touchUv, 0.0, 1.0)).rgb;

  // Invariant #3: 0.03 dead-zone filters out 8-bit Canvas2D quantization residue
  float wakeForce = smoothstep(0.03, 1.0, touch.b);
  vec2 wakeVel = (touch.rg - 0.5) * 2.0;

  float pointerDist = length(pos.xy - uPointer);
  float hoverForce = smoothstep(0.24, 0.0, pointerDist) * uPointerStrength * 0.16;
  float totalForce = clamp(wakeForce * 0.72 + hoverForce, 0.0, 0.9);

  // 1) Cubic ease-out entrance coalescence
  float introEase = 1.0 - pow(1.0 - clamp(uIntro, 0.0, 1.0), 3.0);
  float introDispersion = 1.0 - introEase;
  float activeDepth = clamp(totalForce * 1.5 + introDispersion, 0.0, 1.0);

  // Invariant #8: Skip expensive 18-tap 3D curl noise when particle is completely at rest
  vec3 curl = vec3(0.0);
  if (activeDepth > 0.001) {
    curl = curlNoise(pos * uNoiseScale + vec3(0.0, 0.0, uTime * uCurlSpeed));
  }

  vec3 introOffset = (curl * 1.15 + vec3(0.0, 0.0, (aSeed - 0.5) * 0.9)) * introDispersion;

  // 2) Invariant #4: Resting silhouette stays 100% still for razor-sharp edges
  vec3 idleOffset = vec3(0.0);

  // 3) Interactive cursor / touch curl-noise scatter
  vec2 radialDir = pointerDist > 0.0001 ? normalize(pos.xy - uPointer) : vec2(0.0, 1.0);
  vec3 scatterDir = curl * (0.55 + aSeed * 0.55)
    + vec3(wakeVel * 0.45 + radialDir * 0.16, 0.25 + aSeed * 0.35);
  vec3 scatterOffset = scatterDir * totalForce * uScatterStrength * (1.0 - aShadow * 0.55);

  // Invariant #1: Apply aReliefZ ONLY during intro or scatter (resting Z = 0 prevents edge parallax inversion)
  pos.z += aReliefZ * activeDepth;
  pos.x += uTilt.x * (aReliefZ * 0.35) * clamp(totalForce * 2.0, 0.0, 1.0);
  pos.y += uTilt.y * (aReliefZ * 0.35) * clamp(totalForce * 2.0, 0.0, 1.0);

  vec3 finalPos = pos + introOffset + idleOffset + scatterOffset;
  vScatter = clamp(totalForce + introDispersion * 0.85, 0.0, 1.0);

  vec4 mvPosition = modelViewMatrix * vec4(finalPos, 1.0);
  gl_Position = projectionMatrix * mvPosition;

  float sizeBoost = 1.0 + totalForce * 0.4;
  float depthScale = 2.4 / max(-mvPosition.z, 0.5);
  gl_PointSize = clamp(uPointSize * uPixelRatio * sizeBoost * depthScale, 1.0, 8.0);
}
`;

export const PARTICLE_FRAGMENT_SHADER = /* glsl */ `
precision highp float;

varying vec3 vColor;
varying float vAlpha;
varying float vScatter;
varying float vShadow;

void main() {
  vec2 coord = gl_PointCoord - vec2(0.5);
  float dist = length(coord);
  if (dist > 0.5) discard;

  // Invariant #5: Solid grain at rest (no background bleed), soft mist when scattered
  float edgeStart = mix(0.36, 0.14, clamp(vScatter * 1.4, 0.0, 1.0));
  float circle = 1.0 - smoothstep(edgeStart, 0.5, dist);

  vec3 mistColor = vec3(0.42, 0.45, 0.50);
  vec3 color = mix(vColor, mistColor, clamp(vScatter * 0.45, 0.0, 0.5));

  float scatterFade = 1.0 - clamp(vScatter * 0.28, 0.0, 0.28);
  float shadowSoften = mix(1.0, 0.6, vShadow);
  float alpha = vAlpha * circle * scatterFade * shadowSoften;

  if (alpha < 0.01) discard;
  gl_FragColor = vec4(color, alpha);
}
`;
