declare module 'n8ao' {
  import type { Camera, Color, Scene } from 'three'
  import { Pass } from 'postprocessing'
  export class N8AOPostPass extends Pass {
    constructor(scene: Scene, camera: Camera, width?: number, height?: number)
    configuration: {
      aoRadius: number; distanceFalloff: number; intensity: number; halfRes: boolean; gammaCorrection: boolean
      color: Color; aoSamples: number; denoiseSamples: number; denoiseRadius: number; screenSpaceRadius: boolean
      transparencyAware: boolean; accumulate: boolean
    }
    setDisplayMode(mode: 'Combined' | 'AO' | 'No AO' | 'Split' | 'Split AO'): void
    setQualityMode(mode: 'Performance' | 'Low' | 'Medium' | 'High' | 'Ultra'): void
    setSize(w: number, h: number): void
  }
}
declare module 'virtual:cuby-model-titles' {
  const titles: Record<string, string>
  export default titles
}
