export const GRAIN_CONFIG = Object.freeze({
  enabled: true,
  intensity: 0.05,
  frequency: 0.4,
  octaves: 3,
  size: 180,
});

export function createGrainTexture(intensity: number, frequency: number) {
  const alpha = Math.max(0, Math.min(0.1, intensity));
  const baseFrequency = Math.max(0.2, Math.min(1.5, frequency));
  const { octaves, size } = GRAIN_CONFIG;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="${baseFrequency}" numOctaves="${octaves}" stitchTiles="stitch" result="noise"/><feColorMatrix in="noise" type="saturate" values="0"/></filter><rect width="100%" height="100%" filter="url(#grain)" opacity="${alpha}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
