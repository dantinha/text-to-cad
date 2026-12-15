import type { IRDocument } from '@/core/contracts';

export type PresetCategory = 'suportes' | 'transmissao' | 'organizacao' | 'conexoes';

export const PRESET_CATEGORY_LABELS: Readonly<Record<PresetCategory, string>> = Object.freeze({
  suportes: 'Fixação & Suportes',
  transmissao: 'Transmissão & Motores',
  organizacao: 'Organizadores & Caixas',
  conexoes: 'Espaçadores & Conexões',
});

export interface ParamSpec {
  readonly key: string;
  readonly label: string;
  readonly unit: 'mm' | 'un';
  readonly min: number;
  readonly max: number;
  readonly step: number;
  readonly defaultValue: number;
  readonly integer?: boolean;
}

export type ParamValues = Readonly<Record<string, number>>;

export interface PresetDefinition {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly category: PresetCategory;
  readonly sourceRepo: string;
  readonly license: string;
  readonly tags: readonly string[];
  readonly parameters: readonly ParamSpec[];
  readonly defaultParams: ParamValues;
  readonly clampParams: (values: ParamValues) => ParamValues;
  readonly buildIR: (values: ParamValues) => IRDocument;
}
