import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const doc = await io.read(process.argv[2])
for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
  if (p.getMaterial()?.getAlphaMode() === 'OPAQUE') continue
  const idx = p.getIndices().getArray(); const n = p.getAttribute('POSITION').getCount()
  const par = new Int32Array(n); for (let i=0;i<n;i++) par[i]=i
  const f = (x)=>{ while(par[x]!==x){ par[x]=par[par[x]]; x=par[x]} return x }
  for (let t=0;t<idx.length;t+=3){ const a=f(idx[t]),b=f(idx[t+1]),c=f(idx[t+2]); par[b]=a; par[f(c)]=a }
  const sizes = new Map()
  for (let t=0;t<idx.length;t+=3){ const r=f(idx[t]); sizes.set(r,(sizes.get(r)||0)+1) }
  const hist = new Map(); for (const s of sizes.values()) hist.set(s,(hist.get(s)||0)+1)
  console.log(mesh.getName(), p.getMaterial().getName(), 'components', sizes.size, 'tri/comp hist', [...hist.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8))
  const pos = p.getAttribute('POSITION').getArray(); let mn=[1e9,1e9,1e9], mx=[-1e9,-1e9,-1e9]
  for (let i=0;i<n;i++) for (let k=0;k<3;k++){ mn[k]=Math.min(mn[k],pos[i*3+k]); mx[k]=Math.max(mx[k],pos[i*3+k]) }
  console.log(' bbox', mn.map(v=>v.toFixed(2)), mx.map(v=>v.toFixed(2)))
  break
}
