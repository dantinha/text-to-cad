import { bushingPreset } from './bushing';
import { cableClipPreset } from './catalog/cableClip';
import { hexNutPreset } from './catalog/hexNut';
import { mountingPlatePreset } from './catalog/mountingPlate';
import { nema17MountPreset } from './catalog/nema17Mount';
import { pipeAdapterPreset } from './catalog/pipeAdapter';
import { pulleyWheelPreset } from './catalog/pulleyWheel';
import { spurGearPreset } from './catalog/spurGear';
import { tSlotBracketPreset } from './catalog/tSlotBracket';
import { dividerBoxPreset } from './dividerBox';
import { flangePreset } from './flange';
import { lBracketPreset } from './lBracket';
import { PRESET_CATEGORY_LABELS, type PresetDefinition } from './types';

export { PRESET_CATEGORY_LABELS };
export type { ParamSpec, ParamValues, PresetCategory, PresetDefinition } from './types';
export {
  lBracketPreset,
  flangePreset,
  dividerBoxPreset,
  bushingPreset,
  nema17MountPreset,
  spurGearPreset,
  hexNutPreset,
  tSlotBracketPreset,
  pulleyWheelPreset,
  cableClipPreset,
  pipeAdapterPreset,
  mountingPlatePreset,
};

export const PRESETS: readonly PresetDefinition[] = Object.freeze([
  lBracketPreset,
  flangePreset,
  dividerBoxPreset,
  bushingPreset,
]);

export const LIBRARY_MODELS: readonly PresetDefinition[] = Object.freeze([
  ...PRESETS,
  nema17MountPreset,
  spurGearPreset,
  hexNutPreset,
  tSlotBracketPreset,
  pulleyWheelPreset,
  cableClipPreset,
  pipeAdapterPreset,
  mountingPlatePreset,
]);

export function getPresetById(id: string): PresetDefinition | undefined {
  return LIBRARY_MODELS.find((preset) => preset.id === id);
}
