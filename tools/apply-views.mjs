// Apply src/test/view-moves.json to the home spec sources: replace x and z of each moved walk view's pos array,
// keeping its eye-height expression (e.g. `E + 1.6`) and target untouched.
import { readFile, writeFile } from 'node:fs/promises'
const ROOT = new URL('../live/', import.meta.url).pathname
const FILES = { 'woodland-modern': 'woodland', 'la-rebuild': 'laRebuild', 'two-story': 'twoStory', 'desert-694': 'desertOne', 'desert-1118': 'desertThree' }
const moves = JSON.parse(await readFile(ROOT + 'src/test/view-moves.json', 'utf8'))
for (const [home, list] of Object.entries(moves)) {
  if (!list.length) continue
  const path = `${ROOT}src/model/homes/${FILES[home]}.ts`
  let src = await readFile(path, 'utf8')
  for (const m of list) {
    const re = new RegExp(`(\\{\\s*id:\\s*'${m.id}'[^}]*?pos:\\s*\\[)([^\\]]*)(\\])`)
    const hit = re.exec(src)
    if (!hit) { console.log(`${home}: view ${m.id} not found`); continue }
    const parts = hit[2].split(',')
    if (parts.length !== 3) { console.log(`${home}: view ${m.id} pos not [x, y, z]`); continue }
    parts[0] = String(m.to[0]); parts[2] = ' ' + String(m.to[1])
    src = src.slice(0, hit.index) + hit[1] + parts.join(',') + hit[3] + src.slice(hit.index + hit[0].length)
    console.log(`${home}: view ${m.id} (${m.from.join(', ')}) -> (${m.to.join(', ')})`)
  }
  await writeFile(path, src)
}
