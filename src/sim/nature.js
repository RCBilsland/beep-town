// Plants and other small scenery. Trees and rocks stop a car. The rest does not.

/** How large each kind of model is drawn beside the road. The nature kit is made for a larger scale. */
const SCALES = [
  [/^nature\/tree_palm/, 0.55], [/^nature\/tree_pineTall/, 0.6], [/^nature\/tree_/, 0.5], [/^nature\/cactus_/, 0.6],
  [/^nature\/(rock|stone)_/, 0.5], [/^nature\/crops_corn/, 0.26], [/^nature\/crops_wheat/, 0.45], [/^nature\/crops_leafs/, 0.24], [/^nature\/crop/, 0.3],
  [/^nature\/tent_/, 0.42], [/^nature\/canoe/, 0.32], [/^nature\/flower_/, 0.35], [/^nature\/statue_/, 0.6], [/^nature\//, 0.45],
  [/^industry\//, 0.7],
];
export const scaleOf = (model) => SCALES.find(([kind]) => kind.test(model))?.[1] ?? 1;

/** Half the width of the rocks, which are solid. */
export const ROCKS = { 'nature/rock_largeA': 0.2, 'nature/rock_largeC': 0.2, 'nature/rock_tallA': 0.2, 'nature/rock_tallC': 0.2, 'nature/stone_largeA': 0.2, 'nature/stone_tallA': 0.2 };

/** What each field grows, and how many plants across a square. */
const GROWS = { wheat: ['nature/crops_wheatStageB', 2], crops: ['nature/crops_cornStageD', 2], greens: ['nature/crops_leafsStageB', 3], pumpkins: ['nature/crop_pumpkin', 2] };

/** The plants in one square of a field, in rows. */
export function plantField(x, z, crop) {
  const [model, across] = GROWS[crop] ?? [];
  if (!model) return [];
  const spot = (i) => (i + 0.5) / across - 0.5;
  return Array.from({ length: across * across }, (_, i) => ({ model, x: x + spot(i % across), z: z + spot(Math.floor(i / across)), degrees: ((i * 7) % 4) * 90, scale: scaleOf(model) }));
}
