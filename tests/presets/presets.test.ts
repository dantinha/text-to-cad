import { beforeAll, describe, expect, it } from 'vitest';
import type { IRNode } from '@/core/contracts';
import { validateIR } from '@/core/ir/validate';
import { emitScad } from '@/core/scad';
import { evaluateInNode } from '@/kernel/evaluate';
import {
  LIBRARY_MODELS,
  PRESETS,
  PRESET_CATEGORY_LABELS,
  bushingPreset,
  dividerBoxPreset,
  flangePreset,
  getPresetById,
  lBracketPreset,
  type ParamValues,
  type PresetCategory,
  type PresetDefinition,
} from '@/presets';
import { cubeDoc } from '../fixtures/ir';

function collectNodeIds(root: IRNode): string[] {
  const ids: string[] = [];
  const visit = (node: IRNode): void => {
    ids.push(node.id);
    switch (node.type) {
      case 'translate':
      case 'rotate':
      case 'scale':
      case 'mirror':
        visit(node.child);
        break;
      case 'union':
      case 'intersection':
        node.children.forEach(visit);
        break;
      case 'difference':
        visit(node.base);
        node.subtract.forEach(visit);
        break;
      default:
        break;
    }
  };
  visit(root);
  return ids;
}

function extremeValues(preset: PresetDefinition, bound: 'min' | 'max'): ParamValues {
  return Object.fromEntries(preset.parameters.map((p) => [p.key, p[bound]]));
}

describe('presets: catálogo e metadados', () => {
  it('exporta os 4 presets obrigatórios e resolve por id via getPresetById', () => {
    expect(PRESETS).toHaveLength(4);
    expect(PRESETS.map((p) => p.id)).toEqual(['suporte-l', 'flange', 'caixa-divisorias', 'bucha']);

    expect(getPresetById('suporte-l')).toBe(lBracketPreset);
    expect(getPresetById('flange')).toBe(flangePreset);
    expect(getPresetById('caixa-divisorias')).toBe(dividerBoxPreset);
    expect(getPresetById('bucha')).toBe(bushingPreset);
    expect(getPresetById('inexistente')).toBeUndefined();
  });

  it.each(PRESETS)(
    '$id possui specs consistentes e defaultParams dentro de [min, max]',
    (preset) => {
      expect(preset.name.length).toBeGreaterThan(0);
      expect(preset.description.length).toBeGreaterThan(0);
      expect(preset.parameters.length).toBeGreaterThanOrEqual(5);

      for (const spec of preset.parameters) {
        expect(spec.min).toBeLessThan(spec.max);
        expect(spec.step).toBeGreaterThan(0);
        expect(spec.defaultValue).toBeGreaterThanOrEqual(spec.min);
        expect(spec.defaultValue).toBeLessThanOrEqual(spec.max);
        expect(preset.defaultParams[spec.key]).toBe(spec.defaultValue);
      }
    },
  );
});

describe('presets: validação IR, pureza e emissão OpenSCAD', () => {
  it.each(PRESETS)(
    '$id gera IR válido (validateIR) com ids únicos em default, min e max',
    (preset) => {
      const cases = [
        preset.defaultParams,
        extremeValues(preset, 'min'),
        extremeValues(preset, 'max'),
      ];

      for (const params of cases) {
        const doc = preset.buildIR(params);
        const validation = validateIR(doc);
        expect(validation.ok).toBe(true);

        const ids = collectNodeIds(doc.root);
        expect(new Set(ids).size).toBe(ids.length);
      }
    },
  );

  it.each(PRESETS)('$id tem buildIR puro, determinístico e compatível com emitScad', (preset) => {
    const frozen = Object.freeze({ ...preset.defaultParams });
    const first = preset.buildIR(frozen);
    const second = preset.buildIR(frozen);

    expect(first).toEqual(second);

    const scad = emitScad(first);
    expect(scad).toContain('// Modelo:');
    expect(scad).toContain('// Unidade: mm | Eixo Z para cima');
    expect(scad.trim().length).toBeGreaterThan(40);
  });
});

describe('presets: invariantes de clampParams', () => {
  it('suporte-l normaliza limites, NaN/ausentes e garante folga mínima de parede para furos', () => {
    const clamped = lBracketPreset.clampParams({
      largura: 20,
      altura: 25,
      profundidade: 25,
      espessura: 25,
      diametroFuro: 30,
    });

    expect(clamped['espessura']).toBeLessThanOrEqual(15);
    expect(clamped['diametroFuro']).toBeLessThanOrEqual((clamped['largura'] ?? 0) / 2 - 4);
    expect(clamped['diametroFuro']).toBeGreaterThanOrEqual(2);
    expect(validateIR(lBracketPreset.buildIR(clamped)).ok).toBe(true);

    const fallback = lBracketPreset.clampParams({ largura: Number.NaN });
    expect(fallback).toEqual(lBracketPreset.defaultParams);
  });

  it('flange arredonda qtdFuros inteiro, garante furo central menor que externo e folga nos furos', () => {
    const clamped = flangePreset.clampParams({
      diametroExterno: 30,
      diametroFuroCentral: 40,
      espessura: 1,
      qtdFuros: 23.7,
      diametroFuroParafuso: 25,
    });

    expect(Number.isInteger(clamped['qtdFuros'])).toBe(true);
    expect(clamped['diametroFuroCentral']).toBeLessThanOrEqual(
      (clamped['diametroExterno'] ?? 0) - 12,
    );
    expect(clamped['espessura']).toBe(2);
    expect(clamped['diametroFuroParafuso']).toBeGreaterThanOrEqual(2);
    expect(validateIR(flangePreset.buildIR(clamped)).ok).toBe(true);
  });

  it('caixa-divisorias arredonda divisões inteiras e impede parede/divisórias maiores que a caixa', () => {
    const clamped = dividerBoxPreset.clampParams({
      largura: 30,
      profundidade: 30,
      altura: 15,
      espessuraParede: 15,
      divisoesX: 7.6,
      divisoesY: 0.2,
    });

    expect(Number.isInteger(clamped['divisoesX'])).toBe(true);
    expect(Number.isInteger(clamped['divisoesY'])).toBe(true);
    expect(clamped['espessuraParede']).toBeLessThanOrEqual(13);
    expect(clamped['divisoesY']).toBe(1);
    expect(validateIR(dividerBoxPreset.buildIR(clamped)).ok).toBe(true);
  });

  it('bucha garante diametroInterno < diametroExterno - 4, flange maior que externo e alturaFlange < altura', () => {
    const clamped = bushingPreset.clampParams({
      diametroExterno: 10,
      diametroInterno: 20,
      altura: 8,
      diametroFlange: 8,
      alturaFlange: 20,
    });

    expect(clamped['diametroInterno']).toBeLessThanOrEqual((clamped['diametroExterno'] ?? 0) - 4);
    expect(clamped['diametroFlange']).toBeGreaterThanOrEqual((clamped['diametroExterno'] ?? 0) + 4);
    expect(clamped['alturaFlange']).toBeLessThanOrEqual((clamped['altura'] ?? 0) - 2);
    expect(validateIR(bushingPreset.buildIR(clamped)).ok).toBe(true);
  });
});

describe('presets: avaliação no kernel manifold-3d (< 300 ms)', () => {
  beforeAll(async () => {
    // Aquece o singleton WASM uma única vez antes de cronometrar os presets.
    const warmup = await evaluateInNode(cubeDoc());
    expect(warmup.ok).toBe(true);
  });

  it('avalia suporte-l com defaultParams, bbox correto e tempo < 300 ms', async () => {
    const p = lBracketPreset.defaultParams;
    const t0 = performance.now();
    const res = await evaluateInNode(lBracketPreset.buildIR(p));
    const elapsed = performance.now() - t0;

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(elapsed).toBeLessThan(300);
    expect(res.value.volumeMm3).toBeGreaterThan(0);
    expect(res.value.triangleCount).toBeGreaterThan(0);
    expect(res.value.bbox.min[0]).toBeCloseTo(-(p['largura'] ?? 0) / 2, 3);
    expect(res.value.bbox.max[0]).toBeCloseTo((p['largura'] ?? 0) / 2, 3);
    expect(res.value.bbox.min[1]).toBeCloseTo(0, 3);
    expect(res.value.bbox.max[1]).toBeCloseTo(p['profundidade'] ?? 0, 3);
    expect(res.value.bbox.min[2]).toBeCloseTo(0, 3);
    expect(res.value.bbox.max[2]).toBeCloseTo(p['altura'] ?? 0, 3);
  });

  it('avalia flange com defaultParams, bbox correto e tempo < 300 ms', async () => {
    const p = flangePreset.defaultParams;
    const t0 = performance.now();
    const res = await evaluateInNode(flangePreset.buildIR(p));
    const elapsed = performance.now() - t0;

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(elapsed).toBeLessThan(300);
    expect(res.value.volumeMm3).toBeGreaterThan(0);
    expect(res.value.triangleCount).toBeGreaterThan(0);
    const r = (p['diametroExterno'] ?? 0) / 2;
    expect(res.value.bbox.min[0]).toBeCloseTo(-r, 1);
    expect(res.value.bbox.max[0]).toBeCloseTo(r, 1);
    expect(res.value.bbox.min[1]).toBeCloseTo(-r, 1);
    expect(res.value.bbox.max[1]).toBeCloseTo(r, 1);
    expect(res.value.bbox.min[2]).toBeCloseTo(0, 3);
    expect(res.value.bbox.max[2]).toBeCloseTo(p['espessura'] ?? 0, 3);
  });

  it('avalia caixa-divisorias (com e sem divisórias), bbox correto e tempo < 300 ms', async () => {
    const p = dividerBoxPreset.defaultParams;
    const t0 = performance.now();
    const res = await evaluateInNode(dividerBoxPreset.buildIR(p));
    const elapsed = performance.now() - t0;

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(elapsed).toBeLessThan(300);
    expect(res.value.volumeMm3).toBeGreaterThan(0);
    expect(res.value.triangleCount).toBeGreaterThan(0);
    expect(res.value.bbox.min[0]).toBeCloseTo(-(p['largura'] ?? 0) / 2, 3);
    expect(res.value.bbox.max[0]).toBeCloseTo((p['largura'] ?? 0) / 2, 3);
    expect(res.value.bbox.min[1]).toBeCloseTo(-(p['profundidade'] ?? 0) / 2, 3);
    expect(res.value.bbox.max[1]).toBeCloseTo((p['profundidade'] ?? 0) / 2, 3);
    expect(res.value.bbox.min[2]).toBeCloseTo(0, 3);
    expect(res.value.bbox.max[2]).toBeCloseTo(p['altura'] ?? 0, 3);

    const noDividers = await evaluateInNode(
      dividerBoxPreset.buildIR({ ...p, divisoesX: 1, divisoesY: 1 }),
    );
    expect(noDividers.ok).toBe(true);
  });

  it('avalia bucha com defaultParams, bbox correto e tempo < 300 ms', async () => {
    const p = bushingPreset.defaultParams;
    const t0 = performance.now();
    const res = await evaluateInNode(bushingPreset.buildIR(p));
    const elapsed = performance.now() - t0;

    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(elapsed).toBeLessThan(300);
    expect(res.value.volumeMm3).toBeGreaterThan(0);
    expect(res.value.triangleCount).toBeGreaterThan(0);
    const rFlange = (p['diametroFlange'] ?? 0) / 2;
    expect(res.value.bbox.min[0]).toBeCloseTo(-rFlange, 1);
    expect(res.value.bbox.max[0]).toBeCloseTo(rFlange, 1);
    expect(res.value.bbox.min[1]).toBeCloseTo(-rFlange, 1);
    expect(res.value.bbox.max[1]).toBeCloseTo(rFlange, 1);
    expect(res.value.bbox.min[2]).toBeCloseTo(0, 3);
    expect(res.value.bbox.max[2]).toBeCloseTo(p['altura'] ?? 0, 3);
  });
});

const EXPECTED_LIBRARY_IDS = [
  'suporte-l',
  'flange',
  'caixa-divisorias',
  'bucha',
  'suporte-nema17',
  'engrenagem-cilindrica',
  'porca-sextavada',
  'cantoneira-perfil-2020',
  'polia-guia',
  'presilha-cabo',
  'adaptador-tubo',
  'placa-montagem',
] as const;

const VALID_CATEGORIES: readonly PresetCategory[] = [
  'suportes',
  'transmissao',
  'organizacao',
  'conexoes',
];

function absurdValues(preset: PresetDefinition, value: number): ParamValues {
  return Object.fromEntries(preset.parameters.map((p) => [p.key, value]));
}

describe('biblioteca paramétrica completa (12 modelos em LIBRARY_MODELS)', () => {
  it('exporta 12 modelos congelados, mantém PRESETS com os 4 originais e resolve todos em getPresetById', () => {
    expect(Object.isFrozen(PRESETS)).toBe(true);
    expect(Object.isFrozen(LIBRARY_MODELS)).toBe(true);
    expect(PRESETS).toHaveLength(4);
    expect(LIBRARY_MODELS).toHaveLength(12);
    expect(LIBRARY_MODELS.map((m) => m.id)).toEqual([...EXPECTED_LIBRARY_IDS]);

    expect(new Set(LIBRARY_MODELS.map((m) => m.id)).size).toBe(12);
    expect(PRESET_CATEGORY_LABELS).toEqual({
      suportes: 'Fixação & Suportes',
      transmissao: 'Transmissão & Motores',
      organizacao: 'Organizadores & Caixas',
      conexoes: 'Espaçadores & Conexões',
    });

    for (const model of LIBRARY_MODELS) {
      expect(getPresetById(model.id)).toBe(model);
    }
  });

  it.each(LIBRARY_MODELS)(
    '$id possui metadados completos (category, sourceRepo, license, tags) e >= 4 parâmetros consistentes',
    (model) => {
      expect(VALID_CATEGORIES).toContain(model.category);
      expect(PRESET_CATEGORY_LABELS[model.category].length).toBeGreaterThan(0);
      expect(model.sourceRepo.trim().length).toBeGreaterThan(0);
      expect(model.license.trim().length).toBeGreaterThan(0);
      expect(model.tags.length).toBeGreaterThanOrEqual(3);
      for (const tag of model.tags) {
        expect(tag.trim().length).toBeGreaterThan(0);
      }

      expect(model.parameters.length).toBeGreaterThanOrEqual(4);
      for (const spec of model.parameters) {
        expect(spec.min).toBeLessThan(spec.max);
        expect(spec.step).toBeGreaterThan(0);
        expect(spec.defaultValue).toBeGreaterThanOrEqual(spec.min);
        expect(spec.defaultValue).toBeLessThanOrEqual(spec.max);
        expect(model.defaultParams[spec.key]).toBe(spec.defaultValue);
      }
    },
  );

  it.each(LIBRARY_MODELS)(
    '$id valida no validateIR com default, min, max e valores absurdos após clampParams, com IDs únicos e emitScad determinístico',
    (model) => {
      const cases: readonly ParamValues[] = [
        model.defaultParams,
        extremeValues(model, 'min'),
        extremeValues(model, 'max'),
        model.clampParams(absurdValues(model, -99_999)),
        model.clampParams(absurdValues(model, 99_999)),
        model.clampParams(absurdValues(model, Number.NaN)),
        model.clampParams(absurdValues(model, Number.POSITIVE_INFINITY)),
        model.clampParams({}),
      ];

      for (const params of cases) {
        const clamped = model.clampParams(params);
        expect(Object.isFrozen(clamped)).toBe(true);
        // Idempotência do clampParams
        expect(model.clampParams(clamped)).toEqual(clamped);

        const doc = model.buildIR(clamped);
        const validation = validateIR(doc);
        expect(
          validation.ok,
          `${model.id} falhou em validateIR: ${JSON.stringify(validation)}`,
        ).toBe(true);

        const ids = collectNodeIds(doc.root);
        expect(new Set(ids).size).toBe(ids.length);
      }

      const first = model.buildIR(model.defaultParams);
      const second = model.buildIR(model.defaultParams);
      expect(first).toEqual(second);

      const scad1 = emitScad(first);
      const scad2 = emitScad(second);
      expect(scad1).toBe(scad2);
      expect(scad1).toContain('// Modelo:');
      expect(scad1).toContain('// Unidade: mm | Eixo Z para cima');
    },
  );

  it('invariantes específicos dos 8 novos modelos da biblioteca', () => {
    const nema = getPresetById('suporte-nema17');
    expect(nema).toBeDefined();
    if (nema) {
      const c = nema.clampParams({
        larguraPlaca: 42,
        profundidadeBase: 24,
        espessura: 12,
        diametroRessalto: 26,
        diametroFuroBase: 10,
      });
      expect(c['diametroFuroBase']).toBeLessThanOrEqual(6);
      expect(validateIR(nema.buildIR(c)).ok).toBe(true);
    }

    const gear = getPresetById('engrenagem-cilindrica');
    expect(gear).toBeDefined();
    if (gear) {
      const c = gear.clampParams({
        modulo: 1,
        dentes: 48.4,
        espessura: 10,
        furoEixo: 99,
        cuboAltura: 0,
      });
      expect(Number.isInteger(c['dentes'])).toBe(true);
      expect(c['dentes']).toBe(48);
      expect(c['cuboAltura']).toBe(0);
      expect(validateIR(gear.buildIR(c)).ok).toBe(true);

      const small = gear.clampParams({ modulo: 1, dentes: 8, furoEixo: 40, cuboAltura: 10 });
      expect(small['furoEixo']).toBeLessThanOrEqual(2.5);
      expect(validateIR(gear.buildIR(small)).ok).toBe(true);
    }

    const nut = getPresetById('porca-sextavada');
    expect(nut).toBeDefined();
    if (nut) {
      const c = nut.clampParams({
        entreFaces: 8,
        altura: 4,
        furoInterno: 80,
        chanfroBorda: 5,
      });
      expect(c['furoInterno']).toBeLessThanOrEqual(5);
      expect(c['chanfroBorda']).toBeLessThan(1.5);
      expect(validateIR(nut.buildIR(c)).ok).toBe(true);

      const noChamfer = nut.clampParams({ ...nut.defaultParams, chanfroBorda: 0 });
      expect(validateIR(nut.buildIR(noChamfer)).ok).toBe(true);
    }

    const bracket2020 = getPresetById('cantoneira-perfil-2020');
    expect(bracket2020).toBeDefined();
    if (bracket2020) {
      const c = bracket2020.clampParams({
        tamanhoPerfil: 16,
        comprimentoAba: 20,
        espessuraBase: 10,
        espessuraNervura: 8,
        diametroFuro: 10,
      });
      expect(c['espessuraBase']).toBeLessThanOrEqual(8);
      expect(c['espessuraNervura']).toBeLessThanOrEqual(5);
      expect(c['diametroFuro']).toBeLessThanOrEqual(4.5);
      expect(validateIR(bracket2020.buildIR(c)).ok).toBe(true);
    }

    const pulley = getPresetById('polia-guia');
    expect(pulley).toBeDefined();
    if (pulley) {
      const c = pulley.clampParams({
        diametroExterno: 18,
        diametroCanal: 100,
        larguraCanal: 3,
        espessuraFlange: 10,
        diametroRolamento: 60,
      });
      expect(c['diametroCanal']).toBeLessThanOrEqual(15);
      expect(c['diametroRolamento']).toBeLessThanOrEqual((c['diametroCanal'] ?? 0) - 4);
      expect(validateIR(pulley.buildIR(c)).ok).toBe(true);
    }

    const clip = getPresetById('presilha-cabo');
    expect(clip).toBeDefined();
    if (clip) {
      const c = clip.clampParams({
        diametroCabo: 3,
        parede: 6,
        profundidade: 8,
        comprimentoAba: 8,
        diametroParafuso: 8,
      });
      expect(c['diametroParafuso']).toBeLessThanOrEqual(5);
      expect(validateIR(clip.buildIR(c)).ok).toBe(true);
    }

    const adapter = getPresetById('adaptador-tubo');
    expect(adapter).toBeDefined();
    if (adapter) {
      const c = adapter.clampParams({
        diametroMaior: 16,
        diametroMenor: 180,
        alturaBase: 8,
        alturaTopo: 8,
        parede: 12,
      });
      expect(c['diametroMenor']).toBeLessThanOrEqual((c['diametroMaior'] ?? 0) - 4);
      expect(c['parede']).toBeLessThanOrEqual((c['diametroMenor'] ?? 0) / 2 - 2);
      expect(validateIR(adapter.buildIR(c)).ok).toBe(true);
    }

    const plate = getPresetById('placa-montagem');
    expect(plate).toBeDefined();
    if (plate) {
      const c = plate.clampParams({
        largura: 30,
        profundidade: 30,
        espessura: 2,
        margemFuros: 50,
        diametroFuroCanto: 20,
        diametroFuroCentral: 150,
      });
      expect(c['margemFuros']).toBeLessThanOrEqual(10);
      expect(c['diametroFuroCanto']).toBeLessThanOrEqual(6);
      expect(validateIR(plate.buildIR(c)).ok).toBe(true);

      const tinyCenter = plate.clampParams({ ...plate.defaultParams, diametroFuroCentral: 0.4 });
      expect(tinyCenter['diametroFuroCentral']).toBe(0);
      expect(validateIR(plate.buildIR(tinyCenter)).ok).toBe(true);
    }
  });
});

describe('biblioteca paramétrica: avaliação no kernel manifold-3d para todos os 12 modelos (< 300 ms)', () => {
  beforeAll(async () => {
    const warmup = await evaluateInNode(cubeDoc());
    expect(warmup.ok).toBe(true);
  });

  it.each(LIBRARY_MODELS)(
    'avalia $id com defaultParams produzindo malha fechada válida em < 300 ms',
    async (model) => {
      const t0 = performance.now();
      const res = await evaluateInNode(model.buildIR(model.defaultParams));
      const elapsed = performance.now() - t0;

      expect(res.ok, `${model.id} falhou no manifold-3d: ${JSON.stringify(res)}`).toBe(true);
      if (!res.ok) return;

      expect(elapsed).toBeLessThan(300);
      expect(res.value.volumeMm3).toBeGreaterThan(0);
      expect(res.value.triangleCount).toBeGreaterThan(0);
      expect(res.value.bbox.max[0]).toBeGreaterThan(res.value.bbox.min[0]);
      expect(res.value.bbox.max[1]).toBeGreaterThan(res.value.bbox.min[1]);
      expect(res.value.bbox.max[2]).toBeGreaterThan(res.value.bbox.min[2]);
    },
  );

  it('avalia variantes opcionais (sem cubo na engrenagem, sem chanfro na porca, sem furo central na placa)', async () => {
    const gear = getPresetById('engrenagem-cilindrica');
    const nut = getPresetById('porca-sextavada');
    const plate = getPresetById('placa-montagem');
    expect(gear && nut && plate).toBeTruthy();
    if (!gear || !nut || !plate) return;

    const rGear = await evaluateInNode(gear.buildIR({ ...gear.defaultParams, cuboAltura: 0 }));
    expect(rGear.ok).toBe(true);
    if (rGear.ok) expect(rGear.value.volumeMm3).toBeGreaterThan(0);

    const rNut = await evaluateInNode(nut.buildIR({ ...nut.defaultParams, chanfroBorda: 0 }));
    expect(rNut.ok).toBe(true);
    if (rNut.ok) expect(rNut.value.volumeMm3).toBeGreaterThan(0);

    const rPlate = await evaluateInNode(
      plate.buildIR({ ...plate.defaultParams, diametroFuroCentral: 0 }),
    );
    expect(rPlate.ok).toBe(true);
    if (rPlate.ok) expect(rPlate.value.volumeMm3).toBeGreaterThan(0);
  });
});
