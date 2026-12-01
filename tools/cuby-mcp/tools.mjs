import * as design from './design.mjs'
import { exportDrawings, exportIfc, renderPreview } from './output.mjs'
import { array, choices, number, object, string, validate } from './schema.mjs'
import { displayPath, slugPattern } from './storage.mjs'

const id = string(64, { pattern: slugPattern, description: 'A home ID from list_homes, or a new lowercase slug.' })
const ref = string(100)
const label = string(120)
const arch = string(180000, { description: 'Complete Cuby-compatible ArchLang text in millimetres.' })
const coordinate = number(-150, 150)
const point = array(coordinate, 2, 2)
const level = { ...ref, description: 'Level ID. Defaults to the first level in the home.' }

const definitions = new Map()
function tool(name, description, properties, required, run, options = {}) {
  const inputSchema = object(properties, required)
  const annotations = { readOnlyHint: options.readOnly ?? false, destructiveHint: options.destructive ?? false, openWorldHint: false }
  definitions.set(name, { descriptor: { name, description, inputSchema, annotations }, run })
}

tool('list_homes', 'List public collection templates and local editable homes with their measured facts.', {}, [], design.listHomes, { readOnly: true })
tool('get_home', 'Get the full HomeSpec including level, corner, room, wall and furniture IDs.', { id }, ['id'], async ({ id }) => {
  const { home, path } = await design.getHome(id)
  return { home, ...(path ? { path: displayPath(path) } : {}) }
}, { readOnly: true })
tool('validate_home', 'Check authored plan geometry and layout clearance, and explain how to fix issues.', { id }, ['id'],
  ({ id }) => design.validateHome(id), { readOnly: true })
tool('home_to_arch', 'Convert a collection or local home to text and list what the text format omits.', { id }, ['id'],
  ({ id }) => design.exportArch(id), { readOnly: true })
tool('arch_to_home', 'Validate and convert .arch text into HomeSpec JSON for inspection. Use create_home to persist the plan.',
  { arch }, ['arch'], ({ arch }) => design.convertArch(arch, 'text-plan'), { readOnly: true })
tool('create_home', 'Create an editable home from ArchLang, an example, a collection template, or a blank level.',
  { id, name: label, arch, example: choices(...design.planExamples), template: id }, ['id'], design.createHome)
tool('add_room', 'Add a room floor polygon in metres. Add enclosing centre-lines separately with add_wall.',
  { id, level, name: label, kind: choices(...design.roomKinds), polygon: array(point, 3, 64) },
  ['id', 'name', 'kind', 'polygon'], design.addRoom)
tool('add_wall', 'Draw a wall along two plan coordinates in metres. Indicate which side is outdoors for an exterior wall.',
  { id, level, a: point, b: point, thickness: number(0.04, 2), outside: choices('left', 'right') },
  ['id', 'a', 'b'], design.addHomeWall)
tool('add_opening', 'Add a door, window, slider, garage, pivot or cased opening. Measure at from the wall start to the opening centre in metres.',
  { id, level, wall: ref, kind: choices(...design.openingKinds), at: number(0, 450), width: number(0.15, 30),
    sill: number(0, 20), head: number(0.2, 20), swing: choices('in', 'out'), hinge: choices('start', 'end') },
  ['id', 'wall', 'kind', 'at'], design.addHomeOpening)
tool('place_furniture', 'Place a studio catalog item at x and z in metres. Rotation is degrees. Placement is checked against the existing plan.',
  { id, level, type: choices(...design.furnitureTypes), x: coordinate, z: coordinate, rotation: number(-360, 360) },
  ['id', 'type', 'x', 'z'], design.placeFurniture)
tool('set_material', 'Apply a studio finish. Use a wall ID for cladding, room ID for flooring, or item ID for furniture finishes.',
  { id, level, wall: ref, room: ref, item: ref, family: choices(...design.materialFamilies), finish: ref },
  ['id', 'family', 'finish'], design.setMaterial, { destructive: true })
tool('furnish_rooms', 'Furnish empty rooms offline. Report the measured area, selected catalog pieces and placement reasoning for each room.',
  { id }, ['id'], design.furnish)
tool('render_preview', 'Render the saved home to a PNG in homes-user using the local studio build and Chromium.',
  { id, view: choices('hero', 'aerial'), quality: choices('low', 'medium', 'high') }, ['id'], renderPreview)
tool('export_drawings', 'Write PDF, SVG sheets or DXF when the local drawing writers are installed.',
  { id, format: choices('pdf', 'svg', 'dxf') }, ['id'], exportDrawings)
tool('export_ifc', 'Write an IFC4 model when the local BIM writer is installed.', { id }, ['id'], exportIfc)

export const tools = [...definitions.values()].map(({ descriptor }) => descriptor)

export async function callTool(name, args) {
  const tool = definitions.get(name)
  if (!tool) return { failed: true, error: `Unknown tool “${name}”.` }
  try {
    validate(tool.descriptor.inputSchema, args)
    return await tool.run(args)
  } catch (error) {
    return { failed: true, error: error instanceof Error ? error.message : 'The local operation failed.' }
  }
}
