# Interior QA

## Canyon Modern

The floating cream shade in the owner’s Great Room image was the scanned floor lamp beside the island. The phone LOD had simplified its thin tripod legs down to a short fragment. At desktop detail the leg mesh still separated from the shade when batching approximated its sheared transform. The app now uses the intact scan and preserves the full transform when flattening furniture batches.

The island pendants are separate brass domes. Their canopies and 14 mm stems connect to the shades, and the light originates inside each shade. The mounting rule finds the island or dining worktop on the same level and targets an 82 cm gap. Ceiling fixtures without a worktop preserve headroom where the ceiling allows it.

- [Owner’s phone image](/tmp/cuby-shots/interior-qa-1/input/floating-lamp-canyon-modern.jpg)
- [Phone before](/tmp/cuby-shots/interior-qa-1/lamp-before-phone.png) · [Phone after](/tmp/cuby-shots/interior-qa-1/lamp-after-phone.jpg)
- [Desktop before](/tmp/cuby-shots/interior-qa-1/lamp-before-desktop.jpg) · [Desktop after](/tmp/cuby-shots/interior-qa-1/lamp-after-desktop.jpg)

## Room walkthroughs

The contact sheets pair desktop and portrait views at 64 stations. They use authored Walk In views and additional stations for bedrooms, baths and other main rooms without a listing view. The room review uses the default package for each home. The CPU audit covers every selectable package, including the five private ones. The canvas captures use the low tier at both aspect ratios and skip outdoor vegetation streaming to keep the interior walkthrough reproducible in software Chromium.

| Home | What the review found and what changed |
| --- | --- |
| [Canyon Modern](/tmp/cuby-shots/interior-qa-1/woodland-modern-contact.jpg) | The navy strip was the open bedroom door leaf using the exterior door finish. It now matches the painted casing. The Great Room gets tailored upholstery, exposed feet, a rug under the front legs, and roughly 42 cm between the sofa and coffee table. The primary curtain faces into the room. The bath window stays clear of the vanity mirror. |
| [Aspen](/tmp/cuby-shots/interior-qa-1/aspen-contact.jpg) | The oversize track sofa is now 260 cm wide. Dining pendants follow their tabletops, the foyer fixture preserves headroom, and corner planting clears the main walkways. Several framed prints were lowered to a 145 cm centre. |
| [Modern Farmhouse](/tmp/cuby-shots/interior-qa-1/modern-farmhouse-contact.jpg) | The three island globes now have countertop clearance and a proportionate diameter. The guest bed has a low headboard that fits under the window. The primary dresser leaves more room at the bath approach. |
| [Desert 694](/tmp/cuby-shots/interior-qa-1/desert-694-contact.jpg) | The small kitchen keeps its utensil landing area. The entry urn moved away from the front door, and a duplicate plant and a table at the slider were removed. The dining globe now hangs over the table at task height. |
| [Desert 1118](/tmp/cuby-shots/interior-qa-1/desert-1118-contact.jpg) | The living room has one corner plant clear of the sofa. The terrace plant leaves room beside the chair. The bedroom art clears the headboards, the guest bath has a side-wall mirror, and the exterior heat pump sits on its base. |
| [LA Rebuild, private](/tmp/cuby-shots/interior-qa-1/la-rebuild-contact.jpg) | The galley and dining fixtures retain each package’s shade and finish. Island shades follow the diameter and drop rules. The lower bedroom ceiling now has clearance under its pendant. The heat pump rests on the service pad. |

Across the homes, upholstered headboard channels now run vertically against the headboard. They had been projecting roughly 44 cm behind the frame. Bedside and cabinet accessories remain on their actual support surfaces. Wall-hung vanities retain their floor clearance, and recessed downlights sit at the ceiling with the emitted light placed at the diffuser.

## Checks and results

Run from the repository root.

```sh
node tools/qa/interior-validate.mjs --out /tmp/cuby-shots/interior-qa-1/validation-after
node tools/qa/interior-validate.mjs --public
node tools/qa/interior-validate.mjs --tier high
cd live
npx vitest run src/furniture/interiorAudit.test.ts
```

The validator runs the same unbatched placement and staging pipeline as the app. It loads the local packed glTF geometry, estimates support and mounting from the scene, and checks the resulting furniture against each level’s walls and openings. It uses 2 cm contact tolerance, 3 cm penetration tolerance, and a 91 cm approach target where the opening is wide enough. It confirms solid collisions with mesh samples. The remaining envelope and clearance findings are included as warnings for review. Public palettes reuse geometric measurements because those options only change finishes.

The final low- and high-detail runs each reported zero errors and 48 warnings across 25 packages. They completed in 18 and 30 seconds respectively. The before report records the initial audit, which still treated wall-hung vanities and tucked seating as unsupported or overlapping.

- [Before counts and findings](/tmp/cuby-shots/interior-qa-1/validation-before/interior-validation.md) · [Before JSON](/tmp/cuby-shots/interior-qa-1/validation-before/interior-validation.json)
- [After counts and findings](/tmp/cuby-shots/interior-qa-1/validation-after/interior-validation.md) · [After JSON](/tmp/cuby-shots/interior-qa-1/validation-after/interior-validation.json)
- [High-detail checks](/tmp/cuby-shots/interior-qa-1/validation-high/interior-validation.md) · [Public-only checks](/tmp/cuby-shots/interior-qa-1/validation-public/interior-validation.md)

## Remaining items

- Aspen `mart` hangs above the primary bed’s headboard. A 145 cm centre would put the frame too close to the headboard.
- Aspen `d-closet` approaches a shelf at a 60 cm opening. Widening the approach would require changes to the closet layout.
- Aspen `d-mbath` is an 80 cm opening between the bed and a wall-mounted vanity. The full 91 cm envelope needs a different bath plan or fixture arrangement.
- Aspen `d-powder`, `d-w5-wc` and `d-e6-wc` approach toilets inside narrow rooms. Repositioning them would affect plumbing and fixture clearances.
- Modern Farmhouse `primary-bath-door` is an 80 cm opening into the fixed vanity layout. The walkable threshold remains clear, with reduced manoeuvring room beside the vanity.
- LA Rebuild `living-art` sits high above the living room’s feature wall treatment. Its elevation keeps the artwork clear of the built-in.
- LA Rebuild `dining-art` sits above the dining furniture sightline. Lowering it would crowd the furniture beneath it.
- LA Rebuild `closet-opening` shares its approach with the fitted wardrobe. More clearance would require changing the fitted storage.
- LA Rebuild `entry` has a tighter approach in Warm Minimal Organic because of that package’s deeper sofa. Moving it inward would narrow the seating clearance.
- Several secondary rooms still have simple millwork or largely bare walls. The room-by-room recipe restaging can add detail while retaining the verified clearances.
- The scanned bedspreads retain some direct-sun sheen. Their material is shared with the upholstered frame.
- Some relocated pieces leave traces of diffuse occlusion. The shipped lightmap images were reused with verified receiver geometry.

The five public lightmap manifests were refreshed after verifying that the indexed receiver geometry still matches the shipped atlases. The diffuse atlases were reused. The updated fixture positions and direct lighting are generated live.

The changed door finish is reflected in the six `home-*.json` geometry goldens. The fixture and furniture goldens regenerated for the mirror, headboard channels and pendant hardware are `furniture-bath.json`, `furniture-bed.json` and `furniture-dining.json`.

In the matched 390 × 700 software-rendered Great Room view, steady draw calls stayed at 80 and triangles rose from 119,392 to 127,898. Median measured frame time was 3.0 ms before and 6.2 ms after across four samples per build. These short software timings measure the scene in isolation. [Frame samples](/tmp/cuby-shots/interior-qa-1/lamp-frame-samples.json)
