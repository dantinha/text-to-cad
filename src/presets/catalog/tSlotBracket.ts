import type { IRDocument, IRNode, Vec2 } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const PERFIL_SPEC: ParamSpec = {
  key: 'tamanhoPerfil',
  label: 'Largura do perfil',
  unit: 'mm',
  min: 16,
  max: 40,
  step: 2,
  defaultValue: 20,
};
const ABA_SPEC: ParamSpec = {
  key: 'comprimentoAba',
  label: 'Comprimento da aba',
  unit: 'mm',
  min: 20,
  max: 80,
  step: 2,
  defaultValue: 28,
};
const BASE_SPEC: ParamSpec = {
  key: 'espessuraBase',
  label: 'Espessura das abas',
  unit: 'mm',
  min: 3,
  max: 10,
  step: 0.5,
  defaultValue: 4.5,
};
const NERVURA_SPEC: ParamSpec = {
  key: 'espessuraNervura',
  label: 'Espessura das nervuras',
  unit: 'mm',
  min: 2,
  max: 8,
  step: 0.5,
  defaultValue: 3,
};
const FURO_SPEC: ParamSpec = {
  key: 'diametroFuro',
  label: 'Diâmetro dos furos',
  unit: 'mm',
  min: 3,
  max: 10,
  step: 0.2,
  defaultValue: 5.4,
};

const PARAMETERS: readonly ParamSpec[] = [
  PERFIL_SPEC,
  ABA_SPEC,
  BASE_SPEC,
  NERVURA_SPEC,
  FURO_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface TSlotBracketParams {
  readonly tamanhoPerfil: number;
  readonly comprimentoAba: number;
  readonly espessuraBase: number;
  readonly espessuraNervura: number;
  readonly diametroFuro: number;
}

function normalizeTSlotBracket(values: ParamValues): TSlotBracketParams {
  const tamanhoPerfil = readClamped(values, PERFIL_SPEC);
  const comprimentoAba = readClamped(values, ABA_SPEC);

  const maxBase = Math.min(BASE_SPEC.max, comprimentoAba - 12);
  const espessuraBase = clampRange(readClamped(values, BASE_SPEC), BASE_SPEC.min, maxBase);

  const maxNervura = Math.min(NERVURA_SPEC.max, (tamanhoPerfil - 6) / 2);
  const espessuraNervura = clampRange(
    readClamped(values, NERVURA_SPEC),
    NERVURA_SPEC.min,
    maxNervura,
  );

  const innerWidth = tamanhoPerfil - 2 * espessuraNervura;
  const usableArm = comprimentoAba - espessuraBase;
  const maxFuro = Math.min(FURO_SPEC.max, innerWidth - 1.5, usableArm - 4);
  const diametroFuro = clampRange(readClamped(values, FURO_SPEC), FURO_SPEC.min, maxFuro);

  return { tamanhoPerfil, comprimentoAba, espessuraBase, espessuraNervura, diametroFuro };
}

function clampTSlotBracketParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeTSlotBracket(values) });
}

function makeRib(
  id: string,
  label: string,
  xLeft: number,
  comprimentoAba: number,
  espessuraNervura: number,
): IRNode {
  const polygon: readonly Vec2[] = [
    [0, 0],
    [round4(comprimentoAba), 0],
    [0, round4(comprimentoAba)],
  ];
  return {
    id,
    type: 'translate',
    label,
    offset: [round4(xLeft), 0, 0],
    child: {
      id: `${id}-rot`,
      type: 'rotate',
      degrees: [90, 0, 90],
      child: {
        id: `${id}-ext`,
        type: 'extrude',
        polygon,
        height: round4(espessuraNervura),
      },
    },
  };
}

function makeHorizontalSlot(
  id: string,
  yCenter: number,
  slotHalf: number,
  zMid: number,
  cutDepth: number,
  diametroFuro: number,
): IRNode {
  const r = round4(diametroFuro / 2);
  return {
    id,
    type: 'union',
    label: 'Furo oblongo na aba horizontal',
    children: [
      {
        id: `${id}-c1`,
        type: 'translate',
        offset: [0, round4(yCenter - slotHalf), round4(zMid)],
        child: {
          id: `${id}-c1-cyl`,
          type: 'cylinder',
          height: round4(cutDepth),
          radius: r,
          segments: SEGMENTS,
          center: true,
        },
      },
      {
        id: `${id}-c2`,
        type: 'translate',
        offset: [0, round4(yCenter + slotHalf), round4(zMid)],
        child: {
          id: `${id}-c2-cyl`,
          type: 'cylinder',
          height: round4(cutDepth),
          radius: r,
          segments: SEGMENTS,
          center: true,
        },
      },
      {
        id: `${id}-meio`,
        type: 'translate',
        offset: [0, round4(yCenter), round4(zMid)],
        child: {
          id: `${id}-meio-box`,
          type: 'cube',
          size: [round4(diametroFuro), round4(2 * slotHalf), round4(cutDepth)],
          center: true,
        },
      },
    ],
  };
}

function makeVerticalSlot(
  id: string,
  zCenter: number,
  slotHalf: number,
  yMid: number,
  cutDepth: number,
  diametroFuro: number,
): IRNode {
  const r = round4(diametroFuro / 2);
  return {
    id,
    type: 'union',
    label: 'Furo oblongo na aba vertical',
    children: [
      {
        id: `${id}-c1`,
        type: 'translate',
        offset: [0, round4(yMid), round4(zCenter - slotHalf)],
        child: {
          id: `${id}-c1-rot`,
          type: 'rotate',
          degrees: [90, 0, 0],
          child: {
            id: `${id}-c1-cyl`,
            type: 'cylinder',
            height: round4(cutDepth),
            radius: r,
            segments: SEGMENTS,
            center: true,
          },
        },
      },
      {
        id: `${id}-c2`,
        type: 'translate',
        offset: [0, round4(yMid), round4(zCenter + slotHalf)],
        child: {
          id: `${id}-c2-rot`,
          type: 'rotate',
          degrees: [90, 0, 0],
          child: {
            id: `${id}-c2-cyl`,
            type: 'cylinder',
            height: round4(cutDepth),
            radius: r,
            segments: SEGMENTS,
            center: true,
          },
        },
      },
      {
        id: `${id}-meio`,
        type: 'translate',
        offset: [0, round4(yMid), round4(zCenter)],
        child: {
          id: `${id}-meio-box`,
          type: 'cube',
          size: [round4(diametroFuro), round4(cutDepth), round4(2 * slotHalf)],
          center: true,
        },
      },
    ],
  };
}

function buildTSlotBracketIR(values: ParamValues): IRDocument {
  const { tamanhoPerfil, comprimentoAba, espessuraBase, espessuraNervura, diametroFuro } =
    normalizeTSlotBracket(values);

  const usableArm = comprimentoAba - espessuraBase;
  const armCenter = round4(espessuraBase + usableArm / 2);
  const slotHalf = round4(Math.min(2.5, (usableArm - diametroFuro - 2) / 2));
  const cutDepth = round4(espessuraBase + 2);

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Cantoneira perfil 2020',
    root: {
      id: 'cantoneira-perfil-2020',
      type: 'difference',
      label: 'Cantoneira 2020 com nervuras e furos oblongos M5',
      base: {
        id: 'cantoneira-corpo',
        type: 'union',
        label: 'Abas ortogonais e nervuras laterais',
        children: [
          {
            id: 'aba-horizontal-pos',
            type: 'translate',
            label: 'Aba horizontal',
            offset: [round4(-tamanhoPerfil / 2), 0, 0],
            child: {
              id: 'aba-horizontal',
              type: 'cube',
              size: [round4(tamanhoPerfil), round4(comprimentoAba), round4(espessuraBase)],
            },
          },
          {
            id: 'aba-vertical-pos',
            type: 'translate',
            label: 'Aba vertical',
            offset: [round4(-tamanhoPerfil / 2), 0, 0],
            child: {
              id: 'aba-vertical',
              type: 'cube',
              size: [round4(tamanhoPerfil), round4(espessuraBase), round4(comprimentoAba)],
            },
          },
          makeRib(
            'nervura-esq',
            'Nervura estrutural esquerda',
            -tamanhoPerfil / 2,
            comprimentoAba,
            espessuraNervura,
          ),
          makeRib(
            'nervura-dir',
            'Nervura estrutural direita',
            tamanhoPerfil / 2 - espessuraNervura,
            comprimentoAba,
            espessuraNervura,
          ),
        ],
      },
      subtract: [
        makeHorizontalSlot(
          'oblongo-horizontal',
          armCenter,
          slotHalf,
          espessuraBase / 2,
          cutDepth,
          diametroFuro,
        ),
        makeVerticalSlot(
          'oblongo-vertical',
          armCenter,
          slotHalf,
          espessuraBase / 2,
          cutDepth,
          diametroFuro,
        ),
      ],
    },
  };
}

export const tSlotBracketPreset: PresetDefinition = {
  id: 'cantoneira-perfil-2020',
  name: 'Cantoneira Perfil 2020',
  description:
    'Cantoneira estrutural de 90° para perfil de alumínio 2020 com nervuras triangulares e furos oblongos M5.',
  category: 'suportes',
  sourceRepo: 'Inspirado em VoronDesign/Voron-2',
  license: 'GPL-3.0',
  tags: Object.freeze(['cantoneira', 'perfil-2020', 'extrudado', 'voron', 'estrutural']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampTSlotBracketParams,
  buildIR: buildTSlotBracketIR,
};
