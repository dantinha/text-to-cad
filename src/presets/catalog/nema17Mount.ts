import type { IRDocument, IRNode, Vec2 } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;
const NEMA17_HOLE_HALF_SPAN = 15.5;
const NEMA17_M3_RADIUS = 1.7;
const GUSSET_THICKNESS = 3;

const LARGURA_SPEC: ParamSpec = {
  key: 'larguraPlaca',
  label: 'Largura da placa',
  unit: 'mm',
  min: 42,
  max: 80,
  step: 1,
  defaultValue: 46,
};
const PROFUNDIDADE_SPEC: ParamSpec = {
  key: 'profundidadeBase',
  label: 'Profundidade da base',
  unit: 'mm',
  min: 24,
  max: 80,
  step: 1,
  defaultValue: 40,
};
const ESPESSURA_SPEC: ParamSpec = {
  key: 'espessura',
  label: 'Espessura da chapa',
  unit: 'mm',
  min: 3,
  max: 12,
  step: 0.5,
  defaultValue: 5,
};
const RESSALTO_SPEC: ParamSpec = {
  key: 'diametroRessalto',
  label: 'Diâmetro do ressalto central',
  unit: 'mm',
  min: 18,
  max: 26,
  step: 0.5,
  defaultValue: 22.4,
};
const FURO_BASE_SPEC: ParamSpec = {
  key: 'diametroFuroBase',
  label: 'Diâmetro dos furos da base',
  unit: 'mm',
  min: 3,
  max: 10,
  step: 0.5,
  defaultValue: 5.2,
};

const PARAMETERS: readonly ParamSpec[] = [
  LARGURA_SPEC,
  PROFUNDIDADE_SPEC,
  ESPESSURA_SPEC,
  RESSALTO_SPEC,
  FURO_BASE_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface Nema17MountParams {
  readonly larguraPlaca: number;
  readonly profundidadeBase: number;
  readonly espessura: number;
  readonly diametroRessalto: number;
  readonly diametroFuroBase: number;
}

function normalizeNema17Mount(values: ParamValues): Nema17MountParams {
  const larguraPlaca = readClamped(values, LARGURA_SPEC);
  const profundidadeBase = readClamped(values, PROFUNDIDADE_SPEC);

  const maxEsp = Math.min(ESPESSURA_SPEC.max, profundidadeBase - 12);
  const espessura = clampRange(readClamped(values, ESPESSURA_SPEC), ESPESSURA_SPEC.min, maxEsp);
  const diametroRessalto = readClamped(values, RESSALTO_SPEC);

  const usableBaseY = profundidadeBase - espessura;
  const maxFuroBase = Math.min(FURO_BASE_SPEC.max, larguraPlaca / 2 - 6, usableBaseY - 6);
  const diametroFuroBase = clampRange(
    readClamped(values, FURO_BASE_SPEC),
    FURO_BASE_SPEC.min,
    maxFuroBase,
  );

  return { larguraPlaca, profundidadeBase, espessura, diametroRessalto, diametroFuroBase };
}

function clampNema17MountParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeNema17Mount(values) });
}

function makePlateHole(
  id: string,
  label: string,
  x: number,
  y: number,
  z: number,
  depth: number,
  radius: number,
): IRNode {
  return {
    id,
    type: 'translate',
    label,
    offset: [round4(x), round4(y), round4(z)],
    child: {
      id: `${id}-rot`,
      type: 'rotate',
      degrees: [90, 0, 0],
      child: {
        id: `${id}-cyl`,
        type: 'cylinder',
        height: round4(depth),
        radius: round4(radius),
        segments: SEGMENTS,
        center: true,
      },
    },
  };
}

function makeBaseHole(
  id: string,
  label: string,
  x: number,
  y: number,
  z: number,
  depth: number,
  radius: number,
): IRNode {
  return {
    id,
    type: 'translate',
    label,
    offset: [round4(x), round4(y), round4(z)],
    child: {
      id: `${id}-cyl`,
      type: 'cylinder',
      height: round4(depth),
      radius: round4(radius),
      segments: SEGMENTS,
      center: true,
    },
  };
}

function makeSideGusset(
  id: string,
  label: string,
  xLeft: number,
  espessura: number,
  gussetLen: number,
  gussetH: number,
): IRNode {
  const polygon: readonly Vec2[] = [
    [0, 0],
    [round4(gussetLen), 0],
    [0, round4(gussetH)],
  ];
  return {
    id,
    type: 'translate',
    label,
    offset: [round4(xLeft), round4(espessura - 0.5), round4(espessura - 0.5)],
    child: {
      id: `${id}-rot`,
      type: 'rotate',
      degrees: [90, 0, 90],
      child: {
        id: `${id}-ext`,
        type: 'extrude',
        polygon,
        height: GUSSET_THICKNESS,
      },
    },
  };
}

function buildNema17MountIR(values: ParamValues): IRDocument {
  const { larguraPlaca, profundidadeBase, espessura, diametroRessalto, diametroFuroBase } =
    normalizeNema17Mount(values);

  const alturaTotal = round4(espessura + larguraPlaca);
  const motorCenterZ = round4(espessura + larguraPlaca / 2);
  const cutDepth = round4(espessura + 2);
  const baseHoleX = round4(larguraPlaca / 4);
  const baseHoleY = round4(espessura + (profundidadeBase - espessura) / 2);
  const gussetLen = Math.min(profundidadeBase - espessura, 20);
  const gussetH = Math.min(larguraPlaca * 0.45, 22);

  const m3Offsets: readonly (readonly [string, number, number])[] = [
    ['se', -NEMA17_HOLE_HALF_SPAN, NEMA17_HOLE_HALF_SPAN],
    ['sd', NEMA17_HOLE_HALF_SPAN, NEMA17_HOLE_HALF_SPAN],
    ['ie', -NEMA17_HOLE_HALF_SPAN, -NEMA17_HOLE_HALF_SPAN],
    ['id', NEMA17_HOLE_HALF_SPAN, -NEMA17_HOLE_HALF_SPAN],
  ];

  const subtract: IRNode[] = [
    makePlateHole(
      'furo-ressalto-central',
      'Furo central do ressalto NEMA 17',
      0,
      espessura / 2,
      motorCenterZ,
      cutDepth,
      diametroRessalto / 2,
    ),
    ...m3Offsets.map(([tag, dx, dz]) =>
      makePlateHole(
        `furo-m3-${tag}`,
        `Furo M3 do motor (${tag})`,
        dx,
        espessura / 2,
        motorCenterZ + dz,
        cutDepth,
        NEMA17_M3_RADIUS,
      ),
    ),
    makeBaseHole(
      'furo-base-esq',
      'Furo de fixação esquerdo da base',
      -baseHoleX,
      baseHoleY,
      espessura / 2,
      cutDepth,
      diametroFuroBase / 2,
    ),
    makeBaseHole(
      'furo-base-dir',
      'Furo de fixação direito da base',
      baseHoleX,
      baseHoleY,
      espessura / 2,
      cutDepth,
      diametroFuroBase / 2,
    ),
  ];

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Suporte Motor NEMA 17',
    root: {
      id: 'suporte-nema17',
      type: 'difference',
      label: 'Suporte NEMA 17 com furação padrão e nervuras',
      base: {
        id: 'suporte-nema17-corpo',
        type: 'union',
        label: 'Corpo em L e nervuras laterais',
        children: [
          {
            id: 'base-horizontal-pos',
            type: 'translate',
            label: 'Base horizontal de fixação',
            offset: [round4(-larguraPlaca / 2), 0, 0],
            child: {
              id: 'base-horizontal',
              type: 'cube',
              size: [round4(larguraPlaca), round4(profundidadeBase), round4(espessura)],
            },
          },
          {
            id: 'placa-motor-pos',
            type: 'translate',
            label: 'Placa frontal do motor NEMA 17',
            offset: [round4(-larguraPlaca / 2), 0, 0],
            child: {
              id: 'placa-motor',
              type: 'cube',
              size: [round4(larguraPlaca), round4(espessura), alturaTotal],
            },
          },
          makeSideGusset(
            'nervura-esq',
            'Nervura lateral esquerda',
            -larguraPlaca / 2,
            espessura,
            gussetLen,
            gussetH,
          ),
          makeSideGusset(
            'nervura-dir',
            'Nervura lateral direita',
            larguraPlaca / 2 - GUSSET_THICKNESS,
            espessura,
            gussetLen,
            gussetH,
          ),
        ],
      },
      subtract,
    },
  };
}

export const nema17MountPreset: PresetDefinition = {
  id: 'suporte-nema17',
  name: 'Suporte Motor NEMA 17',
  description:
    'Suporte em L para motor de passo NEMA 17 com ressalto central Ø22 mm, 4 furos M3 (31×31 mm) e base reforçada.',
  category: 'transmissao',
  sourceRepo: 'Inspirado em openscad/MCAD',
  license: 'LGPL-2.1',
  tags: Object.freeze(['nema17', 'motor-de-passo', 'suporte', 'cnc', 'impressora-3d']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampNema17MountParams,
  buildIR: buildNema17MountIR,
};
