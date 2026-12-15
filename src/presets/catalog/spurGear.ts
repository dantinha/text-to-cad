import type { IRDocument, IRNode, Vec2 } from '@/core/contracts';
import { buildDefaultParams, clampRange, readClamped, round4 } from '../normalize';
import type { ParamSpec, ParamValues, PresetDefinition } from '../types';

const SEGMENTS = 48;

const MODULO_SPEC: ParamSpec = {
  key: 'modulo',
  label: 'Módulo',
  unit: 'mm',
  min: 1,
  max: 5,
  step: 0.25,
  defaultValue: 2,
};
const DENTES_SPEC: ParamSpec = {
  key: 'dentes',
  label: 'Número de dentes',
  unit: 'un',
  min: 8,
  max: 48,
  step: 1,
  defaultValue: 20,
  integer: true,
};
const ESPESSURA_SPEC: ParamSpec = {
  key: 'espessura',
  label: 'Espessura da engrenagem',
  unit: 'mm',
  min: 3,
  max: 40,
  step: 1,
  defaultValue: 10,
};
const FURO_SPEC: ParamSpec = {
  key: 'furoEixo',
  label: 'Diâmetro do furo do eixo',
  unit: 'mm',
  min: 2,
  max: 40,
  step: 0.5,
  defaultValue: 8,
};
const CUBO_SPEC: ParamSpec = {
  key: 'cuboAltura',
  label: 'Altura adicional do cubo',
  unit: 'mm',
  min: 0,
  max: 25,
  step: 1,
  defaultValue: 6,
};

const PARAMETERS: readonly ParamSpec[] = [
  MODULO_SPEC,
  DENTES_SPEC,
  ESPESSURA_SPEC,
  FURO_SPEC,
  CUBO_SPEC,
];

const DEFAULT_PARAMS = buildDefaultParams(PARAMETERS);

interface SpurGearParams {
  readonly modulo: number;
  readonly dentes: number;
  readonly espessura: number;
  readonly furoEixo: number;
  readonly cuboAltura: number;
}

function computeRootRadius(modulo: number, dentes: number): number {
  const rPitch = (modulo * dentes) / 2;
  return Math.max(2.5, rPitch - 1.25 * modulo);
}

function normalizeSpurGear(values: ParamValues): SpurGearParams {
  const modulo = readClamped(values, MODULO_SPEC);
  const dentes = readClamped(values, DENTES_SPEC);
  const espessura = readClamped(values, ESPESSURA_SPEC);
  const cuboAltura = readClamped(values, CUBO_SPEC);

  const rRoot = computeRootRadius(modulo, dentes);
  const maxFuro = Math.min(FURO_SPEC.max, (rRoot - 1.5) * 2);
  const furoEixo = clampRange(readClamped(values, FURO_SPEC), FURO_SPEC.min, maxFuro);

  return { modulo, dentes, espessura, furoEixo, cuboAltura };
}

function clampSpurGearParams(values: ParamValues): ParamValues {
  return Object.freeze({ ...normalizeSpurGear(values) });
}

function buildGearPolygon(modulo: number, dentes: number): readonly Vec2[] {
  const rPitch = (modulo * dentes) / 2;
  const rTip = rPitch + modulo;
  const rRoot = computeRootRadius(modulo, dentes);
  const pitchAngle = (2 * Math.PI) / dentes;
  const points: Vec2[] = [];

  for (let i = 0; i < dentes; i++) {
    const center = i * pitchAngle;
    const aRootLeft = center - 0.3 * pitchAngle;
    const aTipLeft = center - 0.15 * pitchAngle;
    const aTipRight = center + 0.15 * pitchAngle;
    const aRootRight = center + 0.3 * pitchAngle;

    points.push(
      [round4(rRoot * Math.cos(aRootLeft)), round4(rRoot * Math.sin(aRootLeft))],
      [round4(rTip * Math.cos(aTipLeft)), round4(rTip * Math.sin(aTipLeft))],
      [round4(rTip * Math.cos(aTipRight)), round4(rTip * Math.sin(aTipRight))],
      [round4(rRoot * Math.cos(aRootRight)), round4(rRoot * Math.sin(aRootRight))],
    );
  }

  return points;
}

function buildSpurGearIR(values: ParamValues): IRDocument {
  const { modulo, dentes, espessura, furoEixo, cuboAltura } = normalizeSpurGear(values);

  const rRoot = computeRootRadius(modulo, dentes);
  const rBore = furoEixo / 2;
  const totalHeight = round4(espessura + cuboAltura);

  const gearBody: IRNode = {
    id: 'corpo-dentado',
    type: 'extrude',
    label: `Corpo dentado (${dentes} dentes, módulo ${modulo})`,
    polygon: buildGearPolygon(modulo, dentes),
    height: round4(espessura),
  };

  const base: IRNode =
    cuboAltura > 0
      ? {
          id: 'engrenagem-com-cubo',
          type: 'union',
          label: 'Corpo dentado e cubo central',
          children: [
            gearBody,
            {
              id: 'cubo-central',
              type: 'cylinder',
              label: 'Cubo central de reforço',
              height: totalHeight,
              radius: round4(Math.min(rRoot - 0.2, Math.max(rBore + 1.2, rRoot * 0.6))),
              segments: SEGMENTS,
            },
          ],
        }
      : gearBody;

  return {
    schemaVersion: 1,
    units: 'mm',
    name: 'Engrenagem cilíndrica',
    root: {
      id: 'engrenagem-cilindrica',
      type: 'difference',
      label: 'Engrenagem cilíndrica de dentes retos',
      base,
      subtract: [
        {
          id: 'furo-eixo-pos',
          type: 'translate',
          label: 'Furo central do eixo',
          offset: [0, 0, round4(totalHeight / 2)],
          child: {
            id: 'furo-eixo',
            type: 'cylinder',
            height: round4(totalHeight + 2),
            radius: round4(rBore),
            segments: SEGMENTS,
            center: true,
          },
        },
      ],
    },
  };
}

export const spurGearPreset: PresetDefinition = {
  id: 'engrenagem-cilindrica',
  name: 'Engrenagem Cilíndrica',
  description:
    'Engrenagem cilíndrica de dentes retos com perfil trapezoidal paramétrico, cubo central e furo de eixo.',
  category: 'transmissao',
  sourceRepo: 'Inspirado em BelfrySCAD/BOSL2',
  license: 'BSD-2-Clause',
  tags: Object.freeze(['engrenagem', 'dentes', 'transmissao', 'mecanica', 'eixo']),
  parameters: PARAMETERS,
  defaultParams: DEFAULT_PARAMS,
  clampParams: clampSpurGearParams,
  buildIR: buildSpurGearIR,
};
