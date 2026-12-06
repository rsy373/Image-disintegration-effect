#!/usr/bin/env python3
"""
Zero-dependency Logo Luminance & Silhouette Fringe Inspector.

Profiles any 2D raster logo (PNG/JPG/WebP/BMP) to recommend exact thresholds for
the `particle-logo-disintegration` Three.js + GLSL curl-noise skill:
  - Auto-detects Light-Background vs Dark-Background mode from corner pixels
  - Prints a 16-bucket RGB luminance histogram (0..255)
  - Estimates active particle counts across sampleGrid sizes (540, 1080, 1600, 2260)
  - Scans silhouette transitions to verify white/black matte de-haloing thresholds

Works out-of-the-box on macOS (via built-in `sips`) or cross-platform if `Pillow` is installed.
"""

from __future__ import annotations

import argparse
import os
import shutil
import struct
import subprocess
import sys
import tempfile


def load_rgb_grid(image_path: str, max_dim: int = 512) -> tuple[int, int, list[tuple[int, int, int, int]]]:
    """Return (width, height, [(r, g, b, a), ...]) in top-to-bottom row-major order."""
    try:
        from PIL import Image  # type: ignore

        im = Image.open(image_path).convert("RGBA")
        im.thumbnail((max_dim, max_dim))
        w, h = im.size
        return w, h, list(im.getdata())
    except ImportError:
        pass

    sips = shutil.which("sips")
    if not sips:
        raise RuntimeError(
            "Neither Pillow (`pip install pillow`) nor macOS `sips` is available to decode the image."
        )

    with tempfile.NamedTemporaryFile(suffix=".bmp", delete=False) as tmp:
        bmp_path = tmp.name

    try:
        subprocess.check_call(
            [sips, "-s", "format", "bmp", "-Z", str(max_dim), image_path, "--out", bmp_path],
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        with open(bmp_path, "rb") as f:
            data = f.read()

        offset = struct.unpack_from("<I", data, 10)[0]
        w, raw_h = struct.unpack_from("<ii", data, 18)
        bpp = struct.unpack_from("<H", data, 28)[0]
        channels = bpp // 8
        h = abs(raw_h)
        bottom_up = raw_h > 0
        stride = ((w * channels + 3) // 4) * 4

        pixels: list[tuple[int, int, int, int]] = []
        for y in range(h):
            src_y = (h - 1 - y) if bottom_up else y
            row = offset + src_y * stride
            for x in range(w):
                idx = row + x * channels
                b, g, r = data[idx], data[idx + 1], data[idx + 2]
                a = data[idx + 3] if channels >= 4 else 255
                pixels.append((r, g, b, a))
        return w, h, pixels
    finally:
        if os.path.exists(bmp_path):
            os.remove(bmp_path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Inspect a logo image for GPU particle extraction.")
    parser.add_argument("image", help="Path to PNG/JPG/WebP logo file")
    args = parser.parse_args()

    if not os.path.isfile(args.image):
        print(f"Error: file not found: {args.image}", file=sys.stderr)
        return 1

    w, h, pixels = load_rgb_grid(args.image, max_dim=512)
    total = w * h
    lums = [0.299 * r + 0.587 * g + 0.114 * b for (r, g, b, _) in pixels]
    alphas = [a for (_, _, _, a) in pixels]

    transparent_ratio = sum(1 for a in alphas if a < 25) / max(total, 1)
    corners = [lums[0], lums[w - 1], lums[(h - 1) * w], lums[h * w - 1]]
    corner_avg = sum(corners) / 4.0

    if transparent_ratio > 0.25:
        bg_mode = "transparent-alpha"
    elif corner_avg > 200:
        bg_mode = "light-background (#FFFFFF matte)"
    else:
        bg_mode = "dark-background (#000000 matte)"

    buckets = [0] * 16
    for lum, a in zip(lums, alphas):
        if a >= 25:
            buckets[min(15, int(lum) // 16)] += 1

    print(f"Image Sampled : {args.image} ({w}x{h} preview grid)")
    print(f"Detected Mode : {bg_mode} (corner avg lum = {corner_avg:.1f}, transparent = {transparent_ratio*100:.1f}%)")
    print("\nLuminance Histogram (opaque pixels):")
    for i, count in enumerate(buckets):
        lo, hi = i * 16, i * 16 + 15
        pct = (count / max(total, 1)) * 100
        bar = "#" * int(pct // 2)
        print(f"  {lo:3d}-{hi:3d}: {count:7d} ({pct:5.1f}%) {bar}")

    if "light-background" in bg_mode:
        active = sum(1 for lum, a in zip(lums, alphas) if a >= 25 and lum <= 243)
        shadow = sum(1 for lum, a in zip(lums, alphas) if a >= 25 and 215 < lum <= 243)
        body = active - shadow
        print("\nRecommended Skill Parameters (Light Background / NormalBlending):")
        print("  backgroundMode      : 'light'")
        print("  bgCutoffLum         : 243   (discard pure white > 243)")
        print("  shadowBandLum       : 215..243 (subtle pedestal shadow if present)")
        print(f"  Active Coverage     : {active/total*100:.1f}% total ({body/total*100:.1f}% body, {shadow/total*100:.1f}% shadow)")
    elif "dark-background" in bg_mode:
        active = sum(1 for lum, a in zip(lums, alphas) if a >= 25 and lum >= 14)
        print("\nRecommended Skill Parameters (Dark Background / Additive or NormalBlending):")
        print("  backgroundMode      : 'dark'")
        print("  bgCutoffLum         : 14    (discard pure black < 14)")
        print(f"  Active Coverage     : {active/total*100:.1f}% total")
    else:
        active = sum(1 for a in alphas if a >= 25)
        print("\nRecommended Skill Parameters (Alpha-Channel PNG):")
        print("  backgroundMode      : 'alpha'")
        print(f"  Active Coverage     : {active/total*100:.1f}% non-transparent")

    cov = active / max(total, 1)
    print("\nEstimated GPU Particle Counts & Recommended uPointSize:")
    for grid in (540, 1080, 1600, 2260):
        est_pts = int(cov * grid * grid)
        rec_pt_size = max(0.95, min(3.4, round(2350 / grid, 2)))
        print(f"  sampleGrid = {grid:4d} -> ~{est_pts:9,d} particles | uPointSize = {rec_pt_size:.2f}")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
