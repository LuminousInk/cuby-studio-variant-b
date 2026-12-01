const limit = 768 * 1024

// MCP stdio messages are newline-delimited UTF-8. Bound incomplete input as well as complete lines.
export async function* records(stream) {
  stream.setEncoding('utf8')
  let buffered = '', overflow = false
  for await (const chunk of stream) {
    const parts = chunk.split('\n')
    for (const [i, part] of parts.entries()) {
      if (!overflow) {
        if (buffered.length + part.length > limit) overflow = true
        else buffered += part
      }
      if (i < parts.length - 1) {
        yield overflow ? null : buffered
        buffered = ''
        overflow = false
      }
    }
  }
  if (buffered || overflow) yield overflow ? null : buffered
}
