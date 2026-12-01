# Cuby Studio local MCP and CLI

Use Node.js 22.15 or later from a Cuby checkout with the Studio dependencies already installed. Plans live in the gitignored `homes-user/` directory as HomeSpec JSON. Open them in the studio through **Floor plan → File → Open a plan file**. The five public collection homes are available as templates.

Build the studio once with `npm run build` from `live/` to enable PNG previews. Use the repo’s existing Playwright tooling and Chromium. Previews run headlessly and load the local build through intercepted browser requests. The server uses stdio and needs no credentials.

## Connect Claude Code

From the repo root, register the server in this checkout:

```sh
claude mcp add --transport stdio --scope local cuby -- node "$(pwd)/tools/cuby-mcp/server.mjs"
```

For project-scoped configuration, use this `.mcp.json` at the repo root:

```json
{
  "mcpServers": {
    "cuby": {
      "type": "stdio",
      "command": "node",
      "args": ["./tools/cuby-mcp/server.mjs"]
    }
  }
}
```

Run `claude mcp get cuby` to inspect the connection. [Claude Code MCP setup](https://code.claude.com/docs/en/mcp)

## Five-step demo

1. In Claude Code ask, “Make me a 3-bed single-story home. Ask me about my lot size, bathrooms, and style first, then show me a furnished preview.”
2. Answer the brief. Have Claude use `create_home` with an original `.arch` plan. For an immediate demo, use `{"id":"meadow-demo","example":"three-bed"}` and adapt that example.
3. Ask it to call `validate_home`, read the measured issues, and fix any geometry that needs attention. `get_home` gives it the level, room, and wall IDs.
4. Ask for `furnish_rooms`. The response includes the measured room areas, the placed catalog items, and the reason for each room’s layout.
5. Ask for `render_preview` and open the returned PNG under `homes-user/`. To continue editing in Studio, open the saved JSON through the File tab.

Run the same tools directly from a terminal:

```sh
node tools/cuby-mcp/cli.mjs tools
node tools/cuby-mcp/cli.mjs create_home '{"id":"meadow-cli","example":"three-bed"}'
node tools/cuby-mcp/cli.mjs validate_home '{"id":"meadow-cli"}'
node tools/cuby-mcp/cli.mjs furnish_rooms '{"id":"meadow-cli"}'
node tools/cuby-mcp/cli.mjs render_preview '{"id":"meadow-cli","view":"hero"}'
```

Pass `-` for JSON arguments on stdin. CLI coordinates and dimensions use metres, and opening offsets run from the start of the wall to the opening centre. `.arch` uses millimetres. `home_to_arch` returns the plan text and a list of conversion losses. `export_drawings` supports PDF, SVG and DXF. It and `export_ifc` report availability if the corresponding writer has yet to merge.

The workspace accepts lowercase home IDs with letters, digits and hyphens. Tool schemas reject extra arguments. Edits update regular JSON files atomically, and previews and exports use generated filenames. A lock serializes concurrent edits to the same home. If a process was killed during an edit, remove the corresponding `.json.lock` only after confirming no edit is running.

Run `node tools/qa/mcp-smoke.mjs` after building to test the local server from plan creation through PNG rendering.
