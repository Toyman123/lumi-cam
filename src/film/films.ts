/**
 * Every film look lives here. To add a film, copy an entry, give it a new id
 * and change the numbers. Nothing else in the app needs editing.
 */
export type Effect = 'grain' | 'fade' | 'glow' | 'vignette' | 'leaks'
/** 0 is off, 1 to 5 are the steps in the Adjust tool. */
export type Step = 0 | 1 | 2 | 3 | 4 | 5
export type Steps = Record<Effect, Step>
export type RGB = readonly [number, number, number]
/** Tone curve: [input, output] points from 0 to 1. */
export type Curve = readonly (readonly [number, number])[]
/** Hue shift in degrees, then a saturation multiplier. */
export type Band = readonly [shift: number, saturation: number]

export interface Film {
  id: string
  name: string
  /** Stops of exposure. */
  exposure: number
  /** Red, green, blue gain. Above 1 adds that color. */
  balance: RGB
  saturation: number
  curves: { r: Curve; g: Curve; b: Curve }
  /** Red, yellow, green, cyan, blue, magenta. */
  hues: readonly [Band, Band, Band, Band, Band, Band]
  /** Color added to dark and bright areas. */
  shadows: RGB
  highlights: RGB
  /** 0 to 1: how much skin tones are held back from the color shifts. */
  skin: number
  /** Direct-flash look: brighter middle, darker edges. */
  flash: number
  glowTint: RGB
  grain: { amount: number; size: number; color: number }
  /** Red, green, blue weights. Present only on black-and-white films. */
  mono?: RGB
  /** Where the Adjust steps start for this film. */
  steps: Steps
}

const keep: Band = [0, 1]

export const FILMS: readonly Film[] = [
  {
    id: 'LM1', name: 'Natural',
    exposure: 0.14, balance: [1.05, 1.0, 0.94], saturation: 1.04,
    curves: {
      r: [[0, 0.02], [0.25, 0.235], [0.5, 0.53], [0.75, 0.795], [1, 0.99]],
      g: [[0, 0.02], [0.25, 0.235], [0.5, 0.52], [0.75, 0.785], [1, 0.985]],
      b: [[0, 0.03], [0.25, 0.24], [0.5, 0.505], [0.75, 0.76], [1, 0.95]],
    },
    hues: [keep, [-3, 0.96], [-8, 0.8], [0, 0.9], [-4, 0.9], keep],
    shadows: [0, 0.004, 0.002], highlights: [0.012, 0.005, -0.012],
    skin: 0.5, flash: 0, glowTint: [1, 0.93, 0.84],
    grain: { amount: 0.8, size: 1, color: 0.15 },
    steps: { grain: 2, fade: 1, glow: 1, vignette: 1, leaks: 0 },
  },
  {
    id: 'LM2', name: 'Golden',
    exposure: 0.26, balance: [1.1, 1.0, 0.84], saturation: 0.84,
    curves: {
      r: [[0, 0.06], [0.25, 0.32], [0.5, 0.61], [0.75, 0.835], [1, 0.985]],
      g: [[0, 0.05], [0.25, 0.295], [0.5, 0.57], [0.75, 0.8], [1, 0.965]],
      b: [[0, 0.045], [0.25, 0.27], [0.5, 0.52], [0.75, 0.735], [1, 0.88]],
    },
    hues: [[6, 0.95], [-6, 0.95], [-22, 0.6], [6, 0.65], [-6, 0.66], [10, 0.85]],
    shadows: [0.016, 0.006, -0.002], highlights: [0.028, 0.008, -0.022],
    skin: 0.45, flash: 0, glowTint: [1, 0.84, 0.64],
    grain: { amount: 0.75, size: 1.1, color: 0.15 },
    steps: { grain: 1, fade: 2, glow: 3, vignette: 0, leaks: 0 },
  },
  {
    id: 'LM3', name: 'Disposable',
    exposure: 0.1, balance: [1.03, 1.02, 0.95], saturation: 1.26,
    curves: {
      r: [[0, 0.01], [0.25, 0.17], [0.5, 0.54], [0.75, 0.86], [1, 1]],
      g: [[0, 0.045], [0.25, 0.215], [0.5, 0.55], [0.75, 0.84], [1, 0.985]],
      b: [[0, 0.03], [0.25, 0.185], [0.5, 0.49], [0.75, 0.78], [1, 0.93]],
    },
    hues: [[-2, 1.08], [-2, 1.05], [10, 1.0], [-6, 1.05], [-6, 1.1], keep],
    shadows: [-0.022, 0.034, 0.004], highlights: [0.015, 0.012, -0.02],
    skin: 0.55, flash: 0.75, glowTint: [1, 0.86, 0.72],
    grain: { amount: 1.0, size: 1.3, color: 0.45 },
    steps: { grain: 4, fade: 0, glow: 1, vignette: 3, leaks: 0 },
  },
  {
    id: 'LM4', name: 'Cine',
    exposure: -0.08, balance: [1.0, 1.0, 1.0], saturation: 0.86,
    curves: {
      r: [[0, 0.015], [0.25, 0.165], [0.5, 0.485], [0.75, 0.805], [1, 0.985]],
      g: [[0, 0.035], [0.25, 0.215], [0.5, 0.49], [0.75, 0.765], [1, 0.95]],
      b: [[0, 0.045], [0.25, 0.225], [0.5, 0.475], [0.75, 0.7], [1, 0.87]],
    },
    hues: [[8, 1], [-10, 0.95], [38, 0.6], [4, 0.9], [-18, 0.85], [0, 0.8]],
    shadows: [-0.045, 0.024, 0.03], highlights: [0.045, 0.012, -0.04],
    skin: 0.55, flash: 0, glowTint: [1, 0.62, 0.42],
    grain: { amount: 0.85, size: 1, color: 0.15 },
    steps: { grain: 2, fade: 1, glow: 2, vignette: 2, leaks: 0 },
  },
  {
    id: 'LM5', name: 'Mono',
    exposure: 0.08, balance: [1, 1, 1], saturation: 1,
    curves: {
      r: [[0, 0.02], [0.25, 0.175], [0.5, 0.52], [0.75, 0.83], [1, 0.985]],
      g: [[0, 0.02], [0.25, 0.175], [0.5, 0.52], [0.75, 0.83], [1, 0.98]],
      b: [[0, 0.02], [0.25, 0.175], [0.5, 0.515], [0.75, 0.82], [1, 0.965]],
    },
    hues: [keep, keep, keep, keep, keep, keep],
    shadows: [0, 0, 0], highlights: [0, 0, 0],
    skin: 0, flash: 0, glowTint: [1, 1, 1],
    grain: { amount: 1.0, size: 1.15, color: 0 },
    mono: [0.42, 0.42, 0.16],
    steps: { grain: 4, fade: 1, glow: 1, vignette: 2, leaks: 0 },
  },
]

export const EFFECTS: readonly { id: Effect; name: string; short: string; amounts: readonly number[] }[] = [
  { id: 'grain', name: 'Grain', short: 'Grain', amounts: [0, 0.03, 0.05, 0.075, 0.105, 0.145] },
  { id: 'fade', name: 'Fade', short: 'Fade', amounts: [0, 0.03, 0.065, 0.11, 0.165, 0.23] },
  { id: 'glow', name: 'Glow', short: 'Glow', amounts: [0, 0.16, 0.32, 0.5, 0.72, 1] },
  { id: 'vignette', name: 'Vignette', short: 'Vignette', amounts: [0, 0.16, 0.3, 0.46, 0.63, 0.82] },
  { id: 'leaks', name: 'Light leaks', short: 'Leaks', amounts: [0, 0.3, 0.48, 0.66, 0.84, 1] },
]

export const amountOf = (effect: Effect, step: Step) =>
  EFFECTS.find((e) => e.id === effect)!.amounts[step]
