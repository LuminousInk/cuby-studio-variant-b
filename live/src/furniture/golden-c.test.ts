import '../test/domStub'
import { describe } from 'vitest'
import { furnitureGolden } from '../test/furnitureGolden'
import * as bed from './procedural/bed'
import * as outdoor from './procedural/outdoor'
import * as nightstand from './procedural/nightstand'

describe('furniture golden (c)', () => {
  furnitureGolden('bed', bed)
  furnitureGolden('outdoor', outdoor)
  furnitureGolden('nightstand', nightstand)
})
