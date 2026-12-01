#!/usr/bin/env node
import { callTool, tools } from './tools.mjs'
import { records } from './stdio.mjs'

const [name, input = '{}', extra] = process.argv.slice(2)
if (!name || name === '--help' || name === 'tools') {
  console.log('Usage: node tools/cuby-mcp/cli.mjs TOOL \'{"id":"home-id"}\'\nPass - for JSON arguments on stdin.\n')
  for (const { name, description } of tools) console.log(`${name.padEnd(18)} ${description}`)
} else {
  try {
    if (extra) throw new Error('Supply one JSON object or - for stdin.')
    let text = input
    if (input === '-') {
      text = ''
      for await (const line of records(process.stdin)) {
        if (line === null || text.length + line.length > 768 * 1024) throw new Error('Arguments exceed the local size limit.')
        text += line + '\n'
      }
    }
    const result = await callTool(name, JSON.parse(text))
    console.log(JSON.stringify(result, null, 2))
    if (result.failed) process.exitCode = 1
  } catch (error) {
    console.error(error.message)
    process.exitCode = 2
  }
}
