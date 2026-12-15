import { expect, test } from '@playwright/test';
import type { IRDocument } from '../src/core/ir/types';
import { CadEditorPage } from './pages/CadEditorPage';

const DEMO_SESSION_HEADER = 'sessao-demo-usuario-local';

const INVALID_AI_IR = {
  schemaVersion: 1,
  units: 'mm',
  name: 'Cubo inválido',
  root: {
    id: 'cubo-invalido',
    type: 'cube',
    size: [-10, 20, 20],
  },
};

const VALID_AI_IR: IRDocument = {
  schemaVersion: 1,
  units: 'mm',
  name: 'Cubo com furo IA',
  root: {
    id: 'peca-ia',
    type: 'difference',
    label: 'Cubo com furo',
    base: { id: 'bloco', type: 'cube', size: [40, 30, 20], center: true },
    subtract: [{ id: 'furo', type: 'cylinder', height: 40, radius: 5, segments: 64, center: true }],
  },
};

interface CapturedGeminiRequestBody {
  readonly prompt?: string;
  readonly repair?: {
    readonly previousJson?: string;
    readonly issues?: readonly {
      readonly path: string;
      readonly code: string;
      readonly message: string;
    }[];
  };
}

test.describe('Braun Studio — Presets Paramétricos, Código & STL e /lab', () => {
  test('seleciona preset, ajusta slider, alterna modos, exporta .stl em Modelar e Código & STL, e valida /lab', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.appTitle).toHaveText('Text-to-CAD');
    await expect(editor.appStatus).toContainText('v1 · Braun Studio');
    await expect(editor.modelarPage).toBeVisible();
    await expect(editor.navModelar).toHaveAttribute('aria-current', 'page');

    // Aguarda avaliação inicial do primeiro preset (Suporte em L)
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.canvas).toBeVisible();
    await expect(editor.dimLabelX).toContainText('X 60,0 mm');

    // Troca para Flange com Furação e ajusta o diâmetro externo via slider
    await editor.selectPreset('flange');
    await expect(editor.dimLabelX).toContainText('X 100,0 mm', { timeout: 10_000 });
    await expect(editor.modelarActiveName).toHaveText('Flange com Furação');

    await editor.setSliderParam('diametroExterno', '140');
    await expect(editor.dimLabelX).toContainText('X 140,0 mm', { timeout: 10_000 });

    // Alterna os 4 modos de renderização sem erro
    for (const mode of ['wireframe', 'clay', 'xray', 'solid'] as const) {
      await editor.setRenderMode(mode);
    }

    // Exporta .STL binário diretamente pelo atalho rápido da tela Modelar
    await editor.exportStlAndAssertBinary('Flange-com-Furacao.stl', editor.modelarExportStlBtn);

    // Navega para Tela 4 (Código & STL), valida código OpenSCAD e baixa .STL por lá também
    await editor.selectPrimaryNav('codigo');
    await expect(editor.codeExportPage).toBeVisible();
    await expect(editor.inspectorCode).toContainText('Flange com furação');
    await editor.exportStlAndAssertBinary('Flange-com-Furacao.stl', editor.exportStlBtn);

    // Navega para /lab e confirma que todos os 4 presets canônicos avaliam e exibem métricas
    await editor.navLab.click();
    await expect(editor.labPage).toBeVisible();
    for (const id of ['suporte-l', 'flange', 'caixa-divisorias', 'bucha']) {
      const card = page.getByTestId(`lab-card-${id}`);
      await expect(card).toBeVisible();
      await expect(card.getByTestId('viewport-metrics')).toBeVisible({ timeout: 20_000 });
    }

    expect(errors).toEqual([]);
  });
});

test.describe('Braun Studio — Geração por IA (proxy /api/gemini mockado), BYOK e reparo', () => {
  test('executa loop de reparo, envia x-user-key (somente sessionStorage), inspeciona/exporta STL e trata erro 429 + 400 real', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.appStatus).toContainText('v1 · Braun Studio');
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.canvas).toBeVisible();

    // Configura chave BYOK e confirma armazenamento exclusivo em sessionStorage
    await editor.setByokKey(DEMO_SESSION_HEADER);
    const storageSnapshot = await page.evaluate(() => ({
      sessionByok: window.sessionStorage.getItem('text-to-cad:byok-gemini-key'),
      localKeys: Object.keys(window.localStorage),
    }));
    expect(storageSnapshot.sessionByok).toBe(DEMO_SESSION_HEADER);
    expect(storageSnapshot.localKeys).toEqual([]);

    // Intercepta /api/gemini para exercitar 1ª falha de validação -> repair loop -> sucesso
    let callCount = 0;
    const capturedUserKeys: Array<string | undefined> = [];
    const capturedBodies: CapturedGeminiRequestBody[] = [];

    await page.route('**/api/gemini', async (route) => {
      callCount += 1;
      const req = route.request();
      capturedUserKeys.push(req.headers()['x-user-key']);
      capturedBodies.push(req.postDataJSON() as CapturedGeminiRequestBody);

      if (callCount === 1) {
        await route.fulfill({
          status: 200,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({
            ok: true,
            text: JSON.stringify(INVALID_AI_IR),
            model: 'gemini-2.5-flash',
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          ok: true,
          text: JSON.stringify(VALID_AI_IR),
          model: 'gemini-2.5-flash',
        }),
      });
    });

    await editor.submitAiPrompt('Cubo 40x30x20 mm com furo central de 10 mm');

    await expect(editor.aiFeedback).toContainText('Modelo gerado pela IA e validado.', {
      timeout: 15_000,
    });
    expect(callCount).toBe(2);
    expect(capturedUserKeys).toEqual([DEMO_SESSION_HEADER, DEMO_SESSION_HEADER]);
    expect(capturedBodies[0]?.repair).toBeUndefined();
    expect(capturedBodies[1]?.repair?.previousJson).toBe(JSON.stringify(INVALID_AI_IR));
    expect(capturedBodies[1]?.repair?.issues?.length).toBeGreaterThan(0);

    // Valida renderização 3D da peça gerada pela IA em Modelar
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.canvas).toBeVisible();
    await expect(editor.dimLabelX).toContainText('X 40,0 mm', { timeout: 10_000 });
    await expect(editor.modelarOriginBadge).toContainText('IA Gemini');

    // Navega para Código & STL, inspeciona SCAD + IR e exporta .STL binário
    await editor.quickGoCodigoBtn.click();
    await expect(editor.codeExportPage).toBeVisible();
    await expect(editor.inspectorCode).toContainText('difference()');
    await expect(editor.inspectorCode).toContainText('cylinder(');

    await editor.tabIr.click();
    await expect(editor.inspectorCode).toContainText('Cubo com furo IA');
    await editor.tabScad.click();

    await editor.exportStlAndAssertBinary('Cubo-com-furo-IA.stl', editor.exportStlBtn);

    // Retorna para Modelar e testa cenário de erro amigável (HTTP 429 com segredo fake sanitizado)
    await editor.selectPrimaryNav('modelar');
    await expect(editor.modelarPage).toBeVisible();

    await page.unroute('**/api/gemini');
    const mockRedactionFixture = ['AIza', 'SyFakeLeakFixture99999'].join('');
    await page.route('**/api/gemini', async (route) => {
      await route.fulfill({
        status: 429,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          ok: false,
          error: {
            code: 'rate_limited',
            message: `Limite atingido para ${mockRedactionFixture}.`,
          },
        }),
      });
    });

    await editor.submitAiPrompt('Flange simples 60 mm');
    await expect(editor.aiFeedback).toHaveAttribute('role', 'alert', { timeout: 10_000 });
    await expect(editor.aiFeedback).toContainText('[REDACTED]');
    await expect(editor.aiFeedback).toContainText(
      'Simplifique o prompt ou escolha uma peça pronta na Biblioteca (0 tokens).',
    );
    await expect(editor.aiFeedback).not.toContainText(mockRedactionFixture);
    await expect(editor.canvas).toBeVisible();

    await page.unroute('**/api/gemini');

    // Requisição real (sem mock!) com prompt vazio valida o proxy montado sem chamar a API externa nem vazar segredo
    const realProxyRes = await page.request.post('http://localhost:5173/api/gemini', {
      headers: { 'Content-Type': 'application/json' },
      data: { prompt: '' },
    });
    expect(realProxyRes.status()).toBe(400);
    expect(realProxyRes.headers()['content-type']).toContain('application/json');
    const rawBody = await realProxyRes.text();
    expect(rawBody).not.toMatch(/AIza[0-9A-Za-z_-]{10,}|AQ\.[0-9A-Za-z_-]{10,}/);
    const parsedBody = JSON.parse(rawBody) as {
      ok: boolean;
      error?: { code?: string; message?: string };
    };
    expect(parsedBody.ok).toBe(false);
    expect(parsedBody.error?.code).toBe('invalid_request');

    expect(errors).toEqual([]);
  });
});

test.describe('Braun Studio — Undo/Redo e Histórico Persistente', () => {
  test('desfaz e refaz alterações via botões undo/redo e atalho Ctrl+Z fora de inputs', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.appStatus).toContainText('v1');
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.dimLabelX).toContainText('X 60,0 mm');

    await expect(editor.undoBtn).toBeDisabled();
    await expect(editor.redoBtn).toBeDisabled();

    // Alterna Suporte em L -> Flange
    await editor.selectPreset('flange');
    await expect(editor.dimLabelX).toContainText('X 100,0 mm', { timeout: 10_000 });
    await expect(editor.undoBtn).toBeEnabled();

    // Desfaz via botão -> volta para Suporte em L
    await editor.undoBtn.click();
    await expect(editor.dimLabelX).toContainText('X 60,0 mm', { timeout: 10_000 });
    await expect(editor.redoBtn).toBeEnabled();

    // Refaz via botão -> volta para Flange
    await editor.redoBtn.click();
    await expect(editor.dimLabelX).toContainText('X 100,0 mm', { timeout: 10_000 });

    // Desfaz via atalho Ctrl+Z com foco fora de inputs
    await editor.appTitle.click();
    await page.keyboard.press('Control+z');
    await expect(editor.dimLabelX).toContainText('X 60,0 mm', { timeout: 10_000 });
    await expect(editor.redoBtn).toBeEnabled();

    expect(errors).toEqual([]);
  });

  test('persiste histórico no localStorage após reload sem vazar BYOK, restaura item e limpa histórico', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });

    // Configura BYOK, alterna preset para Flange e gera modelo via IA mockada
    await editor.setByokKey(DEMO_SESSION_HEADER);
    await editor.selectPreset('flange');
    await expect(editor.dimLabelX).toContainText('X 100,0 mm', { timeout: 10_000 });

    await page.route('**/api/gemini', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          ok: true,
          text: JSON.stringify(VALID_AI_IR),
          model: 'gemini-2.5-flash',
        }),
      });
    });

    await editor.submitAiPrompt('Cubo 40x30x20 mm com furo central');
    await expect(editor.aiFeedback).toContainText('Modelo gerado pela IA e validado.', {
      timeout: 15_000,
    });
    await expect(editor.dimLabelX).toContainText('X 40,0 mm', { timeout: 10_000 });
    await expect(editor.historyItems).toHaveCount(2);

    await page.unroute('**/api/gemini');

    // Recarrega a página e confirma persistência do histórico sem nenhum segredo no localStorage
    await editor.reload();
    await expect(editor.appStatus).toContainText('v1', { timeout: 15_000 });
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.dimLabelX).toContainText('X 60,0 mm');
    await expect(editor.historyItems).toHaveCount(2);
    await expect(editor.historyItemButton(0)).toContainText('Cubo com furo IA');
    await expect(editor.historyItemButton(1)).toContainText('Flange com Furação');

    const localSnapshot = await page.evaluate(() => ({
      keys: Object.keys(window.localStorage),
      rawHistory: window.localStorage.getItem('text-to-cad:history:v1') ?? '',
    }));
    expect(localSnapshot.keys).toEqual(['text-to-cad:history:v1']);
    expect(localSnapshot.rawHistory).not.toContain(DEMO_SESSION_HEADER);
    expect(localSnapshot.rawHistory).not.toContain('x-user-key');
    expect(localSnapshot.rawHistory).not.toMatch(/AIza[0-9A-Za-z_-]{8,}/);

    // Restaura modelo da IA salvo no histórico ao clicar no item e valida código em Código & STL
    await editor.historyItemButton(0).click();
    await expect(editor.dimLabelX).toContainText('X 40,0 mm', { timeout: 10_000 });
    await editor.selectPrimaryNav('codigo');
    await expect(editor.inspectorCode).toContainText('difference()');

    // Volta para Modelar, limpa histórico e confirma estado vazio no DOM e localStorage
    await editor.selectPrimaryNav('modelar');
    await editor.historyClearBtn.click();
    await expect(editor.historyEmpty).toBeVisible();
    const afterClear = await page.evaluate(() =>
      window.localStorage.getItem('text-to-cad:history:v1'),
    );
    expect(afterClear).toBeNull();

    expect(errors).toEqual([]);
  });
});

test.describe('Braun Studio — 4 Telas Dedicadas & Biblioteca Open-Source (0 tokens IA)', () => {
  test('navega Biblioteca (busca local + GitHub mock/403) -> Modelar -> Estúdio 3D (PLA/drawer/STL) -> Código & STL sem chamar /api/gemini', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    let geminiCalls = 0;
    await page.route('**/api/gemini', async (route) => {
      geminiCalls += 1;
      await route.abort('failed');
    });

    await page.route('**/api.github.com/search/repositories**', async (route) => {
      const url = route.request().url();
      if (url.includes('gears')) {
        await route.fulfill({
          status: 403,
          contentType: 'application/json; charset=utf-8',
          body: JSON.stringify({ message: 'API rate limit exceeded' }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json; charset=utf-8',
        body: JSON.stringify({
          total_count: 1,
          items: [
            {
              id: 101,
              full_name: 'BelfrySCAD/BOSL2',
              html_url: 'https://github.com/BelfrySCAD/BOSL2',
              description: 'Biblioteca OpenSCAD paramétrica com engrenagens, roscas e suportes.',
              stargazers_count: 3400,
              license: { spdx_id: 'BSD-2-Clause', name: 'BSD 2-Clause' },
              topics: ['openscad', 'cad', 'parametric'],
            },
          ],
        }),
      });
    });

    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });

    // Navega para Biblioteca e verifica catálogo com 12 modelos open-source
    await editor.selectPrimaryNav('biblioteca');
    await expect(editor.libraryPage).toBeVisible();
    await expect(page.locator('[data-testid^="library-card-"]')).toHaveCount(12);

    // Verifica filtros por categoria
    await page.getByTestId('library-cat-transmissao').click();
    await expect(page.getByTestId('library-card-suporte-nema17')).toBeVisible();
    await page.getByTestId('library-cat-all').click();
    await expect(page.locator('[data-testid^="library-card-"]')).toHaveCount(12);

    // Busca no GitHub (200 mockado -> fallback 403)
    await editor.githubSearchInput.fill('bosl2');
    await editor.githubSearchBtn.click();
    await expect(editor.githubRepoCards).toHaveCount(1);
    await expect(editor.githubRepoCards.first()).toContainText('BelfrySCAD/BOSL2');
    await expect(
      editor.githubRepoCards.first().locator('a[href="https://github.com/BelfrySCAD/BOSL2"]'),
    ).toBeVisible();

    await editor.githubSearchInput.fill('gears');
    await editor.githubSearchBtn.click();
    await expect(editor.githubFallbackNotice).toBeVisible();

    // Busca local por "NEMA" e abre Suporte Motor NEMA 17 em Modelar
    await editor.librarySearch.fill('NEMA');
    await expect(page.locator('[data-testid^="library-card-"]')).toHaveCount(1);
    await page.getByTestId('library-open-suporte-nema17').click();

    await expect(editor.modelarPage).toBeVisible();
    await expect(editor.modelarActiveName).toHaveText('Suporte Motor NEMA 17');
    await expect(editor.modelarOriginBadge).toContainText('0 tokens · Biblioteca');
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });

    // Expande para Tela 3 (Estúdio 3D), valida peso PLA 20% -> 100%, drawer de parâmetros e STL
    await editor.expandStudioBtn.click();
    await expect(editor.studioPage).toBeVisible();
    await expect(editor.navVisualizacao).toHaveAttribute('aria-current', 'page');
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.canvas).toBeVisible();

    await page.getByTestId('infill-20').click();
    const weight20 = await editor.readPlaWeightGrams();
    await page.getByTestId('infill-100').click();
    const weight100 = await editor.readPlaWeightGrams();
    expect(weight20).toBeGreaterThan(0);
    expect(weight100).toBeGreaterThan(weight20);

    await editor.studioParamsToggle.click();
    await expect(editor.studioParamsDrawer).toBeVisible();
    await expect(page.getByTestId('studio-slider-larguraPlaca')).toBeVisible();

    await editor.exportStlAndAssertBinary('Suporte-Motor-NEMA-17.stl', editor.studioExportStlBtn);

    // Avança para Tela 4 (Código & STL), valida resumo técnico, abas e exportação STL
    await editor.studioGoCodigoBtn.click();
    await expect(editor.codeExportPage).toBeVisible();
    await expect(editor.navCodigo).toHaveAttribute('aria-current', 'page');
    await expect(editor.codeSummaryCard).toBeVisible();
    await expect(editor.summaryDimensions).not.toHaveText('--');
    await expect(editor.summaryVolume).not.toHaveText('--');
    await expect(editor.summaryPlaWeight).not.toHaveText('--');
    await expect(editor.summaryTriangles).not.toHaveText('--');

    await editor.tabIr.click();
    await expect(editor.inspectorCode).toContainText('Suporte Motor NEMA 17');
    await editor.tabScad.click();
    await expect(editor.inspectorCode).toContainText('difference()');

    await editor.exportStlAndAssertBinary('Suporte-Motor-NEMA-17.stl', editor.exportStlBtn);

    expect(geminiCalls).toBe(0);
    expect(errors).toEqual([]);
  });
});

test.describe('Braun Studio — Barra Inferior Mobile (390×844)', () => {
  test('navega pelas 4 telas pela barra inferior mobile, renderiza 3D e exporta STL', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 390, height: 844 });
    const editor = new CadEditorPage(page);
    await editor.goto();
    await expect(editor.appStatus).toContainText('v1 · Braun Studio');

    // Valida os 4 botões da barra inferior Fitts's Law visíveis no mobile
    await expect(editor.mobileNavModelar).toBeVisible();
    await expect(editor.mobileNavBiblioteca).toBeVisible();
    await expect(editor.mobileNavVisualizacao).toBeVisible();
    await expect(editor.mobileNavCodigo).toBeVisible();
    await expect(editor.mobileNavModelar).toHaveAttribute('aria-current', 'page');
    await expect(editor.modelarPage).toBeVisible();

    // Biblioteca pelo menu inferior
    await editor.selectMobileNav('biblioteca');
    await expect(editor.libraryPage).toBeVisible();

    // Estúdio 3D pelo menu inferior
    await editor.selectMobileNav('visualizacao');
    await expect(editor.studioPage).toBeVisible();
    await expect(editor.viewportMetrics).toBeVisible({ timeout: 15_000 });
    await expect(editor.canvas).toBeVisible();

    // Código & STL pelo menu inferior e exportação binária
    await editor.selectMobileNav('codigo');
    await expect(editor.codeExportPage).toBeVisible();
    await expect(editor.exportStlBtn).toBeVisible();
    await expect(editor.inspectorCode).toContainText('Suporte em L');
    await editor.exportStlAndAssertBinary('Suporte-em-L.stl', editor.exportStlBtn);

    expect(errors).toEqual([]);
  });
});
