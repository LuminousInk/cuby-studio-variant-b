TASK=followup-ocean-clouds. Read tools/agents/COMMON.md first and follow it.
Regression from the clouds-marine merge: in LA Rebuild's aerial view on the phone medium tier the whole visible ocean is covered by large
smeared white wavy bands (see /tmp/cuby-shots/gate-clouds-marine-la-rebuild-aerial.png; compare the clean ocean before
clouds in /tmp/cuby-shots/gate-followup-site-landscape-la-rebuild-aerial.png). It reads as a rendering glitch, not as
cloud reflections or haze.
Find the cause (likely: the cloud layer/marine layer reflected by the ocean shader (src/landscape/ocean.ts) at far too
low roughness and too high intensity, a 2D cloud dome texture stretched in reflection, or the marine-layer bank drawn at
the wrong hour/height/opacity). Fix so that: reflections of clouds on the water are soft, low-contrast and broken up by
the swell normals (physically: Fresnel-weighted, blurred by roughness/wave slope); the marine layer only appears at
morning hours as a soft, low, horizontal haze band hugging the water near the horizon and fades out by ~11:00; nothing
streaky at any hour. Verify LA Rebuild + Canyon Modern aerial and hero at 7, 9, 12, 17.5, 20 h on phone low and medium
plus desktop high, before/after side by side; gemini-qa "does the ocean look real?".
