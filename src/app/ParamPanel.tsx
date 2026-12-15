import { ArrowRight, BookOpen, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { Badge, Button } from '@/components/ui';
import { PT_BR } from '@/i18n/pt-BR';
import { LIBRARY_MODELS, type ParamValues, type PresetDefinition } from '@/presets';
import { formatParamValue } from './cadMetrics';

export interface ParamPanelProps {
  readonly presets: readonly PresetDefinition[];
  readonly selectedPreset: PresetDefinition;
  readonly params: ParamValues;
  readonly isAiActive?: boolean;
  readonly onSelectPreset: (presetId: string) => void;
  readonly onChangeParam: (key: string, value: number) => void;
  readonly onResetParams: () => void;
  readonly onOpenLibrary?: () => void;
}

/**
 * Painel esquerdo da tela Modelar: seleção rápida dos 4 presets canônicos,
 * atalho para os 12 modelos open-source da Biblioteca e sliders paramétricos em mm/un.
 */
export function ParamPanel({
  presets,
  selectedPreset,
  params,
  isAiActive = false,
  onSelectPreset,
  onChangeParam,
  onResetParams,
  onOpenLibrary,
}: ParamPanelProps) {
  const isCatalogModelSelected =
    !isAiActive && !presets.some((preset) => preset.id === selectedPreset.id);

  return (
    <section aria-label="Presets e parâmetros do modelo" className="flex shrink-0 flex-col">
      {/* Peças rápidas + link Biblioteca */}
      <div className="border-b border-[#2A2E37] bg-[#14161A]/60 p-3.5">
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            {PT_BR.presets.sectionTitle}
          </p>
          <Badge variant="success">{PT_BR.library.zeroTokensBadge}</Badge>
        </div>

        <div
          role="group"
          aria-label="Selecionar modelo paramétrico"
          className="grid grid-cols-2 gap-1.5"
        >
          {presets.map((preset) => {
            const active = !isAiActive && preset.id === selectedPreset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                data-testid={`preset-${preset.id}`}
                onClick={() => onSelectPreset(preset.id)}
                className={`flex cursor-pointer flex-col rounded-md border px-2.5 py-2 text-left transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#F97316] ${
                  active
                    ? 'border-[#F97316]/70 bg-[#F97316]/15 text-[#F3F4F6]'
                    : 'border-[#2A2E37] bg-[#1C1F26] text-[#D1D5DB] hover:border-[#3A404D] hover:bg-[#242832]'
                }`}
              >
                <span className="truncate text-xs font-medium">{preset.name}</span>
                <span className="mt-0.5 line-clamp-1 text-[10px] text-[#9CA3AF]">
                  {preset.description}
                </span>
              </button>
            );
          })}
        </div>

        {onOpenLibrary ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            data-testid="open-library-cta"
            onClick={onOpenLibrary}
            className="mt-2.5 w-full justify-between"
          >
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
              <span>Ver {LIBRARY_MODELS.length} peças na Biblioteca</span>
            </span>
            <ArrowRight className="h-3.5 w-3.5 text-[#F97316]" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      {/* Sliders paramétricos */}
      <div className="flex flex-col bg-[#14161A]/40 p-3.5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#9CA3AF]">
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#F97316]" aria-hidden="true" />
            <span className="truncate">{PT_BR.presets.paramsTitle}</span>
          </div>

          {!isAiActive ? (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              data-testid="reset-params"
              aria-label={PT_BR.presets.resetDefaultAria}
              onClick={onResetParams}
              className="h-6 px-2 text-[11px]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>{PT_BR.presets.resetDefault}</span>
            </Button>
          ) : null}
        </div>

        {isCatalogModelSelected ? (
          <div
            data-testid="active-catalog-banner"
            className="mb-3 flex items-center justify-between gap-2 rounded-md border border-[#F97316]/40 bg-[#F97316]/10 px-2.5 py-1.5 text-[11px]"
          >
            <span className="truncate font-medium text-[#F3F4F6]">{selectedPreset.name}</span>
            <Badge variant="accent">Catálogo</Badge>
          </div>
        ) : null}

        {isAiActive ? (
          <p className="rounded-md border border-[#2A2E37] bg-[#1C1F26]/70 px-2.5 py-2 text-[11px] leading-relaxed text-[#9CA3AF]">
            {PT_BR.presets.aiActiveHint}
          </p>
        ) : (
          <div className="space-y-3">
            {selectedPreset.parameters.map((spec) => {
              const current = params[spec.key] ?? spec.defaultValue;
              const formattedCurrent = formatParamValue(current, spec.unit);
              const inputId = `param-${selectedPreset.id}-${spec.key}`;
              return (
                <div key={spec.key} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor={inputId} className="text-xs text-[#D1D5DB]">
                      {spec.label}
                    </label>
                    <span
                      data-testid={`param-value-${spec.key}`}
                      className="font-mono text-xs font-medium tabular-nums text-[#FDBA74]"
                    >
                      {formattedCurrent}
                    </span>
                  </div>
                  <input
                    id={inputId}
                    type="range"
                    data-testid={`param-slider-${spec.key}`}
                    min={spec.min}
                    max={spec.max}
                    step={spec.step}
                    value={current}
                    aria-label={`${spec.label} (${spec.unit})`}
                    aria-valuetext={formattedCurrent}
                    onChange={(e) => onChangeParam(spec.key, Number(e.target.value))}
                    className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-[#2A2E37] accent-[#F97316] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F97316]"
                  />
                  <div className="flex justify-between font-mono text-[10px] tabular-nums text-[#9CA3AF]">
                    <span>{formatParamValue(spec.min, spec.unit)}</span>
                    <span>{formatParamValue(spec.max, spec.unit)}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
