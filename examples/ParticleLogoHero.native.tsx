import React, { useMemo } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { WebView, type WebViewProps } from 'react-native-webview';
import {
  PARTICLE_FRAGMENT_SHADER,
  PARTICLE_VERTEX_SHADER,
  type ParticleLogoHeroProps,
} from './particleLogoShaders';

const NativeWebView = WebView as unknown as React.ComponentType<
  WebViewProps & { ref?: React.Ref<WebView> }
>;

export function ParticleLogoHero({
  imageSrc,
  sampleGrid = 260,
  pointSize = 2.8,
  scatterStrength = 0.4,
  curlSpeed = 0.25,
  noiseScale = 2.35,
  wakeDecay = 0.11,
  wakeRadius = 0.1,
  pointerLerp = 0.1,
  introDurationSec = 1.35,
  zDepth = 0.06,
  includeGroundShadow = true,
  bgCutoffLum = 243,
  baseCameraZ = 2.75,
  stageBackground = '#FFFFFF',
  testID,
}: ParticleLogoHeroProps) {
  const resolvedUri = useMemo(() => {
    if (!imageSrc) return '';
    if (typeof imageSrc === 'string') return imageSrc;
    return Image.resolveAssetSource(imageSrc as number)?.uri ?? '';
  }, [imageSrc]);

  const html = useMemo(() => {
    const safeUri = JSON.stringify(resolvedUri);
    const vShader = JSON.stringify(PARTICLE_VERTEX_SHADER);
    const fShader = JSON.stringify(PARTICLE_FRAGMENT_SHADER);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no" />
  <style>
    html, body, #stage { margin: 0; padding: 0; width: 100%; height: 100%; background: ${stageBackground}; overflow: hidden; touch-action: none; }
  </style>
</head>
<body>
  <div id="stage"></div>
  <script type="module">
    import * as THREE from 'https://unpkg.com/three@0.174.0/build/three.module.js';

    const stage = document.getElementById('stage');
    const imgUri = ${safeUri};
    const includeShadow = ${includeGroundShadow ? 'true' : 'false'};
    const GRID = ${Number(sampleGrid)};
    const PLANE = 1.9;
    const TEX_SIZE = 128;
    const WAKE_IDLE_MS = 2200;

    const wakeCanvas = document.createElement('canvas');
    wakeCanvas.width = TEX_SIZE;
    wakeCanvas.height = TEX_SIZE;
    const wakeCtx = wakeCanvas.getContext('2d');
    wakeCtx.fillStyle = 'rgb(128,128,0)';
    wakeCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);

    const ptr = { x: 0, y: 0, nx: 0.5, ny: 0.5, pnx: 0.5, pny: 0.5, active: false, strength: 0, tx: 0, ty: 0, lastWake: 0 };
    let ensureLoop = null;

    function stamp(nx, ny, vx, vy, boost) {
      const cx = nx * TEX_SIZE;
      const cy = (1 - ny) * TEX_SIZE;
      const r = TEX_SIZE * ${Number(wakeRadius)};
      const rc = Math.round(THREE.MathUtils.clamp(0.5 + vx * 0.5, 0, 1) * 255);
      const gc = Math.round(THREE.MathUtils.clamp(0.5 + vy * 0.5, 0, 1) * 255);
      const g = wakeCtx.createRadialGradient(cx, cy, 0, cx, cy, r);
      g.addColorStop(0, 'rgba(' + rc + ',' + gc + ',255,' + Math.min(0.65, boost) + ')');
      g.addColorStop(1, 'rgba(128,128,0,0)');
      wakeCtx.fillStyle = g;
      wakeCtx.beginPath();
      wakeCtx.arc(cx, cy, r, 0, Math.PI * 2);
      wakeCtx.fill();
    }

    function onMove(clientX, clientY, boost) {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = THREE.MathUtils.clamp((clientX - rect.left) / rect.width, 0, 1);
      const ny = THREE.MathUtils.clamp(1 - (clientY - rect.top) / rect.height, 0, 1);
      const vx = THREE.MathUtils.clamp((nx - ptr.pnx) * 14, -1, 1);
      const vy = THREE.MathUtils.clamp((ny - ptr.pny) * 14, -1, 1);
      ptr.pnx = ptr.nx; ptr.pny = ptr.ny; ptr.nx = nx; ptr.ny = ny;
      ptr.x = (nx - 0.5) * PLANE; ptr.y = (ny - 0.5) * PLANE; ptr.active = true;
      ptr.lastWake = performance.now();
      stamp(nx, ny, vx, vy, Math.max(0.18, Math.min(0.85, Math.hypot(vx, vy) * 0.55 + boost)));
      if (ensureLoop) ensureLoop();
    }

    stage.addEventListener('pointermove', (e) => onMove(e.clientX, e.clientY, 0.14), { passive: true });
    stage.addEventListener('pointerdown', (e) => onMove(e.clientX, e.clientY, 0.32), { passive: true });
    stage.addEventListener('pointerleave', () => { ptr.active = false; }, { passive: true });

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = GRID; c.height = GRID;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, GRID, GRID);
      ctx.drawImage(img, 0, 0, GRID, GRID);
      const data = ctx.getImageData(0, 0, GRID, GRID).data;
      const lum = new Float32Array(GRID * GRID);
      for (let i = 0; i < GRID * GRID; i++) {
        const o = i * 4;
        lum[i] = data[o] * 0.299 + data[o + 1] * 0.587 + data[o + 2] * 0.114;
      }

      const pos = [], col = [], alp = [], edg = [], sed = [], shd = [], rlz = [];
      const span = Math.max(2, Math.round((GRID / 1024) * 3));
      const zDepth = ${Number(zDepth)};
      for (let y = 0; y < GRID; y++) {
        for (let x = 0; x < GRID; x++) {
          const i = y * GRID + x, o = i * 4, l = lum[i];
          if (data[o + 3] < 25 || l > ${Number(bgCutoffLum)}) continue;
          const xL = Math.max(0, x - span), xR = Math.min(GRID - 1, x + span);
          const yU = Math.max(0, y - span), yD = Math.min(GRID - 1, y + span);
          const minN = Math.min(lum[y * GRID + xL], lum[y * GRID + xR], lum[yU * GRID + x], lum[yD * GRID + x]);
          const maxN = Math.max(lum[y * GRID + xL], lum[y * GRID + xR], lum[yU * GRID + x], lum[yD * GRID + x]);
          const isFringe = minN < 110 && maxN > 165 && l > minN + 16;
          const isSh = !isFringe && l > 215;
          if (isSh && !includeShadow) continue;
          let r = data[o] / 255, g = data[o + 1] / 255, b = data[o + 2] / 255, a = 1.0;
          if (isFringe) {
            const dt = minN / 255;
            r = dt; g = dt; b = dt;
            a = Math.max(0.05, Math.min(1.0, ((maxN - l) / Math.max(maxN - minN, 1)) * 0.65));
          } else if (isSh) {
            a = Math.min(0.55, (245 - l) / 36);
          }
          const ef = isSh ? 0.0 : (maxN > 228 ? 1.0 : 0.0);
          const s = Math.abs(Math.sin(x * 12.9898 + y * 78.233) * 43758.5453) % 1;
          const nl = 1 - Math.min(1, l / 215);
          pos.push((x / (GRID - 1) - 0.5) * PLANE, (0.5 - y / (GRID - 1)) * PLANE, 0);
          col.push(r, g, b); alp.push(a); edg.push(ef); sed.push(s); shd.push(isSh ? 1 : 0);
          rlz.push(isSh ? -zDepth * 0.2 : (0.25 + nl * 0.75) * zDepth);
        }
      }

      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(dpr);
      renderer.setSize(stage.clientWidth || 300, stage.clientHeight || 300, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      stage.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const aspect = (stage.clientWidth || 1) / (stage.clientHeight || 1);
      const camera = new THREE.PerspectiveCamera(34, aspect, 0.1, 20);
      camera.position.set(0, 0, ${Number(baseCameraZ)} / Math.min(1, aspect));

      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
      geo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alp, 1));
      geo.setAttribute('aEdgeFactor', new THREE.Float32BufferAttribute(edg, 1));
      geo.setAttribute('aSeed', new THREE.Float32BufferAttribute(sed, 1));
      geo.setAttribute('aShadow', new THREE.Float32BufferAttribute(shd, 1));
      geo.setAttribute('aReliefZ', new THREE.Float32BufferAttribute(rlz, 1));

      const touchTex = new THREE.CanvasTexture(wakeCanvas);
      const mat = new THREE.ShaderMaterial({
        vertexShader: ${vShader},
        fragmentShader: ${fShader},
        transparent: true,
        depthWrite: false,
        blending: THREE.NormalBlending,
        uniforms: {
          uTime: { value: 0 }, uIntro: { value: 0 }, uPixelRatio: { value: dpr },
          uPointSize: { value: ${Number(pointSize)} }, uNoiseScale: { value: ${Number(noiseScale)} },
          uCurlSpeed: { value: ${Number(curlSpeed)} }, uScatterStrength: { value: ${Number(scatterStrength)} },
          uPlaneSize: { value: new THREE.Vector2(PLANE, PLANE) }, uPointer: { value: new THREE.Vector2(0, 0) },
          uPointerStrength: { value: 0 }, uTilt: { value: new THREE.Vector2(0, 0) }, uTouchTexture: { value: touchTex }
        }
      });

      scene.add(new THREE.Points(geo, mat));
      const clock = new THREE.Clock();
      let rafId = 0;
      function loop() {
        rafId = 0;
        const t = clock.getElapsedTime();
        ptr.strength += ((ptr.active ? 1 : 0) - ptr.strength) * ${Number(pointerLerp)};
        ptr.tx += ((ptr.active ? (ptr.nx - 0.5) * 0.35 : 0) - ptr.tx) * 0.06;
        ptr.ty += ((ptr.active ? (ptr.ny - 0.5) * 0.3 : 0) - ptr.ty) * 0.06;
        const introDone = ${Number(introDurationSec)} <= 0 || t >= ${Number(introDurationSec)};
        const settling = !introDone || ptr.active || (performance.now() - ptr.lastWake < WAKE_IDLE_MS) || ptr.strength > 0.005 || Math.abs(ptr.tx) > 0.002 || Math.abs(ptr.ty) > 0.002;
        if (settling) {
          wakeCtx.fillStyle = 'rgba(128,128,0,${Number(wakeDecay)})';
        } else {
          wakeCtx.fillStyle = 'rgb(128,128,0)';
          ptr.strength = 0; ptr.tx = 0; ptr.ty = 0;
        }
        wakeCtx.fillRect(0, 0, TEX_SIZE, TEX_SIZE);
        touchTex.needsUpdate = true;
        mat.uniforms.uTime.value = t;
        mat.uniforms.uIntro.value = ${Number(introDurationSec)} <= 0 ? 1 : Math.min(1, t / ${Number(introDurationSec)});
        mat.uniforms.uPointer.value.set(ptr.x, ptr.y);
        mat.uniforms.uPointerStrength.value = ptr.strength;
        mat.uniforms.uTilt.value.set(ptr.tx, ptr.ty);
        renderer.render(scene, camera);
        if (settling) rafId = requestAnimationFrame(loop);
      }
      ensureLoop = () => { if (!rafId) rafId = requestAnimationFrame(loop); };
      loop();
    };
    img.src = imgUri;
  </script>
</body>
</html>`;
  }, [
    resolvedUri,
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
    bgCutoffLum,
    baseCameraZ,
    stageBackground,
  ]);

  return (
    <View style={[styles.container, { backgroundColor: stageBackground }]} testID={testID}>
      <NativeWebView
        source={{ html }}
        style={[styles.webview, { backgroundColor: stageBackground }]}
        scrollEnabled={false}
        bounces={false}
        javaScriptEnabled
        originWhitelist={['*']}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    height: '100%',
    overflow: 'hidden',
  },
  webview: {
    flex: 1,
  },
});
