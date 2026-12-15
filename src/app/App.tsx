import {
  ArrowUpRight,
  BookOpen,
  Box,
  Code2,
  Download,
  FlaskConical,
  Layers3,
  Redo2,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { type ComponentType, useEffect, useMemo, useRef, useState } from 'react';
import { generateIR, getByokKey } from '@/ai';
import { Badge, Button } from '@/components/ui';
import { emitScad, validateIR, type MeshData } from '@/core';
import { exportStl, sanitizeFilename, triggerBlobDownload } from '@/export';
import { PT_BR } from '@/i18n/pt-BR';
import { createKernelClient, type KernelClient } from '@/kernel';
import { getPresetById, PRESETS } from '@/presets';
import { Viewport3D } from '@/viewer';
import { AiPromptPanel } from './AiPromptPanel';
import { CodeExportPage } from './CodeExportPage';
import { redactSensitiveText } from './history';
import { HistoryPanel } from './HistoryPanel';
import { LabPage } from './LabPage';
import { LibraryPage } from './LibraryPage';
import { ParamPanel } from './ParamPanel';
import { type AppRoute, pathnameToRoute, routeToPathname, useCadStore } from './store';
import { StudioPage } from './StudioPage';

interface EvalState {
  readonly evalKey: string;
  readonly mesh: MeshData | null;
  readonly error: string | null;
}

const SLIDER_DEBOUNCE_MS = 120;

const IDLE_FEEDBACK = {
  status: 'idle' as const,
  message: '',
};

type PrimaryRoute = Exclude<AppRoute, 'lab'>;

const PRIMARY_NAV_ITEMS: readonly {
  readonly id: PrimaryRoute;
  readonly label: string;
  readonly mobileLabel: string;
  readonly icon: ComponentType<{ className?: string }>;
}[] = [
  {
    id: 'modelar',
    label: PT_BR.nav.modelar,
    mobileLabel: PT_BR.mobileTabs.create,
    icon: SlidersHorizontal,
  },
  {
    id: 'biblioteca',
    label: PT_BR.nav.biblioteca,
    mobileLabel: PT_BR.mobileTabs.library,
    icon: BookOpen,
  },
  {
    id: 'visualizacao',
    label: PT_BR.nav.visualizacao,
    mobileLabel: PT_BR.mobileTabs.view,
    icon: Box,
  },
  {
    id: 'codigo',
    label: PT_BR.nav.codigo,
    mobileLabel: PT_BR.mobileTabs.inspect,
    icon: Code2,
  },
];

function resolveDefaultPreset() {
  const first = PRESETS[0];
  if (!first) {
    throw new Error('Nenhum preset paramétrico registrado.');
  }
  return first;
}

const DEFAULT_PRESET = resolveDefaultPreset();

const readCurrentRoute = (): AppRoute =>
  typeof window !== 'undefined' ? pathnameToRoute(window.location.pathname) : 'modelar';

const EDITABLE_INPUT_TYPES = new Set([
  'text',
  'password',
  'search',
  'email',
  'url',
  'tel',
  'number',
]);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  if (target.tagName === 'TEXTAREA' || target.tagName === 'SELECT') {
    return true;
  }
  if (target instanceof HTMLInputElement) {
    return EDITABLE_INPUT_TYPES.has((target.type || 'text').toLowerCase());
  }
  return false;
}

/**
 * Shell Laranja Braun com 4 telas dedicadas (`Modelar`, `Biblioteca`, `Estúdio 3D`, `Código & STL`)
 * + rota técnica `/lab`, KernelClient persistente e barra inferior mobile.
 */
export function App() {
  const route = useCadStore((s) => s.route);
  const sourceMode = useCadStore((s) => s.sourceMode);
  const selectedPresetId = useCadStore((s) => s.selectedPresetId);
  const paramsByPreset = useCadStore((s) => s.paramsByPreset);
  const aiModel = useCadStore((s) => s.aiModel);
  const aiGenerating = useCadStore((s) => s.aiGenerating);
  const aiFeedback = useCadStore((s) => s.aiFeedback);
  const infillPercent = useCadStore((s) => s.infillPercent);
  const history = useCadStore((s) => s.history);
  const canUndo = useCadStore((s) => s.undoStack.length > 0);
  const canRedo = useCadStore((s) => s.redoStack.length > 0);
  const immediateEvalNonce = useCadStore((s) => s.immediateEvalNonce);

  const [evalState, setEvalState] = useState<EvalState>({
    evalKey: '',
    mesh: null,
    error: null,
  });

  const clientRef = useRef<KernelClient | null>(null);
  const hasEvaluatedRef = useRef(false);
  const lastImmediateNonceRef = useRef(immediateEvalNonce);
  const aiAbortRef = useRef<AbortController | null>(null);

  const isWorkspaceRoute = route !== 'lab';

  useEffect(() => {
    useCadStore.getState().setRoute(readCurrentRoute());
    const onPopState = () => useCadStore.getState().setRoute(readCurrentRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
      aiAbortRef.current = null;
    };
  }, []);

  const abortInFlightAi = () => {
    const state = useCadStore.getState();
    if (!aiAbortRef.current && !state.aiGenerating) return;
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    state.setAiGenerating(false);
    state.setAiFeedback(IDLE_FEEDBACK);
  };

  // Atalhos globais de Desfazer (Ctrl/Cmd+Z) e Refazer (Ctrl/Cmd+Shift+Z ou Ctrl/Cmd+Y).
  useEffect(() => {
    if (!isWorkspaceRoute) return;

    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (isEditableElement(document.activeElement) || isEditableElement(event.target)) {
        return;
      }

      const key = event.key.toLowerCase();
      if (key === 'z' && !event.shiftKey) {
        if (useCadStore.getState().undoStack.length === 0) return;
        event.preventDefault();
        abortInFlightAi();
        useCadStore.getState().undo();
      } else if ((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) {
        if (useCadStore.getState().redoStack.length === 0) return;
        event.preventDefault();
        abortInFlightAi();
        useCadStore.getState().redo();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isWorkspaceRoute]);

  const navigate = (nextRoute: AppRoute) => {
    if (nextRoute === 'lab') {
      abortInFlightAi();
    }
    const targetPath = routeToPathname(nextRoute);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    useCadStore.getState().setRoute(nextRoute);
  };

  const selectedPreset = useMemo(
    () => getPresetById(selectedPresetId) ?? DEFAULT_PRESET,
    [selectedPresetId],
  );

  const currentParams = useMemo(
    () => paramsByPreset[selectedPreset.id] ?? selectedPreset.defaultParams,
    [paramsByPreset, selectedPreset],
  );

  const presetRawDoc = useMemo(
    () => selectedPreset.buildIR(currentParams),
    [selectedPreset, currentParams],
  );

  const validatedDoc = useMemo(() => {
    if (sourceMode === 'ai' && aiModel.doc !== null) {
      return { ok: true as const, value: aiModel.doc };
    }
    return validateIR(presetRawDoc);
  }, [sourceMode, aiModel.doc, presetRawDoc]);

  const evalKey = useMemo(() => {
    if (sourceMode === 'ai' && aiModel.doc !== null) {
      return `ai:${aiModel.evalSeq}`;
    }
    return `preset:${selectedPreset.id}:${JSON.stringify(currentParams)}`;
  }, [sourceMode, aiModel.doc, aiModel.evalSeq, selectedPreset.id, currentParams]);

  const scadCode = useMemo(() => {
    if (route !== 'codigo' || !validatedDoc.ok) return '';
    return emitScad(validatedDoc.value);
  }, [route, validatedDoc]);

  const irJson = useMemo(() => {
    if (route !== 'codigo' || !validatedDoc.ok) return '';
    return JSON.stringify(validatedDoc.value, null, 2);
  }, [route, validatedDoc]);

  const validationError = useMemo(() => {
    if (validatedDoc.ok) return null;
    return validatedDoc.error.map((i) => `${i.path}: ${i.message}`).join(' ');
  }, [validatedDoc]);

  // KernelClient permanece montado enquanto route !== 'lab' para troca instantânea entre telas.
  useEffect(() => {
    if (!isWorkspaceRoute) return;
    const client = createKernelClient();
    clientRef.current = client;
    return () => {
      client.dispose();
      clientRef.current = null;
    };
  }, [isWorkspaceRoute]);

  useEffect(() => {
    if (!isWorkspaceRoute || !validatedDoc.ok) return;

    const client = clientRef.current;
    if (!client) return;

    const controller = new AbortController();
    const isImmediate =
      sourceMode === 'ai' ||
      !hasEvaluatedRef.current ||
      immediateEvalNonce !== lastImmediateNonceRef.current;
    const delay = isImmediate ? 0 : SLIDER_DEBOUNCE_MS;

    const timer = setTimeout(() => {
      hasEvaluatedRef.current = true;
      lastImmediateNonceRef.current = immediateEvalNonce;
      void client
        .evaluate(validatedDoc.value, controller.signal)
        .then((res) => {
          if (controller.signal.aborted) return;
          if (res.ok) {
            setEvalState({ evalKey, mesh: res.value, error: null });
            if (useCadStore.getState().lastEditGroup !== null) {
              useCadStore.getState().commitCurrentToHistory();
            }
          } else if (res.error.code !== 'cancelled') {
            setEvalState({ evalKey, mesh: null, error: res.error.message });
          }
        })
        .catch(() => {
          if (controller.signal.aborted) return;
          setEvalState({
            evalKey,
            mesh: null,
            error: 'Falha inesperada ao avaliar a geometria no kernel 3D.',
          });
        });
    }, delay);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isWorkspaceRoute, sourceMode, validatedDoc, evalKey, immediateEvalNonce]);

  const isCurrentEval = evalState.evalKey === evalKey;
  const kernelEvaluating = isWorkspaceRoute && validatedDoc.ok && !isCurrentEval;
  const loading = aiGenerating || kernelEvaluating;
  const error = validationError ?? (isCurrentEval ? evalState.error : null);
  const mesh = error ? null : evalState.mesh;

  const isAiActive = sourceMode === 'ai' && aiModel.doc !== null;
  const modelName = isAiActive ? (aiModel.doc.name ?? 'Modelo IA') : selectedPreset.name;
  const modelSubtitle = isAiActive ? aiModel.prompt : selectedPreset.description;

  const handleAiGenerate = async (promptText: string) => {
    aiAbortRef.current?.abort();
    const controller = new AbortController();
    aiAbortRef.current = controller;

    const store = useCadStore.getState();
    store.setAiGenerating(true);
    store.setAiFeedback({ status: 'loading', message: PT_BR.ai.loadingMessage });

    const userKey = getByokKey() || undefined;
    let res: Awaited<ReturnType<typeof generateIR>>;
    try {
      res = await generateIR(promptText, {
        signal: controller.signal,
        userKey,
      });
    } catch (cause) {
      if (controller.signal.aborted || aiAbortRef.current !== controller) {
        return;
      }
      aiAbortRef.current = null;
      store.setAiGenerating(false);
      const safeMessage =
        cause instanceof Error && cause.message.trim().length > 0
          ? redactSensitiveText(cause.message).slice(0, 240)
          : 'Erro inesperado ao gerar modelo via IA.';
      store.setAiFeedback({
        status: 'error',
        message: safeMessage,
      });
      return;
    }

    if (controller.signal.aborted || aiAbortRef.current !== controller) {
      return;
    }
    aiAbortRef.current = null;

    if (!res.ok) {
      store.setAiGenerating(false);
      if (res.error.code === 'cancelled') {
        store.setAiFeedback({ status: 'idle', message: PT_BR.ai.cancelledMessage });
      } else {
        store.setAiFeedback({ status: 'error', message: res.error.message });
      }
      return;
    }

    const validated = validateIR(res.value);
    if (!validated.ok) {
      store.setAiGenerating(false);
      store.setAiFeedback({
        status: 'error',
        message: validated.error.map((i) => `${i.path}: ${i.message}`).join(' '),
      });
      return;
    }

    store.commitAiModel(validated.value, promptText);
  };

  const handleAiCancel = () => {
    aiAbortRef.current?.abort();
    aiAbortRef.current = null;
    const store = useCadStore.getState();
    store.setAiGenerating(false);
    store.setAiFeedback({ status: 'idle', message: PT_BR.ai.cancelledMessage });
  };

  const handleSelectPreset = (presetId: string) => {
    abortInFlightAi();
    useCadStore.getState().selectPreset(presetId);
  };

  const handleOpenLibraryModel = (presetId: string, destination: 'modelar' | 'visualizacao') => {
    abortInFlightAi();
    useCadStore.getState().selectPreset(presetId);
    navigate(destination);
  };

  const handleChangeParam = (key: string, value: number) => {
    abortInFlightAi();
    useCadStore.getState().setParam(key, value);
  };

  const handleResetParams = () => {
    abortInFlightAi();
    useCadStore.getState().resetParams();
  };

  const handleUndo = () => {
    abortInFlightAi();
    useCadStore.getState().undo();
  };

  const handleRedo = () => {
    abortInFlightAi();
    useCadStore.getState().redo();
  };

  const handleQuickExportStl = () => {
    if (!mesh || loading) return;
    try {
      const filename = sanitizeFilename(modelName, 'stl');
      triggerBlobDownload(exportStl(mesh), filename);
    } catch {
      // Falha silenciosa em atalho rápido; erros detalhados aparecem em Código & STL.
    }
  };

  return (
    <div className="flex h-screen flex-col bg-[#0B0C0E] text-[#F3F4F6] antialiased">
      <a
        href="#editor-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-[#F97316] focus:px-3 focus:py-1.5 focus:text-xs focus:font-semibold focus:text-[#0B0C0E] focus:outline-2 focus:outline-offset-2 focus:outline-[#F3F4F6]"
      >
        {PT_BR.app.skipToMain}
      </a>

      {/* Cabeçalho Global Braun */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-[#2A2E37] bg-[#14161A] px-4 py-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 items-center justify-center rounded-md border border-[#F97316]/40 bg-[#F97316]/15 text-[#F97316]">
            <Layers3 className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 data-testid="app-title" className="text-sm font-semibold tracking-tight">
                {PT_BR.app.title}
              </h1>
              <Badge data-testid="app-status" variant="accent">
                {PT_BR.app.statusBadge}
              </Badge>
            </div>
            <p className="hidden text-[11px] text-[#9CA3AF] xl:block">{PT_BR.app.subtitle}</p>
          </div>
        </div>

        {/* Navegação central das 4 telas (Desktop >= 768px) */}
        <nav
          aria-label={PT_BR.nav.mainAriaLabel}
          className="hidden items-center gap-1 rounded-md border border-[#2A2E37] bg-[#0B0C0E] p-0.5 md:flex"
        >
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = route === item.id;
            return (
              <button
                key={item.id}
                type="button"
                data-testid={`nav-${item.id}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => navigate(item.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded px-3 py-1.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316] ${
                  active
                    ? 'bg-[#F97316] font-semibold text-[#0B0C0E]'
                    : 'text-[#D1D5DB] hover:bg-[#1C1F26] hover:text-[#F3F4F6]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Controles à direita: Desfazer, Refazer e atalho discreto Lab */}
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="undo-btn"
            aria-label={PT_BR.nav.undoShortcutLabel}
            title={PT_BR.nav.undoShortcutLabel}
            disabled={!canUndo || !isWorkspaceRoute}
            onClick={handleUndo}
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{PT_BR.nav.undo}</span>
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            data-testid="redo-btn"
            aria-label={PT_BR.nav.redoShortcutLabel}
            title={PT_BR.nav.redoShortcutLabel}
            disabled={!canRedo || !isWorkspaceRoute}
            onClick={handleRedo}
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{PT_BR.nav.redo}</span>
          </Button>

          <span className="mx-0.5 h-4 w-px bg-[#2A2E37]" aria-hidden="true" />

          <Button
            type="button"
            variant={route === 'lab' ? 'active' : 'ghost'}
            size="sm"
            data-testid="nav-lab"
            aria-current={route === 'lab' ? 'page' : undefined}
            onClick={() => navigate('lab')}
          >
            <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{PT_BR.nav.lab}</span>
          </Button>
        </div>
      </header>

      {/* Conteúdo principal por rota */}
      {route === 'lab' ? (
        <LabPage />
      ) : route === 'biblioteca' ? (
        <LibraryPage
          activePresetId={selectedPreset.id}
          isAiActive={isAiActive}
          onOpenInModelar={(presetId) => handleOpenLibraryModel(presetId, 'modelar')}
          onOpenInStudio={(presetId) => handleOpenLibraryModel(presetId, 'visualizacao')}
        />
      ) : route === 'visualizacao' ? (
        <StudioPage
          modelName={modelName}
          isAiActive={isAiActive}
          selectedPreset={selectedPreset}
          params={currentParams}
          mesh={mesh}
          loading={loading}
          error={error}
          infillPercent={infillPercent}
          onChangeInfill={(percent) => useCadStore.getState().setInfillPercent(percent)}
          onChangeParam={handleChangeParam}
          onResetParams={handleResetParams}
          onExportStl={handleQuickExportStl}
          onGoCode={() => navigate('codigo')}
        />
      ) : route === 'codigo' ? (
        <CodeExportPage
          modelName={modelName}
          modelSubtitle={modelSubtitle}
          isAiActive={isAiActive}
          doc={validatedDoc.ok ? validatedDoc.value : null}
          mesh={mesh}
          loading={loading}
          infillPercent={infillPercent}
          scadCode={scadCode}
          irJson={irJson}
        />
      ) : (
        /* Tela 1 — Modelar (/): 2 colunas (Controles | Mini-preview 3D interativo) */
        <main
          id="editor-main"
          tabIndex={-1}
          data-testid="modelar-page"
          className="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto focus:outline-none lg:grid-cols-12 lg:overflow-hidden"
        >
          <aside
            aria-label="Prompt IA, parâmetros e histórico"
            className="flex flex-col border-b border-[#2A2E37] bg-[#14161A]/60 lg:col-span-5 lg:overflow-y-auto lg:border-r lg:border-b-0 xl:col-span-4"
          >
            <AiPromptPanel
              generating={aiGenerating}
              feedback={aiFeedback}
              onGenerate={(promptText) => void handleAiGenerate(promptText)}
              onCancel={handleAiCancel}
            />
            <ParamPanel
              presets={PRESETS}
              selectedPreset={selectedPreset}
              params={currentParams}
              isAiActive={isAiActive}
              onSelectPreset={handleSelectPreset}
              onChangeParam={handleChangeParam}
              onResetParams={handleResetParams}
              onOpenLibrary={() => navigate('biblioteca')}
            />
            <HistoryPanel
              items={history}
              onRestore={(item) => {
                abortInFlightAi();
                useCadStore.getState().restoreHistoryItem(item);
              }}
              onClear={() => useCadStore.getState().clearHistory()}
            />
          </aside>

          <section
            aria-label="Pré-visualização 3D e ações rápidas"
            className="flex min-h-[380px] flex-col bg-[#0B0C0E] lg:col-span-7 lg:min-h-0 xl:col-span-8"
          >
            {/* Barra de contexto da peça */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2E37] bg-[#14161A] px-3.5 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <span
                  data-testid="modelar-active-name"
                  className="truncate text-xs font-semibold text-[#F3F4F6]"
                >
                  {modelName}
                </span>
                <Badge
                  data-testid="modelar-origin-badge"
                  variant={isAiActive ? 'accent' : 'success'}
                >
                  {isAiActive ? 'IA Gemini' : '0 tokens · Biblioteca'}
                </Badge>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  data-testid="modelar-export-stl"
                  disabled={!mesh || loading}
                  onClick={handleQuickExportStl}
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{PT_BR.studio.quickDownloadStl}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid="quick-go-codigo"
                  onClick={() => navigate('codigo')}
                >
                  <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{PT_BR.studio.openCodeCta}</span>
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  data-testid="expand-studio-btn"
                  onClick={() => navigate('visualizacao')}
                >
                  <span>{PT_BR.studio.expandCta}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {/* Mini-preview 3D interativo */}
            <div className="relative flex min-h-[340px] flex-1">
              <Viewport3D mesh={mesh} loading={loading} error={error} />
            </div>
          </section>
        </main>
      )}

      {/* Barra Inferior Mobile (< 768px, zona do polegar Fitts's Law) */}
      <nav
        aria-label={PT_BR.mobileTabs.ariaLabel}
        className="grid shrink-0 grid-cols-4 border-t border-[#2A2E37] bg-[#14161A] md:hidden"
      >
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = route === item.id;
          return (
            <button
              key={item.id}
              type="button"
              data-testid={`mobile-nav-${item.id}`}
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(item.id)}
              className={`flex min-h-[48px] cursor-pointer flex-col items-center justify-center gap-0.5 border-t-2 px-1 py-1.5 text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#F97316] ${
                active
                  ? 'border-[#F97316] bg-[#1C1F26]/70 text-[#F97316]'
                  : 'border-transparent text-[#9CA3AF] hover:text-[#F3F4F6]'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="truncate">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
