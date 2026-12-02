// Eager inventory for audits, tests and authoring tools. The studio uses index.ts.
import { registerInteriorPackages } from '../../furniture/interiorPackages'
import { woodland } from './woodland'
import { aspen } from './aspen'
import { modernFarmhouse } from './modernFarmhouse'
import { laRebuild } from './laRebuild'
import { desertOne } from './desertOne'
import { desertThree } from './desertThree'

export const HOMES = [woodland, aspen, modernFarmhouse, laRebuild, desertOne, desertThree].map(registerInteriorPackages)
