# `particle-logo-disintegration` — Agent Skill

A reusable, `$0` open-source AI Agent Skill (`SKILL.md`) that converts **any normal 2D raster logo or image** (PNG, JPG, WebP—on white, dark, or transparent backgrounds) into a studio-grade **60fps Three.js + GLSL 3D Simplex Curl-Noise Particle Disintegration** hero component (inspired by **Igloo Inc.** and `shuhari04/memory-signal-threejs`).

Works across **React Web (`Next.js`, `Vite`, `Expo Web`)**, **React Native (`iOS` & `Android` via `WebView`)**, and **vanilla HTML5**.

---

## Quick Install for Any AI Coding Agent

### Option A — `skills` CLI (Antigravity, Claude Code, Cursor, Codex)
```bash
npx skills add rsy373/Image-disintegration-effect
```

### Option B — Clone Directly into Workspace `.agents/skills/`
```bash
git clone https://github.com/rsy373/Image-disintegration-effect.git .agents/skills/particle-logo-disintegration
```

Once placed in `.agents/skills/particle-logo-disintegration/`, your agent automatically discovers `SKILL.md` and can apply the effect to any logo image on command.

---

## Live Interactive Demo

Try the particle disintegration effect on the Relief 3D **"R"** logo right in your browser (move your cursor or drag across the logo):

<a href="https://raw.githack.com/rsy373/Image-disintegration-effect/84ab16316315aec027b84baafd117444ad7f7cc6/examples/standalone-preview.html" target="_blank" rel="noopener noreferrer"><strong>Launch Live Demo →</strong></a>

*(Tip: `Cmd+Click` / middle-click on GitHub if your browser opens links in the same tab, since GitHub's Markdown sanitizer strips `target="_blank"`. Or if you have GitHub Pages enabled on `main`, open `https://rsy373.github.io/Image-disintegration-effect/examples/standalone-preview.html`.)*

---

## Repository Contents (Minimal 9-File Footprint)

| Path | Purpose |
| :--- | :--- |
| [`SKILL.md`](./SKILL.md) | Primary Agent Skill runbook: 4-step workflow, complete tunable parameter matrix, and the **8 Hard-Won Visual & Performance Invariants**. |
| [`scripts/inspect_logo_image.py`](./scripts/inspect_logo_image.py) | Zero-dependency Python luminance & silhouette-fringe profiler (`python3 scripts/inspect_logo_image.py your-logo.png`). |
| [`examples/original-logo-r.jpg`](./examples/original-logo-r.jpg) | Original `1024×1024` 3D Relief **"R"** raster input logo with oval pedestal shadow on `#FFFFFF`. |
| [`examples/standalone-preview.html`](./examples/standalone-preview.html) | Single-file, zero-build live HTML5 + Three.js interactive showcase of the final Relief hero. |
| [`examples/particleLogoShaders.ts`](./examples/particleLogoShaders.ts) | Production GLSL 3D Simplex `curlNoise` vertex/fragment shaders and `ParticleLogoHeroProps` TypeScript types. |
| [`examples/ParticleLogoHero.web.tsx`](./examples/ParticleLogoHero.web.tsx) | Production Web component (`Next.js` / `Vite` / `Expo Web`) supporting `'light'`, `'dark'`, and `'alpha'` matte modes. |
| [`examples/ParticleLogoHero.native.tsx`](./examples/ParticleLogoHero.native.tsx) | Production React Native (`iOS` / `Android`) touch-reactive WebGL `WebView` twin. |
| [`examples/WelcomeHeroExample.tsx`](./examples/WelcomeHeroExample.tsx) | Production centered Hero layout demonstrating exact vertical spacing between the particle stage, title/subtitle, and bottom CTA card. |

---

## Key Tunable Props

```tsx
<ParticleLogoHero
  imageSrc="/logo.png"
  backgroundMode="light"      // 'light' (#FFF matte) | 'dark' (#000 matte) | 'alpha' (PNG)
  sampleGrid={360}            // 360 (fast 60fps default, ~50k GPU particles) .. 2260 (ultra-dense)
  pointSize={2.6}             // Scale inversely with sampleGrid (~2.6 at 360; ~1.05 at 2260)
  scatterStrength={0.40}      // 0.20 (subtle) .. 0.40 (balanced Igloo feel) .. 0.75+ (wide shatter)
  curlSpeed={0.25}            // Temporal speed of 3D curl-noise vortices
  noiseScale={2.35}           // Spatial vortex frequency
  wakeDecay={0.11}            // Reform/spring-back speed (0.11 ~= 0.9s reform; 0.075 ~= 1.4s)
  wakeRadius={0.10}           // Cursor/finger wake brush size
  introDurationSec={1.35}     // Initial coalescence animation duration
  zDepth={0.06}               // 3D volumetric depth during intro & scatter (resting Z is strictly 0)
  includeGroundShadow={true}  // Preserve soft pedestal shadow on white backgrounds
/>
```
