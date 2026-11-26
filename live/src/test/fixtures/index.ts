// Frozen copies of the five home specs, so tests of terrain / lawn / batching code do not depend on the live
// specs (which the layout workers are editing concurrently).
import type { HomeSpec } from '../../model/spec'
import { woodland } from './woodland'
import { laRebuild } from './laRebuild'
import { twoStory } from './twoStory'
import { desertOne } from './desertOne'
import { desertThree } from './desertThree'

export const FIXTURE_HOMES: HomeSpec[] = [woodland, laRebuild, twoStory, desertOne, desertThree]
