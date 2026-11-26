import '../test/domStub'
import { describe } from 'vitest'
import { furnitureGolden } from '../test/furnitureGolden'
import * as decor from './procedural/decor'
import * as living from './procedural/living'
import * as storage from './procedural/storage'

describe('furniture golden (a)', () => {
  furnitureGolden('decor', decor)
  furnitureGolden('living', living)
  furnitureGolden('storage', storage)
})
