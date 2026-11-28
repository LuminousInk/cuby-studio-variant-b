import { strToU8, zipSync } from 'fflate'

type Attributes = Record<string, string | number>
function node(tagName: string, attributes: Attributes, ...children: SampleNode[]) {
  return { tagName, attributes, children, getAttribute: (key: string) => Object.hasOwn(attributes, key) ? String(attributes[key]) : null }
}
interface SampleNode extends ReturnType<typeof node> { children: SampleNode[] }

function toXml({ tagName, attributes, children }: SampleNode): string {
  const escaped = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;')
  const attrs = Object.entries(attributes).map(([k, v]) => ' ' + k + '="' + escaped(String(v)) + '"').join('')
  return children.length ? '<' + tagName + attrs + '>' + children.map(toXml).join('') + '</' + tagName + '>' : '<' + tagName + attrs + '/>'
}

function point(x: number, y: number) { return node('point', { x, y }) }

function wall(id: string, level: string, xStart: number, yStart: number, xEnd: number, yEnd: number, other: Attributes = {}) {
  return node('wall', { id, level, xStart, yStart, xEnd, yEnd, thickness: 20, ...other })
}

export const sampleRoot = node('home', { version: 7500, name: 'Courtyard & Loft', wallHeight: 260 },
  node('level', { id: 'loft', name: 'Loft', elevation: 300, floorThickness: 24, height: 230 }),
  node('level', { id: 'ground', name: 'Ground floor', elevation: 0, floorThickness: 20, height: 260 }),
  node('doorOrWindow', { level: 'ground', name: 'French door', x: 1350, y: 800, width: 100, depth: 20, height: 210, angle: Math.PI },
    node('sash', { xAxis: 0.05, yAxis: 0.5, width: 0.9, startAngle: 0, endAngle: -Math.PI / 2 })),
  node('doorOrWindow', { level: 'ground', name: 'Bay window', x: 1520, y: 982.84271247, width: 130, depth: 22, height: 120, elevation: 90 }),
  node('furnitureGroup', { level: 'ground', name: 'Furniture' },
    node('pieceOfFurniture', { name: 'Canapé', catalogId: 'eTeks#sofa2seats', x: 1430, y: 1150, width: 196, depth: 89, height: 85, angle: Math.PI / 2 }),
    node('pieceOfFurniture', { name: 'Copper sculpture', model: '12/sculpture.obj', x: 1270, y: 1040, width: 65, depth: 50, height: 110, elevation: 10 })),
  node('pieceOfFurniture', { level: 'loft', name: 'Desk', x: 1650, y: 1200, width: 120, depth: 65, height: 75 }),
  wall('entry', 'ground', 1200, 800, 1840, 800, { height: 280, heightAtEnd: 300, thickness: 22 }),
  wall('west', 'ground', 1200, 800, 1200, 1360),
  wall('south', 'ground', 1200, 1360, 1840, 1360),
  wall('east', 'ground', 1840, 1360, 1840, 800),
  wall('bay', 'ground', 1320, 1065.68542495, 1720, 1065.68542495, { arcExtent: Math.PI / 2, thickness: 14, height: 240 }),
  wall('loft-wall', 'loft', 1840, 1360, 1840, 1060, { height: 150, thickness: 12 }),
  node('room', { level: 'ground', name: 'Courtyard', ceilingVisible: 'false' },
    point(1211, 811), point(1829, 811), point(1829, 1349), point(1211, 1349)),
  node('room', { level: 'loft', name: 'Office', ceilingVisible: 'false' },
    point(1550, 1060), point(1834, 1060), point(1834, 1350), point(1550, 1350)),
)

export const sampleXml = '<?xml version="1.0" encoding="UTF-8"?>\n' + toXml(sampleRoot)
export const sampleObj = [
  'mtllib sculpture.mtl', 'v -1 0 -1', 'v 1 0 -1', 'v 1 0 1', 'v -1 0 1', 'v 0 4 0',
  'vt 0 0', 'vt 1 0', 'vt 0.5 1', 'usemtl copper', 'f 1/1 2/2 3/3 4/2',
  'f 2/1 1/2 5/3', 'f 3/1 2/2 5/3', 'f 4/1 3/2 5/3', 'f 1/1 4/2 5/3',
].join('\n') + '\n'
export const sampleMtl = 'newmtl copper\nKd 0.87 0.43 0.21\nmap_Kd copper.png\n'
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAG0lEQVR4nGN4e6Dl/52JMf8ZLpV7/P+0tOw/AGl9C5Uw6OHfAAAAAElFTkSuQmCC'), (c) => c.charCodeAt(0))

export const sampleSh3d = zipSync({
  'Home.xml': strToU8(sampleXml), '12/sculpture.obj': strToU8(sampleObj),
  '12/sculpture.mtl': strToU8(sampleMtl), '12/copper.png': png,
})
