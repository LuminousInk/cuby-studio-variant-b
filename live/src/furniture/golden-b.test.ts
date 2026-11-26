import '../test/domStub'
import { describe } from 'vitest'
import { furnitureGolden } from '../test/furnitureGolden'
import * as kitchen from './procedural/kitchen'
import * as bath from './procedural/bath'
import * as dining from './procedural/dining'

describe('furniture golden (b)', () => {
  furnitureGolden('kitchen', kitchen)
  furnitureGolden('bath', bath)
  furnitureGolden('dining', dining)
})
