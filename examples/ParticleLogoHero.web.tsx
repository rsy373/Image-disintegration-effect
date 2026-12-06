import React, { useEffect, useRef, useState } from 'react';
import type * as ThreeTypes from 'three';
import {
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  type BackgroundMatteMode,
  type ParticleLogoHeroProps,
} from './particleLogoShaders';

const TOUCH_TEX_SIZE = 128;
const PLANE_SIZE = 1.9;
const WAKE_IDLE_MS = 2200;

function resolveUniversalImageUri(src: unknown): string | undefined {
  if (!src) return undefined;
  if (typeof src === 'string') return src;
  if (typeof src === 'object') {
    if ('uri' in src && typeof (src as { uri?: unknown }).uri === 'string') {
      return (src as { uri: string }).uri;
    }
    if ('src' in src && typeof (src as { src?: unknown }).src === 'string') {
      return (src as { src: string }).src;
    }
  }
  return undefined;
}

interface SampledParticles {
  positions: Float32Array;
  colors: Float32Array;
  alphas: Float32Array;
  edgeFactors: Float32Array;
  seeds: Float32Array;
  shadows: Float32Array;
  reliefZs: Float32Array;
  count: number;
}

function sampleLogoPixels(
  img: HTMLImageElement,
  sampleGrid: number,
  backgroundMode: BackgroundMatteMode,
  includeGroundShadow: boolean,
  bgCutoffLum: number,
  zDepth: number
): SampledParticles {
  const canvas = document.createElement('canvas');
  canvas.width = sampleGrid;
  canvas.height = sampleGrid;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return {
      positions: new Float32Array(0),
      colors: new Float32Array(0),
      alphas: new Float32Array(0),
      edgeFactors: new Float32Array(0),
      seeds: new Float32Array(0),
      shadows: new Float32Array(0),
      reliefZs: new Float32Array(0),
      count: 0,
    };
  }

  if (backgroundMode === 'light') {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, sampleGrid, sampleGrid);
  } else if (backgroundMode === 'dark') {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, sampleGrid, sampleGrid);
  } else {
    ctx.clearRect(0, 0, sampleGrid, sampleGrid);
  }
  ctx.drawImage(img, 0, 0, sampleGrid, sampleGrid);

  const { data } = ctx.getImageData(0, 0, sampleGrid, sampleGrid);
  const total = sampleGrid * sampleGrid;
  const lum = new Float32Array(total);

  for (let i = 0; i < total; i++) {
    const o = i * 4;
    lum[i] = data[o]! * 0.299 + data[o + 1]! * 0.587 + data[o + 2]! * 0.114;
  }

  const posList: number[] = [];
  const colList: number[] = [];
  const alphaList: number[] = [];
  const edgeList: number[] = [];
  const seedList: number[] = [];
  const shadowList: number[] = [];
  const reliefZList: number[] = [];

  const span = Math.max(2, Math.round((sampleGrid / 1024) * 3));

  for (let y = 0; y < sampleGrid; y++) {
    for (let x = 0; x < sampleGrid; x++) {
      const idx = y * sampleGrid + x;
      const o = idx * 4;
      const a = data[o + 3]! / 255;
      const l = lum[idx]!;

      if (a < 0.1) continue;
      if (backgroundMode === 'light' && l > bgCutoffLum) continue;
      if (backgroundMode === 'dark' && l < bgCutoffLum) continue;

      const xL = Math.max(0, x - span);
      const xR = Math.min(sampleGrid - 1, x + span);
      const yU = Math.max(0, y - span);
      const yD = Math.min(sampleGrid - 1, y + span);

      const minNeighbor = Math.min(
        lum[y * sampleGrid + xL]!,
        lum[y * sampleGrid + xR]!,
        lum[yU * sampleGrid + x]!,
        lum[yD * sampleGrid + x]!
      );
      const maxNeighbor = Math.max(
        lum[y * sampleGrid + xL]!,
        lum[y * sampleGrid + xR]!,
        lum[yU * sampleGrid + x]!,
        lum[yD * sampleGrid + x]!
      );

      let r = data[o]! / 255;
      let g = data[o + 1]! / 255;
      let b = data[o + 2]! / 255;
      let alpha = backgroundMode === 'alpha' ? a : 1.0;
      let isShadow = false;

      if (backgroundMode === 'light') {
        // Invariant #2: De-halo white matte along silhouette border of dark mark
        const isBodyFringe =
          minNeighbor < 110 && maxNeighbor > 165 && l > minNeighbor + 16;
        isShadow = !isBodyFringe && l > 215;
        if (isShadow && !includeGroundShadow) continue;

        if (isBodyFringe) {
          const darkTone = minNeighbor / 255;
          r = darkTone;
          g = darkTone;
          b = darkTone;
          const coverage =
            (maxNeighbor - l) / Math.max(maxNeighbor - minNeighbor, 1);
          alpha = Math.max(0.05, Math.min(1.0, coverage * 0.65));
        } else if (isShadow) {
          alpha = Math.min(0.55, (245 - l) / 36);
        }
      } else if (backgroundMode === 'dark') {
        const isBrightFringe =
          maxNeighbor > 145 && minNeighbor < 80 && l < maxNeighbor - 16;
        if (isBrightFringe) {
          const scale = maxNeighbor / Math.max(l, 1);
          r = Math.min(1, r * scale);
          g = Math.min(1, g * scale);
          b = Math.min(1, b * scale);
          const coverage =
            (l - minNeighbor) / Math.max(maxNeighbor - minNeighbor, 1);
          alpha = Math.max(0.05, Math.min(1.0, coverage * 0.65));
        }
      }

      const isSilhouette =
        backgroundMode === 'light'
          ? maxNeighbor > 228
            ? 1.0
            : 0.0
          : minNeighbor < 25
            ? 1.0
            : 0.0;
      const edgeFactor = isShadow ? 0.0 : isSilhouette;
      const seed = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;

      const nx = (x / (sampleGrid - 1) - 0.5) * PLANE_SIZE;
      const ny = (0.5 - y / (sampleGrid - 1)) * PLANE_SIZE;

      const normLum =
        backgroundMode === 'dark'
          ? Math.min(1, l / 255)
          : 1 - Math.min(1, l / 215);
      const reliefZ = isShadow
        ? -zDepth * 0.2
        : (0.25 + normLum * 0.75) * zDepth;

      // Invariant #1: Resting Z is 0.0; volumetric depth lives in aReliefZ
      posList.push(nx, ny, 0);
      colList.push(r, g, b);
      alphaList.push(alpha);
      edgeList.push(edgeFactor);
      seedList.push(seed);
      shadowList.push(isShadow ? 1.0 : 0.0);
      reliefZList.push(reliefZ);
    }
  }

  return {
    positions: new Float32Array(posList),
    colors: new Float32Array(colList),
    alphas: new Float32Array(alphaList),
    edgeFactors: new Float32Array(edgeList),
    seeds: new Float32Array(seedList),
    shadows: new Float32Array(shadowList),
    reliefZs: new Float32Array(reliefZList),
    count: posList.length / 3,
  };
}

export function ParticleLogoHero({
  imageSrc = './original-logo-r.jpg',
  backgroundMode = 'light',
  sampleGrid = 360,
  pointSize = 2.6,
  scatterStrength = 0.4,
  curlSpeed = 0.25,
  noiseScale = 2.35,
  wakeDecay = 0.11,
  wakeRadius = 0.1,
  pointerLerp = 0.1,
  introDurationSec = 1.35,
  zDepth = 0.06,
  includeGroundShadow = true,
  bgCutoffLum,
  baseCameraZ = 2.75,
  stageBackground,
  testID,
}: ParticleLogoHeroProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [fallbackUri, setFallbackUri] = useState<string | null>(null);
  const [webglReady, setWebglReady] = useState(false);

  const uri = resolveUniversalImageUri(imageSrc);
  const resolvedCutoff = bgCutoffLum ?? (backgroundMode === 'dark' ? 14 : 243);
  const resolvedBg =
    stageBackground ?? (backgroundMode === 'dark' ? '#000000' : '#FFFFFF');

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !uri) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (prefersReducedMotion) {
      setFallbackUri(uri);
      return;
    }

    let disposed = false;
    let rafId = 0;
    let renderer: ThreeTypes.WebGLRenderer | null = null;
    let geometry: ThreeTypes.BufferGeometry | null = null;
    let material: ThreeTypes.ShaderMaterial | null = null;
    let touchTexture: ThreeTypes.CanvasTexture | null = null;
    let resizeObserver: ResizeObserver | null = null;
    let ensureLoop: (() => void) | null = null;

    const wakeCanvas = document.createElement('canvas');
    wakeCanvas.width = TOUCH_TEX_SIZE;
    wakeCanvas.height = TOUCH_TEX_SIZE;
    const wakeCtx = wakeCanvas.getContext('2d');
    if (wakeCtx) {
      wakeCtx.fillStyle = 'rgb(128, 128, 0)';
      wakeCtx.fillRect(0, 0, TOUCH_TEX_SIZE, TOUCH_TEX_SIZE);
    }

    const pointer = {
      x: 0,
      y: 0,
      prevNormX: 0.5,
      prevNormY: 0.5,
      normX: 0.5,
      normY: 0.5,
      active: false,
      strength: 0,
      tiltX: 0,
      tiltY: 0,
    };

    const stampWake = (nx: number, ny: number, vx: number, vy: number, boost: number) => {
      if (!wakeCtx) return;
      const cx = nx * TOUCH_TEX_SIZE;
      const cy = (1 - ny) * TOUCH_TEX_SIZE;
      const radius = TOUCH_TEX_SIZE * wakeRadius;
      const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
      const rCol = Math.round(clamp01(0.5 + vx * 0.5) * 255);
      const gCol = Math.round(clamp01(0.5 + vy * 0.5) * 255);
      const grad = wakeCtx.createRadialGradient(cx, cy, 0, cx, cy, radius);
      grad.addColorStop(0, `rgba(${rCol}, ${gCol}, 255, ${Math.min(0.65, boost)})`);
      grad.addColorStop(0.55, `rgba(${rCol}, ${gCol}, 200, ${Math.min(0.32, boost * 0.45)})`);
      grad.addColorStop(1, `rgba(128, 128, 0, 0)`);
      wakeCtx.fillStyle = grad;
      wakeCtx.beginPath();
      wakeCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      wakeCtx.fill();
    };

    let lastWakeMs = 0;

    const updatePointerFromEvent = (clientX: number, clientY: number, boost: number) => {
      const rect = host.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
      const clamp11 = (v: number) => Math.max(-1, Math.min(1, v));
      const nx = clamp01((clientX - rect.left) / rect.width);
      const ny = clamp01(1 - (clientY - rect.top) / rect.height);
      const vx = clamp11((nx - pointer.prevNormX) * 14);
      const vy = clamp11((ny - pointer.prevNormY) * 14);

      pointer.prevNormX = pointer.normX;
      pointer.prevNormY = pointer.normY;
      pointer.normX = nx;
      pointer.normY = ny;
      pointer.x = (nx - 0.5) * PLANE_SIZE;
      pointer.y = (ny - 0.5) * PLANE_SIZE;
      pointer.active = true;
      lastWakeMs = performance.now();

      const speed = Math.min(0.85, Math.hypot(vx, vy) * 0.55 + boost);
      stampWake(nx, ny, vx, vy, Math.max(0.18, speed));
      ensureLoop?.();
    };

    const onPointerMove = (e: PointerEvent) => updatePointerFromEvent(e.clientX, e.clientY, 0.14);
    const onPointerDown = (e: PointerEvent) => updatePointerFromEvent(e.clientX, e.clientY, 0.32);
    const onPointerLeave = () => {
      pointer.active = false;
    };

    host.addEventListener('pointermove', onPointerMove, { passive: true });
    host.addEventListener('pointerdown', onPointerDown, { passive: true });
    host.addEventListener('pointerleave', onPointerLeave, { passive: true });

    const img = new window.Image();
    img.crossOrigin = 'anonymous';
    img.onload = async () => {
      if (disposed) return;

      const THREE = await import('three');
      if (disposed) return;

      try {
        renderer = new THREE.WebGLRenderer({
          alpha: true,
          antialias: true,
          powerPreference: 'high-performance',
        });
      } catch {
        setFallbackUri(uri);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setClearColor(0x000000, 0);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      host.innerHTML = '';
      host.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);

      // Invariant #7: Scale camera Z on narrow portrait viewports to prevent horizontal frustum clip
      const syncSize = () => {
        if (!renderer) return;
        const w = Math.max(host.clientWidth, 1);
        const h = Math.max(host.clientHeight, 1);
        renderer.setSize(w, h, false);
        const aspect = w / h;
        camera.aspect = aspect;
        camera.position.z = baseCameraZ / Math.min(1, aspect);
        camera.updateProjectionMatrix();
        if (material) {
          const frustumH = 2 * camera.position.z * Math.tan((17 * Math.PI) / 180);
          const spacingPx = (PLANE_SIZE / Math.max(sampleGrid - 1, 1)) * (h / frustumH);
          material.uniforms.uPointSize!.value = Math.max(pointSize, spacingPx * 2.85);
        }
      };
      syncSize();
      resizeObserver = new ResizeObserver(syncSize);
      resizeObserver.observe(host);

      const sampled = sampleLogoPixels(
        img,
        sampleGrid,
        backgroundMode,
        includeGroundShadow,
        resolvedCutoff,
        zDepth
      );
      if (sampled.count === 0) {
        setFallbackUri(uri);
        return;
      }

      geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(sampled.positions, 3));
      geometry.setAttribute('aColor', new THREE.BufferAttribute(sampled.colors, 3));
      geometry.setAttribute('aAlpha', new THREE.BufferAttribute(sampled.alphas, 1));
      geometry.setAttribute('aEdgeFactor', new THREE.BufferAttribute(sampled.edgeFactors, 1));
      geometry.setAttribute('aSeed', new THREE.BufferAttribute(sampled.seeds, 1));
      geometry.setAttribute('aShadow', new THREE.BufferAttribute(sampled.shadows, 1));
      geometry.setAttribute('aReliefZ', new THREE.BufferAttribute(sampled.reliefZs, 1));

      touchTexture = new THREE.CanvasTexture(wakeCanvas);
      touchTexture.minFilter = THREE.LinearFilter;
      touchTexture.magFilter = THREE.LinearFilter;

      material = new THREE.ShaderMaterial({
        vertexShader: PARTICLE_VERTEX_SHADER,
        fragmentShader: PARTICLE_FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 },
          uIntro: { value: introDurationSec <= 0 ? 1 : 0 },
          uPixelRatio: { value: dpr },
          uPointSize: { value: pointSize },
          uNoiseScale: { value: noiseScale },
          uCurlSpeed: { value: curlSpeed },
          uScatterStrength: { value: scatterStrength },
          uPlaneSize: { value: new THREE.Vector2(PLANE_SIZE, PLANE_SIZE) },
          uPointer: { value: new THREE.Vector2(0, 0) },
          uPointerStrength: { value: 0 },
          uTilt: { value: new THREE.Vector2(0, 0) },
          uTouchTexture: { value: touchTexture },
        },
      });

      scene.add(new THREE.Points(geometry, material));
      syncSize();

      const clock = new THREE.Clock();
      const tick = () => {
        rafId = 0;
        if (disposed || !renderer || !material || !touchTexture) return;
        const elapsed = clock.getElapsedTime();

        const targetStrength = pointer.active ? 1 : 0;
        pointer.strength += (targetStrength - pointer.strength) * pointerLerp;

        const targetTiltX = pointer.active ? (pointer.normX - 0.5) * 0.35 : 0;
        const targetTiltY = pointer.active ? (pointer.normY - 0.5) * 0.3 : 0;
        pointer.tiltX += (targetTiltX - pointer.tiltX) * 0.06;
        pointer.tiltY += (targetTiltY - pointer.tiltY) * 0.06;

        const introDone = introDurationSec <= 0 || elapsed >= introDurationSec;
        const wakeActive = performance.now() - lastWakeMs < WAKE_IDLE_MS;
        const settling =
          !introDone ||
          pointer.active ||
          wakeActive ||
          pointer.strength > 0.005 ||
          Math.abs(pointer.tiltX) > 0.002 ||
          Math.abs(pointer.tiltY) > 0.002;

        if (wakeCtx) {
          if (settling) {
            wakeCtx.fillStyle = `rgba(128, 128, 0, ${wakeDecay})`;
          } else {
            wakeCtx.fillStyle = 'rgb(128, 128, 0)';
            pointer.strength = 0;
            pointer.tiltX = 0;
            pointer.tiltY = 0;
          }
          wakeCtx.fillRect(0, 0, TOUCH_TEX_SIZE, TOUCH_TEX_SIZE);
          touchTexture.needsUpdate = true;
        }

        material.uniforms.uTime!.value = elapsed;
        material.uniforms.uIntro!.value =
          introDurationSec <= 0 ? 1 : Math.min(1, elapsed / introDurationSec);
        (material.uniforms.uPointer!.value as ThreeTypes.Vector2).set(pointer.x, pointer.y);
        material.uniforms.uPointerStrength!.value = pointer.strength;
        (material.uniforms.uTilt!.value as ThreeTypes.Vector2).set(pointer.tiltX, pointer.tiltY);

        renderer.render(scene, camera);
        if (settling) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      ensureLoop = () => {
        if (!disposed && rafId === 0) {
          rafId = window.requestAnimationFrame(tick);
        }
      };

      setWebglReady(true);
      tick();
    };
    img.onerror = () => {
      if (!disposed) setFallbackUri(uri);
    };
    img.src = uri;

    return () => {
      disposed = true;
      if (rafId) window.cancelAnimationFrame(rafId);
      host.removeEventListener('pointermove', onPointerMove);
      host.removeEventListener('pointerdown', onPointerDown);
      host.removeEventListener('pointerleave', onPointerLeave);
      resizeObserver?.disconnect();
      geometry?.dispose();
      material?.dispose();
      touchTexture?.dispose();
      renderer?.dispose();
    };
  }, [
    uri,
    backgroundMode,
    sampleGrid,
    pointSize,
    scatterStrength,
    curlSpeed,
    noiseScale,
    wakeDecay,
    wakeRadius,
    pointerLerp,
    introDurationSec,
    zDepth,
    includeGroundShadow,
    resolvedCutoff,
    baseCameraZ,
  ]);

  if (fallbackUri) {
    return (
      <div
        data-testid={testID}
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: resolvedBg,
        }}
      >
        <img
          src={fallbackUri}
          alt="Logo"
          style={{ width: '78%', height: '78%', objectFit: 'contain' }}
        />
      </div>
    );
  }

  return (
    <div
      data-testid={testID}
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        backgroundColor: resolvedBg,
        touchAction: 'none',
        cursor: 'grab',
        userSelect: 'none',
      }}
    >
      {!webglReady && uri ? (
        <img
          src={uri}
          alt="Logo"
          style={{
            position: 'absolute',
            inset: 0,
            margin: 'auto',
            width: '78%',
            height: '78%',
            objectFit: 'contain',
            pointerEvents: 'none',
          }}
        />
      ) : null}
      <div
        ref={hostRef}
        style={{
          width: '100%',
          height: '100%',
        }}
      />
    </div>
  );
}
