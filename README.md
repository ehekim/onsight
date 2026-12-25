# OnSight

Minimalist viewfinder & composition grid camera.

Built around a single-screen Sanzo Wada (`#F4F1EA` paper, `#1F1D1A` graphite) and Braun monoline hairline aesthetic — zero filters, zero LUTs, zero accounts, zero menu bloat.

## Features

- **Composition Guides (Dual-Layer Contrast):**
  - `3:3` — Rule of Thirds
  - `φ` — Golden Ratio Grid (`1 : 1.618`)
  - `Spiral` — 4-way Fibonacci / Golden Spiral (tap again to rotate: `↘`, `↙`, `↖`, `↗`)
  - `Triangles` — Golden Triangles (tap again to flip diagonal)
  - `Cross` — Center optical crosshair
  - `Safe` — Action/title safe margins
  - `Off` — Unobstructed viewfinder
- **Aspect Ratio Masking:** `4:3`, `3:2`, `16:9`, `1:1`, `φ` with soft `#F4F1EA` framing mask.
- **Capture Modes:**
  - **Temiz** (default) — Clean cropped photo without overlay lines.
  - **Çizgili** — Burns only the active composition guide into the saved frame at native resolution.
- **Gallery Output:** Saves full-resolution cropped JPEGs directly to **`DCIM/OnSight`** on Android via `MediaStore`.
- **Desktop / No-Camera Fallback:** Renders a calm `#EAE5D9` empty viewfinder state instead of a black screen so guides and framing remain inspectable.

## Download (APK / Releases)

Prebuilt Android APK binaries are not committed to git; download packaged builds from **[GitHub Releases](https://github.com/ehekim/onsight/releases)** (or from the `Build Android Debug APK` GitHub Actions workflow artifacts).

## Setup & Secrets Note

- OnSight runs 100% locally on-device with **zero API keys, accounts, or cloud secrets** required.
- Local environment/signing/binary files (`.env`, `.dev.vars`, `*.apk`, `*.keystore`) should never be committed to git.

## Development

```bash
npm install
npm run dev
```

## Build & Android (`app-debug.apk`)

```bash
# Build web bundle and sync into Capacitor Android project
npm run cap:sync

# Build debug APK (requires Android SDK / ANDROID_HOME)
npm run android:apk
```

APK output path: `android/app/build/outputs/apk/debug/app-debug.apk`.

## Naming & Build Compatibility Note

The visible product name is **OnSight** (`index.html`, `capacitor.config.ts` `appName`, Android launcher label, and gallery album `DCIM/OnSight`).  
Internal technical identifiers — including Android package ID `app.vizor.camera`, native plugin class `VizorMediaPlugin`, npm package name `vizor`, and local workspace folder `vizor` — are intentionally preserved for now to keep existing Capacitor/Gradle builds intact without breaking references.
