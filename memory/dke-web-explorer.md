---
name: dke-web-explorer
description: DKE web explorer project - static Vite+React+TS app showing technology graphs with facts/claims/verdicts from GitHub repos
metadata:
  type: project
---

Building the web explorer frontend for Developer Knowledge Engine (DKE). The app reads public GitHub repos and builds a technology graph with FACT edges (deterministic from manifests) and CLAIM edges (LLM-extracted with quotes). Claims get verdicts: supported, unsupported, contradicted, unverifiable, undocumented.

**Why:** The core product moment is clicking a relationship and seeing THE QUOTE, THE VERDICT, and THE EXACT FILE AND LINE with a GitHub link.

**How to apply:** All design decisions serve that core moment. Tool aesthetic, not marketing. No hero sections, no AI branding. Apple HIG principles applied (not copied). Security is non-negotiable - all data is untrusted (XSS fixtures required). Static deploy to GitHub Pages.

Tech: Vite + React + TS (strict), Motion (framer-motion), plain CSS with custom properties, hand-built SVG graph with radial layout. No UI kit, no Tailwind, no graph library.

Web explorer lives in `web/` subfolder, Python backend at repo root.
