import { Check, Code2, Copy, Download, FileCode, FileJson } from 'lucide-react';
import { type KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, CardContent, CardHeader } from '@/components/ui';
import type { IRDocument, MeshData } from '@/core';
import {
  exportIrJsonBlob,
  exportScadBlob,
  exportStl,
  sanitizeFilename,
  triggerBlobDownload,
} from '@/export';
import { PT_BR } from '@/i18n/pt-BR';
import { computeMeshMetrics } from '@/viewer/geometry';
import { countIrNodes, formatPlaWeight, type InfillPercent } from './cadMetrics';
import type { InspectorTab } from './InspectorPanel';

export interface CodeExportPageProps {
  readonly modelName: string;
  readonly modelSubtitle: string;
  readonly isAiActive: boolean;
  readonly doc: IRDocument | null;
  readonly mesh: MeshData | null;
  readonly loading: boolean;
  readonly infillPercent: InfillPercent;
  readonly scadCode: string;
  readonly irJson: string;
}

interface ExportFeedback {
  readonly message: string;
  readonly isError: boolean;
}

const CODE_TABS: readonly { readonly id: InspectorTab; readonly label: string }[] = [
  { id: 'scad', label: PT_BR.inspector.tabScad },
  { id: 'ir', label: PT_BR.inspector.tabIr },
];

/**
 * Tela 4 — Código & Exportação STL:
 * Resumo técnico completo (origem, nós CSG, cotas X/Y/Z, volume, peso PLA, triângulos),
 * exportação (.STL/.SCAD/.JSON) e inspetor em JetBrains Mono com abas WAI-ARIA.
 */
export function CodeExportPage({
  modelName,
  modelSubtitle,
  isAiActive,
  doc,
  mesh,
  loading,
  infillPercent,
  scadCode,
  irJson,
}: CodeExportPageProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('scad');
  const [copied, setCopied] = useState(false);
  const [exportFeedback, setExportFeedback] = useState<ExportFeedback>({
    message: '',
    isError: false,
  });

  const mountedRef = useRef(true);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exportTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<Record<InspectorTab, HTMLButtonElement | null>>({
    scad: null,
    ir: null,
  });

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      if (exportTimerRef.current !== null) clearTimeout(exportTimerRef.current);
    };
  }, []);

  const metrics = useMemo(() => (mesh ? computeMeshMetrics(mesh) : null), [mesh]);
  const nodeCount = useMemo(() => countIrNodes(doc), [doc]);
  const formattedPlaWeight = formatPlaWeight(mesh?.volumeMm3, infillPercent);

  const announceExport = (message: string, isError = false) => {
    setExportFeedback({ message, isError });
    if (exportTimerRef.current !== null) clearTimeout(exportTimerRef.current);
    exportTimerRef.current = setTimeout(() => {
      if (mountedRef.current) {
        setExportFeedback({ message: '', isError: false });
      }
    }, 2500);
  };

  const handleExportStl = () => {
    if (!mesh || loading) return;
    try {
      const filename = sanitizeFilename(modelName, 'stl');
      triggerBlobDownload(exportStl(mesh), filename);
      announceExport(`Arquivo ${filename} exportado.`);
    } catch (err) {
      announceExport(err instanceof Error ? err.message : 'Falha ao exportar STL.', true);
    }
  };

  const handleExportScad = () => {
    if (!doc) return;
    try {
      const filename = sanitizeFilename(modelName, 'scad');
      triggerBlobDownload(exportScadBlob(doc), filename);
      announceExport(`Arquivo ${filename} exportado.`);
    } catch (err) {
      announceExport(err instanceof Error ? err.message : 'Falha ao exportar OpenSCAD.', true);
    }
  };

  const handleExportJson = () => {
    if (!doc) return;
    try {
      const filename = sanitizeFilename(modelName, 'json');
      triggerBlobDownload(exportIrJsonBlob(doc), filename);
      announceExport(`Arquivo ${filename} exportado.`);
    } catch (err) {
      announceExport(err instanceof Error ? err.message : 'Falha ao exportar JSON.', true);
    }
  };

  const handleCopy = async () => {
    const text = activeTab === 'scad' ? scadCode : irJson;
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      if (!mountedRef.current) return;
      setCopied(true);
      if (copyTimerRef.current !== null) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        if (mountedRef.current) setCopied(false);
      }, 1800);
    } catch {
      if (mountedRef.current) setCopied(false);
    }
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) => {
    let nextIndex: number;
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + 1) % CODE_TABS.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex - 1 + CODE_TABS.length) % CODE_TABS.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = CODE_TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextTab = CODE_TABS[nextIndex];
    if (nextTab) {
      setActiveTab(nextTab.id);
      tabRefs.current[nextTab.id]?.focus();
    }
  };

  const activeTabButtonId = `code-page-tab-${activeTab}`;

  return (
    <main
      id="editor-main"
      tabIndex={-1}
      data-testid="code-export-page"
      className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#0B0C0E] p-4 text-[#F3F4F6] focus:outline-none lg:overflow-hidden"
    >
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold tracking-tight">{PT_BR.inspector.pageTitle}</h2>
          <p className="text-xs text-[#9CA3AF]">{PT_BR.inspector.pageSubtitle}</p>
        </div>
        <Badge variant={isAiActive ? 'accent' : 'success'}>
          {isAiActive ? PT_BR.inspector.sourceAi : PT_BR.inspector.sourceLibrary}
        </Badge>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Coluna esquerda: Resumo Técnico + Exportação */}
        <div className="flex flex-col gap-4 lg:col-span-4 lg:overflow-y-auto">
          <Card data-testid="code-summary-card">
            <CardHeader>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                {PT_BR.inspector.summaryTitle}
              </span>
              <Badge variant="muted" className="tabular-nums">
                {nodeCount} nós CSG
              </Badge>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-sm font-semibold text-[#F3F4F6]">{modelName}</p>
                <p className="mt-0.5 text-xs text-[#9CA3AF]">{modelSubtitle}</p>
              </div>

              <dl className="grid grid-cols-2 gap-2.5 border-t border-[#2A2E37] pt-3 text-xs">
                <div className="col-span-2 flex items-center justify-between gap-2">
                  <dt className="text-[#9CA3AF]">Origem</dt>
                  <dd className="font-mono text-[11px] text-[#F3F4F6]">
                    {isAiActive ? PT_BR.inspector.sourceAi : PT_BR.inspector.sourceLibrary}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    Dimensões (X×Y×Z)
                  </dt>
                  <dd
                    data-testid="summary-dimensions"
                    className="mt-0.5 font-mono text-xs font-medium tabular-nums text-[#F3F4F6]"
                  >
                    {metrics ? metrics.formattedDimensions : '--'}
                  </dd>
                </div>
                <div className="text-right">
                  <dt className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">Volume</dt>
                  <dd
                    data-testid="summary-volume"
                    className="mt-0.5 font-mono text-xs font-medium tabular-nums text-[#F3F4F6]"
                  >
                    {metrics ? metrics.formattedVolume : '--'}
                  </dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    {PT_BR.studio.plaWeightLabel} ({infillPercent}%)
                  </dt>
                  <dd
                    data-testid="summary-pla-weight"
                    className="mt-0.5 font-mono text-xs font-semibold tabular-nums text-[#FDBA74]"
                  >
                    {formattedPlaWeight}
                  </dd>
                </div>
                <div className="text-right">
                  <dt className="text-[10px] uppercase tracking-wider text-[#9CA3AF]">
                    Triângulos
                  </dt>
                  <dd
                    data-testid="summary-triangles"
                    className="mt-0.5 font-mono text-xs font-medium tabular-nums text-[#F3F4F6]"
                  >
                    {metrics ? metrics.formattedTriangles : '--'}
                  </dd>
                </div>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
                {PT_BR.inspector.exportTitle}
              </span>
              <span
                data-testid="export-status"
                role={exportFeedback.isError ? 'alert' : 'status'}
                aria-live={exportFeedback.isError ? 'assertive' : 'polite'}
                className={`truncate text-[11px] ${
                  exportFeedback.isError ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {exportFeedback.message}
              </span>
            </CardHeader>
            <CardContent className="space-y-2">
              <Button
                type="button"
                variant="primary"
                size="lg"
                data-testid="export-stl"
                disabled={!mesh || loading}
                aria-label={PT_BR.inspector.downloadStlAria}
                onClick={handleExportStl}
                className="w-full"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>{PT_BR.inspector.downloadStl}</span>
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  data-testid="export-scad"
                  disabled={!doc}
                  aria-label="Baixar código OpenSCAD (.scad)"
                  onClick={handleExportScad}
                >
                  <FileCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baixar .SCAD</span>
                </Button>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  data-testid="export-json"
                  disabled={!doc}
                  aria-label="Baixar árvore IR em JSON"
                  onClick={handleExportJson}
                >
                  <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Baixar .JSON</span>
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Coluna direita: Inspetor de código com abas WAI-ARIA */}
        <Card className="flex min-h-[360px] flex-col overflow-hidden lg:col-span-8">
          <CardHeader className="px-3.5 py-2.5">
            <div role="tablist" aria-label={PT_BR.inspector.tabsAriaLabel} className="flex gap-1.5">
              {CODE_TABS.map((tab, idx) => {
                const isSelected = activeTab === tab.id;
                const Icon = tab.id === 'scad' ? Code2 : FileJson;
                return (
                  <button
                    key={tab.id}
                    ref={(el) => {
                      tabRefs.current[tab.id] = el;
                    }}
                    id={`code-page-tab-${tab.id}`}
                    type="button"
                    role="tab"
                    data-testid={`tab-${tab.id}`}
                    aria-selected={isSelected}
                    aria-controls="code-page-panel"
                    tabIndex={isSelected ? 0 : -1}
                    onClick={() => setActiveTab(tab.id)}
                    onKeyDown={(e) => handleTabKeyDown(e, idx)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316] ${
                      isSelected
                        ? 'border-[#F97316]/60 bg-[#F97316]/15 text-[#FDBA74]'
                        : 'border-transparent text-[#9CA3AF] hover:bg-[#1C1F26] hover:text-[#F3F4F6]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                data-testid="copy-code"
                aria-label={
                  copied ? 'Código copiado para a área de transferência' : 'Copiar código exibido'
                }
                onClick={() => void handleCopy()}
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>{PT_BR.inspector.copied}</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{PT_BR.inspector.copy}</span>
                  </>
                )}
              </Button>
              <span className="sr-only" aria-live="polite">
                {copied ? 'Código copiado para a área de transferência.' : ''}
              </span>
            </div>
          </CardHeader>

          <div
            id="code-page-panel"
            role="tabpanel"
            aria-labelledby={activeTabButtonId}
            tabIndex={0}
            className="min-h-0 flex-1 overflow-auto bg-[#0B0C0E] p-4 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#F97316]"
          >
            <pre
              data-testid="inspector-code"
              className="font-mono text-xs leading-relaxed text-[#D1D5DB]"
            >
              <code>{activeTab === 'scad' ? scadCode : irJson}</code>
            </pre>
          </div>
        </Card>
      </div>
    </main>
  );
}
