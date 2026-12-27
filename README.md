# Text-to-CAD 🧊

> 🌐 **English** · [Leia em Português (PT-BR)](README.pt-BR.md) · 🚀 **[Live Demo (Cloudflare Workers)](https://text-to-cad.text-to-cad.workers.dev)**

[![Live Demo](https://img.shields.io/badge/Live_Demo-text--to--cad.workers.dev-f97316.svg?style=for-the-badge&logo=cloudflare&logoColor=white)](https://text-to-cad.text-to-cad.workers.dev)
[![Status](https://img.shields.io/badge/Release-v1.1_Braun_Studio-f97316.svg?style=for-the-badge)](docs/architecture/visao-geral.md)
[![Unit Tests](<https://img.shields.io/badge/Unit_Tests-253_Passed_(94%25+_Cov)-10b981.svg?style=for-the-badge>)](tests/)
[![E2E](https://img.shields.io/badge/Playwright_E2E-6%2F6_Passed-10b981.svg?style=for-the-badge)](e2e/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg?style=for-the-badge&logo=typescript&logoColor=white)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](package.json)
[![Three.js / R3F](https://img.shields.io/badge/3D-React_Three_Fiber_%2B_manifold--3d-000000?logo=threedotjs)](package.json)
[![Gemini](https://img.shields.io/badge/AI-Gemini_Structured_Outputs-4285F4?logo=googlegemini&logoColor=white)](src/ai/)
[![Cloudflare Workers](https://img.shields.io/badge/Proxy-Cloudflare_Worker-F38020?logo=cloudflare&logoColor=white)](wrangler.toml)

**Natural-language to parametric 3D CAD engine in the browser — deterministic CSG geometry, interactive Three.js viewport, and verified binary `.stl` / `.scad` export.**

---

## ⚡ TL;DR — Why This Exists

Asking an LLM to write raw OpenSCAD code or raw triangle meshes produces broken geometry, non-manifold edges, and security risks. **Text-to-CAD enforces a deterministic compiler boundary**:

- **Structured CSG Intermediate Representation (IR):** Gemini outputs only a strict JSON CSG tree validated by **Zod** (`validateIR`, `MAX_NODES = 200`, mm, Z-up) with an automated self-repair loop (up to `2` retries passing `IRIssue[]` diagnostics back to the model).
- **WASM CAD Kernel in a Web Worker:** Geometry is evaluated off the main thread by **manifold-3d** (`10s` timeout, `AbortSignal` cancellation, zero-copy transferable `MeshData`) and exported as verified binary `.stl` (`84 + 50 * triCount` bytes), deterministic `.scad`, or `.json`.
- **Hardened AI Proxy & Secret Hygiene:** Server-side `/api/gemini` proxy (Vite dev middleware + Cloudflare Worker with fail-closed CORS, `150 KB` stream cap, and sliding-window rate limiting) + optional **BYOK** strictly isolated in `sessionStorage` + pre-commit & CI secret scanning (`check:secrets` + `gitleaks`).
- **Verified Engineering Rigor:** **253 unit tests (22 suites)**, **94.85% statement / 96.75% line coverage**, **6/6 Playwright E2E tests** (desktop & mobile), TypeScript `strict`, and ADRs ([`ADR-001`](docs/adr/ADR-001-stack.md), [`ADR-002`](docs/adr/ADR-002-ir-contrato.md)).

---

## 🏗️ Architecture & Deterministic Pipeline

```mermaid
flowchart LR
  UI["React 19 + Zustand/Immer<br/>(src/app/)"] -->|"POST /api/gemini"| Proxy
  Presets["4 Parametric Presets<br/>(src/presets/)"] --> UI
  AI["Gemini Client + Repair Loop<br/>(src/ai/)"] -->|"JSON + validateIR (Zod)"| UI
  UI -->|"Validated CSG IR"| Kernel["Web Worker manifold-3d<br/>(src/kernel/)"]
  UI -->|"IR"| SCAD["OpenSCAD Emitter<br/>(src/core/scad/)"]
  Kernel -->|"Zero-Copy MeshData"| VP["3D Viewport R3F<br/>(src/viewer/)"]
  Kernel -->|"MeshData"| Export["Binary .stl / .scad / .json<br/>(src/export/)"]
  subgraph Proxy["Hardened Proxy (/api/gemini)"]
    Dev["Vite Middleware (server/dev-proxy.ts)"]
    CF["Cloudflare Worker (server/worker.ts)"]
  end
  Proxy -->|"Server-only GEMINI_API_KEY"| Gemini["Google Gemini API"]
```

---

## ✨ Key v1 Capabilities

- **Braun Machining Orange 4-Screen Workspace (`src/app/`, `src/components/ui/`):** Industrial dark-graphite design (`#0B0C0E` / `#14161A` / `#F97316`, `Space Grotesk` + `JetBrains Mono`) split into 4 focused screens — **Modelar** (`/`), **Biblioteca Open-Source** (`/biblioteca`), **Estúdio 3D** (`/visualizacao` with `20%`/`50%`/`100%` PLA weight estimator & slide-out parameter drawer), and **Código & STL** (`/codigo`) — plus `/lab` and a thumb-zone mobile bottom bar (`390×844`).
- **Open-Source CAD Library (`src/presets/`, `src/app/githubLibrary.ts` — 0 AI tokens):** **12 parametric models** (4 canonical presets + 8 mechanical parts inspired by `BOSL2`, `MCAD`, `Voron-2`, and `NopSCADlib`: NEMA 17 Mount, Spur Gear, Hex Nut, 2020 T-Slot Bracket, Pulley Wheel, Cable Clip, Pipe Adapter, Mounting Plate) plus curated & live public GitHub OpenSCAD repository search with strict `https://github.com/` URL validation and offline fallback.
- **AI Prompt Engine (`src/ai/`, `server/`):** Gemini JSON Mode (`gemini-3.5-flash-lite` default, verified **10/10** on 1st try in `npm run eval:ai`), anti-prompt-injection system prefix, concurrency/rate limits (`1` active, `10/min`), `30s` timeout, 2-step `IRIssue[]` repair loop, and `sessionStorage`-scoped BYOK.
- **3D Viewport & `/lab` Route (`src/viewer/`, `src/app/`):** Z-up coordinate system, 4 render modes (_Solid_, _Wireframe_, _Clay_, _X-Ray_), millimetric grid, projected X/Y/Z dimensions, volume (`cm³`), triangle count, and side-by-side inspection on `/lab`.
- **Verified Exports (`src/export/`):** Validated binary `.stl` (`80`-byte header + `50` bytes/triangle), deterministic `.scad`, and raw `.json` IR.
- **Productivity & Accessibility (`src/app/`, `src/i18n/`):** Immutable `zustand` + `immer` store, Undo/Redo (`Ctrl+Z` / `Ctrl+Shift+Z`), `localStorage` history (up to `20` models with key redaction), WAI-ARIA tabs & keyboard focus management, skip link, and centralized PT-BR UI dictionary (`src/i18n/pt-BR.ts`).

---

## 🚀 Running Locally

Requires **Node.js 22+**.

```bash
npm install
npm run dev          # http://localhost:5173 (Modelar, /biblioteca, /visualizacao, /codigo, /lab)
npm test             # 253 unit tests across 22 suites (Vitest)
npm run coverage     # >=80% coverage gate (94%+ achieved)
npm run e2e          # 6 Playwright E2E tests (run: npx playwright install chromium)
npm run lint && npm run typecheck && npm run build
```

---

## 🔐 Gemini API Key & Security Invariants

API credentials **never** enter the repository or browser bundle:

1. **Local `.env.local`:** Copy `.env.example` to `.env.local` (git-ignored) and set `GEMINI_API_KEY`. Never use `VITE_` prefixes for secrets.
2. **UI BYOK Mode:** Open _Chave própria (BYOK)_ in the left panel; the key stays strictly in tab `sessionStorage` and travels only in the `x-user-key` header to `/api/gemini`.
3. **Reference AI Eval (10 Prompts):** With `GEMINI_API_KEY` in `.env.local`:
   ```bash
   npm run eval:ai
   ```
4. **CI & Hook Guards:** `.githooks/` pre-commit and CI (`npm run check:secrets`, `dist/` bundle scan, and `gitleaks`) block any secret leakage.

---

## ☁️ Deployment (Cloudflare Workers + Static Assets)

Unified single deployment serving both the React SPA (`dist/`, including `/biblioteca`, `/visualizacao`, `/codigo`, `/lab`) and the hardened `/api/gemini` + `/api/health` proxy on the **same HTTPS origin** via [`wrangler.toml`](wrangler.toml) and [`server/worker.ts`](server/worker.ts):

```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

> **Note:** Same-origin browser requests are allowed automatically; set `npx wrangler secret put ALLOWED_ORIGINS` only if an additional frontend origin needs CORS access. You can also connect this repository directly in **Cloudflare Dashboard → Workers & Pages → Import a repository** (`Build command: npm run build`, `Deploy command: npx wrangler deploy`).

---

## 📂 Repository Layout

```text
src/core/      Frozen IR contract, Zod schema, validation guardrails & OpenSCAD emitter
src/kernel/    WASM CSG evaluation via manifold-3d in isolated Web Worker
src/viewer/    React Three Fiber 3D viewport (Z-up, 4 render modes, dimensions)
src/presets/     12 parametric CAD models (4 canonical + 8 open-source catalog) & clamping
src/components/  Braun UI primitives (Button, Badge, Card, Input via CVA + tailwind-merge)
src/export/    Binary .stl, .scad, and .json exporters
src/ai/        Gemini client, adapted schema, prompts, rate limiter & BYOK
server/        Hardened /api/gemini proxy (Vite dev middleware + Cloudflare Worker)
src/app/       React 19 shell, Zustand/Immer store, localStorage history & /lab route
src/i18n/      Centralized PT-BR interface dictionary
docs/          Architecture overview & ADRs (ADR-001, ADR-002)
```

---

## 📄 License

Distributed under the **MIT** license. See [`LICENSE`](LICENSE) for details.
