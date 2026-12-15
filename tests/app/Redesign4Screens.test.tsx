// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as AiModule from '@/ai';
import type { GenError, GenOptions, IR, MeshData, Result } from '@/core';
import { ok } from '@/core/result';
import * as exportModule from '@/export';
import { PT_BR } from '@/i18n/pt-BR';
import { LIBRARY_MODELS } from '@/presets';
import type * as ViewerModule from '@/viewer';
import { unitCubeMesh } from '../fixtures/mesh';

const mockCreateKernelClient = vi.fn();
const mockEvaluate = vi.fn();
const mockDispose = vi.fn();
const mockGenerateIR =
  vi.fn<(prompt: string, opts?: GenOptions) => Promise<Result<IR, GenError>>>();

vi.mock('@/kernel', () => ({
  createKernelClient: () => {
    mockCreateKernelClient();
    return {
      evaluate: mockEvaluate,
      dispose: mockDispose,
    };
  },
}));

vi.mock('@/viewer', async () => {
  const actual = await vi.importActual<typeof ViewerModule>('@/viewer');
  return {
    ...actual,
    Viewport3D: ({
      mesh,
      loading,
      error,
    }: {
      mesh: MeshData | null;
      loading?: boolean;
      error?: string | null;
    }) => (
      <div
        data-testid="mock-viewport"
        data-loading={String(Boolean(loading))}
        data-error={error ?? ''}
        data-tris={mesh ? String(mesh.triangleCount) : '0'}
      />
    ),
  };
});

vi.mock('@/ai', async () => {
  const actual = await vi.importActual<typeof AiModule>('@/ai');
  return {
    ...actual,
    generateIR: (prompt: string, opts?: GenOptions) => mockGenerateIR(prompt, opts),
  };
});

import { App } from '@/app/App';
import {
  computePlaWeightGrams,
  countIrNodes,
  formatParamValue,
  formatPlaWeight,
} from '@/app/cadMetrics';
import { clearGithubSearchCache } from '@/app/githubLibrary';
import { useCadStore } from '@/app/store';
import { cubeDoc } from '../fixtures/ir';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function setInputValue(el: HTMLInputElement, value: string) {
  const descriptor = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
  descriptor?.set?.call(el, value);
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Redesign Laranja Braun: 4 Telas Dedicadas + Biblioteca Open-Source (0 tokens IA)', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    clearGithubSearchCache();
    useCadStore.getState().resetWorkspace();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    mockCreateKernelClient.mockReset();
    mockEvaluate.mockReset();
    mockDispose.mockReset();
    mockGenerateIR.mockReset();

    // Cubo 20x20x20 mm -> volumeMm3 = 8000 (8,00 cm³)
    mockEvaluate.mockResolvedValue(ok(unitCubeMesh(20)));
  });

  afterEach(async () => {
    vi.useRealTimers();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    window.localStorage.clear();
    window.sessionStorage.clear();
    clearGithubSearchCache();
    vi.restoreAllMocks();
  });

  async function flushAsync(ms = 0) {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  }

  it('calcula peso PLA (limitado a 0..100%), protege formatParamValue(NaN) e conta nós da árvore IR em cadMetrics.ts', () => {
    expect(computePlaWeightGrams(10000, 20)).toBeCloseTo(2.48, 4);
    expect(computePlaWeightGrams(10000, 100)).toBeCloseTo(12.4, 4);
    expect(computePlaWeightGrams(10000, 150)).toBeCloseTo(12.4, 4);
    expect(computePlaWeightGrams(-10, 20)).toBe(0);
    expect(computePlaWeightGrams(1000, 0)).toBe(0);
    expect(formatPlaWeight(null, 20)).toBe('-- g');
    expect(formatPlaWeight(10000, 100)).toBe('12,4 g');
    expect(formatParamValue(Number.NaN, 'mm')).toBe('0 mm');
    expect(formatParamValue(Number.POSITIVE_INFINITY, 'un')).toBe('0');
    expect(formatParamValue(42.5, 'mm')).toBe('42,5 mm');

    expect(countIrNodes(null)).toBe(0);
    expect(countIrNodes(cubeDoc())).toBe(1);
    const nemaModel = LIBRARY_MODELS.find((m) => m.id === 'suporte-nema17');
    expect(nemaModel).toBeDefined();
    const complexDoc = nemaModel ? nemaModel.buildIR(nemaModel.defaultParams) : null;
    expect(countIrNodes(complexDoc)).toBeGreaterThan(3);
  });

  it('mantém KernelClient único ao alternar entre as 4 telas (Modelar, Biblioteca, Estúdio 3D, Código & STL)', async () => {
    await act(async () => {
      root.render(<App />);
    });
    await flushAsync();

    expect(mockCreateKernelClient).toHaveBeenCalledTimes(1);
    expect(mockEvaluate).toHaveBeenCalledTimes(1);

    // Vai para Estúdio 3D via botão CTA laranja da tela Modelar
    const expandBtn = container.querySelector(
      '[data-testid="expand-studio-btn"]',
    ) as HTMLButtonElement;
    await act(async () => {
      expandBtn.click();
    });
    expect(window.location.pathname).toBe('/visualizacao');
    expect(container.querySelector('[data-testid="studio-page"]')).not.toBeNull();
    expect(mockCreateKernelClient).toHaveBeenCalledTimes(1);
    expect(mockEvaluate).toHaveBeenCalledTimes(1);

    // Vai para Código & STL pelo botão do Estúdio 3D
    const studioGoCode = container.querySelector(
      '[data-testid="studio-go-codigo"]',
    ) as HTMLButtonElement;
    await act(async () => {
      studioGoCode.click();
    });
    expect(window.location.pathname).toBe('/codigo');
    expect(container.querySelector('[data-testid="code-export-page"]')).not.toBeNull();
    expect(mockCreateKernelClient).toHaveBeenCalledTimes(1);
    expect(mockEvaluate).toHaveBeenCalledTimes(1);

    // Vai para Biblioteca pela barra global
    const navBiblioteca = container.querySelector(
      '[data-testid="nav-biblioteca"]',
    ) as HTMLButtonElement;
    await act(async () => {
      navBiblioteca.click();
    });
    expect(window.location.pathname).toBe('/biblioteca');
    expect(container.querySelector('[data-testid="library-page"]')).not.toBeNull();
    expect(mockCreateKernelClient).toHaveBeenCalledTimes(1);
    expect(mockDispose).not.toHaveBeenCalled();
  });

  it('Tela 2 (Biblioteca): filtra 12 peças por busca/categoria, abre peça 0 tokens sem chamar IA e busca no GitHub com fallback', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 429,
    } as Response);

    await act(async () => {
      root.render(<App />);
    });
    await flushAsync();

    // Abre Biblioteca via botão do ParamPanel
    const openLibBtn = container.querySelector(
      '[data-testid="open-library-cta"]',
    ) as HTMLButtonElement;
    await act(async () => {
      openLibBtn.click();
    });

    expect(container.querySelectorAll('[data-testid^="library-card-"]')).toHaveLength(
      LIBRARY_MODELS.length,
    );

    // Filtro por categoria Transmissão & Motores
    const catTransmissao = container.querySelector(
      '[data-testid="library-cat-transmissao"]',
    ) as HTMLButtonElement;
    await act(async () => {
      catTransmissao.click();
    });
    expect(catTransmissao.getAttribute('aria-pressed')).toBe('true');
    expect(container.querySelector('[data-testid="library-card-suporte-nema17"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="library-card-caixa-divisorias"]')).toBeNull();

    // Volta para Todas e filtra por texto "NEMA 17"
    const catAll = container.querySelector('[data-testid="library-cat-all"]') as HTMLButtonElement;
    await act(async () => {
      catAll.click();
    });
    const searchInput = container.querySelector(
      '[data-testid="library-search"]',
    ) as HTMLInputElement;
    await act(async () => {
      setInputValue(searchInput, 'NEMA 17');
    });
    expect(container.querySelectorAll('[data-testid^="library-card-"]')).toHaveLength(1);
    expect(container.querySelector('[data-testid="library-card-suporte-nema17"]')).not.toBeNull();

    // Busca sem resultado exibe estado vazio e permite limpar filtros
    await act(async () => {
      setInputValue(searchInput, 'peca-inexistente-999');
    });
    expect(container.querySelector('[data-testid="library-empty"]')).not.toBeNull();

    await act(async () => {
      setInputValue(searchInput, '');
    });

    // Busca GitHub Open-Source com fallback 429
    const ghInput = container.querySelector(
      '[data-testid="github-search-input"]',
    ) as HTMLInputElement;
    const ghBtn = container.querySelector('[data-testid="github-search-btn"]') as HTMLButtonElement;
    await act(async () => {
      setInputValue(ghInput, 'gears');
    });
    await act(async () => {
      ghBtn.click();
    });
    await flushAsync();

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(
      container.querySelector('[data-testid="github-fallback-notice"]')?.textContent,
    ).toContain(PT_BR.library.githubOfflineFallback);
    expect(container.querySelectorAll('[data-testid="github-repo-card"]').length).toBeGreaterThan(
      0,
    );

    // Abre NEMA 17 em Modelar (0 tokens IA!)
    const openNema = container.querySelector(
      '[data-testid="library-open-suporte-nema17"]',
    ) as HTMLButtonElement;
    await act(async () => {
      openNema.click();
    });
    await flushAsync();

    expect(mockGenerateIR).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe('/');
    expect(container.querySelector('[data-testid="active-catalog-banner"]')?.textContent).toContain(
      'Suporte Motor NEMA 17',
    );
    expect(container.querySelector('[data-testid="modelar-origin-badge"]')?.textContent).toContain(
      '0 tokens',
    );
  });

  it('Tela 3 (Estúdio 3D): calcula peso PLA (20/50/100%), abre drawer de sliders e exporta STL', async () => {
    const downloadSpy = vi.spyOn(exportModule, 'triggerBlobDownload').mockImplementation(() => {});

    await act(async () => {
      root.render(<App />);
    });
    await flushAsync();

    // Abre peça da Biblioteca direto no Estúdio 3D
    const navBib = container.querySelector('[data-testid="nav-biblioteca"]') as HTMLButtonElement;
    await act(async () => {
      navBib.click();
    });
    const studioGearBtn = container.querySelector(
      '[data-testid="library-studio-engrenagem-cilindrica"]',
    ) as HTMLButtonElement;
    await act(async () => {
      studioGearBtn.click();
    });
    await flushAsync();

    expect(window.location.pathname).toBe('/visualizacao');

    // volumeMm3 = 8000 -> 20% = 8000 * 0.00124 * 0.2 = 1.984 -> "2,0 g"
    const weightEl = container.querySelector('[data-testid="studio-pla-weight"]');
    expect(weightEl?.textContent).toBe('2,0 g');

    // 50% -> 4.96 -> "5,0 g"
    const infill50 = container.querySelector('[data-testid="infill-50"]') as HTMLButtonElement;
    await act(async () => {
      infill50.click();
    });
    expect(infill50.getAttribute('aria-pressed')).toBe('true');
    expect(weightEl?.textContent).toBe('5,0 g');

    // 100% -> 9.92 -> "9,9 g"
    const infill100 = container.querySelector('[data-testid="infill-100"]') as HTMLButtonElement;
    await act(async () => {
      infill100.click();
    });
    expect(weightEl?.textContent).toBe('9,9 g');

    // Abre drawer de sliders no Estúdio 3D e ajusta parâmetro
    const toggleBtn = container.querySelector(
      '[data-testid="studio-params-toggle"]',
    ) as HTMLButtonElement;
    expect(container.querySelector('[data-testid="studio-params-drawer"]')).toBeNull();
    await act(async () => {
      toggleBtn.click();
    });
    expect(container.querySelector('[data-testid="studio-params-drawer"]')).not.toBeNull();

    const firstSlider = container.querySelector(
      '[data-testid^="studio-slider-"]',
    ) as HTMLInputElement;
    expect(firstSlider).not.toBeNull();
    await act(async () => {
      setInputValue(firstSlider, String(Number(firstSlider.max)));
    });
    await flushAsync(120);

    // Reset params no drawer e aguarda re-avaliação do kernel
    const resetStudioBtn = container.querySelector(
      '[data-testid="studio-reset-params"]',
    ) as HTMLButtonElement;
    await act(async () => {
      resetStudioBtn.click();
    });
    await flushAsync();

    // Fecha o drawer pelo botão de fechar e devolve foco para studio-params-toggle
    const closeDrawerBtn = container.querySelector(
      'button[aria-label="Fechar painel de parâmetros"]',
    ) as HTMLButtonElement;
    await act(async () => {
      closeDrawerBtn.click();
    });
    expect(container.querySelector('[data-testid="studio-params-drawer"]')).toBeNull();
    expect(document.activeElement).toBe(toggleBtn);

    // Reabre o drawer e fecha com tecla Escape devolvendo foco para studio-params-toggle
    await act(async () => {
      toggleBtn.click();
    });
    expect(container.querySelector('[data-testid="studio-params-drawer"]')).not.toBeNull();
    toggleBtn.blur();
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(container.querySelector('[data-testid="studio-params-drawer"]')).toBeNull();
    expect(document.activeElement).toBe(toggleBtn);

    // Exporta STL direto do Estúdio 3D
    const exportStlBtn = container.querySelector(
      '[data-testid="studio-export-stl"]',
    ) as HTMLButtonElement;
    expect(exportStlBtn.disabled).toBe(false);
    await act(async () => {
      exportStlBtn.click();
    });
    expect(downloadSpy).toHaveBeenCalledTimes(1);
  });

  it('Tela 4 (Código & STL): exibe Resumo Técnico, alterna abas WAI-ARIA, copia código e exporta STL/SCAD/JSON', async () => {
    const downloadSpy = vi.spyOn(exportModule, 'triggerBlobDownload').mockImplementation(() => {});
    const writeTextMock = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: writeTextMock },
    });

    window.history.replaceState({}, '', '/codigo');
    useCadStore.getState().resetWorkspace();

    await act(async () => {
      root.render(<App />);
    });
    await flushAsync();

    expect(container.querySelector('[data-testid="code-export-page"]')).not.toBeNull();
    const summary = container.querySelector('[data-testid="code-summary-card"]');
    expect(summary?.textContent).toContain('20,0 × 20,0 × 20,0 mm');
    expect(summary?.textContent).toContain('8,00 cm³');
    expect(summary?.textContent).toContain('2,0 g');
    expect(summary?.textContent).toContain('nós CSG');

    // Abas WAI-ARIA SCAD <-> IR via teclado
    const tabScad = container.querySelector('[data-testid="tab-scad"]') as HTMLButtonElement;
    const tabIr = container.querySelector('[data-testid="tab-ir"]') as HTMLButtonElement;
    const codeEl = container.querySelector('[data-testid="inspector-code"]');
    expect(codeEl?.textContent).toContain('difference');

    await act(async () => {
      tabScad.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(tabIr.getAttribute('aria-selected')).toBe('true');
    expect(codeEl?.textContent).toContain('"schemaVersion": 1');

    await act(async () => {
      tabIr.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    });
    expect(tabScad.getAttribute('aria-selected')).toBe('true');

    // Copiar código
    const copyBtn = container.querySelector('[data-testid="copy-code"]') as HTMLButtonElement;
    await act(async () => {
      copyBtn.click();
    });
    expect(writeTextMock).toHaveBeenCalledTimes(1);
    expect(copyBtn.textContent).toContain(PT_BR.inspector.copied);

    // Exportar STL, SCAD e JSON
    const stlBtn = container.querySelector('[data-testid="export-stl"]') as HTMLButtonElement;
    const scadBtn = container.querySelector('[data-testid="export-scad"]') as HTMLButtonElement;
    const jsonBtn = container.querySelector('[data-testid="export-json"]') as HTMLButtonElement;
    const statusEl = container.querySelector('[data-testid="export-status"]');

    await act(async () => {
      stlBtn.click();
    });
    expect(statusEl?.textContent).toContain('.stl');

    await act(async () => {
      scadBtn.click();
    });
    expect(statusEl?.textContent).toContain('.scad');

    await act(async () => {
      jsonBtn.click();
    });
    expect(statusEl?.textContent).toContain('.json');
    expect(downloadSpy).toHaveBeenCalledTimes(3);
  });

  it('Biblioteca aborta busca GitHub anterior quando uma nova busca é submetida em sequência', async () => {
    const signals: AbortSignal[] = [];
    const resolvers: Array<(value: Response) => void> = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation((_url, init) => {
      if (init?.signal) signals.push(init.signal);
      return new Promise<Response>((resolve) => {
        resolvers.push(resolve);
      });
    });

    window.history.replaceState({}, '', '/biblioteca');
    useCadStore.getState().resetWorkspace();

    await act(async () => {
      root.render(<App />);
    });
    await flushAsync();

    const ghInput = container.querySelector(
      '[data-testid="github-search-input"]',
    ) as HTMLInputElement;
    const form = ghInput.closest('form') as HTMLFormElement;

    // 1ª busca (em andamento)
    await act(async () => {
      setInputValue(ghInput, 'enclosure');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(signals).toHaveLength(1);
    expect(signals[0]?.aborted).toBe(false);

    // 2ª busca antes da 1ª terminar -> aborta a 1ª imediatamente
    await act(async () => {
      setInputValue(ghInput, 'pulleys');
    });
    await act(async () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(signals).toHaveLength(2);
    expect(signals[0]?.aborted).toBe(true);
    expect(signals[1]?.aborted).toBe(false);

    // Resolve a 2ª busca com resultado válido
    await act(async () => {
      resolvers[1]?.({
        ok: true,
        json: async () => ({
          items: [
            {
              id: 777,
              full_name: 'maker/pulley-scad',
              description: 'Polias paramétricas',
              html_url: 'https://github.com/maker/pulley-scad',
              stargazers_count: 88,
              license: { spdx_id: 'MIT' },
              topics: ['openscad'],
            },
          ],
        }),
      } as Response);
    });
    await flushAsync();

    expect(container.textContent).toContain('maker/pulley-scad');
  });
});
