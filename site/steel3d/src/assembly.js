import { Color, DynamicDrawUsage, InstancedMesh, Object3D, Quaternion, Vector3 } from 'three';
import { along, makeGeometry } from './geometry.js';
import { makeMaterials } from './materials.js';

export const halfWidth = 5.7;
export const halfDepth = 3.1;
const deckTop = .91;
const header = 3.53;
const ridge = -.62;
const pitch = .255;
const bays = Array.from({length:7}, (_, i) => (i - 3) * 1.9);
const rows = [-halfDepth, 0, halfDepth];
const up = new Vector3(0, 1, 0);
const q = new Quaternion();
const a = new Vector3(), b = new Vector3();
const timberTint = new Color();
const finishFloor = [ .88, .955, 0, .26, 0 ];
const furniture = [ .794, .903, 0, .62, 0 ];
const roofLine = z => 4.62 - pitch * Math.abs(z - ridge) * (z < ridge ? 1.30 : 1);

function stagger(i, n, start, end, duration, x, y, z, spin = 0, grow = false) {
  const s = start + i / Math.max(n - 1, 1) * (end - start - duration);
  return [s, s + duration, x, y, z, spin, grow];
}

function batcher(scene, phone) {
  const shapes = makeGeometry(), materials = makeMaterials(phone);
  const batches = new Map();
  const pose = new Object3D(), rotation = new Quaternion(), spin = new Quaternion();
  function add(shape, finish, x, y, z, sx, sy, sz, motion, rot, tint) {
    // The finished floor and plinth hide these parts from every orbit angle.
    const covered = shape === 'helix' || shape === 'deck' || finish === 'subfloor' ||
      shape === 'rivet' || (shape === 'bolt' && motion[0] > .11);
    const key = shape + '/' + finish + (covered ? '/covered' : '');
    if (!batches.has(key)) batches.set(key, {shape, finish, covered, parts:[]});
    const orientation = typeof rot === 'number' ? new Quaternion().setFromAxisAngle(up, rot) : rot?.clone();
    batches.get(key).parts.push({x, y, z, sx, sy, sz, motion, orientation, tint});
  }
  function build() {
    for (const batch of batches.values()) {
      const {parts, shape, finish} = batch;
      parts.sort((a, b) => a.motion[0] - b.motion[0]);
      const mesh = new InstancedMesh(shapes[shape], materials[finish], parts.length);
      mesh.name = finish + ' ' + shape;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.castShadow = !['glass','bolt','light','accent','floor','textile','darkTextile','foliage','foliageTips'].includes(finish);
      mesh.receiveShadow = !['glass','light','accent'].includes(finish);
      if (finish === 'glass') mesh.renderOrder = 2;
      for (const [i, part] of parts.entries()) {
        if (part.tint) mesh.setColorAt(i, part.tint);
      }
      batch.mesh = mesh;
      scene.add(mesh);
    }
  }
  let previous = -1;
  function update(progress) {
    if (progress === previous) return false;
    let changed = false;
    for (const {mesh, parts, covered} of batches.values()) {
      const stable = Math.min(previous, progress);
      let count = 0, matricesChanged = false;
      for (const part of parts) {
        const [from, to, x, y, z, turns = 0, grow = false] = part.motion;
        if (progress < from) break;
        const index = count++;
        if (to <= stable) continue;
        const t = Math.min((progress - from) / (to - from), 1);
        const ease = 1 - (1 - t) ** 3;
        // A damped final settle, with exact endpoints for reverse scrubbing.
        const drift = 1 - ease - .045 * Math.sin(Math.PI * t) ** 2 * Math.sin(Math.PI * 2 * (t - .38)) * t;
        pose.position.set(part.x + drift*x, part.y + drift*y, part.z + drift*z);
        rotation.identity();
        if (part.orientation) rotation.copy(part.orientation);
        if (turns) rotation.premultiply(spin.setFromAxisAngle(up, turns * (1 - ease)));
        pose.quaternion.copy(rotation);
        const size = grow ? .001 + .999 * ease : 1;
        pose.scale.set(part.sx * size, part.sy * size, part.sz * size);
        pose.updateMatrix();
        mesh.setMatrixAt(index, pose.matrix);
        matricesChanged = true;
      }
      if (matricesChanged) mesh.instanceMatrix.needsUpdate = true;
      const visible = count > 0 && !(covered && progress >= .961);
      changed ||= matricesChanged || count !== mesh.count || visible !== mesh.visible;
      mesh.count = count;
      mesh.visible = visible;
    }
    previous = progress;
    return changed;
  }
  return {
    add, build, update,
    dispose() {
      for (const {mesh} of batches.values()) mesh.dispose();
      for (const geometry of Object.values(shapes)) geometry.dispose();
      const textures = new Set();
      for (const material of Object.values(materials)) {
        if (material.map) textures.add(material.map);
        if (material.roughnessMap) textures.add(material.roughnessMap);
        if (material.bumpMap) textures.add(material.bumpMap);
        material.dispose();
      }
      for (const map of textures) map.dispose();
    },
  };
}

export function makeHouse(scene, phone) {
  const house = batcher(scene, phone);
  const {add} = house;
  const box = (finish, x, y, z, w, h, d, motion, rot, tint) =>
    add('box', finish, x, y, z, w, h, d, motion, rot, tint);
  function beam(shape, finish, x, y, z, x2, y2, z2, w, d, motion, tint) {
    a.set(x,y,z);
    b.set(x2,y2,z2);
    const length = a.distanceTo(b);
    along(a,b,q);
    add(shape, finish, (x+x2)/2, (y+y2)/2, (z+z2)/2, w, length, d, motion, q, tint);
  }
  function bolts(x,y,z,direction,splay,motion,size = .025) {
    const across = splay;
    const [from, to, dx, dy, dz] = motion;
    const normal = new Vector3(...direction);
    const twist = new Quaternion().setFromUnitVectors(up, normal);
    const snaps = [from + (to - from) * .63, to + .016,
      dx * .08 + normal.x * .21, dy * .08 + normal.y * .21, dz * .08 + normal.z * .21, 0, true];
    const head = size < .021 ? 'rivet' : 'bolt';
    for (const i of [-1, 1]) for (const j of [-1, 1]) {
      add(head,'bolt', x + across * (normal.x ? 0 : i), y + across * (normal.y ? 0 : normal.z ? j : i),
        z + across * (normal.z ? 0 : j), size, size * 1.22, size, snaps, twist);
    }
  }

  // Piles, machined collars and concrete pile heads.
  const supports = [...rows].reverse().flatMap(z => bays.map(x => [x,z]));
  supports.forEach(([x,z], i) => {
    const screw = stagger(i, supports.length, -.025,.077,.045,0,.48,0,Math.PI * 3.7);
    const cap = stagger(i, supports.length, .007,.094,.042,0,.32,0);
    add('round','shaft', x,.324,z, .125,.62,.125, screw);
    add('cone','shaft', x,.056,z, .122,.095,.122, screw);
    add('helix','shaft', x,.397,z, 1,1,1, screw);
    add('round','shaft', x,.58,z, .195,.12,.195, screw);
    add('slat','concrete', x,.561,z, .39,.146,.39, cap);
    box('plates', x,.657,z, .336,.033,.336, cap);
    box('plates', x,.687,z, .236,.033,.236, cap);
    bolts(x,.676,z,[0,1,0],.126,cap,.026);
  });

  // The joist grid carries a fluted steel deck and staggered plywood subfloor.
  rows.forEach((z,i) => {
    const drop = stagger(i,3,.080,.154,.053,0,1.2,0);
    beam('channel','joist', -halfWidth-.08,.747,z, halfWidth+.08,.747,z, .18,.175, drop);
  });
  for (let i = 0; i <= 28; i++) {
    const x = -halfWidth + i * halfWidth / 14;
    const joist = stagger(i,29,.094,.171,.035,0,.83,0);
    for (let j = 0; j < 2; j++) {
      const z = rows[j], end = rows[j+1];
      beam('channel','joist', x,.752,z, x,.752,end, .125,.19, joist);
      for (const edge of [z + .08, end - .08]) {
        box('plates',x,.754,edge,.19,.16,.042,joist);
        bolts(x,.754,edge + .024,[0,0,1],.048,joist,.016);
      }
    }
  }
  for (let i = 0; i < 42; i++) {
    const x = -halfWidth + (i + .5) * halfWidth / 21;
    const sheet = stagger(i,42,.112,.202,.048,0,.77,.4);
    add('deck','deck',x,.861,0,halfWidth/21,.058,6.24,sheet);
  }
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) {
    const plank = stagger(i * 5 + j,30,.165,.233,.040,0,.48,.28);
    box('subfloor',bays[i]+.95,deckTop, (j-2)*1.24,1.887,.037,1.229,plank,0,
      timberTint.setScalar(.83 + .17 * ((i*7+j*13)%11)/10).clone());
  }

  const columns = supports.filter(([x,z]) => z !== 0 || [-halfWidth,-1.9,1.9,halfWidth].some(v => Math.abs(x-v)<.001));
  columns.forEach(([x,z], i) => {
    const drop = stagger(i,columns.length,.220,.358,.084,0,2.05,0);
    const top = z === 0 && Math.abs(x)<5 ? header : header + (z < 0 ? .12 : 0);
    beam('tube','steel', x,deckTop+.04,z, x,top,z, 1,1, drop);
    box('plates',x,deckTop+.047,z,.25,.029,.25,drop);
    box('plates',x,top+.008,z,.20,.026,.20,drop);
    bolts(x,deckTop+.062,z,[0,1,0],.088,drop,.024);
  });

  const ties = [];
  for (const z of rows) {
    for (let i = 0; i < 6; i++) ties.push([bays[i], z, bays[i+1], z]);
  }
  for (let i = 0; i < bays.length; i++) {
    if (i === 1 || i === 5) continue;
    for (let j = 0; j < 2; j++) ties.push([bays[i], rows[j], bays[i], rows[j+1]]);
  }
  ties.forEach(([x,z,x2,z2],i) => {
    const drop = stagger(i,ties.length,.356,.500,.075,0,1.18,0);
    beam('tube','steel', x,header,z, x2,header,z2,1,1,drop);
    for (const [px,pz,sign] of [[x,z,1],[x2,z2,-1]]) {
      const side = z === z2;
      const attachX = px + (side ? .091 * sign : 0);
      const attachZ = pz + (side ? 0 : .091 * sign);
      box('plates',attachX,header-.06,attachZ,side?.034:.255,.24,side?.255:.034,drop);
      add('gusset','plates',attachX+(side?.105*sign:0),header-.124,attachZ+(side?0:.105*sign),
        .185,.044,.145,drop,side?0:Math.PI/2);
      bolts(attachX+(side?.019*sign:0),header-.052,attachZ+(side?0:.019*sign),
        side?[sign,0,0]:[0,0,sign], .074, drop, .027);
    }
  });

  // Face plates tie the two front beam ends to the column. The visible washers land last.
  for (let i=0; i<bays.length; i++) {
    const x=bays[i], z=halfDepth+.067;
    const plate = stagger(i,bays.length,.382,.492,.050,0,.04,.52);
    add('slat','plates',x,header-.042,z,.313,.186,.031,plate);
    bolts(x,header-.041,z+.017,[0,0,1],.064,plate,.022);
  }

  // Inspection mark tracks the joint used by the close-up and caption pin.
  const inspect = [.521,.544,0,.04,0,0,true];
  for (const [dx,dz,wide] of [[.17,0,false],[-.17,0,false],[0,.17,true],[0,-.17,true]]) {
    box('accent', -3.8+dx, header+.095, halfDepth+dz, wide?.119:.008,.011,wide?.008:.119,inspect);
  }

  // The gable structure is assembled from rafters, a ridge member, purlins and roof pans.
  const back = -3.51, front = 3.83;
  const roofWidth = 12.48;
  const sloping = [[back,ridge],[ridge,front]];
  for (let i = 0; i < 13; i++) {
    const x = (i-6)*.95;
    const rafter = stagger(i,13,.565,.634,.053,0,1.25,0);
    for (const [z0,z1] of sloping) {
      beam('tube','steel',x,roofLine(z0)-.13,z0,x,roofLine(z1)-.13,z1,1,1,rafter);
      const postZ = z0 === back ? -halfDepth : halfDepth;
      beam('tube','steel',x,header,postZ,x,roofLine(postZ)-.13,postZ,1,1,rafter);
      bolts(x+.061, roofLine(postZ)-.21,postZ,[1,0,0],.042,rafter,.019);
    }
  }
  for (let i=0;i<11;i++) {
    const z = i <= 4 ?
      back + .13 + i/4 * (ridge - back - .13) :
      ridge + (i-4)/6 * (front-ridge-.13);
    const purlin = stagger(i,11,.586,.657,.042,0,.93,0);
    const y = roofLine(z) - .088;
    beam('tube','steel',-6.13,y,z,6.13,y,z,1,1,purlin);
    const fasten = [purlin[0]+.029,purlin[1]+.008,0,.26,0,0,true];
    for (let j=0;j<13;j++) {
      const x=(j-6)*.95;
      box('plates',x,y-.045,z,.178,.029,.147,purlin);
      for (const dx of [-.067,.067])
        add('rivet','bolt',x+dx,y-.029,z,.018,.022,.018,fasten);
    }
  }
  for (const [z0,z1] of sloping) {
    const pitchMotion = z0 === back ? -.45 : .45;
    for (let i = 0; i < 28; i++) {
      const x = -roofWidth / 2 + (i+.5)*roofWidth/28;
      const panel = stagger(i,28,.604,.719,.054,0,.87,pitchMotion);
      const y0 = roofLine(z0), y1 = roofLine(z1);
      const width = roofWidth / 28;
      beam('box','roof',x,y0,z0,x,y1,z1,width-.004,.043,panel,
        timberTint.setScalar(.92 + .08*((i*13)%19)/18).clone());
      beam('slat','roofEdges',x-width*.486,y0+.033,z0,x-width*.486,y1+.033,z1,.025,.035,panel);
      if (i % 2 === 0) {
        const x2=x+width*.5;
        beam('box','soffit',x2,y0-.163,z0,x2,y1-.163,z1,width*1.98,.026,panel);
      }
    }
  }
  const flash = [.673,.744,0,.65,0];
  for (const z of [back,front,ridge]) {
    box('roofEdges',0,roofLine(z)+(z===ridge?.021:-.044),z,roofWidth+.018,z===ridge?.054:.205,z===ridge?.19:.101,flash);
    if (z !== ridge) box('flashing',0,roofLine(z)+.008,z,roofWidth+.024,.026,.113,flash);
  }
  for (const x of [-roofWidth/2, roofWidth/2]) for (const [z0,z1] of sloping) {
    beam('slat','roofEdges',x,roofLine(z0)-.05,z0,x,roofLine(z1)-.05,z1,.104,.17,flash);
  }

  // Local wall coordinates place the same framing, seals and fittings on all four elevations.
  function elevation(x, z, angle) {
    const cosine = Math.cos(angle), sine = Math.sin(angle);
    return (shape, finish, u,y,v,w,h,d,motion,tint) => {
      const [from,to,dx,dy,dz] = motion;
      add(shape,finish,x+u*cosine+v*sine,y,z-u*sine+v*cosine,w,h,d,
        [from,to,dx*cosine+dz*sine,dy,-dx*sine+dz*cosine,motion[5],motion[6]],angle,tint);
    };
  }
  const frame = (wall,u,y,w,h,motion,v=.062) => wall('slat','frame',u,y,v,w,h,.093,motion);
  function glazing(wall, u, low, high, width, motion, sliding = false) {
    const middle = (high + low) / 2, height = high - low;
    for (const side of [-1,1]) {
      frame(wall,u+side*width/2,middle,.063,height,motion);
      frame(wall,u,middle+side*height/2,width,.069,motion);
    }
    if (sliding) {
      frame(wall,u,middle,.049,height,motion);
      wall('slat','flashing',u,low+.045,.101,width,.021,.095,motion);
      wall('slat','flashing',u+.087,low+1.013,.133,.018,.207,.03,motion);
    }
    const panes = sliding ? [-1,1] : [0];
    for (const side of panes) {
      const paneWidth = width / panes.length;
      wall('pane','glass',u+side*paneWidth/2,middle,.062+side*.012,paneWidth-.046,height-.07,1,motion);
    }
  }

  function woodWall(wall, u, low, high, width, motion, reverseRoof = null, finish = 'cladding') {
    const spacing = .108, n = Math.max(1,Math.round(width / spacing));
    if (!reverseRoof) {
      const middle = (high+low)/2;
      wall('box','insulation',u,middle,-.041,width,high-low,.115,motion);
      wall('box','plaster',u,middle,-.11,width,high-low,.026,motion);
      wall('box','frame',u,middle,.023,width,high-low,.04,motion);
    }
    for (let i = 0; i < n; i++) {
      const local = u - width/2 + (i+.5)*width/n;
      const top = reverseRoof ? roofLine(local * reverseRoof)-.175 : high;
      if (top <= low) continue;
      const tint = timberTint.setScalar(.69 + .31 * (((i*31 + Math.round(u*47)) % 23 + 23) % 23)/22).clone();
      wall('slat',finish,local,(low+top)/2,.068,width/n-.008,top-low,.047,motion,tint);
      if (reverseRoof) wall('box','liner',local,(low+top)/2,-.035,width/n,top-low,.11,motion);
    }
  }

  const elevations = [
    {wall:elevation(0,halfDepth,0), width:11.4, front:true},
    {wall:elevation(-halfWidth,0,-Math.PI/2),width:6.2, roof:1},
    {wall:elevation(halfWidth,0,Math.PI/2),width:6.2, roof:-1},
    {wall:elevation(0,-halfDepth,Math.PI),width:11.4, back:true},
  ];
  for (const {wall,width,roof,front:entry,back:service} of elevations) {
    const n = roof ? 3 : 6;
    const bay = width / n;
    const base = deckTop + .025, ceiling = 3.57;
    for (let i = 0; i < n; i++) {
      const u = -width/2 + (i+.5)*bay;
      const idx = entry ? 5+i : service ? i : 2+i;
      const motion = stagger(idx,12,.670,.887,.080,0,.11,1.01);
      const glass = entry ? i < 3 || i === 4 : roof ? i === 1 : i === 1 || i === 3;
      const doorway = entry && i === 3;
      if (glass) {
        if ((entry && i < 3) || (roof && i===1)) {
          glazing(wall,u,base+.02,ceiling-.21,bay-.035,motion,!!entry);
          woodWall(wall,u,ceiling-.197,ceiling,bay,motion);
        } else {
          const low = base + .93, high = ceiling - .33;
          glazing(wall,u,low,high,bay-.18,motion);
          woodWall(wall,u,base,low-.035,bay,motion);
          woodWall(wall,u,high+.035,ceiling,bay,motion);
          for (const d of [-1,1]) woodWall(wall,u+d*(bay/2-.046),low-.035,high+.035,.092,motion);
        }
      } else if (doorway) {
        woodWall(wall,u-.68,base,ceiling,.537,motion);
        woodWall(wall,u+.68,base,ceiling,.537,motion);
        woodWall(wall,u,base+.01,3.14, .816, motion);
        woodWall(wall,u,3.18,ceiling,.835,motion);
        frame(wall,u-.44,2.048,.05,2.26,motion,.098);
        frame(wall,u+.44,2.048,.05,2.26,motion,.098);
        frame(wall,u,3.16,.92,.053,motion,.098);
        wall('slat','flashing',u+.22,2.09,.124,.031,.41,.064,motion);
      } else woodWall(wall,u,base,ceiling,bay,motion);
      if (roof) woodWall(wall,u,ceiling,ceiling,bay,motion,roof);
    }
    const trim = [.718,.865,0,0,.73];
    wall('slat','flashing',0,base-.116,.083,width+.068,.198,.069,trim);
    wall('slat','roofEdges',0,ceiling+.014,.059,width+.026,.071,.123,trim);
  }

  // Interior partitions remain visible until the envelope closes.
  const partitions = [
    {x:2.91,z0:-halfDepth,z1:-.38},
    {x:4.43,z0:-halfDepth,z1:1.09},
  ];
  partitions.forEach(({x,z0,z1},i) => {
    const frameIn = stagger(i,2,.659,.763,.069,.68,.36,0);
    const lining = stagger(i,2,.740,.841,.070,-.53,.18,0);
    for (let z=z0+.04;z<=z1;z+=.43) {
      box('plates',x,2.12,z,.085,2.31,.061,frameIn);
    }
    for (const y of [deckTop+.079,3.27]) box('joist',x,y,(z0+z1)/2,.094,.069,z1-z0,frameIn);
    box('plaster',x-.063,2.112,(z0+z1)/2,.041,2.23,z1-z0,lining);
  });

  // A continuous oak finish and furniture give the glazing a readable depth.
  for(let i=0;i<31;i++){
    const z=-3.03+(i+.5)*6.06/31;
    for(let j=0;j<4;j++){
      const x=-5.63+(j+.5)*11.26/4;
      box('floor',x,.937,z,11.26/4-.008,.022,6.06/31-.004, finishFloor,0,
        timberTint.setScalar(.73+.27*((i*157+j*17)%19)/18).clone());
    }
  }
  // The final shot sets the house onto a low display plinth, with the installed shafts recessed.
  const plinth = [.872,.945,0,-.46,0];
  add('plinth','foundationEdge',0,.09,.29,12.87,.17,8.54,plinth);
  add('plinth','foundation',0,.272,.29,12.92,.266,8.58,plinth);
  add('plinth','foundation',0,.411,.29,12.96,.029,8.62,plinth);
  const steps = [.893,.958,0,.26,.40];
  for (let i=0;i<3;i++){
    const width=5.95-i*.14, rise=.161, z = 4.13-i*.273;
    box('foundationEdge',-1.55,.427+rise*(i+.5),z,width,rise,.80,steps);
    box('cladding',-1.55,.427+rise*(i+1)+.009,z,width+.027,.019,.819,steps);
  }
  for (const [x,z,w,d] of [[-2.9,1.02,3.2,1.78],[1.65,.37,2.45,1.59]]) {
    add('slat','darkTextile',x,.954,z,w,.018,d,furniture);
  }
  box('frame',-2.75,1.054,-.15,2.27,.17,.85,furniture);
  add('slat','textile',-2.75,1.27,-.15,2.44,.39,.95,furniture);
  add('slat','textile',-2.75,1.52,-.49,2.39,.52,.23,furniture);
  for (const x of [-3.88,-1.63]) add('slat','textile',x,1.44,-.127,.218,.355,.925,furniture);
  for (const x of [-3.37,-2.75,-2.13]) add('slat','textile',x,1.461,-.101,.595,.063,.66,furniture,0,
    timberTint.setScalar(.92 + Math.abs(x+2.75)*.11).clone());
  for (const x of [-3.48,-2.08]) {
    box('frame',x,1.109,1.16,.042,.32,.56,furniture);
  }
  add('slat','cladding',-2.78,1.282,1.16,1.51,.092,.69,furniture);
  box('plaster',-2.78,1.345,1.17,.32,.038,.226,furniture,.24);
  box('darkTextile',-2.71,1.371,1.14,.16,.021,.20,furniture,.38);
  add('round','cladding',1.65,1.705,.37,1.42,.096,1.42,furniture);
  add('round','frame',1.65,1.326,.37,.106,.71,.106,furniture);
  for (const angle of [.4,2.48,4.54]) {
    const x=1.65+Math.sin(angle)*.80,z=.37+Math.cos(angle)*.80;
    add('slat','textile',x,1.41,z,.45,.083,.43,furniture,angle);
    add('slat','cladding',x+.159*Math.sin(angle),1.65,z+.159*Math.cos(angle),.425,.36,.079,furniture,angle);
    for (const dx of [-.14,.14]) for (const dz of [-.14,.14])
      box('frame',x+dx,1.163,z+dz,.037,.42,.037,furniture);
  }
  for (let i=0;i<6;i++) {
    const x=-3.88+i*.61;
    box('cladding',x,1.371,-2.73,.596,.78,.61,furniture);
    box('frame',x,1.661,-2.407,.115,.026,.031,furniture);
  }
  box('plaster',-2.35,1.787,-2.73,3.72,.064,.67,furniture);
  box('plaster',-2.35,2.272,-3.028,3.73,.86,.043,furniture);
  box('cladding',-2.35,2.46,-2.665,3.2,.047,.36,furniture);
  for (let i=0;i<8;i++) {
    const x=-3.68+(i<4?i*.068:1.9+i*.102);
    box(i%2 ? 'darkTextile' : 'plaster',x,2.57,-2.68,.052,.176,.091,furniture,i*.08);
  }
  for (const [x,z] of [[-4.83,1.55],[.51,-1.02]]) {
    add('cone','concrete',x,1.087,z,.293,.278,.293,furniture);
    for(let i=0;i<11;i++){
      const theta=i*Math.PI*.764;
      const lx=x+Math.sin(theta)*.28,lz=z+Math.cos(theta)*.25;
      const leafY=1.46+i*.027;
      beam('slat','foliage',x,1.204,z,lx,leafY,lz,.019,.019,furniture);
      beam('slat',i%3?'foliageTips':'foliage',lx,leafY,lz,x+(lx-x)*1.47,leafY+.19,z+(lz-z)*1.48,
        .12,.031,furniture);
    }
  }
  for (const x of [-5.43,-.27]) {
    for (let i=0;i<6;i++) {
      add('slat','curtain', x+(i-2.5)*.039,2.03,2.91+.035*Math.cos(i*2.7),.049,2.17,.069,furniture,0,
        timberTint.setScalar(.84+.15*Math.cos(i*3)).clone());
    }
  }
  for (const x of [-3.75,1.65]) {
    box('frame',x,3.08,.37,.018,.8,.018,furniture);
    add('cone','frame',x,2.692,.37,.43,.13,.43,furniture);
    add('round','light',x,2.623,.37,.307,.015,.307,furniture);
  }
  for (const x of [-4.75,-2.85,-.95,.95,2.85,4.75]) {
    add('round','frame',x,3.561,3.47,.173,.033,.173,flash);
    add('round','light',x,3.542,3.47,.122,.014,.122,flash);
  }

  house.build();
  return house;
}
