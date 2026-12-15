import type { IRDocument, IRNode, Vec2 } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const FACES_SPEC: ParamSpec = {
  key: 'entreFaces',
  label: 'Medida entre faces (chave)',
  unit: 'mm',
  min: 8,
  max: 100,
  step: 1,
  defaultValue: 19,
};
const ALTURA_SPEC: ParamSpec = {
  key: 'altura',
  label: 'Altura da porca',
  unit: 'mm',
  min: 4,
  max: 60,
  step: 0.5,
  defaultValue: 10,
};
const FURO_SPEC: ParamSpec = {
  key: 'furoInterno',
  label: 'Diâmetro do furo interno',
  unit: 'mm',
  min: 3,
  max: 80,
  step: 0.5,
  defaultValue: 10.2,
};
const CHANFRO_SPEC: ParamSpec = {
  key: 'chanfroBorda',
  label: 'Chanfro das bordas',
  unit: 'mm',
  min: 0,
  max: 5,
  step: 0.25,
  defaultValue: 1,
};

const PARAMETERS: readonly ParamSpec[] = [FACES_SPEC, ALTURA_SPEC, FURO_SPEC, CHANFRO_SPEC];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface HexNutParams {
  readonly entreFaces: number;
  readonly altura: number;
  readonly furoInterno: number;
  readonly chanfroBorda: number;
}

function normalizeHexNut(values: ParamValues): HexNutParams {
  const entreFaces = readClamped(values, FACES_SPEC);
  const altura = readClamped(values, ALTURA_SPEC);

  const maxFuro = Math.min(FURO_SPEC.max, entreFaces - 3);
  const furoInterno = clampRange(readClamped(values, FURO_SPEC), FURO_SPEC.min, maxFuro);

  const rCirc = entreFaces / Math.sqrt(3);
  const maxChanfro = Math.min(CHANFRO_SPEC.max, altura * 0.35, (rCirc - furoInterno / 2) * 0.5);
  const chanfroBorda = clampRange(readClamped(values, CHANFRO_SPEC), CHANFRO_SPEC.min, maxChanfro);

  return { entreFaces, altura, furoInterno, chanfroBorda };
}

function clampHexNutParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeHexNut(values) });
}

function buildHexPolygon(rCirc: number): readonly Vec2[] {
  const points: Vec2[] = [];
  for (let i = 0; i < 6; i++) {
    const angle = (i * Math.PI) / 3;
    points.push([round4(rCirc * Math.cos(angle)), round4(rCirc * Math.sin(angle))]);
  }
  return points;
}

function buildHexNutIR(values: ParamValues): IRDocument {
  const { entreFaces, altura, furoInterno, chanfroBorda } = normalizeHexNut(values);

  const rCirc = entreFaces / Math.sqrt(3);
  const hexPrism: IRNode = {
    id: 'prisma-hexagonal',
    type: 'extrude',
    label: 'Prisma sextavado externo',
    polygon: buildHexPolygon(rCirc),
    height: round4(altura),
  };

  let body: IRNode = hexPrism;
  if (chanfroBorda > 0) {
    const coneSize = round4(altura + rCirc - chanfroBorda);
    body = {
      id: 'corpo-chanfrado',
      type: 'intersection',
      label: 'Corpo sextavado com chanfros de 45°',
      children: [
        hexPrism,
        {
          id: 'cone-chanfro-superior',
          type: 'cone',
          label: 'Envelope de chanfro superior',
          height: coneSize,
          radius: coneSize,
          segments: SEGMENTS,
        },
        {
          id: 'cone-chanfro-inferior-pos',
          type: 'translate',
          label: 'Envelope de chanfro inferior',
          offset: [0, 0, round4(altura)],
          child: {
            id: 'cone-chanfro-inferior-rot',
            type: 'rotate',
            degrees: [180, 0, 0],
            child: {
              id: 'cone-chanfro-inferior',
              type: 'cone',
              height: coneSize,
              radius: coneSize,
              segments: SEGMENTS,
            },
          },
        },
      ],
    };
  }

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Porca sextavada',
    root: {
      id: 'porca-sextavada',
      type: 'difference',
      label: 'Porca sextavada com furo passante central',
      base: body,
      subtract: [
        {
          id: 'furo-central-pos',
          type: 'translate',
          label: 'Furo interno passante',
          offset: [0, 0, round4(altura / 2)],
          child: {
            id: 'furo-central',
            type: 'cylinder',
            height: round4(altura + 2),
            radius: round4(furoInterno / 2),
            segments: SEGMENTS,
            center: true,
          },
        },
      ],
    },
  };
}

export const hexNutPreset: PresetDefinition = {
  id: 'porca-sextavada',
  name: 'Porca Sextavada',
  description:
    'Porca e adaptador sextavado extrudado com chanfros opcionais de 45° nas bordas e furo passante.',
  category: 'conexoes',
  sourceRepo: 'Inspirado em openscad/MCAD',
  license: 'LGPL-2.1',
  tags: Object.freeze(['porca', 'sextavado', 'hexagonal', 'rosca', 'fixacao']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampHexNutParams,
  buildIR: buildHexNutIR,
};
