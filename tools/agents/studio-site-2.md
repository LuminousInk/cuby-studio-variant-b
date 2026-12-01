TASK=studio-site-2. Read tools/agents/COMMON.md, tools/agents/studio-protocol.md, docs/references/design-links.md (sections 2 and 3) and docs/references/shapespark-and-arcware.md first.
Runs AFTER stills-3. Everything here stays in the repo: the owner has limited Netlify credits and decides when anything goes live. You prepare a deploy-ready folder; you NEVER deploy.

## Owner context
The company site (https://demonstration.cuby-technologies.com, source site/demo/) and its Cuby Studio page (site/demo/public/studio/) were deployed earlier. The owner asked for the live website in Chakra Petch:
KEEP Chakra Petch on the website and the Studio page (the new serif and sans pairing is for the in-app configurator only; the morning report asks the owner if the site should follow). Remove cursor effects
(already done) and keep them removed. The Studio page must emphasise "you can customise everything", the "Start from scratch" button, and the landing that previews the app while Studio loads in the background.

## Do
1. NEW CONTENT. Swap in the stills-3 renders (they keep their file names) and show the new customisation proof (design packages, alternative cladding) in the gallery; add the 360 photo tour as a section
   (an inline preview of one Cycles panorama per home with drag, from live/public/assets/panos/ if the batch has produced files; otherwise skip the section and say so); update copy to the real feature set:
   design packages per home, colour wheel with material finishes, 360 tour, sun study, drawings/IFC export, start from scratch with the plan editor, "describe your home" (.arch).
2. RESTRAINT. Apply the ultra-luxury restraint from docs/references/design-links.md section 3 WITHOUT changing the font: fewer nav items, generous 96-128 px section spacing, hairline rows, quiet motion
   (the expo-out curve, no overshoot, reduced-motion states), warm palette tokens, no playful effects (tilt/glare, marker annotations, flip digits, animated gradient footer: find and remove what exists, by
   eye on the built page). A quiet footer: one closing line, up to three short columns, one legal line.
3. VIDEO. The hero walkthrough videos are 640x360 and look soft: use them only behind a dark overlay as today, and if walkthrough-720-1 has produced 1280x720 files in
   site/demo/public/studio/img/*/walkthrough.* use those; keep poster frames and the reduced-motion/data-saver behaviours.
4. EMBED. The Studio page embeds the app (embed protocol, preload, reveal). The app UI changed a lot (compact chrome, no Views box, bottom sheet): verify the whole flow in a headless browser on phone and
   desktop (tools/site/studio-test.cjs and tools/qa/embed-protocol.cjs): landing preview, Open Cuby Studio, Start from scratch, switching homes, the private LA home gate (password gate stays), back/close.
5. BUILD, DO NOT DEPLOY. Run `bash tools/site/build-demo.sh /home/user/cuby-site-deploy` (builds public and private variants and runs prepare-studio) and verify the output with a local static server inside
   your test script (no daemons): public tree has no LA Rebuild data, the edge function and netlify.toml are intact, sizes are reported. Write docs/DEPLOY-READY.md with the exact deploy steps (the Netlify
   MCP command flow used earlier), what changed since the live version (6b0e492d), asset sizes and an estimate of the bandwidth/build cost; mark it clearly "NOT DEPLOYED".

## Constraints
- No deploys, no uploads, no pushes, no account creation. No runtime network beyond the site itself; no CDN fonts or scripts. Public output must never contain LA Rebuild data. Do not touch the app code
  (live/src) except for tiny fixes the embed flow genuinely needs (report them).

## Acceptance
- /tmp/cuby-shots/studio-site-2/: full-page screenshots of the Studio page and the main site on phone and desktop (before and after), the embed flow screenshots, the deploy-ready doc, test logs. Look at every
  image; say plainly what still falls short. tsc, vitest, build green; tools/site tests pass.

## ADDED BY THE OWNER (live feedback, 8:40 AM): "Improve landing page for Cuby Studio on mobile"
The website's Cuby Studio landing page (/studio) must be excellent on a phone (360x640, 390x844, 412x915, 430x932, landscape 844x390): a full-bleed hero with the Studio promise above the fold, a thumb-reachable primary button (Explore / Start designing) with safe-area padding, swipeable gallery with snap, readable type (>= 16 px body, Chakra Petch stays on the website), 44 px targets, no horizontal scroll, fast first paint (responsive images, lazy below the fold, no layout jump), sliders/before-after that work with touch, and a clear path into the app (deep links, ?start=new). Repo only, NOT deployed (the owner said: push only when I tell you to). Audit first (screenshots in /tmp/cuby-shots/studio-site-2/mobile-before), then fix, then screenshots after, and list it in docs/DEPLOY-READY.md.
