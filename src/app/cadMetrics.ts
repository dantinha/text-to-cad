import type { IRDocument, IRNode } from '@/core';

/** Densidade média do filamento PLA (1,24 g/cm³ = 0,00124 g/mm³). */
export const PLA_DENSITY_G_PER_MM3 = 0.00124;

export type InfillPercent = 20 | 50 | 100;

export const INFILL_OPTIONS: readonly InfillPercent[] = [20, 50, 100] as const;

const WEIGHT_FORMATTER = new Intl.NumberFormat('pt-BR', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

const VALUE_FORMATTER = new Intl.NumberFormat('pt-BR', {
  maximumFractionDigits: 2,
});

/** Calcula o peso estimado em gramas de filamento PLA dado o volume em mm³ e o preenchimento (0..100%). */
export function computePlaWeightGrams(volumeMm3: number, infillPercent: number): number {
  if (!Number.isFinite(volumeMm3) || volumeMm3 <= 0) return 0;
  if (!Number.isFinite(infillPercent) || infillPercent <= 0) return 0;
  const clampedInfill = Math.min(infillPercent, 100);
  return volumeMm3 * PLA_DENSITY_G_PER_MM3 * (clampedInfill / 100);
}

/** Formata o peso estimado em gramas no padrão numérico PT-BR (ex.: "12,4 g"). */
export function formatPlaWeight(
  volumeMm3: number | null | undefined,
  infillPercent: number,
): string {
  if (
    volumeMm3 === null ||
    volumeMm3 === undefined ||
    !Number.isFinite(volumeMm3) ||
    volumeMm3 <= 0
  ) {
    return '-- g';
  }
  const grams = computePlaWeightGrams(volumeMm3, infillPercent);
  return `${WEIGHT_FORMATTER.format(grams)} g`;
}

/** Formata valor de parâmetro em mm ou unidade para exibição consistente. */
export function formatParamValue(value: number, unit: 'mm' | 'un'): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  const formatted = VALUE_FORMATTER.format(safeValue);
  return unit === 'mm' ? `${formatted} mm` : formatted;
}

function countNodeTree(node: IRNode): number {
  switch (node.type) {
    case 'translate':
    case 'rotate':
    case 'scale':
    case 'mirror':
      return 1 + countNodeTree(node.child);
    case 'union':
    case 'intersection':
      return 1 + node.children.reduce((acc, child) => acc + countNodeTree(child), 0);
    case 'difference':
      return (
        1 +
        countNodeTree(node.base) +
        node.subtract.reduce((acc, sub) => acc + countNodeTree(sub), 0)
      );
    case 'cube':
    case 'cylinder':
    case 'sphere':
    case 'cone':
    case 'torus':
    case 'extrude':
      return 1;
  }
}

/** Conta o número total de nós da árvore CSG de um documento IR. */
export function countIrNodes(doc: IRDocument | null): number {
  if (!doc) return 0;
  return countNodeTree(doc.root);
}
