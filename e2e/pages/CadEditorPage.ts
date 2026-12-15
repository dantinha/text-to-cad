import { readFileSync } from 'node:fs';
import { expect, type Locator, type Page } from '@playwright/test';

export type RenderMode = 'wireframe' | 'clay' | 'xray' | 'solid';
export type PrimaryRouteId = 'modelar' | 'biblioteca' | 'visualizacao' | 'codigo';

/**
 * Page Object do Editor CAD Braun Studio (4 telas dedicadas + /lab + barra inferior mobile).
 */
export class CadEditorPage {
  readonly page: Page;
  readonly appTitle: Locator;
  readonly appStatus: Locator;
  readonly undoBtn: Locator;
  readonly redoBtn: Locator;
  readonly navModelar: Locator;
  readonly navBiblioteca: Locator;
  readonly navVisualizacao: Locator;
  readonly navCodigo: Locator;
  readonly navLab: Locator;
  readonly mobileNavModelar: Locator;
  readonly mobileNavBiblioteca: Locator;
  readonly mobileNavVisualizacao: Locator;
  readonly mobileNavCodigo: Locator;

  readonly modelarPage: Locator;
  readonly modelarActiveName: Locator;
  readonly modelarOriginBadge: Locator;
  readonly modelarExportStlBtn: Locator;
  readonly quickGoCodigoBtn: Locator;
  readonly expandStudioBtn: Locator;

  readonly aiPromptInput: Locator;
  readonly aiGenerateBtn: Locator;
  readonly aiByokToggle: Locator;
  readonly aiByokInput: Locator;
  readonly aiFeedback: Locator;
  readonly openLibraryCta: Locator;
  readonly historyItems: Locator;
  readonly historyClearBtn: Locator;
  readonly historyEmpty: Locator;

  readonly libraryPage: Locator;
  readonly librarySearch: Locator;
  readonly githubSearchInput: Locator;
  readonly githubSearchBtn: Locator;
  readonly githubRepoCards: Locator;
  readonly githubFallbackNotice: Locator;

  readonly studioPage: Locator;
  readonly studioPlaWeight: Locator;
  readonly studioParamsToggle: Locator;
  readonly studioParamsDrawer: Locator;
  readonly studioExportStlBtn: Locator;
  readonly studioGoCodigoBtn: Locator;

  readonly codeExportPage: Locator;
  readonly codeSummaryCard: Locator;
  readonly summaryDimensions: Locator;
  readonly summaryVolume: Locator;
  readonly summaryPlaWeight: Locator;
  readonly summaryTriangles: Locator;
  readonly exportStlBtn: Locator;
  readonly exportScadBtn: Locator;
  readonly exportJsonBtn: Locator;
  readonly exportStatus: Locator;
  readonly tabScad: Locator;
  readonly tabIr: Locator;
  readonly copyCodeBtn: Locator;
  readonly inspectorCode: Locator;

  readonly viewportMetrics: Locator;
  readonly canvas: Locator;
  readonly dimLabelX: Locator;
  readonly labPage: Locator;

  constructor(page: Page) {
    this.page = page;
    this.appTitle = page.getByTestId('app-title');
    this.appStatus = page.getByTestId('app-status');
    this.undoBtn = page.getByTestId('undo-btn');
    this.redoBtn = page.getByTestId('redo-btn');
    this.navModelar = page.getByTestId('nav-modelar');
    this.navBiblioteca = page.getByTestId('nav-biblioteca');
    this.navVisualizacao = page.getByTestId('nav-visualizacao');
    this.navCodigo = page.getByTestId('nav-codigo');
    this.navLab = page.getByTestId('nav-lab');
    this.mobileNavModelar = page.getByTestId('mobile-nav-modelar');
    this.mobileNavBiblioteca = page.getByTestId('mobile-nav-biblioteca');
    this.mobileNavVisualizacao = page.getByTestId('mobile-nav-visualizacao');
    this.mobileNavCodigo = page.getByTestId('mobile-nav-codigo');

    this.modelarPage = page.getByTestId('modelar-page');
    this.modelarActiveName = page.getByTestId('modelar-active-name');
    this.modelarOriginBadge = page.getByTestId('modelar-origin-badge');
    this.modelarExportStlBtn = page.getByTestId('modelar-export-stl');
    this.quickGoCodigoBtn = page.getByTestId('quick-go-codigo');
    this.expandStudioBtn = page.getByTestId('expand-studio-btn');

    this.aiPromptInput = page.getByTestId('ai-prompt-input');
    this.aiGenerateBtn = page.getByTestId('ai-generate-btn');
    this.aiByokToggle = page.getByTestId('ai-byok-toggle');
    this.aiByokInput = page.getByTestId('ai-byok-input');
    this.aiFeedback = page.getByTestId('ai-feedback');
    this.openLibraryCta = page.getByTestId('open-library-cta');
    this.historyItems = page.getByTestId('history-item');
    this.historyClearBtn = page.getByTestId('history-clear');
    this.historyEmpty = page.getByTestId('history-empty');

    this.libraryPage = page.getByTestId('library-page');
    this.librarySearch = page.getByTestId('library-search');
    this.githubSearchInput = page.getByTestId('github-search-input');
    this.githubSearchBtn = page.getByTestId('github-search-btn');
    this.githubRepoCards = page.getByTestId('github-repo-card');
    this.githubFallbackNotice = page.getByTestId('github-fallback-notice');

    this.studioPage = page.getByTestId('studio-page');
    this.studioPlaWeight = page.getByTestId('studio-pla-weight');
    this.studioParamsToggle = page.getByTestId('studio-params-toggle');
    this.studioParamsDrawer = page.getByTestId('studio-params-drawer');
    this.studioExportStlBtn = page.getByTestId('studio-export-stl');
    this.studioGoCodigoBtn = page.getByTestId('studio-go-codigo');

    this.codeExportPage = page.getByTestId('code-export-page');
    this.codeSummaryCard = page.getByTestId('code-summary-card');
    this.summaryDimensions = page.getByTestId('summary-dimensions');
    this.summaryVolume = page.getByTestId('summary-volume');
    this.summaryPlaWeight = page.getByTestId('summary-pla-weight');
    this.summaryTriangles = page.getByTestId('summary-triangles');
    this.exportStlBtn = page.getByTestId('export-stl');
    this.exportScadBtn = page.getByTestId('export-scad');
    this.exportJsonBtn = page.getByTestId('export-json');
    this.exportStatus = page.getByTestId('export-status');
    this.tabScad = page.getByTestId('tab-scad');
    this.tabIr = page.getByTestId('tab-ir');
    this.copyCodeBtn = page.getByTestId('copy-code');
    this.inspectorCode = page.getByTestId('inspector-code');

    this.viewportMetrics = page.getByTestId('viewport-metrics');
    this.canvas = page.locator('canvas');
    this.dimLabelX = page.getByTestId('dim-label-x');
    this.labPage = page.getByTestId('lab-page');
  }

  async goto(): Promise<void> {
    await this.page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(this.appTitle).toBeVisible({ timeout: 20_000 });
  }

  async reload(): Promise<void> {
    await this.page.reload({ waitUntil: 'domcontentloaded' });
    await expect(this.appTitle).toBeVisible({ timeout: 20_000 });
  }

  historyItemButton(index: number): Locator {
    return this.page.getByTestId(`history-item-${index}`);
  }

  async selectPreset(presetId: string): Promise<void> {
    await this.page.getByTestId(`preset-${presetId}`).click();
  }

  async setSliderParam(paramName: string, value: string): Promise<void> {
    const slider = this.page.getByTestId(`param-slider-${paramName}`);
    await slider.fill(value);
    await slider.dispatchEvent('change');
  }

  async setRenderMode(mode: RenderMode): Promise<void> {
    const btn = this.page.getByTestId(`render-mode-${mode}`);
    await btn.click();
    await expect(btn).toHaveAttribute('aria-pressed', 'true');
  }

  async setByokKey(apiKey: string): Promise<void> {
    const expanded = await this.aiByokToggle.getAttribute('aria-expanded');
    if (expanded !== 'true') {
      await this.aiByokToggle.click();
    }
    await expect(this.aiByokInput).toBeVisible();
    await this.aiByokInput.fill(apiKey);
  }

  async submitAiPrompt(prompt: string): Promise<void> {
    await this.aiPromptInput.fill(prompt);
    await this.aiGenerateBtn.click();
  }

  async selectPrimaryNav(route: PrimaryRouteId): Promise<void> {
    const btn = this.page.getByTestId(`nav-${route}`);
    await btn.click();
    await expect(btn).toHaveAttribute('aria-current', 'page');
  }

  async selectMobileNav(route: PrimaryRouteId): Promise<void> {
    const btn = this.page.getByTestId(`mobile-nav-${route}`);
    await btn.click();
    await expect(btn).toHaveAttribute('aria-current', 'page');
  }

  async readPlaWeightGrams(): Promise<number> {
    const raw = (await this.studioPlaWeight.textContent()) ?? '';
    const numeric = Number(raw.replace(/[^\d,.-]/g, '').replace(',', '.'));
    if (!Number.isFinite(numeric)) {
      throw new Error(`Peso PLA inválido: "${raw}"`);
    }
    return numeric;
  }

  async exportStlAndAssertBinary(
    expectedFilename: string,
    button: Locator = this.exportStlBtn,
  ): Promise<void> {
    const [download] = await Promise.all([this.page.waitForEvent('download'), button.click()]);
    expect(download.suggestedFilename()).toBe(expectedFilename);
    const filePath = await download.path();
    expect(filePath).toBeTruthy();
    if (!filePath) {
      throw new Error('Caminho do arquivo STL baixado não encontrado.');
    }
    const buf = readFileSync(filePath);
    expect(buf.byteLength).toBeGreaterThan(84);
    const triCount = buf.readUInt32LE(80);
    expect(triCount).toBeGreaterThan(50);
    expect(buf.byteLength).toBe(84 + triCount * 50);
  }
}
