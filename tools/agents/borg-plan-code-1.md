TASK=borg-plan-code-1. Read tools/agents/COMMON.md, tools/agents/borg-rules.md and docs/borg/TRIAGE.md first and follow them.

## Goal
Make "Start from scratch" a superpower: describe a home in text (written by Claude/ChatGPT or by hand), get a validated plan in the
studio; click "Furnish rooms" to fill it; and let the user's own coding agents drive the studio from the terminal ("plug straight into
Claude Code"). All offline, no runtime LLM calls from the web app.

## Absorb (references in /home/user/research/borg, read-only)
- 03-archlang (MIT): the `.arch` floor-plan DSL (grammar, compiler, validation/lint, LLM-writable docs and examples). Use `.arch` as the
  human/LLM-writable plan text format. Vendor/adapt its parser + validator (check what is browser-safe and small; its repo is large:
  take only what you need, keep license headers, add notices) or write a compatible subset parser; do not ship its playground/CLI.
- 06-3d-new-era-ai (MIT OR Apache-2.0, Rust, has an MCP server): borrow the tool surface for AI-assisted home design (tool names,
  argument schemas, validation messages, "design with the user" flow). The Rust/WASM core itself is NOT needed.
- 02-roomsmith (MIT): the agent workflow idea (measure -> propose -> justify every change); use it for the "why" text in tool results.

## Do
1. `.arch` <-> HomeSpec converter (live/src/model/, lazy chunk): export any HomeSpec (walls, rooms, doors/windows/sliders/openings,
   levels, dimensions) to `.arch`, and import `.arch` into a HomeSpec the editor can open (level elevations, wall thickness, ceiling
   heights, roof defaults, exterior style defaults). Round-trip the five public homes and a blank build; report lossy parts.
   Show ArchLang's lint/validation messages in plain language (with the offending line) in the UI.
2. UI inside the "Start from scratch" flow (the editor blank-plan screen opened by `?start=new`, EditorPanel.tsx / drawingImport.ts):
   an "Describe your home" box: paste `.arch`, a "Copy a prompt for Claude/ChatGPT" button that copies a ready-to-paste prompt
   (includes the DSL cheat sheet + our constraints + 2 examples + "ask me about lot size, beds, baths, style first"), and three
   example plans (1-bed cottage, 3-bed single-story, 2-story courtyard) that load instantly. Validation errors never crash the app.
3. "Furnish rooms": offline auto-furnish for any room without furniture, using our existing layout solver and furniture catalog
   (find it: tools/layoutfix.mjs, tools/relayout.mjs, live/src/furniture/*, the layouts used by the homes) so a drawn-from-scratch
   home gets a believable furnished interior in one click, style-aware (use the LA style kits' idea of per-style palettes for the
   public homes' default style). Undoable as one history step. Works on phone.
4. Agent CLI + local MCP server in `tools/cuby-mcp/` (Node, stdio, no network, no credentials; pin the official MCP SDK if you use
   it): tools: list_homes, get_home, validate_home, home_to_arch, arch_to_home, create_home, add_room, add_wall, add_opening,
   place_furniture, set_material, furnish_rooms, render_preview (calls tools/view.cjs, returns a PNG path), export_drawings and
   export_ifc (once borg-export-1 has merged; detect and skip gracefully before). Store user homes as JSON files in a gitignored
   `homes-user/` folder that the app can import via the editor's existing Import (HomeSpec JSON). Write tools/cuby-mcp/README.md with
   the exact `claude mcp add` / `.mcp.json` snippet and a 5-step demo ("make me a 3-bed..." -> render).
5. Safety: the MCP server only reads/writes inside the repo and homes-user/, validates every argument with schemas, never executes
   input as code, and never touches the network.

## Acceptance
- Playwright test + screenshots (/tmp/cuby-shots/borg-plan-code-1/): paste an example `.arch`, see the plan in 2D and 3D, break a
  line and see the friendly error, click Furnish rooms, undo, phone profile too. Look at every image.
- MCP smoke test script (tools/qa/mcp-smoke.mjs) that starts the server and calls create_home -> furnish_rooms -> render_preview,
  and an `.arch` round-trip test over the five public homes (vitest).
- THIRD_PARTY_NOTICES.md entries; tsc, vitest, build green; lazy chunks keep first-load weight unchanged; artifact < 300 files;
  CUBY_PUBLIC build still excludes LA.
