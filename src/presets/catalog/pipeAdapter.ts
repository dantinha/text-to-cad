import type { IRDocument } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const MAIOR_SPEC: ParamSpec = {
  key: 'diametroMaior',
  label: 'Diâmetro externo maior',
  unit: 'mm',
  min: 16,
  max: 200,
  step: 1,
  defaultValue: 50,
};
const MENOR_SPEC: ParamSpec = {
  key: 'diametroMenor',
  label: 'Diâmetro externo menor',
  unit: 'mm',
  min: 10,
  max: 180,
  step: 1,
  defaultValue: 32,
};
const BASE_H_SPEC: ParamSpec = {
  key: 'alturaBase',
  label: 'Altura da seção maior',
  unit: 'mm',
  min: 8,
  max: 100,
  step: 1,
  defaultValue: 25,
};
const TOPO_H_SPEC: ParamSpec = {
  key: 'alturaTopo',
  label: 'Altura da seção menor',
  unit: 'mm',
  min: 8,
  max: 100,
  step: 1,
  defaultValue: 25,
};
const PAREDE_SPEC: ParamSpec = {
  key: 'parede',
  label: 'Espessura da parede',
  unit: 'mm',
  min: 1.5,
  max: 12,
  step: 0.5,
  defaultValue: 3,
};

const PARAMETERS: readonly ParamSpec[] = [
  MAIOR_SPEC,
  MENOR_SPEC,
  BASE_H_SPEC,
  TOPO_H_SPEC,
  PAREDE_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface PipeAdapterParams {
  readonly diametroMaior: number;
  readonly diametroMenor: number;
  readonly alturaBase: number;
  readonly alturaTopo: number;
  readonly parede: number;
}

function normalizePipeAdapter(values: ParamValues): PipeAdapterParams {
  const diametroMaior = readClamped(values, MAIOR_SPEC);
  const alturaBase = readClamped(values, BASE_H_SPEC);
  const alturaTopo = readClamped(values, TOPO_H_SPEC);

  const maxMenor = Math.min(MENOR_SPEC.max, diametroMaior - 4);
  const diametroMenor = clampRange(readClamped(values, MENOR_SPEC), MENOR_SPEC.min, maxMenor);

  const maxParede = Math.min(PAREDE_SPEC.max, diametroMenor / 2 - 2);
  const parede = clampRange(readClamped(values, PAREDE_SPEC), PAREDE_SPEC.min, maxParede);

  return { diametroMaior, diametroMenor, alturaBase, alturaTopo, parede };
}

function clampPipeAdapterParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizePipeAdapter(values) });
}

function buildPipeAdapterIR(values: ParamValues): IRDocument {
  const { diametroMaior, diametroMenor, alturaBase, alturaTopo, parede } =
    normalizePipeAdapter(values);

  const rOuterBig = diametroMaior / 2;
  const rOuterSmall = diametroMenor / 2;
  const rInnerBig = rOuterBig - parede;
  const rInnerSmall = rOuterSmall - parede;
  const hTrans = rOuterBig - rOuterSmall;
  const totalHeight = round4(alturaBase + hTrans + alturaTopo);

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Adaptador redutor de tubo',
    root: {
      id: 'adaptador-tubo',
      type: 'difference',
      label: 'Adaptador redutor coaxial com transição cônica de 45°',
      base: {
        id: 'adaptador-externo',
        type: 'union',
        label: 'Corpo externo do redutor',
        children: [
          {
            id: 'secao-maior',
            type: 'cylinder',
            label: 'Seção inferior de diâmetro maior',
            height: round4(alturaBase),
            radius: round4(rOuterBig),
            segments: SEGMENTS,
          },
          {
            id: 'transicao-externa-pos',
            type: 'translate',
            label: 'Transição cônica externa',
            offset: [0, 0, round4(alturaBase)],
            child: {
              id: 'transicao-externa',
              type: 'intersection',
              children: [
                {
                  id: 'cone-externo',
                  type: 'cone',
                  height: round4(rOuterBig),
                  radius: round4(rOuterBig),
                  segments: SEGMENTS,
                },
                {
                  id: 'recorte-cone-externo',
                  type: 'cylinder',
                  height: round4(hTrans),
                  radius: round4(rOuterBig + 1),
                  segments: SEGMENTS,
                },
              ],
            },
          },
          {
            id: 'secao-menor-continua',
            type: 'cylinder',
            label: 'Seção superior de diâmetro menor',
            height: totalHeight,
            radius: round4(rOuterSmall),
            segments: SEGMENTS,
          },
        ],
      },
      subtract: [
        {
          id: 'furo-base-pos',
          type: 'translate',
          label: 'Passagem interna da seção maior',
          offset: [0, 0, -1],
          child: {
            id: 'furo-base',
            type: 'cylinder',
            height: round4(alturaBase + 1.1),
            radius: round4(rInnerBig),
            segments: SEGMENTS,
          },
        },
        {
          id: 'transicao-interna-pos',
          type: 'translate',
          label: 'Transição cônica interna',
          offset: [0, 0, round4(alturaBase)],
          child: {
            id: 'transicao-interna',
            type: 'intersection',
            children: [
              {
                id: 'cone-interno',
                type: 'cone',
                height: round4(rInnerBig),
                radius: round4(rInnerBig),
                segments: SEGMENTS,
              },
              {
                id: 'recorte-cone-interno',
                type: 'cylinder',
                height: round4(hTrans + 0.2),
                radius: round4(rInnerBig + 1),
                segments: SEGMENTS,
              },
            ],
          },
        },
        {
          id: 'furo-passante-pos',
          type: 'translate',
          label: 'Passagem interna superior contínua',
          offset: [0, 0, -1],
          child: {
            id: 'furo-passante',
            type: 'cylinder',
            height: round4(totalHeight + 2),
            radius: round4(rInnerSmall),
            segments: SEGMENTS,
          },
        },
      ],
    },
  };
}

export const pipeAdapterPreset: PresetDefinition = {
  id: 'adaptador-tubo',
  name: 'Adaptador Redutor de Tubo',
  description:
    'Adaptador redutor coaxial para conexão de tubos e mangueiras de diâmetros diferentes com transição cônica.',
  category: 'conexoes',
  sourceRepo: 'Inspirado em BelfrySCAD/BOSL2',
  license: 'BSD-2-Clause',
  tags: Object.freeze(['tubo', 'adaptador', 'redutor', 'mangueira', 'conexao']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampPipeAdapterParams,
  buildIR: buildPipeAdapterIR,
};
