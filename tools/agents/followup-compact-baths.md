# Restore fixture and doorway clearance in compact baths

Existing layout lint reproduces obstructions in bathrooms outside the named camera stops. These need joint fixture and door placement work because moving one fixture into the available space can block another fixture or the circulation route.

- Canyon Modern `ptub` enters the closet opening's clearance at `i-l-div`. `bshower` enters the second bath door clearance at `i-e-bath`.
- L.A. Rebuild `bshower` enters `w-back-bath` and covers `bath-win`. `bvan` blocks access from the bathroom side of `d-bath` on `i-bath-e`. Establish a connected route from that door to the shower front.
- Palisades 1118 `ens-vanity` overlaps `ens-shower`. The vanity and toilet fronts are unreachable. In the second bath, `b2-shower` blocks approach from the room side of `d-bath2` on `i-fm-bath`.
- Reproduce with `src/test/lint-{woodland-modern,la-rebuild,desert-1118}.test.ts` and the corresponding JSON reports under `live/src/test/`. Resolve the specified overlaps, retain the published bed and bath counts and verify the intended approach to each fixture and door in the 2D editor and by walking from the adjacent room in the live model. Refresh the affected report and layout budget entries and verify existing geometry, brochure and navigation tests.
