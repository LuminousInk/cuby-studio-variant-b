TASK=pack-assets. Read tools/agents/COMMON.md first and follow it.
Goal: free artifact file slots (we're at ~505 of 512) without changing visuals. Today each model is a JSON (inline base64
buffer) plus several separate _N.webp textures, and LOD JSONs are separate files. Pack each model into ONE file: embed its
WebP textures inside the model JSON as base64 data URIs and load them via image elements (CSP allows img-src data:/blob:
but NOT fetch() of data:/blob:, so make sure GLTFLoader uses TextureLoader/Image, not ImageBitmapLoader/fetch, for these);
fold LOD levels into the same file if practical; pack small texture sets (tex/<name>/{color,normal,arm}.webp) into one
WebP atlas or one file per set; delete orphaned files. Keep load-time behaviour (current-home-first streaming) intact and
visuals byte-identical in screenshots. Report the file count before/after (target ≤ 300) and total bytes.
