import { resolve } from 'node:path'

export const renderRoot = resolve(process.env.RENDERS || '/home/user/renders', 'aspen-master')
