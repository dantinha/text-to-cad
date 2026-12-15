import { Code2, Download, RotateCcw, Scale, SlidersHorizontal, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Badge, Button } from '@/components/ui';
import type { MeshData } from '@/core';
import { PT_BR } from '@/i18n/pt-BR';
import type { ParamValues, PresetDefinition } from '@/presets';
import { Viewport3D } from '@/viewer';
import {
  formatParamValue,
  formatPlaWeight,
  INFILL_OPTIONS,
  type InfillPercent,
} from './cadMetrics';

export interface StudioPageProps {
  readonly modelName: string;
  readonly isAiActive: boolean;
  readonly selectedPreset: PresetDefinition;
  readonly params: ParamValues;
  readonly mesh: MeshData | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly infillPercent: InfillPercent;
  readonly onChangeInfill: (percent: InfillPercent) => void;
  readonly onChangeParam: (key: string, value: number) => void;
  readonly onResetParams: () => void;
  readonly onExportStl: () => void;
  readonly onGoCode: () => void;
}

/**
 * Tela 3 — Estúdio 3D em tela cheia:
 * Palco 3D prioritário com estimativa de peso PLA (20/50/100%), drawer compacto de sliders e exportação STL.
 */
export function StudioPage({
  modelName,
  isAiActive,
  selectedPreset,
  params,
  mesh,
  loading,
  error,
  infillPercent,
  onChangeInfill,
  onChangeParam,
  onResetParams,
  onExportStl,
  onGoCode,
}: StudioPageProps) {
  const [paramsOpen, setParamsOpen] = useState(false);
  const toggleBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeParamsDrawer = useCallback(() => {
    setParamsOpen(false);
    toggleBtnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!paramsOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeParamsDrawer();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paramsOpen, closeParamsDrawer]);

  const formattedWeight = formatPlaWeight(mesh?.volumeMm3, infillPercent);

  return (
    <main
      id="editor-main"
      tabIndex={-1}
      data-testid="studio-page"
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[#0B0C0E] text-[#F3F4F6] focus:outline-none"
    >
      {/* Barra superior compacta do Estúdio 3D */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#2A2E37] bg-[#14161A] px-3.5 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="truncate text-xs font-semibold tracking-tight text-[#F3F4F6]">
            {modelName}
          </h2>
          <Badge variant={isAiActive ? 'accent' : 'success'}>
            {isAiActive ? 'IA Gemini' : '0 tokens · Biblioteca'}
          </Badge>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Seletor de preenchimento PLA + peso estimado */}
          <div className="flex items-center gap-1.5 rounded-md border border-[#2A2E37] bg-[#0B0C0E] px-2 py-1">
            <Scale className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
            <span className="hidden text-[11px] text-[#9CA3AF] sm:inline">
              {PT_BR.studio.infillLabel}:
            </span>
            <div role="group" aria-label={PT_BR.studio.infillLabel} className="inline-flex gap-0.5">
              {INFILL_OPTIONS.map((option) => {
                const active = infillPercent === option;
                return (
                  <button
                    key={option}
                    type="button"
                    data-testid={`infill-${option}`}
                    aria-pressed={active}
                    onClick={() => onChangeInfill(option)}
                    className={`cursor-pointer rounded px-1.5 py-0.5 font-mono text-[11px] tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316] ${
                      active
                        ? 'bg-[#F97316] font-semibold text-[#0B0C0E]'
                        : 'text-[#9CA3AF] hover:bg-[#1C1F26] hover:text-[#F3F4F6]'
                    }`}
                  >
                    {option}%
                  </button>
                );
              })}
            </div>
            <span className="h-3.5 w-px bg-[#2A2E37]" aria-hidden="true" />
            <span
              data-testid="studio-pla-weight"
              aria-label={`${PT_BR.studio.plaWeightLabel}: ${formattedWeight}`}
              className="font-mono text-xs font-semibold tabular-nums text-[#FDBA74]"
            >
              {formattedWeight}
            </span>
          </div>

          <Button
            ref={toggleBtnRef}
            type="button"
            variant={paramsOpen ? 'active' : 'secondary'}
            size="sm"
            data-testid="studio-params-toggle"
            aria-expanded={paramsOpen}
            aria-controls="studio-params-drawer"
            onClick={() => setParamsOpen((prev) => !prev)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{PT_BR.studio.paramsDrawerToggle}</span>
          </Button>

          <Button
            type="button"
            variant="primary"
            size="sm"
            data-testid="studio-export-stl"
            disabled={!mesh || loading}
            onClick={onExportStl}
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{PT_BR.studio.quickDownloadStl}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="studio-go-codigo"
            onClick={onGoCode}
          >
            <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{PT_BR.studio.openCodeCta}</span>
          </Button>
        </div>
      </div>

      {/* Palco 3D em tela cheia + drawer lateral de parâmetros opcional */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          <Viewport3D
            mesh={mesh}
            loading={loading}
            error={error}
            className="min-h-0 min-w-0 flex-1"
          />
        </div>

        {paramsOpen ? (
          <aside
            id="studio-params-drawer"
            data-testid="studio-params-drawer"
            aria-label="Ajuste rápido de parâmetros no Estúdio 3D"
            className="absolute inset-y-0 right-0 z-30 flex w-full max-w-xs shrink-0 flex-col border-l border-[#2A2E37] bg-[#14161A] p-3.5 shadow-2xl sm:static sm:z-auto sm:w-72 sm:max-w-none sm:shadow-none"
          >
            <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#2A2E37] pb-2.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#F3F4F6]">
                {PT_BR.presets.paramsTitle}
              </span>
              <div className="flex items-center gap-1">
                {!isAiActive ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    data-testid="studio-reset-params"
                    aria-label={PT_BR.presets.resetDefaultAria}
                    onClick={onResetParams}
                    className="h-6 px-2 text-[11px]"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>{PT_BR.presets.resetDefault}</span>
                  </Button>
                ) : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Fechar painel de parâmetros"
                  onClick={closeParamsDrawer}
                  className="h-6 w-6"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            </div>

            {isAiActive ? (
              <p className="rounded-md border border-[#2A2E37] bg-[#0B0C0E]/70 p-2.5 text-xs leading-relaxed text-[#9CA3AF]">
                {PT_BR.presets.aiActiveHint}
              </p>
            ) : (
              <div className="space-y-3 overflow-y-auto pr-1">
                {selectedPreset.parameters.map((spec) => {
                  const current = params[spec.key] ?? spec.defaultValue;
                  const formattedCurrent = formatParamValue(current, spec.unit);
                  const inputId = `studio-param-${selectedPreset.id}-${spec.key}`;
                  return (
                    <div key={spec.key} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <label htmlFor={inputId} className="text-xs text-[#D1D5DB]">
                          {spec.label}
                        </label>
                        <span className="font-mono text-xs font-medium tabular-nums text-[#FDBA74]">
                          {formattedCurrent}
                        </span>
                      </div>
                      <input
                        id={inputId}
                        type="range"
                        data-testid={`studio-slider-${spec.key}`}
                        min={spec.min}
                        max={spec.max}
                        step={spec.step}
                        value={current}
                        aria-label={`${spec.label} (${spec.unit})`}
                        aria-valuetext={formattedCurrent}
                        onChange={(e) => onChangeParam(spec.key, Number(e.target.value))}
                        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#2A2E37] accent-[#F97316] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
                      />
                    </div>
                  );
                })}
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </main>
  );
}
