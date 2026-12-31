// Surfaces whose fine grain is laid out again on the graphics unit instead of being downloaded,
// with the greatest deviation of each plane of the sample. scripts/webp.mjs makes the samples.
export const grains:Record<string,number[]>={
  'granite-normal':[17,15],'concrete_floor_worn_001-normal':[28,27]
}
// Texels: the sample, the distance between two pieces of it, and the map of its strength.
export const sampleSize=384,cellSize=128,gainSize=64,gainRange=4
