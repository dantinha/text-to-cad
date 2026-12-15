import type { IRDocument } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const CABO_SPEC: ParamSpec = {
  key: 'diametroCabo',
  label: 'Diâmetro do cabo',
  unit: 'mm',
  min: 3,
  max: 30,
  step: 0.5,
  defaultValue: 8,
};
const PAREDE_SPEC: ParamSpec = {
  key: 'parede',
  label: 'Espessura da parede',
  unit: 'mm',
  min: 1.5,
  max: 6,
  step: 0.5,
  defaultValue: 2.5,
};
const PROF_SPEC: ParamSpec = {
  key: 'profundidade',
  label: 'Comprimento da presilha',
  unit: 'mm',
  min: 8,
  max: 50,
  step: 1,
  defaultValue: 14,
};
const ABA_SPEC: ParamSpec = {
  key: 'comprimentoAba',
  label: 'Comprimento da aba de fixação',
  unit: 'mm',
  min: 8,
  max: 30,
  step: 1,
  defaultValue: 14,
};
const PARAFUSO_SPEC: ParamSpec = {
  key: 'diametroParafuso',
  label: 'Diâmetro do furo do parafuso',
  unit: 'mm',
  min: 2.5,
  max: 8,
  step: 0.5,
  defaultValue: 4.2,
};

const PARAMETERS: readonly ParamSpec[] = [
  CABO_SPEC,
  PAREDE_SPEC,
  PROF_SPEC,
  ABA_SPEC,
  PARAFUSO_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface CableClipParams {
  readonly diametroCabo: number;
  readonly parede: number;
  readonly profundidade: number;
  readonly comprimentoAba: number;
  readonly diametroParafuso: number;
}

function normalizeCableClip(values: ParamValues): CableClipParams {
  const diametroCabo = readClamped(values, CABO_SPEC);
  const parede = readClamped(values, PAREDE_SPEC);
  const profundidade = readClamped(values, PROF_SPEC);
  const comprimentoAba = readClamped(values, ABA_SPEC);

  const maxParafuso = Math.min(PARAFUSO_SPEC.max, profundidade - 3, comprimentoAba - 3);
  const diametroParafuso = clampRange(
    readClamped(values, PARAFUSO_SPEC),
    PARAFUSO_SPEC.min,
    maxParafuso,
  );

  return { diametroCabo, parede, profundidade, comprimentoAba, diametroParafuso };
}

function clampCableClipParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeCableClip(values) });
}

function buildCableClipIR(values: ParamValues): IRDocument {
  const { diametroCabo, parede, profundidade, comprimentoAba, diametroParafuso } =
    normalizeCableClip(values);

  const rInner = diametroCabo / 2;
  const rOuter = rInner + parede;
  const abertura = round4(diametroCabo * 0.72);
  const tabTotalX = round4(rOuter + comprimentoAba);
  const screwX = round4(rOuter + comprimentoAba / 2);

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Presilha para cabo',
    root: {
      id: 'presilha-cabo',
      type: 'difference',
      label: 'Presilha em C para organização de cabos',
      base: {
        id: 'presilha-corpo',
        type: 'union',
        label: 'Anel do cabo e aba de fixação',
        children: [
          {
            id: 'anel-externo-pos',
            type: 'translate',
            label: 'Corpo cilíndrico da presilha',
            offset: [0, 0, round4(rOuter)],
            child: {
              id: 'anel-externo-rot',
              type: 'rotate',
              degrees: [90, 0, 0],
              child: {
                id: 'anel-externo',
                type: 'cylinder',
                height: round4(profundidade),
                radius: round4(rOuter),
                segments: SEGMENTS,
                center: true,
              },
            },
          },
          {
            id: 'aba-fixacao-pos',
            type: 'translate',
            label: 'Base plana de fixação',
            offset: [0, round4(-profundidade / 2), 0],
            child: {
              id: 'aba-fixacao',
              type: 'cube',
              size: [tabTotalX, round4(profundidade), round4(parede)],
            },
          },
        ],
      },
      subtract: [
        {
          id: 'canal-cabo-pos',
          type: 'translate',
          label: 'Canal interno do cabo',
          offset: [0, 0, round4(rOuter)],
          child: {
            id: 'canal-cabo-rot',
            type: 'rotate',
            degrees: [90, 0, 0],
            child: {
              id: 'canal-cabo',
              type: 'cylinder',
              height: round4(profundidade + 2),
              radius: round4(rInner),
              segments: SEGMENTS,
              center: true,
            },
          },
        },
        {
          id: 'abertura-encaixe-pos',
          type: 'translate',
          label: 'Abertura superior para encaixe rápido',
          offset: [round4(-abertura / 2), round4(-(profundidade + 2) / 2), round4(rOuter)],
          child: {
            id: 'abertura-encaixe',
            type: 'cube',
            size: [abertura, round4(profundidade + 2), round4(rOuter + 2)],
          },
        },
        {
          id: 'furo-parafuso-pos',
          type: 'translate',
          label: 'Furo do parafuso de fixação',
          offset: [screwX, 0, round4(parede / 2)],
          child: {
            id: 'furo-parafuso',
            type: 'cylinder',
            height: round4(parede + 2),
            radius: round4(diametroParafuso / 2),
            segments: SEGMENTS,
            center: true,
          },
        },
      ],
    },
  };
}

export const cableClipPreset: PresetDefinition = {
  id: 'presilha-cabo',
  name: 'Presilha para Cabo',
  description:
    'Organizador de cabos com base para parafuso e canal em C aberto para encaixe rápido.',
  category: 'organizacao',
  sourceRepo: 'Inspirado em VoronDesign/Voron-2',
  license: 'GPL-3.0',
  tags: Object.freeze(['cabo', 'presilha', 'organizador', 'clip', 'fio']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampCableClipParams,
  buildIR: buildCableClipIR,
};
