import { useState } from 'react'
import { motion, useIsPresent, useReducedMotion } from 'motion/react'
import type { HomeSpec } from '../model/spec'
import { isCustomHome } from '../model/homes/overrides'
import { CubyMark } from './icons'
import { fade, handoff } from './motion'

export const homePoster = (id: string) => `./assets/thumbs/${id}.webp`
export const posterLayout = (id: string) => `home-poster-${id}`

export function LoadingScene({ home, progress, transitioning, instant }: {
  home: HomeSpec
  progress: { p: number; label: string }
  transitioning: boolean
  instant?: boolean
}) {
  const reduced = useReducedMotion()
  const present = useIsPresent()
  const [showProgress] = useState(() => progress.p < 1)
  const hasPoster = !isCustomHome(home.id)
  const value = present ? progress.p : 1
  const percent = Math.round(value * 100)
  return (
    <motion.div className="loading" initial={false} animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: reduced || instant ? { duration: 0 } : { ...fade, duration: 0.42 } }}>
      <motion.div className="poster-matte" initial={transitioning && !reduced ? { opacity: 0 } : false}
        animate={{ opacity: 1 }} transition={handoff}>
        {hasPoster && <img src={homePoster(home.id)} alt="" draggable={false} />}
      </motion.div>
      {hasPoster && <motion.img className="scene-poster" src={homePoster(home.id)} alt="" draggable={false}
        layoutId={reduced ? undefined : posterLayout(home.id)} transition={{ layout: handoff }} />}
      <motion.div className="poster-shade" initial={transitioning && !reduced ? { opacity: 0 } : false}
        animate={{ opacity: 1 }} transition={handoff} />
      {showProgress && (
        <motion.div className="loading-content glass"
          initial={transitioning && !reduced ? { opacity: 0, y: 12 } : false}
          animate={{ opacity: 1, y: 0 }} transition={{ ...fade, delay: transitioning && !reduced ? 0.16 : 0 }}>
          <div className="loading-brand"><CubyMark size={15} /> CUBY</div>
          <h1 className="loading-name">{home.name}</h1>
          <div className="loading-meta">
            <span className="loading-label" role="status">{percent === 100 ? 'Ready' : progress.label}</span>
            <span aria-hidden>{percent}%</span>
          </div>
          <div className="loading-bar" role="progressbar" aria-label={`Loading ${home.name}`} aria-valuenow={percent}>
            <motion.i initial={false} animate={{ scaleX: value }} transition={reduced ? { duration: 0 } : fade} />
          </div>
        </motion.div>
      )}
    </motion.div>
  )
}
