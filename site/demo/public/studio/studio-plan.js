const svgNamespace = 'http://www.w3.org/2000/svg'
function svg(tag, attributes) {
  const node = document.createElementNS(svgNamespace, tag)
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value)
  return node
}

function bounds(points) {
  const xs = points.map(([x]) => x)
  const zs = points.map(([, z]) => z)
  return [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)]
}

function feetInches(metres) {
  const inches = Math.round(metres / 0.0254)
  return `${Math.floor(inches / 12)}′ ${inches % 12}″`
}

function line(a, b, width, color) {
  return svg('line', { x1: a[0], y1: a[1], x2: b[0], y2: b[1], 'stroke-width': width, stroke: color })
}

function shortLabel(name) {
  return name.replace(/Bedroom/g, 'Bed').replace(/Bathroom/g, 'Bath').replace(/Mechanical/g, 'Mech.')
}

export function floorPlan(level, onSelect) {
  const [left, top, right, bottom] = bounds(level.walls.flatMap(wall => [wall.a, wall.b]))
  const width = right - left
  const depth = bottom - top
  const padding = Math.max(0.65, width * 0.028)
  const plan = svg('svg', {
    class: 'floor-plan', role: 'group', 'aria-label': `${level.name} floor plan`,
    viewBox: [left - padding, top - padding, width + 2 * padding, depth + 2 * padding].join(' '),
  })

  for (const room of level.rooms) {
    const interactive = onSelect
      ? { role: 'button', tabindex: '0', 'aria-pressed': 'false', 'aria-label': room.name, 'data-room': room.id }
      : {}
    const group = svg('g', { class: 'plan-room', 'data-kind': room.kind, ...interactive })
    group.append(svg('polygon', { points: room.points.map(point => point.join(',')).join(' ') }))
    const [x1, z1, x2, z2] = bounds(room.points)
    const label = shortLabel(room.name)
    const font = Math.min(width * 0.018, (x2 - x1) / (label.length * .58), (z2 - z1) * 0.34)
    if (font > width * .0105) {
      const text = svg('text', { x: (x1 + x2) / 2, y: (z1 + z2) / 2, 'font-size': font, 'aria-hidden': 'true' })
      text.textContent = label
      group.append(text)
    }
    if (onSelect) {
      group.addEventListener('click', () => onSelect(room.id))
      group.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return
        event.preventDefault()
        onSelect(room.id)
      })
    }
    plan.append(group)
  }

  const geometry = svg('g', { class: 'plan-geometry', 'aria-hidden': 'true' })
  for (const wall of level.walls) geometry.append(line(wall.a, wall.b, wall.thickness, '#3b3329'))
  for (const wall of level.walls) {
    for (const opening of wall.openings) {
      const color = /window|slider/.test(opening.kind) ? '#aabeb9' : '#f0ebe0'
      geometry.append(line(opening.a, opening.b, wall.thickness * 1.05, color))
    }
  }
  plan.append(geometry)
  return plan
}

export function roomSize(room) {
  return `${room.name} · ${room.dimensions.map(feetInches).join(' × ')} · ${Math.round(room.area * 10.7639)} sq ft`
}
