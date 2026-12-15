import type { IRDocument, IRNode } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const LARGURA_SPEC: ParamSpec = {
  key: 'largura',
  label: 'Largura',
  unit: 'mm',
  min: 30,
  max: 300,
  step: 1,
  defaultValue: 80,
};
const PROF_SPEC: ParamSpec = {
  key: 'profundidade',
  label: 'Profundidade',
  unit: 'mm',
  min: 30,
  max: 300,
  step: 1,
  defaultValue: 60,
};
const ESP_SPEC: ParamSpec = {
  key: 'espessura',
  label: 'Espessura',
  unit: 'mm',
  min: 2,
  max: 30,
  step: 0.5,
  defaultValue: 6,
};
const MARGEM_SPEC: ParamSpec = {
  key: 'margemFuros',
  label: 'Margem dos furos de canto',
  unit: 'mm',
  min: 5,
  max: 50,
  step: 1,
  defaultValue: 10,
};
const CANTO_SPEC: ParamSpec = {
  key: 'diametroFuroCanto',
  label: 'Diâmetro dos furos de canto',
  unit: 'mm',
  min: 2,
  max: 20,
  step: 0.5,
  defaultValue: 5.2,
};
const CENTRAL_SPEC: ParamSpec = {
  key: 'diametroFuroCentral',
  label: 'Diâmetro do furo central (0 = sem furo)',
  unit: 'mm',
  min: 0,
  max: 150,
  step: 1,
  defaultValue: 20,
};

const PARAMETERS: readonly ParamSpec[] = [
  LARGURA_SPEC,
  PROF_SPEC,
  ESP_SPEC,
  MARGEM_SPEC,
  CANTO_SPEC,
  CENTRAL_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface MountingPlateParams {
  readonly largura: number;
  readonly profundidade: number;
  readonly espessura: number;
  readonly margemFuros: number;
  readonly diametroFuroCanto: number;
  readonly diametroFuroCentral: number;
}

function normalizeMountingPlate(values: ParamValues): MountingPlateParams {
  const largura = readClamped(values, LARGURA_SPEC);
  const profundidade = readClamped(values, PROF_SPEC);
  const espessura = readClamped(values, ESP_SPEC);

  const minDim = Math.min(largura, profundidade);
  const maxMargem = Math.min(MARGEM_SPEC.max, minDim / 2 - 5);
  const margemFuros = clampRange(readClamped(values, MARGEM_SPEC), MARGEM_SPEC.min, maxMargem);

  const hx = largura / 2 - margemFuros;
  const hy = profundidade / 2 - margemFuros;
  const maxFuroCanto = Math.min(CANTO_SPEC.max, (margemFuros - 2) * 2, hx * 2 - 4, hy * 2 - 4);
  const diametroFuroCanto = clampRange(
    readClamped(values, CANTO_SPEC),
    CANTO_SPEC.min,
    maxFuroCanto,
  );

  const distCorner = Math.hypot(hx, hy);
  const maxCentral = Math.max(
    0,
    Math.min(CENTRAL_SPEC.max, (distCorner - diametroFuroCanto / 2 - 3) * 2, minDim - 6),
  );
  const rawCentral = clampRange(readClamped(values, CENTRAL_SPEC), 0, maxCentral);
  const diametroFuroCentral = rawCentral < 1 ? 0 : rawCentral;

  return {
    largura,
    profundidade,
    espessura,
    margemFuros,
    diametroFuroCanto,
    diametroFuroCentral,
  };
}

function clampMountingPlateParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeMountingPlate(values) });
}

function makeThroughHole(
  id: string,
  label: string,
  x: number,
  y: number,
  espessura: number,
  radius: number,
): IRNode {
  return {
    id,
    type: 'translate',
    label,
    offset: [round4(x), round4(y), round4(espessura / 2)],
    child: {
      id: `${id}-cyl`,
      type: 'cylinder',
      height: round4(espessura + 2),
      radius: round4(radius),
      segments: SEGMENTS,
      center: true,
    },
  };
}

function buildMountingPlateIR(values: ParamValues): IRDocument {
  const { largura, profundidade, espessura, margemFuros, diametroFuroCanto, diametroFuroCentral } =
    normalizeMountingPlate(values);

  const hx = largura / 2 - margemFuros;
  const hy = profundidade / 2 - margemFuros;
  const rCorner = diametroFuroCanto / 2;

  const corners: readonly (readonly [string, number, number])[] = [
    ['se', -hx, hy],
    ['sd', hx, hy],
    ['ie', -hx, -hy],
    ['id', hx, -hy],
  ];

  const subtract: IRNode[] = corners.map(([tag, x, y]) =>
    makeThroughHole(`furo-canto-${tag}`, `Furo de canto (${tag})`, x, y, espessura, rCorner),
  );

  if (diametroFuroCentral > 0) {
    subtract.push(
      makeThroughHole(
        'furo-central',
        'Furo central passante',
        0,
        0,
        espessura,
        diametroFuroCentral / 2,
      ),
    );
  }

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Placa de montagem',
    root: {
      id: 'placa-montagem',
      type: 'difference',
      label: 'Placa adaptadora retangular com furação paramétrica',
      base: {
        id: 'placa-base-pos',
        type: 'translate',
        label: 'Chapa retangular base',
        offset: [round4(-largura / 2), round4(-profundidade / 2), 0],
        child: {
          id: 'placa-base',
          type: 'cube',
          size: [round4(largura), round4(profundidade), round4(espessura)],
        },
      },
      subtract,
    },
  };
}

export const mountingPlatePreset: PresetDefinition = {
  id: 'placa-montagem',
  name: 'Placa de Montagem',
  description:
    'Placa adaptadora retangular com 4 furos de canto ajustáveis, furo central opcional e espessura paramétrica.',
  category: 'suportes',
  sourceRepo: 'Inspirado em nophead/NopSCADlib',
  license: 'GPL-3.0',
  tags: Object.freeze(['placa', 'adaptador', 'montagem', 'furos', 'chapa']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampMountingPlateParams,
  buildIR: buildMountingPlateIR,
};
