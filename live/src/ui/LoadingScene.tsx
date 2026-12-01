import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import { useState } from 'react'
import type { HomeSpec } from '../model/spec'
import { isCustomHome } from '../model/homes/overrides'
import { duration, fade, handoff } from './motion'

export const homePoster = (id: string) => `./assets/thumbs/${id}.webp`
export const posterLayout = (id: string) => `home-poster-${id}`

export function LoadingProgress({ name, progress }: { name: string; progress: { p: number; label: string } }) {
  const percent = Math.round(progress.p * 100)
  return <>
    <div className="loading-bar" role="progressbar" aria-label={`Loading ${name}`} aria-valuenow={percent}>
      <i style={{ width: percent + '%' }} />
    </div>
    <span className="loading-label" role="status">{progress.label}</span>
  </>
}

export function LoadingScene({ home, progress, transitioning, instant }: {
  home: HomeSpec
  progress: { p: number; label: string }
  transitioning: boolean
  instant?: boolean
}) {
  const reduced = useReducedMotion()
  const present = useIsPresent()
  const [fromCard] = useState(transitioning)
  const hasPoster = fromCard && !isCustomHome(home.id)
  const dissolve = fromCard && (reduced || !hasPoster)
  return (
    <motion.div className="loading" data-card={hasPoster || undefined} inert={!present}
      initial={dissolve ? { opacity: 0 } : false} animate={{ opacity: 1 }} transition={handoff}
      exit={{ opacity: 0, transition: instant ? { duration: 0 } : handoff }}>
      {hasPoster && <>
        <motion.img className="scene-poster" src={homePoster(home.id)} alt="" draggable={false}
          layoutId={reduced ? undefined : posterLayout(home.id)} transition={{ layout: handoff }} />
        <motion.div className="poster-shade" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={handoff} />
      </>}
      <motion.div className="loading-content"
        initial={fromCard ? { opacity: 0 } : false} animate={{ opacity: 1 }}
        transition={{ ...fade, delay: fromCard ? duration.scene / 1000 : 0 }}>
        <p className="loading-wordmark">Cuby</p>
        <LoadingProgress name={home.name} progress={progress} />
      </motion.div>
    </motion.div>
  )
}
