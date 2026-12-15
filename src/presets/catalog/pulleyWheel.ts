import type { IRDocument } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const EXT_SPEC: ParamSpec = {
  key: 'diametroExterno',
  label: 'Diâmetro externo da flange',
  unit: 'mm',
  min: 18,
  max: 120,
  step: 1,
  defaultValue: 36,
};
const CANAL_DIA_SPEC: ParamSpec = {
  key: 'diametroCanal',
  label: 'Diâmetro do canal',
  unit: 'mm',
  min: 12,
  max: 110,
  step: 1,
  defaultValue: 28,
};
const CANAL_LARG_SPEC: ParamSpec = {
  key: 'larguraCanal',
  label: 'Largura do canal',
  unit: 'mm',
  min: 3,
  max: 40,
  step: 0.5,
  defaultValue: 8,
};
const FLANGE_ESP_SPEC: ParamSpec = {
  key: 'espessuraFlange',
  label: 'Espessura das flanges',
  unit: 'mm',
  min: 1.5,
  max: 10,
  step: 0.5,
  defaultValue: 2.5,
};
const ROLAMENTO_SPEC: ParamSpec = {
  key: 'diametroRolamento',
  label: 'Diâmetro do furo (rolamento)',
  unit: 'mm',
  min: 4,
  max: 60,
  step: 0.5,
  defaultValue: 22,
};

const PARAMETERS: readonly ParamSpec[] = [
  EXT_SPEC,
  CANAL_DIA_SPEC,
  CANAL_LARG_SPEC,
  FLANGE_ESP_SPEC,
  ROLAMENTO_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface PulleyWheelParams {
  readonly diametroExterno: number;
  readonly diametroCanal: number;
  readonly larguraCanal: number;
  readonly espessuraFlange: number;
  readonly diametroRolamento: number;
}

function normalizePulleyWheel(values: ParamValues): PulleyWheelParams {
  const diametroExterno = readClamped(values, EXT_SPEC);
  const larguraCanal = readClamped(values, CANAL_LARG_SPEC);
  const espessuraFlange = readClamped(values, FLANGE_ESP_SPEC);

  const maxCanal = Math.min(CANAL_DIA_SPEC.max, diametroExterno - 3);
  const diametroCanal = clampRange(
    readClamped(values, CANAL_DIA_SPEC),
    CANAL_DIA_SPEC.min,
    maxCanal,
  );

  const maxRolamento = Math.min(ROLAMENTO_SPEC.max, diametroCanal - 4);
  const diametroRolamento = clampRange(
    readClamped(values, ROLAMENTO_SPEC),
    ROLAMENTO_SPEC.min,
    maxRolamento,
  );

  return {
    diametroExterno,
    diametroCanal,
    larguraCanal,
    espessuraFlange,
    diametroRolamento,
  };
}

function clampPulleyWheelParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizePulleyWheel(values) });
}

function buildPulleyWheelIR(values: ParamValues): IRDocument {
  const { diametroExterno, diametroCanal, larguraCanal, espessuraFlange, diametroRolamento } =
    normalizePulleyWheel(values);

  const alturaTotal = round4(larguraCanal + 2 * espessuraFlange);
  const rExt = round4(diametroExterno / 2);
  const rCanal = round4(diametroCanal / 2);
  const rBearing = round4(diametroRolamento / 2);

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Polia guia',
    root: {
      id: 'polia-guia',
      type: 'difference',
      label: 'Polia guia com flanges, canal central e alojamento de rolamento',
      base: {
        id: 'polia-corpo',
        type: 'union',
        label: 'Flanges superior e inferior e tambor central',
        children: [
          {
            id: 'flange-inferior',
            type: 'cylinder',
            label: 'Flange inferior',
            height: round4(espessuraFlange),
            radius: rExt,
            segments: SEGMENTS,
          },
          {
            id: 'tambor-canal-pos',
            type: 'translate',
            label: 'Canal central rebaixado',
            offset: [0, 0, round4(espessuraFlange - 0.5)],
            child: {
              id: 'tambor-canal',
              type: 'cylinder',
              height: round4(larguraCanal + 1),
              radius: rCanal,
              segments: SEGMENTS,
            },
          },
          {
            id: 'flange-superior-pos',
            type: 'translate',
            label: 'Flange superior',
            offset: [0, 0, round4(espessuraFlange + larguraCanal)],
            child: {
              id: 'flange-superior',
              type: 'cylinder',
              height: round4(espessuraFlange),
              radius: rExt,
              segments: SEGMENTS,
            },
          },
        ],
      },
      subtract: [
        {
          id: 'furo-rolamento-pos',
          type: 'translate',
          label: 'Alojamento central para rolamento',
          offset: [0, 0, round4(alturaTotal / 2)],
          child: {
            id: 'furo-rolamento',
            type: 'cylinder',
            height: round4(alturaTotal + 2),
            radius: rBearing,
            segments: SEGMENTS,
            center: true,
          },
        },
      ],
    },
  };
}

export const pulleyWheelPreset: PresetDefinition = {
  id: 'polia-guia',
  name: 'Polia Guia com Rolamento',
  description:
    'Polia guia com flanges superior e inferior, canal central rebaixado e furo para rolamento (608 / 625).',
  category: 'transmissao',
  sourceRepo: 'Inspirado em nophead/NopSCADlib',
  license: 'GPL-3.0',
  tags: Object.freeze(['polia', 'rolamento', 'correia', 'transmissao', 'gt2']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampPulleyWheelParams,
  buildIR: buildPulleyWheelIR,
};
