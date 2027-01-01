export const config = {
  barPx: 48,
  desktops: 4,

  swipeStartPx: 10,
  stepPx: 24,
  openingSpeed: 0.4,
  tapWaitMs: 250,

  flickMinPx: 12,
  gentleSpeed: 0.3,
  steadySpeed: 0.6,
  speedingUp: 1.4,
  slowingDown: 0.7,
  releaseMs: 40,
  averageMs: 400,
  restMs: 50,

  tickMs: 15,
  pulseMs: 40,

  edgePx: 20,
  peekMs: 3000,

  tallPart: 0.75,
  cascadeMax: 5,
  cascadeShiftPx: 12,
  keepVisiblePx: 64,

  cardWidth: 0.62,
  fanCardWidth: 0.5,
  cardMaxScale: 0.75,
  cardOverlap: 0.25,
  closePart: 0.4,
  desktopScale: 0.5,
}

for (const [name, value] of new URLSearchParams(globalThis.location?.search)) {
  if (name in config) config[name] = Number(value)
}
