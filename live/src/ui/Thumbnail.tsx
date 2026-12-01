import { useState } from 'react'
import { motion } from 'motion/react'
import type { HTMLMotionProps } from 'motion/react'

export function Thumbnail(props: HTMLMotionProps<'img'>) {
  const [revealed, setRevealed] = useState(false)
  return <motion.img {...props} decoding="async" data-thumbnail={revealed ? 'revealed' : 'pending'}
    onLoad={(event) => {
      const image = event.currentTarget
      void image.decode().then(() => setRevealed(true), () => setRevealed(true))
    }} onError={() => setRevealed(true)} />
}
