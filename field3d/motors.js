// Field vehicles. Local +X is the nose, +Z the driver's right and +Y is up.
// Coordinates and joint pivots are in metres. Only rigid parts that move
// relative to each other need independent meshes after assembly.
window.FieldMotors = function FieldMotors(T, root, type, merge) {
  "use strict";
  const PI = Math.PI, TAU = 2 * PI, sides = [-1, 1];
  const farm = type === "tractor", city = type === "car", excavator = type === "excavator";
  const V = (x,y,z) => new T.Vector3(x,y,z);
  const clamp = (x,a,b) => Math.max(a, Math.min(b,x));
  const batches = new Map(), wheels = [], cylinders = [];
  const up = V(0,1,0);
  let seed = 87243;
  function rand() { seed = (Math.imul(seed,1664525) + 1013904223) >>> 0; return seed / 4294967296; }

  // Local-space weathering. Dust and chipped enamel stay attached even
  // on a turning wheel or a moving boom. Generate once, never per frame.
  const pixels = new Uint8Array(128*128*4);
  for (let i=0; i<pixels.length; i+=4) {
    const n = 213 + rand()*42, worn = rand() < .022 ? rand()*.73 : 0;
    pixels[i] = n*(1-worn*.58); pixels[i+1] = n*(1-worn*.79);
    pixels[i+2] = n*(1-worn); pixels[i+3] = 255;
  }
  if (!city) {
    // Scattered chips with darker edges, and a few thin runs of oxidation.
    for (let j=0; j<135; j++) {
      const x=Math.floor(128*rand()), y=Math.floor(128*rand());
      const r=.45+1.12*rand(), length=j<12?6+rand()*11:r*1.1;
      for (let v=-2;v<length;v++) for (let u=-2;u<=2;u++) {
        const k=4*(((x+u)&127)+128*((y+v)&127));
        const a=clamp(1-Math.hypot(u/r,v/(v>0?length:r)),0,1)*(.35+rand()*.63);
        pixels[k]*=1-.60*a; pixels[k+1]*=1-.92*a; pixels[k+2]*=1-.96*a;
      }
    }
  }
  const grain = new T.DataTexture(pixels,128,128);
  grain.wrapS = grain.wrapT = T.RepeatWrapping;
  grain.magFilter = T.LinearFilter;
  grain.minFilter = T.LinearMipmapLinearFilter;
  grain.generateMipmaps = grain.needsUpdate = true;

  const standard = (roughness,metalness,extra) =>
    new T.MeshStandardMaterial({roughness,metalness,vertexColors:true,...extra});
  const coated = standard(city?.29:.56,city?.49:.27,{map:grain,...(city?{}:{bumpMap:grain,bumpScale:.0018})});
  const iron = standard(.42,.69);
  const matte = standard(.88,.02,{map:grain});
  const glazing = standard(.105,.32,{transparent:true,opacity:.48,depthWrite:false,side:T.DoubleSide});
  glazing.forceSinglePass = true;
  const lamp = standard(.23,.18,{emissive:0xffe6bc,emissiveIntensity:excavator?1.5:.68});
  const brake = standard(.25,.14,{emissive:0xff1a04,emissiveIntensity:.13});
  const beacon = standard(.33,.21,{emissive:0xff7b05,emissiveIntensity:.4});
  const finish = (mat,c) => [mat,new T.Color(c)];
  const metal = c => finish(iron,c), paint = c => finish(coated,c), flat = c => finish(matte,c);
  const bodyPaint = paint(farm?0xad3725:city?0x4d565d:0xf0a01e);
  const glass = finish(glazing,0x315563), bright = finish(lamp,0xffe7b5);
  const stop = finish(brake,0xae1811), amber = finish(beacon,0xf98e0d);
  const rubber = flat(0x21201f), dark = flat(0x121518), trim = flat(0x333333);
  const steel = metal(0x818582), alloy = metal(0xb7bdba), brightSteel = metal(0xd5d9d4);
  const graphite = metal(0x3e4140), rust = flat(0x84462c), cream = paint(0xe4d6b3);
  const group = (parent,x=0,y=0,z=0) => {
    const node = new T.Group();
    node.position.set(x,y,z); parent.add(node);
    return node;
  };
  function add(parent,material,geo,x=0,y=0,z=0,rot) {
    const [mat,tint] = material;
    if (rot) geo.applyQuaternion(rot);
    geo.translate(x,y,z);
    if (!batches.has(parent)) batches.set(parent,new Map());
    const batch = batches.get(parent);
    if (!batch.has(mat)) batch.set(mat,[]);
    const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
    const colors = new Float32Array(pos.count*3);
    for(let i=0; i<pos.count; i++) {
      tint.toArray(colors,3*i);
      if (mat.map) {
        const a = Math.abs(nor.getX(i)), b = Math.abs(nor.getY(i)), c = Math.abs(nor.getZ(i));
        const u = a>b && a>c ? pos.getZ(i) : pos.getX(i);
        const v = b>c && b>a ? pos.getZ(i) : pos.getY(i);
        uv.setXY(i,u*1.6,v*1.6);
      }
    }
    geo.setAttribute("color",new T.BufferAttribute(colors,3));
    batch.get(mat).push(geo.index ? geo.toNonIndexed() : geo);
  }
  function finishBatches() {
    for (const [part,byMaterial] of batches) for (const [mat,geometry] of byMaterial) {
      const packed = geometry.length===1 ? geometry[0] : merge(geometry,false);
      const mesh = new T.Mesh(packed,mat);
      mesh.castShadow = mat!==glazing && mat!==lamp && mat!==beacon && mat!==brake;
      mesh.receiveShadow = mat!==glazing;
      part.add(mesh);
    }
    batches.clear();
  }
  function bakeStatic(part) {
    part.updateMatrix();
    const target = batches.get(part.parent);
    for (const [mat, geometries] of batches.get(part)) {
      if (!target.has(mat)) target.set(mat,[]);
      for (const geometry of geometries) target.get(mat).push(geometry.applyMatrix4(part.matrix));
    }
    batches.delete(part);
    part.removeFromParent();
  }

  // Small bevels catch rim light. Flat faces retain their own normals.
  function box(p,m,x,y,z,w,h,d,r=0,ax=0,ay=0,az=0) {
    const n = r ? 3 : 1;
    const g = new T.BoxGeometry(w,h,d,n,n,n);
    if(r) {
      r = Math.min(r,.49*Math.min(w,h,d));
      const pos = g.attributes.position, nor = g.attributes.normal;
      const half = V(w/2,h/2,d/2), a = V(), edge = V(), dir = V();
      for (let i=0; i<pos.count; i++) {
        a.fromBufferAttribute(pos,i);
        edge.set(Math.sign(a.x)*(half.x-r),Math.sign(a.y)*(half.y-r),Math.sign(a.z)*(half.z-r));
        dir.set(Math.abs(a.x/half.x)>.8?Math.sign(a.x):0,
          Math.abs(a.y/half.y)>.8?Math.sign(a.y):0,Math.abs(a.z/half.z)>.8?Math.sign(a.z):0).normalize();
        edge.addScaledVector(dir,r);
        pos.setXYZ(i,edge.x,edge.y,edge.z); nor.setXYZ(i,dir.x,dir.y,dir.z);
      }
    }
    add(p,m,g,x,y,z,(ax||ay||az) ? new T.Quaternion().setFromEuler(new T.Euler(ax,ay,az,"ZYX")) : null);
  }
  function barrel(p,m,x,y,z,r,len,axis="z",segments=16,rTop=r) {
    const g = new T.CylinderGeometry(rTop,r,len,segments);
    if(axis==="x")g.rotateZ(-PI/2); else if(axis==="z")g.rotateX(PI/2);
    add(p,m,g,x,y,z);
  }
  function bar(p,m,a,b,r,n=8) {
    const from = V(...a), to = V(...b), vec = to.clone().sub(from);
    const mid = from.lerp(to,.5);
    add(p,m,new T.CylinderGeometry(r,r,vec.length(),n),mid.x,mid.y,mid.z,
      new T.Quaternion().setFromUnitVectors(up,vec.normalize()));
  }
  function oval(p,m,x,y,z,w,h,d) {
    add(p,m,new T.SphereGeometry(1,12,8).scale(w,h,d),x,y,z);
  }
  function profile(p,m,points,width,z=0,bevel=.012) {
    const shape = new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)));
    const g = new T.ExtrudeGeometry(shape,{depth:width-2*bevel,steps:1,
      bevelEnabled:bevel>0,bevelSegments:1,bevelThickness:bevel,bevelSize:bevel});
    add(p,m,g,0,0,z-width/2+bevel);
  }
  function pane(p,points) {
    const g = new T.BufferGeometry();
    g.setAttribute("position",new T.Float32BufferAttribute([0,1,2,2,3,0].flatMap(i=>points[i]),3));
    g.setAttribute("uv",new T.Float32BufferAttribute([0,0,1,0,1,1,1,1,0,1,0,0],2));
    g.computeVertexNormals();add(p,glass,g);
  }

  // Stencilled model number and a fictional South Bohemian plate. Flat
  // strokes share the existing trim material, including at a distance.
  function stencil(p,m,label,x,y,z,yaw,size) {
    const masks=[63,6,91,79,102,109,125,7,127,111];
    const strokes=[[0,.45],[.243,.225],[.243,-.225],[0,-.45],[-.243,-.225],[-.243,.225],[0,0]];
    for(let i=0;i<label.length;i++) {
      const code=label[i]==="C"?57:masks[label[i]];
      for(let j=0;j<7;j++) if(code & (1<<j)) {
        const [u,v]=strokes[j];
        const dx=(u+(i-(label.length-1)/2)*.807)*size;
        const g=new T.PlaneGeometry((u?.14:.59)*size,(u?.45:.127)*size).rotateY(yaw);
        add(p,m,g,x+dx*Math.cos(yaw),y+size*v,z-dx*Math.sin(yaw));
      }
    }
  }

  // A seated operator is modelled inside the cabin, including both hands
  // on the controls. Head and torso positions follow the seat coordinates.
  function operator(p,x,y,z,scale) {
    const seat = group(p,x,y,z);
    seat.scale.setScalar(scale);
    const skin = flat(0xbb835f), coat = flat(excavator?0xdf6e1d:farm?0x4f634b:0x313d4b);
    box(seat,trim,.02,0,0,.49,.13,.47,.055);
    box(seat,trim,-.20,.32,0,.105,.62,.47,.045,0,0,.11);
    box(seat,trim,-.22,.73,0,.12,.19,.28,.05);
    oval(seat,coat,0,.37,0,.156,.35,.226);
    barrel(seat,skin,.035,.68,0,.071,.18,"y",8);
    oval(seat,skin,.055,.813,0,.119,.149,.106);
    oval(seat,skin,.166,.81,0,.019,.026,.018);
    oval(seat,dark,-.005,.845,0,.10,.135,.111);
    if(!city){
      const cap = excavator ? paint(0xf6c041) : flat(0x293329);
      oval(seat,cap,.05,.916,0,.139,.086,.129);
      oval(seat,cap,.15,.891,0,.117,.012,.122);
    }
    for (const s of sides) {
      oval(seat,skin,.043,.811,s*.104,.027,.039,.013);
      oval(seat,dark,.161,.836,s*.042,.008,.007,.013);
      bar(seat,dark,[.159,.855,s*.025],[.142,.857,s*.069],.006,5);
      bar(seat,flat(0x86513b),[.155,.77,0],[.15,.773,s*.03],.004,5);
      bar(seat,dark,[0,.12,s*.115],[.42,.09,s*.115],.089);
      bar(seat,coat,[0,.55,s*.192],[.16,.35,s*.25],.066);
      bar(seat,coat,[.16,.35,s*.25],[.425,.44,s*.16],.052);
      oval(seat,skin,.43,.45,s*.16,.064,.045,.045);
      if(excavator)bar(seat,graphite,[.35,.04,s*.16],[.43,.47,s*.16],.022);
    }
    if(!excavator) {
      bar(seat,graphite,[.61,.12,0],[.43,.45,0],.025);
      add(seat,dark,new T.TorusGeometry(.181,.018,6,16).rotateY(PI/2).rotateZ(-.43),.43,.45,0);
    }
    bakeStatic(seat);
  }

  const chassis = group(root), body = group(chassis);
  function wheel(x,z,r,d,front) {
    const s = Math.sign(z), mount = group(chassis,x,r,z), spin = group(mount);
    wheels.push({x,z,r,mount,spin,front});
    const rim = farm ? r*.526 : r*.653;
    const tread = farm ? r*.933 : r*.988;
    const section = [[rim,-.39],[r*.84,-.51],[tread*.97,-.447],[tread,-.35],
      [tread,.35],[tread*.97,.447],[r*.84,.51],[rim,.39],[rim,-.39]];
    const geo = new T.LatheGeometry(section.map(([radius,width])=>new T.Vector2(radius,width*d)),farm?28:32);
    add(spin,rubber,geo.rotateX(PI/2));
    for(const ratio of [.72,.819]) {
      const depth=.39+.12*(r*ratio-rim)/(r*.84-rim);
      add(spin,trim,new T.TorusGeometry(r*ratio,.0055,4,28),0,0,s*d*depth);
    }
    if(farm) {
      // Alternating chevrons, with a central gap to shed soil.
      const count = front ? 15 : 21;
      for(let j=0;j<count;j++) for(const side of sides) {
        const a = TAU*(j+side*.056)/count;
        const rad = .962*r;
        const m = flat(new T.Color(0x302a25).multiplyScalar(.67+.48*rand()));
        box(spin,m,rad*Math.cos(a),rad*Math.sin(a),side*d*.245,
          .078*r,.114*r,d*.59,0,side*.56,0,a);
      }
    }
    barrel(spin,graphite,0,0,0,rim*1.02,d*.76,"z",24);
    const face = s*d*.43;
    if(farm) {
      barrel(spin,cream,0,0,face,rim,.062,"z",24);
      barrel(spin,graphite,0,0,face+s*.036,rim*.79,.025,"z",24);
      barrel(spin,cream,0,0,face+s*.056,rim*.68,.066,"z",20);
      barrel(spin,bodyPaint,0,0,face+s*.11,rim*.32,.079,"z",12);
    } else {
      barrel(spin,alloy,0,0,face,rim,.015,"z",24);
      barrel(spin,trim,0,0,face+s*.01,rim*.93,.016,"z",24);
      barrel(spin,steel,0,0,face+s*.02,rim*.74,.014,"z",20);
      for(let j=0;j<10;j++) {
        const a = TAU*j/10;
        box(spin,brightSteel,rim*.55*Math.cos(a),rim*.55*Math.sin(a),face+s*.045,
          rim*.84,.033,.027,0,0,0,a+.16);
      }
      barrel(spin,alloy,0,0,face+s*.052,rim*.345,.03,"z");
    }
    const bolts = farm ? 8 : 5;
    for(let j=0;j<bolts;j++) {
      const a=TAU*j/bolts, radius=rim*(farm?.475:.22);
      barrel(spin,graphite,radius*Math.cos(a),radius*Math.sin(a),face+s*(farm?.102:.07),
        farm?.019:.010,.022,"z",6);
    }
    barrel(spin,graphite,0,0,face+s*(farm?.152:.07),rim*.134,.024,"z",12);
  }

  function tractor() {
    const oldRed = paint(0x8e291c), engine = metal(0x414640);
    for(const s of sides){
      wheel(-1.075,s*.776,.772,.406,false);
      wheel(1.134,s*.785,.494,.289,true);
    }
    barrel(chassis,engine,-1.075,.772,0,.14,1.58);
    barrel(chassis,engine,1.134,.494,0,.078,1.58);
    box(body,engine,.04,.68,0,3.37,.32,.56,.05);
    box(body,graphite,1.33,.845,0,.18,.61,.48,.025);
    box(body,engine,.75,1,0,1.48,.61,.69,.038);
    box(body,bodyPaint,.854,1.395,0,1.68,.481,.84,.069);
    box(body,bodyPaint,1.54,1.095,0,.259,.75,.845,.055);
    box(body,dark,1.708,1.297,0,.028,.552,.695,.009);
    for(let i=0;i<11;i++)box(body,steel,1.727,1.06+i*.047,0,.019,.012,.64);
    box(body,oldRed,1.648,.866,0,.223,.09,1.03,.026);
    box(body,graphite,1.71,.603,0,.46,.198,.823,.029);
    for(let i=-4;i<=4;i++)box(body,engine,1.812,.68,i*.082,.285,.23,.069,.014);
    // Muffler and rain cap, intake and exposed fuel lines.
    barrel(body,graphite,.64,1.87,.31,.043,.68,"y",10);
    barrel(body,engine,.64,2.13,.31,.082,.625,"y",12);
    barrel(body,dark,.64,2.52,.31,.044,.193,"y",10);
    bar(body,graphite,[.64,2.599,.31],[.525,2.72,.31],.046);
    barrel(body,trim,1.252,1.765,-.259,.041,.32,"y");
    barrel(body,graphite,1.252,1.959,-.259,.102,.107,"y");
    box(body,oldRed,-.747,.951,0,1.575,.233,1.32,.035);
    box(body,bodyPaint,-.739,1.271,0,1.48,.525,1.201,.036);
    box(body,trim,-.747,1.516,0,1.446,.072,1.219,.026);
    box(body,oldRed,-.784,2.645,0,1.665,.137,1.46,.046);
    box(body,cream,-.799,2.714,0,1.692,.094,1.477,.043);
    for(let j=-2;j<=2;j++)box(body,cream,-.8,2.764,j*.222,1.45,.019,.074,.009);
    for(const s of sides){
      const z=s*.615;
      box(body,dark,.87,1.43,s*.426,1.45,.145,.019);
      box(body,cream,.86,1.512,s*.437,1.427,.02,.014);
      stencil(body,cream,"7045",.459,1.43,s*.438,s>0?0:PI,.094);
      for(let i=0;i<14;i++)box(body,oldRed,.856+i*.052,1.43,s*.439,.025,.13,.015,0,0,0,-.18);
      for(let i=0;i<6;i++)box(body,engine,.423+i*.13,1.105,s*.365,.102,.223,.048,.01);
      for(const x of [.236,.772,1.54])barrel(body,steel,x,1.292,s*.424,.015,.021,"z",6);
      for(let j=0;j<3;j++){
        bar(body,steel,[.415+j*.13,1.17,s*.396],[.51+j*.11,1.036,s*.397],.011,6);
        bar(body,steel,[.51+j*.11,1.036,s*.397],[.905+j*.095,.996,s*.394],.011,6);
      }
      bar(body,graphite,[.829,.817,s*.387],[1.5,1.03,s*.404],.023);
      barrel(body,graphite,1.66,1.008,s*.435,.135,.156,"x");
      barrel(body,brightSteel,1.743,1.008,s*.435,.122,.025,"x");
      barrel(body,bright,1.766,1.008,s*.435,.101,.023,"x");
      box(body,bodyPaint,-1.041,1.619,s*.786,1.52,.086,.45,.037);
      box(body,oldRed,-1.041,1.58,s*.993,1.421,.044,.023);
      for(let j=0;j<5;j++)barrel(body,steel,-1.632+j*.29,1.664,s*.928,.013,.012,"y",6);
      box(body,oldRed,-1.745,1.48,s*.786,.25,.38,.45,.035,0,0,.28);
      box(body,trim,-1.834,1.23,s*.786,.048,.55,.416);
      box(body,stop,-1.88,1.497,s*.78,.055,.105,.198,.018);
      box(body,amber,-1.88,1.497,s*.926,.055,.105,.094,.018);
      for(let i=0;i<3;i++) {
        box(body,graphite,-.059,.42+i*.18,s*(.785-i*.065),.479,.043,.20);
        for(let j=-2;j<=2;j++)box(body,steel,-.059+.08*j,.446+i*.18,s*(.785-i*.065),.015,.009,.196);
      }
      bar(body,steel,[-.27,.395,s*.803],[-.27,1.19,z],.024);
      bar(body,steel,[.15,.395,s*.803],[.15,1.19,z],.024);
      bar(body,graphite,[.015,1.537,z],[-.061,2.608,z],.042);
      bar(body,graphite,[-1.475,1.537,z],[-1.439,2.608,z],.043);
      bar(body,graphite,[-.83,1.497,z],[-.83,2.61,z],.033);
      pane(body,[[.015,1.537,z],[-.061,2.608,z],[-1.439,2.608,z],[-1.475,1.537,z]]);
      box(body,dark,-.675,1.399,s*.615,.168,.034,.033);
      bar(body,graphite,[-.08,2.457,z],[.058,2.362,s*.905],.019);
      box(body,dark,.054,2.274,s*.926,.074,.234,.142,.03);
      box(body,alloy,.013,2.274,s*.926,.012,.209,.118);
      box(body,trim,.032,2.617,s*.496,.123,.115,.214,.026);
      box(body,bright,.096,2.617,s*.496,.015,.077,.155);
    }
    pane(body,[[.015,1.533,-.615],[.015,1.533,.615],[-.061,2.608,.615],[-.061,2.608,-.615]]);
    pane(body,[[-1.475,1.533,-.615],[-1.475,1.533,.615],[-1.439,2.608,.615],[-1.439,2.608,-.615]]);
    bar(body,dark,[.032,1.55,-.043],[-.024,2.275,.297],.013);
    barrel(body,graphite,-1.225,2.801,.44,.079,.086,"y");
    barrel(body,amber,-1.225,2.889,.44,.07,.111,"y");
    operator(body,-.78,1.407,-.025,1.012);
    // Three-point hitch and short scarifier. Raise the tines for headland turns.
    const hitch=group(body,-1.51,.625,0);
    for(const s of sides)bar(hitch,steel,[0,0,s*.22],[-.55,-.265,s*.497],.04);
    box(hitch,oldRed,-.54,-.284,0,.14,.12,1.39);
    for(let j=-3;j<=3;j++)bar(hitch,rust,[-.54,-.28,.217*j],[-.60,-.651,.217*j],.032);
    return (a,t) => {
      hitch.rotation.z=a.working?.015*Math.sin(a.workPhase||0):-.39;
      beacon.emissiveIntensity=.33+1.23*Math.max(0,Math.sin(t*7.9))**7;
    };
  }

  function wagon() {
    // Side silhouette including open wheel wells, not wheels pasted onto
    // the doors. The roof tapers toward the hatch and the windscreen.
    const bottom=[[-2.028,.294],[-1.641,.238]];
    for (const x of [-1.22,1.22]) {
      for(let j=0;j<=16;j++) {
        const a = PI*(1-j/16);
        bottom.push([x+.405*Math.cos(a),.348+.413*Math.sin(a)]);
      }
      bottom.push([x+.41,.228]);
      if(x<0)bottom.push([.81,.228]);
    }
    const contour = [...bottom,[1.982,.272],[2.025,.435],[1.995,.661],[1.87,.775],
      [1.341,.845],[.972,.87],[-1.148,.938],[-1.9,.958],[-2.01,.875],[-2.04,.56]];
    profile(body,bodyPaint,contour,1.706,0,.026);
    box(body,dark,0,.382,0,3.54,.236,1.223,.046);
    box(body,trim,-.304,.935,0,2.88,.085,1.55,.032);
    for(const s of sides) {
      wheel(-1.22,s*.772,.344,.202,false);
      wheel(1.22,s*.772,.344,.202,true);
      // Subtle wheel-arch trim and lower rocker strip.
      for(const x of [-1.22,1.22]) {
        const liner = new T.CylinderGeometry(.388,.388,.096,16,1,false,PI/2,PI);
        add(body,dark,liner.rotateX(PI/2),x,.35,s*.624);
        for(let i=0;i<16;i++) {
          const a = PI*(i+.5)/16;
          box(body,trim,x+.417*Math.cos(a),.345+.417*Math.sin(a),s*.852,.026,.087,.024,0,0,0,a);
        }
      }
      box(body,graphite,0,.258,s*.852,1.67,.097,.046,.017);
      box(body,alloy,0,.29,s*.878,1.55,.012,.008);
      for(const x of [-.997,-.165,.755]){
        const end=x<-.7?.768:.286;
        bar(body,dark,[x,.921-(x+1)*.035,s*.853],[x+.026,end,s*.853],.006,5);
      }
      bar(body,graphite,[-1.921,.876,s*.855],[1.49,.827,s*.855],.009,6);
      for(const x of [-.815,-.044]){
        box(body,dark,x,.785,s*.856,.183,.039,.018,.009);
        box(body,steel,x,.793,s*.881,.161,.027,.024,.009);
      }
      const low = s*.779, high=s*.643;
      const windows = [[-1.865,.976,low],[-1.606,1.458,high],[.349,1.449,high],[1.053,.898,low]];
      pane(body,windows);
      for(let j=0;j<4;j++)bar(body,graphite,windows[j],windows[(j+1)%4],.033);
      bar(body,bodyPaint,windows[0],windows[1],.083,10);
      bar(body,bodyPaint,windows[2],windows[3],.043,10);
      bar(body,dark,[-.19,.937,low],[-.264,1.456,high],.053);
      bar(body,dark,[-1.038,.951,low],[-1.092,1.456,high],.044);
      bar(body,alloy,[-1.828,.964,s*.803],[1.032,.897,s*.809],.014);
      bar(body,graphite,[.84,.927,s*.788],[.795,1.016,s*.931],.039);
      box(body,bodyPaint,.78,1.019,s*.977,.158,.099,.216,.041);
      box(body,alloy,.702,1.024,s*.978,.012,.062,.157);
      box(body,bright,.843,1.024,s*1.014,.024,.014,.103);
      // Luggage rails and roof channels.
      bar(body,graphite,[-1.59,1.522,s*.557],[.227,1.522,s*.557],.021);
      bar(body,steel,[-1.485,1.574,s*.557],[.146,1.574,s*.557],.026);
      for(const x of [-1.51,-.626,.16])box(body,trim,x,1.541,s*.557,.135,.071,.061,.02);
      // Headlamps, turn signals, rear clusters and side reflectors.
      box(body,dark,2.003,.673,s*.613,.078,.147,.398,.032,0,s*.164,-.15);
      box(body,bright,2.041,.682,s*.603,.046,.103,.337,.021,0,s*.164,-.15);
      for(const z of [.512,.674])barrel(body,brightSteel,2.058,.685,s*z,.041,.016,"x",12);
      box(body,bright,2.056,.636,s*.602,.026,.015,.326,0,0,s*.164);
      box(body,dark,2.023,.387,s*.672,.044,.118,.275,.018);
      box(body,bright,2.05,.407,s*.673,.017,.028,.171);
      box(body,stop,-2.047,.815,s*.66,.092,.153,.371,.038,0,-s*.162);
      box(body,stop,-1.908,.819,s*.842,.23,.139,.034,.013);
      box(body,alloy,-2.092,.792,s*.658,.015,.034,.257,0,0,-s*.162);
      box(body,stop,-2.05,.37,s*.664,.041,.032,.221,.012);
      // Passenger seat, headrest and rear seat backs.
      box(body,trim,-.155,.978,s*.373,.156,.518,.474,.068,0,0,.125);
      box(body,trim,-.188,1.271,s*.373,.118,.186,.266,.044);
      box(body,trim,-1.043,1.039,s*.373,.16,.385,.562,.044);
      box(body,trim,-1.069,1.261,s*.373,.123,.155,.254,.037);
    }
    operator(body,.053,.569,-.36,.881);
    box(body,dark,.82,.929,0,.31,.132,1.48,.055);
    box(body,dark,-1.473,.98,0,.678,.092,1.489,.029);
    box(body,bodyPaint,-.635,1.475,0,2.15,.095,1.347,.045);
    box(body,bodyPaint,-1.757,1.485,0,.256,.042,1.393,.017);
    box(body,stop,-1.888,1.475,0,.022,.028,.535);
    box(body,graphite,-1.534,1.544,0,.128,.047,.09,.019);
    bar(body,trim,[-1.547,1.547,0],[-1.675,1.73,0],.011,6);
    pane(body,[[1.046,.898,-.777],[.35,1.449,-.643],[.35,1.449,.643],[1.046,.898,.777]]);
    pane(body,[[-1.869,.978,.779],[-1.607,1.454,.643],[-1.607,1.454,-.643],[-1.869,.978,-.779]]);
    bar(body,trim,[1.035,.924,-.78],[1.035,.924,.78],.021);
    for(const z of [-.617,.065])bar(body,dark,[1.027,.937,z],[.995,.963,z+.531],.01);
    bar(body,dark,[-1.869,1.018,-.015],[-1.822,1.082,.515],.012);
    // Hood and grille.
    box(body,bodyPaint,1.478,.835,0,.883,.065,1.29,.032,0,0,-.093);
    for(const s of sides)bar(body,graphite,[1.037,.906,s*.605],[1.88,.827,s*.535],.009,5);
    box(body,alloy,2.023,.66,0,.052,.203,.834,.024);
    box(body,dark,2.05,.66,0,.025,.173,.789,.011);
    for(let i=-8;i<=8;i++)box(body,graphite,2.068,.66,i*.043,.024,.163,.019);
    box(body,dark,2.049,.366,0,.035,.112,.946,.015);
    box(body,bodyPaint,2.019,.479,0,.092,.14,1.659,.043);
    box(body,graphite,2.009,.279,0,.116,.067,1.657,.029);
    box(body,bodyPaint,-2.015,.412,0,.132,.178,1.668,.064);
    box(body,trim,-2.036,.268,0,.052,.092,1.452,.022);
    barrel(body,brightSteel,-2.02,.245,-.538,.057,.168,"x");
    barrel(body,dark,-2.106,.245,-.538,.042,.012,"x");
    for(const s of sides) {
      const y=s===1?.498:.608;
      box(body,trim,s*2.06,y,0,.036,.148,.577,.01);
      box(body,flat(0xe4e6d9),s*2.081,y,0,.018,.113,.52);
      box(body,flat(0x1b4777),s*2.092,y,s*.237,.009,.106,.045);
      stencil(body,dark,"1C2 8046",s*2.094,y,-s*.018,s*PI/2,.067);
    }
    return ()=>{};
  }

  // Two nested tubes, each with a fixed length. The eye at each end
  // stays pinned to its own part throughout the joint's full travel.
  function ram(parent,child,anchor,end,length,thickness) {
    const sleeve=group(parent,...anchor), rod=group(parent);
    const target=V(...end), direction=V();
    barrel(sleeve,graphite,0,length/2,0,thickness,length,"y",10);
    barrel(sleeve,bodyPaint,0,length*.51,0,thickness*1.04,length*.81,"y",10);
    barrel(rod,brightSteel,0,-length*.42,0,thickness*.63,length*.84,"y",10);
    for(const node of [sleeve,rod])barrel(node,graphite,0,0,0,thickness*1.3,thickness*2.35);
    cylinders.push(()=>{
      rod.position.copy(target).applyQuaternion(child.quaternion).add(child.position);
      direction.subVectors(rod.position,sleeve.position).normalize();
      sleeve.quaternion.setFromUnitVectors(up,direction);
      rod.quaternion.copy(sleeve.quaternion);
    });
  }
  function crawler() {
    const sand = paint(0xdaa135), yellow=bodyPaint;
    // The track follows straight ground/return runs and two sprockets.
    for(const s of sides) {
      const z = s*.855;
      box(chassis,graphite,0,.405,z,2.38,.565,.398,.083);
      for (let j=-4;j<=4;j++) {
        const terminal = Math.abs(j)===4;
        const x = .315*j, y=terminal?.411:.263, r=terminal?.32:.173;
        barrel(chassis,trim,x,y,z,r,.437,"z",16);
        barrel(chassis,graphite,x,y,z+s*.219,r*.81,.029,"z",16);
        barrel(chassis,steel,x,y,z+s*.242,r*.32,.047,"z",12);
        if(terminal)for(let k=0;k<8;k++)barrel(chassis,dark,x+.187*Math.cos(k*PI/4),
          y+.187*Math.sin(k*PI/4),z+s*.234,.043,.018,"z",8);
      }
      function shoe(x,y,angle) {
        const steelLink = metal(new T.Color(0x47443e).multiplyScalar(.69+rand()*.65));
        const sin = Math.sin(angle), cos = Math.cos(angle);
        box(chassis,steelLink,x,y,z,.135,.071,.479,0,0,0,angle);
        box(chassis,trim,x-sin*.055,y+cos*.055,z,.042,.044,.482,0,0,0,angle);
        barrel(chassis,steel,x+sin*.036,y-cos*.036,z+s*.206,.033,.048,"z",6);
      }
      for(let j=0;j<18;j++){
        const x = -1.26+(j+.5)*.14;
        shoe(x,.747,0);shoe(x,.079,PI);
      }
      for(let j=0;j<8;j++){
        const a = PI*(j+.5)/8;
        shoe(1.26+.334*Math.sin(a),.413+.334*Math.cos(a),-a);
        shoe(-1.26-.334*Math.sin(a),.413+.334*Math.cos(a),a);
      }
    }
    box(chassis,graphite,0,.585,0,2.24,.39,1.786,.093);
    barrel(chassis,steel,0,.795,0,.751,.173,"y",24);
    const turret=group(chassis,0,.868,0);
    box(turret,graphite,-.174,.126,0,3.126,.238,2.041,.078);
    box(turret,yellow,-1.099,.651,0,1.469,.967,2.113,.165);
    box(turret,graphite,-1.06,1.127,0,1.179,.098,1.811,.047);
    box(turret,yellow,-.144,.606,.692,1.637,.777,.677,.051);
    box(turret,sand,.078,.616,1.033,.984,.578,.014);
    box(turret,graphite,.076,.825,1.046,.868,.079,.019);
    box(turret,trim,.398,.58,1.05,.039,.159,.024,.009);
    for(let j=0;j<6;j++)box(turret,trim,-.295+j*.097,.55,1.046,.036,.212,.021,0,0,0,-.248);
    box(turret,trim,-1.837,.666,0,.026,.356,1.562);
    box(turret,sand,-1.853,.652,0,.013,.067,.58);
    for (const s of sides) {
      box(turret,stop,-1.803,.466,s*.835,.058,.094,.186,.02);
      for(let j=0;j<4;j++)box(turret,sand,-1.854,.666,s*(.372+j*.092),.012,.309,.044,0,s*.199);
      box(turret,trim,-1.138,.766,s*1.056,.765,.455,.018);
      for(let j=0;j<10;j++)box(turret,graphite,-1.473+j*.074,.766,s*1.068,.032,.443,.022);
      bar(turret,graphite,[-1.512,1.124,s*.77],[-1.512,1.327,s*.77],.019);
      bar(turret,graphite,[-1.512,1.327,s*.77],[-.565,1.327,s*.77],.019);
      bar(turret,graphite,[-.565,1.327,s*.77],[-.565,1.124,s*.77],.019);
    }
    for(let i=0;i<9;i++)box(turret,dark,-1.366+i*.075,1.183,.213,.047,.021,.8);
    barrel(turret,graphite,-1.37,1.351,.636,.066,.452,"y",10);
    bar(turret,dark,[-1.37,1.57,.636],[-1.49,1.674,.636],.066);
    // Offset operator cab and its wraparound glazing.
    box(turret,trim,.366,.417,-.597,1.425,.421,.926,.06);
    box(turret,yellow,.253,1.981,-.597,1.388,.138,.974,.055);
    box(turret,dark,.24,2.054,-.597,.889,.041,.65,.016);
    for(const z of [-1.019,-.176]){
      const corners=[[-.321,.575,z],[-.382,1.948,z],[.877,1.948,z],[1.047,.575,z]];
      pane(turret,corners);
      for(let j=0;j<4;j++)bar(turret,graphite,corners[j],corners[(j+1)%4],.045);
      bar(turret,dark,[.071,.605,z],[.075,1.934,z],.024);
      bar(turret,dark,[-.33,.925,z],[1.011,.925,z],.023);
      box(turret,dark,.236,.834,z-.02,.13,.048,.042,.011);
    }
    for(const [x,roof] of [[1.047,.877],[-.321,-.382]]) {
      pane(turret,[[x,.576,-1.019],[x,.576,-.176],[roof,1.949,-.176],[roof,1.949,-1.019]]);
    }
    operator(turret,.235,.651,-.591,1.105);
    box(turret,dark,.97,1.995,-.584,.141,.129,.728,.023);
    for(let j=-1;j<=1;j++)box(turret,bright,1.044,1.995,-.584+j*.222,.012,.07,.17);
    barrel(turret,graphite,-.24,2.128,-.784,.083,.19,"y");
    barrel(turret,amber,-.24,2.266,-.784,.075,.121,"y");

    // Articulated backhoe. All three rotation axes run across the machine.
    const boom=group(turret,.583,.457,.191), arm=group(boom,2.67,0,0);
    const bucket=group(arm,1.768,0,0);
    profile(boom,yellow,[[-.09,-.13],[.15,-.178],[1.09,.12],[2.617,-.102],[2.795,-.056],
      [2.78,.086],[1.05,.597],[.921,.579],[-.11,.156]],.341);
    profile(arm,yellow,[[-.516,.093],[-.454,-.046],[.098,-.18],[1.743,-.114],
      [1.874,-.04],[1.857,.093],[.236,.209],[-.411,.231]],.268);
    for(const s of sides) {
      barrel(boom,graphite,0,0,s*.188,.132,.069);
      barrel(boom,steel,0,0,s*.232,.07,.031);
      barrel(boom,graphite,2.67,0,s*.173,.118,.053);
      barrel(boom,steel,2.67,0,s*.204,.061,.022);
      barrel(arm,steel,1.768,0,s*.172,.089,.129);
      bar(boom,trim,[.15,.282,s*.121],[.965,.635,s*.121],.019);
      bar(boom,trim,[.965,.635,s*.121],[2.596,.187,s*.121],.019);
      ram(turret,boom,[.966,.288,.191+s*.245],[1.21,.134,s*.245],.824,.064);
    }
    ram(boom,arm,[1.059,.628,0],[-.398,.187,0],1.226,.075);
    ram(arm,bucket,[.215,.214,0],[.178,.255,0],1.015,.057);
    // Hollow bucket: cheek plates join rolled steel back and cutting edge.
    const cheek=[[-.11,.024],[.118,.096],[.225,-.094],[.203,-.391],[.09,-.539],[-.193,-.644],[-.634,-.658]];
    for (const s of sides) {
      profile(bucket,graphite,cheek,.051,s*.364,.007);
      bar(bucket,steel,[0,0,s*.124],[.178,.255,s*.124],.046);
    }
    barrel(bucket,steel,.178,.255,0,.055,.32);
    for(let j=1;j<cheek.length-1;j++){
      const [x,y]=cheek[j], [u,v]=cheek[j+1];
      box(bucket,graphite,(x+u)/2,(y+v)/2,0,Math.hypot(u-x,v-y)+.025,.051,.747,0,0,0,Math.atan2(v-y,u-x));
    }
    for(let i=-2;i<=2;i++)profile(bucket,steel,[[-.532,-.62],[-.581,-.696],[-.813,-.72],[-.766,-.649]],.076,i*.153,.005);

    return a=>{
      const phase=a.workPhase||0;
      const shoulder=.754+.30*Math.sin(phase);
      const dip=-1.372+.415*Math.cos(phase-.54);
      const curl=-.336-.503*Math.sin(phase+.687);
      turret.rotation.y=-(a.turretAngle||0);
      boom.rotation.z=shoulder;
      arm.rotation.z=dip-shoulder;
      bucket.rotation.z=curl-dip;
      beacon.emissiveIntensity=a.working?.9:.12;
      lamp.emissiveIntensity=a.working?1.85:.48;
      for(const update of cylinders)update();
    };
  }

  const animate = farm ? tractor() : city ? wagon() : crawler();
  finishBatches();

  // Short-range contact darkening remains under the chassis when the sun
  // is low, even outside the directional light's shadow-map coverage.
  const pixelsAO = new Uint8Array(64*64*4);
  for(let j=0;j<64;j++) for(let i=0;i<64;i++){
    const s = ((i-31.5)/32)**4 + ((j-31.5)/32)**4;
    const x=(i-31.5)/64*(excavator?4.6:5.35),z=(j-31.5)/64*(excavator?3.47:2.79);
    let alpha=155*Math.max(0,1-s)**3;
    for(const w of wheels) {
      const distance=((x-w.x)/(.149+w.r*.41))**2+((z-w.z)/(farm?.249:.177))**2;
      alpha=Math.max(alpha,219*Math.exp(-distance));
    }
    if(excavator)alpha=Math.max(alpha,206*Math.exp(-((x/1.35)**8+((Math.abs(z)-.855)/.285)**4)));
    pixelsAO[(j*64+i)*4+3]=alpha;
  }
  const ao = new T.DataTexture(pixelsAO,64,64);
  ao.magFilter=T.LinearFilter;
  ao.needsUpdate=true;
  const shadowGeo=new T.PlaneGeometry(excavator?4.6:5.35,excavator?3.47:2.79,city?1:20,city?1:11);
  const shade = new T.Mesh(shadowGeo.rotateX(-PI/2),
    new T.MeshBasicMaterial({map:ao,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1}));
  shade.position.y=city?.008:.032;
  root.add(shade);
  let shadowHeading;

  const rear = farm ? -1.075 : -1.22, front = farm ? 1.134 : 1.22;
  const trackHalf = excavator ? .87 : .776, base=front-rear;
  const sample = (x,z) => {
    const h = groundAt(worldX+x*cos-z*sin,worldZ+x*sin+z*cos);
    return Number.isFinite(h)?h:0;
  };
  let groundAt,worldX,worldZ,cos,sin;
  return function updateMotor(actor,t,ground) {
    groundAt=ground;worldX=actor.x/42;worldZ=actor.y/42;
    const heading = excavator ? Math.atan2(600-actor.y,900-actor.x)+(actor.angle||0)
      : Number.isFinite(actor.visualAngle)?actor.visualAngle:actor.angle||0;
    cos=Math.cos(heading);sin=Math.sin(heading);
    const fl=sample(front,-trackHalf),fr=sample(front,trackHalf);
    const rl=sample(rear,-trackHalf),rr=sample(rear,trackHalf);
    const pitch=(fl+fr-rl-rr)/(2*base),roll=(fl+rl-fr-rr)/(4*trackHalf);
    const elevation=(rl+rr)/2-pitch*rear;
    // Fit the patch over furrows and mine lips without projecting it
    // through the soil. The town road is level and needs no resampling.
    if(!city && (shadowHeading!==heading || root.position.x!==worldX || root.position.z!==worldZ)) {
      shadowHeading=heading;
      const pos=shadowGeo.attributes.position;
      for (let i=0;i<pos.count;i++)pos.setY(i,sample(pos.getX(i),pos.getZ(i))-elevation);
      pos.needsUpdate=true;
    }
    root.position.set(worldX,elevation,worldZ);
    root.rotation.y=-heading;
    chassis.rotation.set(Math.atan(roll),0,Math.atan(pitch),"ZXY");
    if (!excavator) {
      const travel = (actor.distanceTravelled??(actor.wheelRotation||0)*(farm?24.5:15.8))/42;
      const speed = clamp((actor.velocity||0)/(farm?115:190),0,1.25);
      const steer = (actor.turnAmount||0)*(farm?.63:.54);
      const curve = Math.tan(steer)/base;
      for (const w of wheels) {
        const h = w.front ? (w.z<0?fl:fr) : (w.z<0?rl:rr);
        // Keep contact on opposite corners on non-planar ground.
        w.mount.position.y=w.r+clamp(h-elevation-pitch*w.x+roll*w.z,-.12,.12);
        if (w.front)w.mount.rotation.y=-Math.atan2(Math.tan(steer),1-w.z*curve);
        w.spin.rotation.z=-(travel / w.r)%TAU;
      }
      const bounce = Math.sin(travel*3.1)+.46*Math.sin(travel*5.48+.38);
      body.position.y=speed*(farm?.014:.004)*bounce;
      body.rotation.x=steer*speed*.048;
      body.rotation.z=clamp((actor.accel||0)*.00013,-.03,.024)+body.position.y*.5;
      brake.emissiveIntensity = actor.braking ? 2.45 : .098;
    }
    animate(actor,t);
  };
};
