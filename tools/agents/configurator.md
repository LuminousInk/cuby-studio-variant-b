TASK=configurator. Read tools/agents/COMMON.md first and follow it.
Goal: turn the design panel into a real configurator like a luxury car/home configurator (references:
kolonatalie/3d-product-configurator, threepipe configurator plugins, model-viewer variants — patterns only).
Do: option packages per home (exterior palettes, interior palettes, flooring, kitchen package, solar, ADU where
applicable, landscaping tier), each with a price delta and short description; a running price summary (base price from
the home facts or a sensible per-SF base, clearly marked "estimate"), "Your configuration" summary sheet, save/share via
the existing share code (src/ui/state.ts), and a before/after compare slider (img-comparison-slider idea: capture two
stills of the current view with different options and wipe between them). White-on-glass UI, phone-first.
Verify flows on phone + desktop with screenshots and no console errors.
