export type SceneYield = () => Promise<number>
export type OpeningProgress = (phase: 'data' | 'assets' | 'scene' | 'shaders', pct: number) => void

export function finishSlices<T>(work: Generator<void, T>): T {
  let step = work.next()
  while (!step.done) step = work.next()
  return step.value
}

/** Run small units together while there is budget. Cancellation releases the generator's local state. */
export async function runSlices<T>(work: Generator<void, T | undefined>, resume: SceneYield): Promise<T | undefined> {
  try {
    while (true) {
      const budget = await resume()
      if (!budget) return
      const end = performance.now() + budget
      do {
        const step = work.next()
        if (step.done) return step.value
      } while (performance.now() < end)
    }
  } finally {
    work.return(undefined)
  }
}
