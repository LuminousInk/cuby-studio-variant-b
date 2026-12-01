# Reference study: Shapespark and the Arcware house configurator

Public pages only (crawled 2026-12-01 from https://www.shapespark.com/ : home, pricing, changelog, industries pages, 3D meetings;
and https://house-configurator-01.netlify.app/). No proprietary code, assets, branding or trade dress is reused. We implement the
same capabilities from the public descriptions, in our own code and our own interface.

## house-configurator-01.netlify.app
A thin pixel-streaming shell (title "House Configurator"): "Connecting to Arcware Cloud... Preparing your stream". The configurator itself
is an Unreal Engine application rendered on a remote GPU and streamed as video over WebRTC (Arcware Cloud, Epic Pixel Streaming client
with settings for codec, bitrate, microphone, data channel). Nothing but the stream client is in the page, so its UI, models and logic
cannot be observed without a live stream session. The UE5 look comes from server-side rendering, which costs GPU minutes per visitor.
Our route to the same look is baked global illumination plus a real-time browser viewer (the Shapespark approach), running on the visitor's device.

## Shapespark (real-time architectural walkthroughs in a browser)
Positioning: turn 3D models into online walkthroughs; baked path-traced GI so it runs on phones; share by link or embed.
Capabilities from the product pages and changelog (versions 3.4 to 3.7, 2025-2026):
- Viewing: walk (first person) with collisions, orbit, top, front, side, orthogonal and wireframe view modes, floor-plan views, defined
  camera views, guided tour (plays automatically or on request), clickable room names that move the camera to the room.
- Interactive elements ("extensions"): points of interest and hotspots with text, photos, videos, audio and hyperlinks; sprite anchors with
  text that face the camera; trigger icons; activate by clicking any 3D object; object switch (variants on and off); material picker (click an
  object, choose a material from ball previews) fed by a material library panel; animation control; scene switching; camera volumes
  (limit or trigger cameras); audio/video volume.
- Realism: Cycles-baked lightmaps with a light tree, denoise and firefly removal, reflection probes and light probes, IES point lights, procedural
  Hosek-Wilkie sky with generated clouds and an HDR sky as a light source, normal mapping, auto-exposure, fog.
- Configurator: online material and colour configurator inside the walkthrough; per-object double-sided, flip faces, anti-tiling, UV transforms.
- Sharing and business: one-click upload, embed, custom domain, own logo, team management, Viewer API, host on own server, video meetings
  inside the 3D scene (3D Meetings: camera, microphone, screen share, see where others look, pointer).
- VR: WebXR on headsets with controllers, teleport and thumbstick moves with collisions.
- Pricing anchor: Starter $19, Standard $49, Plus $99, Premium $249 per month.

## Gap versus Cuby Studio (as of v47)
Have: walk/orbit/plan/dollhouse, gallery and guided tours, baked lightmaps (LA Rebuild), sky and clouds, time of day, finishes and furniture
editing, comparison, photo mode, brochure, plan/DXF/IFC/PDF export, sun study, embed protocol with the website, deep links.
Missing and in scope (see tools/agents/shapespark-parity-1.md): hotspots and points of interest with media, clickable room names with fly-to,
a named-views bar, an on-object material picker with a material library, option switches, orthographic top/front/side modes, share link and
embed snippet.
Deferred: WebXR (cannot be verified without a headset), 3D video meetings (needs a realtime server), FBX animation, hosting and teams.
