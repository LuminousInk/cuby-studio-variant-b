#!/usr/bin/env node
import { callTool, tools } from './tools.mjs'
import { records } from './stdio.mjs'

const versions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
const write = (response) => process.stdout.write(JSON.stringify({ jsonrpc: '2.0', ...response }) + '\n')
const error = (id, code, message) => write({ id, error: { code, message } })
const object = (value) => value !== null && typeof value === 'object' && !Array.isArray(value)
let initialized = false

for await (const line of records(process.stdin)) {
  if (line === null) { error(null, -32700, 'Message exceeds the local size limit.'); continue }
  if (!line.trim()) continue
  let request
  try { request = JSON.parse(line) } catch { error(null, -32700, 'Invalid JSON'); continue }
  if (!object(request) || request.jsonrpc !== '2.0' || typeof request.method !== 'string') {
    error(null, -32600, 'Invalid JSON-RPC request')
    continue
  }
  if (!Object.hasOwn(request, 'id')) continue
  const { id, method, params } = request
  if (typeof id !== 'string' && typeof id !== 'number') { error(null, -32600, 'Invalid request ID'); continue }
  if (params !== undefined && !object(params)) { error(id, -32602, 'Expected an object for params'); continue }
  if (method === 'ping') { write({ id, result: {} }); continue }
  if (method === 'initialize') {
    if (typeof params?.protocolVersion !== 'string' || !object(params.capabilities) ||
      typeof params.clientInfo?.name !== 'string' || typeof params.clientInfo?.version !== 'string') {
      error(id, -32602, 'Expected MCP protocolVersion, capabilities and clientInfo')
      continue
    }
    initialized = true
    write({ id, result: {
      protocolVersion: versions.includes(params.protocolVersion) ? params.protocolVersion : versions[0],
      serverInfo: { name: 'cuby-studio', version: '1.0.0' }, capabilities: { tools: {} },
      instructions: 'Ask about lot size, beds, baths and style. Create and validate the measured plan, furnish the empty rooms, then show a preview and explain the placement choices. Plans and images live in homes-user.',
    } })
    continue
  }
  if (!initialized) { error(id, -32002, 'Initialize the MCP session first'); continue }
  if (method === 'tools/list') { write({ id, result: { tools } }); continue }
  if (method !== 'tools/call') { error(id, -32601, 'Method not found'); continue }
  if (typeof params?.name !== 'string' || (params.arguments !== undefined && !object(params.arguments))) {
    error(id, -32602, 'Expected a tool name and an arguments object')
    continue
  }
  const data = await callTool(params.name, params.arguments ?? {})
  write({ id, result: {
    content: [{ type: 'text', text: JSON.stringify(data) }],
    structuredContent: data,
    ...(data.failed ? { isError: true } : {}),
  } })
}
