TASK=camera. Read tools/agents/COMMON.md first and follow it.

Goal: buttery, professional camera motion on phone and desktop by integrating yomotsu/camera-controls
(`camera-controls`, MIT) for the orbit (exterior), aerial and plan/dollhouse modes, keeping our first-person walk mode.

1. Read src/nav/ (the current orbit/walk/plan navigation, view jumps `engine.nav.jumpTo(view)`, `engine.nav.mode`,
   tap-to-walk, joystick, look-around) and src/engine/Engine.ts (render loop calls `nav.update(dt)`).
2. Replace the orbit + plan camera logic with CameraControls: smoothTime ~0.25-0.35 s, draggingSmoothTime ~0.12,
   dolly-to-cursor on desktop, touch: one finger rotate, two finger pinch-dolly + pan, double-tap to focus a point;
   min/max distance per home size, maxPolarAngle so the camera never goes below the terrain (use the terrain height
   function `engine.ground(x, z)` to clamp), a boundary box around the lot; plan view = top-down orthographic-feel
   (or the existing plan mode) with pan/zoom only.
3. View chips: `jumpTo(view)` for orbit views must use `setLookAt(pos, target, true)` smooth transitions (no snapping);
   transitions between orbit and walk views must glide (fly to the eye point then hand over to walk mode).
4. Keep: the API used by the UI and tests (`nav.jumpTo`, `nav.mode`, events the UI listens to), still-frame accumulation
   (Engine detects camera matrix changes; make sure camera-controls stops updating when settled), raycast picking in
   the editor, plan labels, photo mode.
5. Feel: no jitter at rest, no overshoot, inertia that matches iOS scroll feel; reasonable rotate speed on phones.

Verify with view.cjs: hero → aerial → front → great (walk) → plan jumps with screenshots after each (allow ~7 s), and a
scripted drag/pinch using Playwright touch input if feasible (add an --actions step type to tools/view.cjs only if
needed, keeping existing behaviour). No console errors. Report how the controls are configured and any limits.
