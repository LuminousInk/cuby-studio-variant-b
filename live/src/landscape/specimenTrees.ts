import type { SurveyedTree } from './terrainImagery'
import * as THREE from 'three'
import { Billboard, Tree, TreePreset } from '@dgreenheck/ez-tree'
import { mulberry } from '../builder/geo'
import { windUniforms } from './lawn'
import { LEAF_ALPHA } from './treeTextures'
import { addLeafCoverage, addLeafTransmission } from './coastal'
import type { ClearsPlanting } from './plantingClearance'

type BranchOptions = Tree['options']['branch']
type LeafOptions = Tree['options']['leaves']
type Branch = Parameters<Tree['generateBranch']>[0]
type Detail = 'forest' | 'mobile' | 'specimen'

interface Profile {
  preset: keyof typeof TreePreset
  height: number
  spread: number
  bark: string
  barkTint: number
  leafTint: number
  branch: Partial<BranchOptions>
  leaf: Partial<LeafOptions>
}

// The growth parameters are in metres. All five trees fork like deciduous presets,
// including the evergreen stone pine, which has a spreading crown at maturity.
const PROFILES = {
  oak: {
    preset: 'Oak Medium', height: 8.7, spread: 1.32, bark: 'oak', barkTint: 0xb1a99d, leafTint: 0xc9d6c1,
    branch: {
      length: [3.4, 3.2, 2.3, 1.15], radius: [0.46, 0.78, 0.54, 0.44],
      children: [5, 4, 3], start: { 1: 0.37, 2: 0.24, 3: 0.28 },
      angle: { 1: 53, 2: 57, 3: 44 }, gnarliness: [0.09, 0.1, 0.09, 0.05],
    },
    leaf: { angle: 60, count: 15, start: 0.10, size: 0.81, sizeVariance: 0.36, alphaTest: LEAF_ALPHA.oak },
  },
  olive: {
    preset: 'Ash Medium', height: 6.1, spread: 1.18, bark: 'willow', barkTint: 0xadaba0, leafTint: 0xe0eadf,
    branch: {
      length: [1.75, 2.8, 1.65, 0.91], radius: [0.39, 0.88, 0.57, 0.46],
      children: [4, 4, 3], start: { 1: 0.16, 2: 0.33, 3: 0.22 },
      angle: { 1: 41, 2: 56, 3: 47 }, gnarliness: [0.13, 0.16, 0.10, 0.07],
    },
    leaf: { angle: 62, count: 14, start: 0.11, size: 0.60, sizeVariance: 0.35, alphaTest: LEAF_ALPHA.olive },
  },
  stonePine: {
    preset: 'Pine Medium', height: 11, spread: 1.18, bark: 'pine', barkTint: 0xe0c8b2, leafTint: 0xd7dfca,
    branch: {
      length: [7.3, 3.55, 1.55, 0.92], radius: [0.36, 0.94, 0.56, 0.44],
      children: [6, 4, 3], start: { 1: 0.76, 2: 0.32, 3: 0.28 },
      angle: { 1: 54, 2: 57, 3: 40 }, gnarliness: [0.045, 0.07, 0.075, 0.05],
    },
    leaf: { angle: 53, count: 12, start: 0.13, size: 1.03, sizeVariance: 0.35, alphaTest: LEAF_ALPHA.pine },
  },
  eucalyptus: {
    preset: 'Ash Medium', height: 16.2, spread: 0.92, bark: 'gum', barkTint: 0xf2ebe1, leafTint: 0xdceae4,
    branch: {
      length: [8.5, 4.5, 2.3, 1.35], radius: [0.33, 0.61, 0.53, 0.42],
      children: [5, 3, 3], start: { 1: 0.44, 2: 0.32, 3: 0.27 },
      angle: { 1: 34, 2: 48, 3: 60 }, gnarliness: [0.065, 0.095, 0.09, 0.07],
    },
    leaf: { angle: 68, count: 10, start: 0.17, size: 0.95, sizeVariance: 0.39, alphaTest: LEAF_ALPHA.eucalyptus },
  },
  jacaranda: {
    preset: 'Ash Medium', height: 8.6, spread: 1.35, bark: 'willow', barkTint: 0xc3b5ab, leafTint: 0xf3e8f7,
    branch: {
      length: [3.8, 3.7, 2.3, 1.13], radius: [0.31, 0.73, 0.56, 0.41],
      children: [5, 4, 3], start: { 1: 0.53, 2: 0.27, 3: 0.26 },
      angle: { 1: 53, 2: 69, 3: 46 }, gnarliness: [0.065, 0.095, 0.09, 0.06],
    },
    leaf: { angle: 57, count: 13, start: 0.18, size: 0.91, sizeVariance: 0.39, alphaTest: LEAF_ALPHA.jacaranda },
  },
} satisfies Record<string, Profile>

type Species = keyof typeof PROFILES
export function isSpecimenTree(species: string): species is Species {
  return Object.hasOwn(PROFILES, species)
}

const VARIANT_SEEDS = [973, 9281, 19681, 37657]
const DETAILS = {
  forest: { sections: [6, 3, 1, 1], segments: [6, 4, 3, 3], leaves: 0.43, size: 1.46 },
  mobile: { sections: [9, 4, 2, 1], segments: [9, 5, 4, 3], leaves: 0.76, size: 1.15 },
  specimen: { sections: [12, 6, 3, 2], segments: [12, 7, 5, 3], leaves: 1, size: 1 },
} satisfies Record<Detail, Pick<BranchOptions, 'sections' | 'segments'> & { leaves: number; size: number }>

class LandscapeTree extends Tree {
  private readonly vary: () => number
  private readonly shoot = new THREE.Vector3()
  private readonly aim = new THREE.Quaternion()

  constructor(private readonly species: Species, seed: number, detail: Detail) {
    super()
    this.vary = mulberry(seed + 273)
    const profile: Profile = PROFILES[species]
    const preset = TreePreset[profile.preset]
    const lod = DETAILS[detail]
    const branch = { ...preset.branch, ...profile.branch }
    const leaves = { ...preset.leaves, ...profile.leaf }
    this.options.seed = seed
    this.options.type = 'deciduous'
    this.options.bark = { ...preset.bark, type: profile.bark, tint: profile.barkTint }
    this.options.branch = {
      ...branch,
      levels: 3,
      sections: lod.sections,
      segments: lod.segments,
      children: detail === 'forest' ? [branch.children[0] - 1, 3, 2] : branch.children,
      force: { direction: { x: 0, y: 1, z: 0 }, strength: 0.002 },
      taper: [0.66, 0.69, 0.76, 0.9],
      twist: [0.09, 0.07, 0.03, 0],
    }
    this.options.leaves = {
      ...leaves,
      type: species === 'stonePine' ? 'pine' : species,
      tint: profile.leafTint,
      billboard: detail === 'specimen' ? Billboard.Double : Billboard.Single,
      count: Math.round(leaves.count * lod.leaves),
      size: leaves.size * lod.size,
    }
  }

  override generateBranch(branch: Branch): void {
    const { level, sectionCount, segmentCount } = branch
    if (level > 0) {
      branch.length *= 0.72 + this.vary() * 0.56
      // The central leader recedes into the stone pine's spreading crown.
      if (this.species === 'stonePine' && sectionCount === this.options.branch.sections[0]) {
        branch.length *= 0.52
      }
      if (this.species === 'eucalyptus' && level === 3 && this.vary() < 0.65) {
        this.shoot.copy(this.up).applyEuler(branch.orientation)
        this.shoot.y = -0.18 - this.vary() * 0.43
        branch.orientation.setFromQuaternion(this.aim.setFromUnitVectors(this.up, this.shoot.normalize()))
      }
    }
    const start = this.branches.uvs.length
    super.generateBranch(branch)
    // The generator flips V on every section. A continuous V keeps bark grain
    // running up the stem and maintains its scale across geometry tiers.
    const phase = this.vary()
    const tile = this.species === 'eucalyptus' ? 3.8 : 1.25
    for (let ring = 0; ring <= sectionCount; ring++) {
      const v = phase + ring * branch.length / (sectionCount * tile)
      for (let side = 0; side <= segmentCount; side++) {
        this.branches.uvs[start + (ring * (segmentCount + 1) + side) * 2 + 1] = v
      }
    }
    if (level === 0) {
      // The buttress and bark vary around the base of the main stem.
      for (let side = 0; side <= segmentCount; side++) {
        const vertex = side * 3
        const flare = 1.22 + 0.12 * Math.cos(side / segmentCount * Math.PI * 6)
        this.branches.verts[vertex] *= flare
        this.branches.verts[vertex + 2] *= flare
      }
    }
  }
}

function animateTree(material: THREE.MeshStandardMaterial, leaf = false) {
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, windUniforms)
    shader.vertexShader = 'uniform float uTime;\nuniform float uWind;\n' + shader.vertexShader
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        #if defined USE_INSTANCING || defined USE_INSTANCING_INDIRECT
          vec3 root = instanceMatrix[3].xyz;
        #else
          vec3 root = vec3(0.0);
        #endif
        float phase = root.x * 0.23 + root.z * 0.17;
        float sway = sin(uTime * 1.25 + phase) * 0.68 + sin(uTime * 2.7 + phase + position.y * 0.61) * 0.32;
        float flex = max(0.0, position.y) * 0.09;
        transformed.xz += vec2(0.084, 0.045) * sway * flex * flex * uWind;`)
    if (leaf) {
      addLeafTransmission(shader)
      addLeafCoverage(shader)
    }
  }
  material.customProgramCacheKey = () => leaf ? 'tree-leaf' : 'tree-bark'
}

interface TreeVariant {
  branches: THREE.BufferGeometry
  leaves: THREE.BufferGeometry
}

interface TreeBatch {
  variants: TreeVariant[]
  bark: THREE.MeshStandardMaterial
  foliage: THREE.MeshStandardMaterial
}

const batches = new Map<string, TreeBatch>()
function treeBatch(species: Species, detail: Detail, alphaToCoverage: boolean): TreeBatch {
  const key = `${species}:${detail}:${alphaToCoverage}`
  const cached = batches.get(key)
  if (cached) return cached
  const profile = PROFILES[species]
  const generators = VARIANT_SEEDS.map((seed) => {
    const tree = new LandscapeTree(species, seed, detail)
    tree.generate()
    return tree
  })
  const trunk = generators[0].branchesMesh.material as THREE.MeshPhongMaterial
  const crown = generators[0].leavesMesh.material as THREE.MeshPhongMaterial
  const bark = new THREE.MeshStandardMaterial({
    name: `${species} bark`, color: trunk.color, map: trunk.map,
    normalMap: trunk.normalMap, normalScale: new THREE.Vector2(0.68, 0.68), roughness: 0.89,
  })
  if (crown.map?.colorSpace !== THREE.SRGBColorSpace) throw new Error(`Expected an sRGB leaf atlas for ${species}`)
  const albedo = species === 'olive' ? 0.39 : species === 'eucalyptus' ? 0.52 : 0.68
  const foliage = new THREE.MeshStandardMaterial({
    name: `${species} foliage`, color: crown.color.clone().multiplyScalar(albedo), map: crown.map, roughness: 0.94,
    side: THREE.DoubleSide, alphaTest: crown.alphaTest, alphaToCoverage, alphaHash: !alphaToCoverage,
    vertexColors: true,
  })
  animateTree(bark)
  animateTree(foliage, true)
  const variants = generators.map((tree, index) => {
    const branches = tree.branchesMesh.geometry
    const leaves = tree.leavesMesh.geometry
    if (species === 'stonePine') flattenPineCrown(branches, leaves)
    leaves.computeBoundingBox()
    const height = profile.height * (0.96 + index * 0.028)
    const scale = height / leaves.boundingBox!.max.y
    for (const g of [branches, leaves]) {
      g.scale(scale * profile.spread, scale, scale * profile.spread)
      g.computeBoundingSphere()
      g.boundingSphere!.radius += 0.25
    }
    styleLeaves(leaves, height, VARIANT_SEEDS[index], tree.options.leaves.billboard, species === 'jacaranda')
    const generatedMaterials = [tree.branchesMesh.material, tree.leavesMesh.material] as THREE.Material[]
    generatedMaterials.forEach((material) => material.dispose())
    return { branches, leaves }
  })
  const batch = { variants, bark, foliage }
  batches.set(key, batch)
  return batch
}

function flattenPineCrown(...geometries: THREE.BufferGeometry[]) {
  for (const geo of geometries) {
    const pos = geo.getAttribute('position')
    const normal = geo.getAttribute('normal')
    const n = new THREE.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const rise = pos.getY(i) - 6.1
      if (rise <= 0) continue
      const compression = 1 + rise * 0.09
      pos.setY(i, 6.1 + rise * 0.59 / compression)
      n.fromBufferAttribute(normal, i)
      n.y *= compression * compression / 0.59
      n.normalize()
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
}

function styleLeaves(geo: THREE.BufferGeometry, height: number, seed: number, billboard: string, bloomAtlas: boolean) {
  const pos = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  const colors = new Float32Array(pos.count * 3)
  const random = mulberry(seed)
  const stride = billboard === Billboard.Double ? 8 : 4
  geo.computeBoundingBox()
  const bounds = geo.boundingBox!
  const center = bounds.getCenter(new THREE.Vector3())
  const radius = bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5)
  const sample = new THREE.Vector3()
  for (let first = 0; first < pos.count; first += stride) {
    const h = THREE.MathUtils.clamp(pos.getY(first + 1) / height, 0, 1)
    const light = 0.55 + 0.30 * h + random() * 0.15
    const depth = sample.fromBufferAttribute(pos, first + 1).sub(center).divide(radius).length()
    const occlusion = THREE.MathUtils.lerp(0.35, 1, THREE.MathUtils.smoothstep(depth, 0.2, 1))
    const tone = 0.95 + random() * 0.10
    // The jacaranda atlas contains both flowering and green sprays.
    const atlasOffset = bloomAtlas && random() < 0.46 - h * 0.27 ? 0.5 : 0
    for (let i = first; i < first + stride; i++) {
      if (bloomAtlas) uv.setX(i, uv.getX(i) * 0.5 + atlasOffset)
      colors[i * 3] = occlusion * light * tone
      colors[i * 3 + 1] = occlusion * light
      colors[i * 3 + 2] = occlusion * light / tone
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3))
}

interface Placement { x: number; y: number; z: number; rot: number; scale: number; surveyed?: SurveyedTree }

export function instanceSpecimenTrees(species: Species, placements: Placement[], detail: Detail, alphaToCoverage: boolean,
  tintRng?: () => number, clears?: ClearsPlanting, singleVariant = false): THREE.Group {
  const { variants, bark, foliage } = treeBatch(species, detail, alphaToCoverage)
  const group = new THREE.Group()
  group.name = `trees:${species}:${detail}`
  const first = placements[0]
  const [x, z] = first.surveyed?.variantAnchor ?? [first.x, first.z]
  const offset = Math.abs(Math.floor(x * 13 + z * 23)) % variants.length
  const random = tintRng ?? mulberry(9937 + offset)
  const color = new THREE.Color()
  const transform = new THREE.Object3D()
  variants.forEach((geometry, variant) => {
    const list = placements.filter((_, i) => (singleVariant ? offset : (i + offset) % variants.length) === variant)
    if (!list.length) return
    const branches = new THREE.InstancedMesh(geometry.branches, bark, list.length)
    const leaves = new THREE.InstancedMesh(geometry.leaves, foliage, list.length)
    branches.name = `${species}:branches:${variant}`
    leaves.name = `${species}:leaves:${variant}`
    let count = 0
    for (const placement of list) {
      transform.position.set(placement.x, placement.y, placement.z)
      transform.rotation.y = placement.rot
      if (placement.surveyed) {
        if (!geometry.leaves.boundingBox) geometry.leaves.computeBoundingBox()
        const { min, max } = geometry.leaves.boundingBox!
        const radius = 0.25 * (max.x - min.x + max.z - min.z)
        transform.scale.set(placement.surveyed.radius / radius, placement.surveyed.height / max.y, placement.surveyed.radius / radius)
      } else transform.scale.setScalar(placement.scale)
      transform.updateMatrix()
      const brightness = 0.92 + random() * 0.16
      color.setRGB(brightness * (0.96 + random() * 0.08), brightness, brightness * (0.96 + random() * 0.08))
      if (clears && (!clears(geometry.branches, transform.matrix) || !clears(geometry.leaves, transform.matrix, 0.35))) continue
      branches.setMatrixAt(count, transform.matrix)
      leaves.setMatrixAt(count, transform.matrix)
      leaves.setColorAt(count++, color)
    }
    if (!count) { branches.dispose(); leaves.dispose(); return }
    leaves.instanceColor!.needsUpdate = true
    for (const mesh of [branches, leaves]) {
      mesh.count = count
      mesh.instanceMatrix.needsUpdate = true
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      group.add(mesh)
    }
  })
  return group
}
