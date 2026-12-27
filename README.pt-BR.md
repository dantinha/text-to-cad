# Text-to-CAD 🧊

> 🌐 [Read in English](README.md) · **Português (PT-BR)** · 🚀 **[Acessar Online (Cloudflare Workers)](https://text-to-cad.text-to-cad.workers.dev)**

[![Demo Online](https://img.shields.io/badge/Demo_Online-text--to--cad.workers.dev-f97316.svg?style=for-the-badge&logo=cloudflare&logoColor=white)](https://text-to-cad.text-to-cad.workers.dev)
[![Status](https://img.shields.io/badge/Release-v1.1_Braun_Studio-f97316.svg?style=for-the-badge)](docs/architecture/visao-geral.md)
[![Testes Unitários](<https://img.shields.io/badge/Testes-253_Aprovados_(94%25+_Cov)-10b981.svg?style=for-the-badge>)](tests/)
[![E2E](https://img.shields.io/badge/Playwright_E2E-6%2F6_Aprovados-10b981.svg?style=for-the-badge)](e2e/)
[![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6.svg?style=for-the-badge&logo=typescript&logoColor=white)](tsconfig.json)
[![Licença: MIT](https://img.shields.io/badge/Licença-MIT-blue.svg?style=for-the-badge)](LICENSE)

[![React 19](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](package.json)
[![Three.js / R3F](https://img.shields.io/badge/3D-React_Three_Fiber_%2B_manifold--3d-000000?logo=threedotjs)](package.json)
[![Gemini](https://img.shields.io/badge/AI-Gemini_Structured_Outputs-4285F4?logo=googlegemini&logoColor=white)](src/ai/)
[![Cloudflare Workers](https://img.shields.io/badge/Proxy-Cloudflare_Worker-F38020?logo=cloudflare&logoColor=white)](wrangler.toml)

**Descreva uma peça em português e gere modelos 3D paramétricos no navegador — geometria CSG determinística, viewport Three.js interativo e exportação `.stl` / `.scad` pronta para impressão 3D.**

---

## ⚡ Resumo Executivo — Por que Este Projeto Existe

Pedir para um LLM gerar malhas de triângulos ou código OpenSCAD direto resulta em geometria quebrada, sólidos não-manifold e riscos de segurança. O **Text-to-CAD impõe uma fronteira determinística de compilador**:

- **IR CSG Validado por Contrato:** O Gemini gera apenas uma árvore CSG estruturada validada por **Zod** (`validateIR`, `MAX_NODES = 200`, mm, Z-up) com loop automático de reparo (até `2` reenvios com diagnósticos `IRIssue[]`).
- **Kernel CAD WASM em Web Worker:** A geometria é avaliada fora da thread principal pelo **manifold-3d** (timeout de `10s`, cancelamento via `AbortSignal`, `MeshData` zero-copy) e exportada como `.stl` binário verificado (`84 + 50 * triCount` bytes), `.scad` determinístico ou `.json`.
- **Proxy Blindado e Higiene de Segredos:** Proxy `/api/gemini` no servidor (middleware Vite em dev + Cloudflare Worker com CORS _fail-closed_, teto de stream de `150 KB` e rate limit) + opção **BYOK** isolada em `sessionStorage` + bloqueio de segredos no pré-commit e CI (`check:secrets` + `gitleaks`).
- **Rigor de Engenharia Verificado:** **253 testes unitários (22 suítes)**, **94,85% de cobertura de statements / 96,75% de lines**, **6/6 testes E2E Playwright** (desktop e mobile), TypeScript `strict` e ADRs ([`ADR-001`](docs/adr/ADR-001-stack.md), [`ADR-002`](docs/adr/ADR-002-ir-contrato.md)).

---

## 🏗️ Arquitetura e Pipeline Determinístico

```mermaid
flowchart LR
  UI["React 19 + Zustand/Immer<br/>(src/app/)"] -->|"POST /api/gemini"| Proxy
  Presets["4 Presets Paramétricos<br/>(src/presets/)"] --> UI
  AI["Cliente Gemini + Reparo<br/>(src/ai/)"] -->|"JSON + validateIR (Zod)"| UI
  UI -->|"IR CSG Validado"| Kernel["Web Worker manifold-3d<br/>(src/kernel/)"]
  UI -->|"IR"| SCAD["Emissor OpenSCAD<br/>(src/core/scad/)"]
  Kernel -->|"MeshData Zero-Copy"| VP["Viewport 3D R3F<br/>(src/viewer/)"]
  Kernel -->|"MeshData"| Export[".stl Binário / .scad / .json<br/>(src/export/)"]
  subgraph Proxy["Proxy Blindado (/api/gemini)"]
    Dev["Vite Middleware (server/dev-proxy.ts)"]
    CF["Cloudflare Worker (server/worker.ts)"]
  end
  Proxy -->|"GEMINI_API_KEY só no servidor"| Gemini["Google Gemini API"]
```

---

## ✨ Funcionalidades da v1

- **Design Laranja Braun em 4 Telas (`src/app/`, `src/components/ui/`):** Estética grafite anodizado (`#0B0C0E` / `#14161A` / `#F97316`, `Space Grotesk` + `JetBrains Mono`) dividida em **Modelar** (`/`), **Biblioteca Open-Source** (`/biblioteca`), **Estúdio 3D** (`/visualizacao` com estimador de peso PLA `20%`/`50%`/`100%` e drawer de sliders) e **Código & STL** (`/codigo`), além de `/lab` e barra inferior mobile (`390×844`).
- **Biblioteca Open-Source (`src/presets/`, `src/app/githubLibrary.ts` — 0 tokens IA):** **12 modelos paramétricos** (4 presets canônicos + 8 peças mecânicas inspiradas em `BOSL2`, `MCAD`, `Voron-2` e `NopSCADlib`: Suporte NEMA 17, Engrenagem Cilíndrica, Porca Sextavada, Cantoneira Perfil 2020, Polia Guia, Presilha de Cabo, Adaptador de Tubo e Placa de Montagem) + explorador de repositórios OpenSCAD no GitHub com validação estrita `https://github.com/` e fallback offline.
- **Prompt IA em PT-BR (`src/ai/`, `server/`):** Gemini JSON Mode (`gemini-3.5-flash-lite` padrão, **10/10** na 1ª tentativa em `npm run eval:ai`), proteção anti-prompt-injection, rate limit (`1` por vez, `10/min`), timeout de `30s`, loop automático de reparo (até `2` reenvios) e **BYOK** isolado em `sessionStorage`.
- **Viewport 3D & Rota `/lab` (`src/viewer/`, `src/app/`):** eixo Z para cima, 4 modos (_Sólido_, _Wireframe_, _Argila_, _Raio-X_), grid milimétrico, cotas X/Y/Z, volume em cm³, contagem de triângulos e inspeção lado a lado em `/lab`.
- **Exportação Verificada (`src/export/`):** `.stl` binário verificado (header 80 bytes + `50` bytes/triângulo), código `.scad` determinístico e `.json` do IR.
- **Produtividade & A11y (`src/app/`, `src/i18n/`):** store imutável (`zustand` + `immer`), Desfazer/Refazer (`Ctrl+Z` / `Ctrl+Shift+Z`), histórico de até `20` modelos no `localStorage` (com redação de chaves), abas WAI-ARIA, skip link e dicionário centralizado em `src/i18n/pt-BR.ts`.

---

## 🚀 Rodando Localmente

Requer **Node 22+**.

```bash
npm install
npm run dev          # http://localhost:5173 (Modelar, /biblioteca, /visualizacao, /codigo, /lab)
npm test             # 253 testes unitários em 22 suítes (Vitest)
npm run coverage     # cobertura mínima de 80% (94%+ atingida)
npm run e2e          # 6 testes Playwright end-to-end (antes: npx playwright install chromium)
npm run lint && npm run typecheck && npm run build
```

---

## 🔐 Chave do Gemini & Avaliação IA

A chave **nunca** entra no repositório nem no bundle do navegador:

1. **Via `.env.local` (dev):** copie `.env.example` para `.env.local` (ignorado pelo Git) e preencha `GEMINI_API_KEY`. Nunca use prefixo `VITE_` para segredos.
2. **Via interface (BYOK):** abra _Chave própria (BYOK)_ no painel esquerdo; a chave fica restrita ao `sessionStorage` da aba e vai apenas no header `x-user-key` para `/api/gemini`.
3. **Eval manual dos 10 prompts de referência:** com `GEMINI_API_KEY` em `.env.local`, rode `npm run eval:ai`.

---

## ☁️ Deploy (Cloudflare Workers + Static Assets)

Deploy unificado servindo a SPA React (`dist/`, incluindo `/biblioteca`, `/visualizacao`, `/codigo`, `/lab`) e o proxy blindado `/api/gemini` + `/api/health` na **mesma origem HTTPS** via [`wrangler.toml`](wrangler.toml) e [`server/worker.ts`](server/worker.ts):

```bash
npx wrangler login
npx wrangler secret put GEMINI_API_KEY
npm run deploy
```

> **Nota:** Requisições da mesma origem do Worker já são autorizadas automaticamente; configure `npx wrangler secret put ALLOWED_ORIGINS` apenas se outro domínio precisar acessar a API. Também é possível conectar este repositório direto em **Cloudflare Dashboard → Workers & Pages → Import a repository** (`Build command: npm run build`, `Deploy command: npx wrangler deploy`).

---

## 📄 Licença

Distribuído sob a licença **MIT**. Consulte [`LICENSE`](LICENSE) para mais informações.
