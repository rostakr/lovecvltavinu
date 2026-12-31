// An original exhibition layout for the great hall. All dimensions in metres.
// The cases are a view of the saved collection. They do not own any game state.
window.FieldHall = function FieldHall(T, scene, world, merge) {
  "use strict";
  const {PI,sin,cos,hypot}=Math, half=PI/2;
  let seed=50198;
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  function texture(w,d,paint,repeat=false){
    const c=document.createElement("canvas");
    c.width=w;c.height=d;
    paint(c.getContext("2d"),w,d);
    const map=new T.CanvasTexture(c);
    map.colorSpace=T.SRGBColorSpace;
    if(repeat)map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=4;
    return map;
  }
  const parquet=texture(1024,1024,(g,w,d)=>{
    g.fillStyle="#402816";g.fillRect(0,0,w,d);
    for(let i=0;i<8;i++)for(let j=0;j<8;j++){
      g.save();g.translate(64+i*128,64+j*128);
      if((i+j)%2)g.rotate(half);
      for(let k=0;k<5;k++){
        const y=k*25.6-64;
        g.fillStyle='hsl('+(30+rand()*5)+',41%,'+(50+rand()*10)+'%)';
        g.fillRect(-64,y,127.6,25.25);
        for(let l=0;l<28;l++){
          const a=rand()*89-64,b=y+rand()*24;
          g.fillStyle=l%2?"#ffd4922b":"#521c0020";
          g.fillRect(a,b,rand()*37,.34+rand());
        }
        g.fillStyle="#ffdfab44";g.fillRect(-64,y,127,.83);
      }
      g.restore();
    }
  },true);
  const wood=texture(256,512,(g,w,d)=>{
    g.fillStyle="#dfbd91";g.fillRect(0,0,w,d);
    for(let i=0;i<920;i++){
      const x=rand()*w,y=rand()*d;
      g.strokeStyle=i%2?"#83512f44":"#f6d29a55";
      g.lineWidth=.25+rand();g.beginPath();g.moveTo(x,y-130);
      g.bezierCurveTo(x-3,y-65,x+3,y,x,y+210);g.stroke();
    }
  },true);
  const mats={
    oak:new T.MeshStandardMaterial({map:wood,bumpMap:wood,bumpScale:.008,roughness:.48}),
    satin:new T.MeshStandardMaterial({roughness:.77}),
    brass:new T.MeshStandardMaterial({roughness:.29,metalness:.63}),
    lamp:new T.MeshStandardMaterial({emissive:0xffd294,emissiveIntensity:2.61,roughness:.35}),
    jade:new T.MeshStandardMaterial({emissive:0x7ad59c,emissiveIntensity:1.55,roughness:.32}),
    glass:new T.MeshStandardMaterial({roughness:.082,metalness:.12,transparent:true,opacity:.175,depthWrite:false,envMapIntensity:2}),
    felt:new T.MeshStandardMaterial({roughness:.96})
  };
  function sign(name,w,d,paint){
    const map=texture(w,d,paint);
    mats[name]=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.75,roughness:.75});
  }
  function waves(g,w,d,phase) {
    for(let i=0;i<39;i++){
      g.strokeStyle=i%9?"#9ddbad69":"#ffdc96ac";
      g.lineWidth=i%9?1.4:2.2;
      g.beginPath();
      for(let j=0;j<=180;j++){
        const u=j/180,x=23+u*(w-46),y=d*(.846+.057*sin(u*13+i*.055+phase)+.055*cos(u*5+phase)-.00265*i);
        g.lineTo(x,y);
      }
      g.stroke();
    }
  }
  sign("stage",2048,768,(g,w,d)=>{
    const gradient=g.createRadialGradient(998,127,1,960,407,1250);
    gradient.addColorStop(0,"#13614d");gradient.addColorStop(.58,"#073a31");gradient.addColorStop(1,"#041915");
    g.fillStyle=gradient;g.fillRect(0,0,w,d);
    g.strokeStyle="#caa165";g.lineWidth=2;g.strokeRect(21,21,w-42,d-42);
    waves(g,w,d,0);
    g.fillStyle="#ffebbc";g.textAlign="center";
    g.font="bold 41px Arial";g.fillText("K D    S L A V I E      /      Č E S K É   B U D Ě J O V I C E",1024,138);
    g.font="italic 182px Georgia, serif";g.fillText("Na zelené vlně",1024,365);
    g.font="bold 48px Arial";g.fillText("V Ý S T A V A    V L T A V Í N Ů",1024,447);
    for(const a of [-1,1]){
      g.save();g.translate(1024+797*a,310);g.rotate(.287*a);
      for(let j=0;j<16;j++){
        g.strokeStyle=j%4?"#8bcc9399":"#f2ce7e";g.lineWidth=j%4?1.4:3;
        g.beginPath();
        for(let k=0;k<=64;k++){
          const t=k*PI/32, r=(1-.048*j)*(1+.087*cos(t*5)+.055*cos(t*11+j*.149));
          g.lineTo(120*r*cos(t),176*r*sin(t));
        }
        g.stroke();
      }
      g.restore();
    }
  });
  sign("jury",1024,180,(g,w,d)=>{
    g.fillStyle="#0d312b";g.fillRect(0,0,w,d);
    g.strokeStyle="#e1b466";g.lineWidth=3;g.strokeRect(8,8,w-16,d-16);
    g.textAlign="center";g.fillStyle="#ffe2a1";g.font="bold 74px Georgia, serif";
    g.fillText("O D B O R N Á    P O R O T A",w/2,115,920);
  });
  sign("house",1024,195,(g,w,d)=>{
    g.fillStyle="#172924";g.fillRect(0,0,w,d);g.textAlign="center";
    g.fillStyle="#fde0ab";g.font="bold 96px Georgia, serif";g.fillText("S  L  A  V  I  E",w/2,132);
  });
  for(let i=1;i<=3;i++)sign("case"+i,256,256,(g,w,d)=>{
    g.fillStyle="#113b32";g.fillRect(0,0,w,d);
    g.fillStyle="#ffdf9a";g.textAlign="center";g.font="bold 144px Georgia, serif";g.fillText("0"+i,128,172);
    g.strokeStyle="#cc9d4c";g.lineWidth=4;g.strokeRect(8,8,240,240);
  });
  const honey=0xc69654,champagne=0xf6d9a8,celadon=0x94bfa6,cream=0xffedd7;
  const ink=0x161b1d,teal=0x0b382e,green=0x146247;
  const geometries=new Map(),parts=new Map(),walls=[],cases=[];
  for(const mat of Object.values(mats))mat.vertexColors=true;
  const pose=new T.Object3D(),color=new T.Color();
  let frame=new T.Matrix4();
  function local(x,y,z,yaw,build){
    const prev=frame;
    frame=new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(prev);
    build();frame=prev;
  }
  function form(key,factory) {
    if(!geometries.has(key))geometries.set(key,factory());
    return geometries.get(key);
  }
  const cube=form("box",()=>new T.BoxGeometry()),quad=form("face",()=>new T.PlaneGeometry());
  const pin=form("pin",()=>new T.CylinderGeometry(1,1,1,12));
  function put(shape,m,tint,x,y,z,w,d,l,rx=0,ry=0,rz=0){
    const geo=shape.clone(),a=geo.attributes, data=new Float32Array(a.position.count*3);
    if(!geo.index)geo.setIndex(Array.from({length:a.position.count},(_,i)=>i));
    color.setHex(tint);
    for(let i=0;i<a.position.count;i++){
      const k=m==="oak"?.89+.16*a.position.getY(i):1;
      data[i*3]=k*color.r;data[i*3+1]=k*color.g;data[i*3+2]=k*color.b;
      if(m==="oak"){
        const horiz=Math.abs(a.normal.getY(i))>.7;
        a.uv.setXY(i,a.uv.getX(i)*(Math.abs(a.normal.getX(i))>.7?l:w),a.uv.getY(i)*(horiz?l:d)*.36);
      }
    }
    geo.setAttribute("color",new T.BufferAttribute(data,3));
    pose.position.set(x,y,z);pose.scale.set(w,d,l);pose.rotation.set(rx,ry,rz,"YXZ");
    pose.updateMatrix();
    geo.applyMatrix4(pose.matrix.premultiply(frame));
    if(!parts.has(m))parts.set(m,[]);
    parts.get(m).push(geo);
  }
  const box=(...args)=>put(cube,...args),post=(...args)=>put(pin,...args);
  const panel=(m,x,y,z,w,d,angle=0)=>put(quad,m,0xffffff,x,y,z,w,d,1,0,angle);
  function flush(name,shadow=false) {
    const group=new T.Group();group.name=name;
    for(const [m,list] of parts){
      const o=new T.Mesh(merge(list,false),mats[m]);
      o.receiveShadow=!mats[m].emissiveMap;
      o.castShadow=shadow&&m!=="glass"&&m!=="lamp";
      group.add(o);
      for(const geo of list)geo.dispose();
    }
    scene.add(group);parts.clear();return group;
  }
  // Real plank joints, a brass-inlaid textile runner and diffused pools of light.
  const positions=[[15,18],[26.5,15],[19,10]];
  const floor=new T.MeshStandardMaterial({map:parquet,bumpMap:parquet,bumpScale:.007,roughness:.44});
  floor.onBeforeCompile=shader=>{
    shader.vertexShader="varying vec2 vHall;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vHall=position.xz;
    `);
    shader.fragmentShader="varying vec2 vHall;\n"+shader.fragmentShader.replace("#include <map_fragment>",`
      #include <map_fragment>
      vec2 p=vHall;
      float edge=min(min(p.x-10.,32.-p.x),min(p.y-1.,28.-p.y));
      float aisle=abs(p.x-21.);
      vec2 bay=vec2(min(p.x-10.,32.-p.x),mod(p.y-2.25,4.5)-2.25);
      vec3 sock=vec3(.012,.088,.058)*(.72+.067*sin(p.y*86.)+.047*cos(p.x*100.));
      float braid=1.-smoothstep(.012,.022,abs(aisle-1.383));
      braid+=1.-smoothstep(.004,.012,abs(aisle-1.32));
      diffuseColor.rgb=mix(diffuseColor.rgb,sock,1.-smoothstep(1.48,1.496,aisle));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.73,.45,.127),braid);
      float wash=exp(-.51*dot(bay,bay));
      vec2 a=p-vec2(15.,18.),b=p-vec2(26.5,15.),c=p-vec2(19.,10.);
      float dist=min(dot(a,a),min(dot(b,b),dot(c,c)));
      diffuseColor.rgb*=mix(.22,1.,smoothstep(.19,1.56,edge))*(.81+.94*wash+1.1*exp(-dist*.48));
      diffuseColor.rgb*=.4+.6*smoothstep(.15,.83,dist);
      diffuseColor.rgb+=vec3(.39,.202,.048)*(1.-smoothstep(.021,.036,abs(sqrt(dist)-1.046)));
    `);
  };
  const plane=new T.PlaneGeometry(22,27).rotateX(-half).translate(21,0,14.5);
  const uv=plane.attributes.uv,p=plane.attributes.position;
  for(let i=0;i<p.count;i++)uv.setXY(i,p.getX(i)/4.92,-p.getZ(i)/4.92);
  const terrain=new T.Mesh(plane,floor);
  terrain.name="Slavie · parket";terrain.receiveShadow=true;scene.add(terrain);

  function vendor(x,index) {
    // The backs of the showcases sit against the wall, leaving a clear aisle.
    const sample=form("tableGem",()=>new T.DodecahedronGeometry(1,0));
    const glassColors=[0x527038,0x557729,0x365325,0x8c943e,0x284823,0x376b5a];
    local(x,0,0,0,()=>{
      const tone=index%2?0x123832:0x162638;
      box("felt",tone,0,.392,.538,3.05,.764,.751);
      box("brass",honey,0,.782,.547,3.133,.055,.792);
      box("oak",cream,0,.816,.555,3.128,.045,.792);
      box("satin",0x18251e,0,.85,.562,2.878,.052,.654);
      box("lamp",champagne,0,.877,.563,2.806,.011,.605);
      for(let j=0;j<10;j++){
        const x=(j%5-2)*.549,z=j>4?.699:.415;
        const d=.057+rand()*.096;
        box("satin",ink,x,.897,z,.437,.035,.23);
        put(sample,"satin",glassColors[(j+index)%6],x,.919+d*.61,z,.073+rand()*.066,d,.072,.46,j*.847,-.19);
        box("satin",cream,x,.922,z+.083,.132,.007,.043);
      }
      box("glass",0xb4e3d8,0,1.093,.568,2.915,.452,.659);
      for(const s of [-1,1]){
        box("brass",champagne,0,1.328,.564+s*.326,2.949,.024,.027);
        box("brass",honey,s*1.45,1.099,.878,.027,.461,.031);
        box("brass",honey,s*1.45,1.316,.234,.041,.96,.036);
        box("lamp",cream,s*1.45,1.762,.413,.041,.041,.384);
        box("satin",ink,s*1.45,1.797,.419,.087,.058,.421);
        box("brass",honey,s*1.459,.407,.921,.033,.682,.043);
        const a=s*1.762;
        box("felt",0x20324b,a,.428,.534,.417,.108,.431);
        box("felt",0x162337,a,.703,.312,.437,.425,.081,-.175);
        for(const sign of [-1,1]){
          box("satin",ink,a+.164*sign,.214,.457,.032,.42,.033,-.124);
          box("satin",ink,a+.164*sign,.214,.681,.032,.42,.033,.124);
        }
      }
    });
  }
  // The rear balcony floats above two heights of acoustic oak panelling.
  function wall(x,z,yaw,length,side,hide){
    local(x,0,z,yaw,()=>{
      box("satin",0x241d19,0,5,-.32,length,10.4,.51);
      box("oak",0xb4865f,0,.19,.018,length,.42,.154);
      for(let j=0;j<length*7;j++) {
        const a=(j+.5)/7-length/2;
        const depth=.112+.074*sin(a*1.6)+.036*cos(a*3.1);
        box("oak",j%3===0?0xb89c82:0xe6ccad,a,side?6.643:7.83,0,.121,side?6.716:4.62,depth+.07);
      }
      if(!side){
      for(const [y,d,l,c] of [[4.22,.427,1.74,0x715039],[4.43,.152,1.82,0x443832],[4.97,.966,1.67,0xecd8bd]]){
        box("oak",c,0,y,l*.48,length,d,l);
      }
      box("lamp",honey,0,4.033,1.74,length,.031,.061);
      box("brass",honey,0,4.539,1.692,length,.056,.087);
      box("brass",honey,0,5.51,1.693,length,.091,.119);
      box("glass",celadon,0,5.745,1.623,length,.417,.027);
      box("brass",honey,0,5.963,1.621,length,.043,.071);
      }else{
        box("satin",ink,0,3.376,.098,length,.137,.276);
        box("lamp",champagne,0,3.344,.245,length,.032,.05);
      }
      const n=side?6:5;
      for(let j=0;j<n;j++){
        const a=length*((j+.5)/n-.5),w=length/n;
        box("oak",0xedd8b7,a,2.14,-.012,w-.133,3.664,.147);
        if(!side)for(let k=-6;k<=6;k++)box("oak",k%3?0xe4c3a2:0xc19675,a+w*k/14,3.641,.083,.176,.726,.103);
        box("oak",0x6a4832,a-w*.5+.039,2,.071,.091,4.04,.123);
        box("brass",champagne,a-w*.5+.1,2.02,.148,.037,3.986,.055);
        box("lamp",cream,a-w*.5+.162,2.22,.116,.039,3.42,.054);
        if(!side){
        box("brass",champagne,a,5.716,1.611,.031,.43,.042);
        for(let k=-3;k<=3;k++) {
          const u=a+k*.533;
          box("felt",k%2?0x182439:0x20324b,u,5.675,.583,.484,.74,.128,-.122);
          box("felt",0x182439,u,5.323,.827,.481,.132,.52);
        }
        }
        if(!side&&j===2||side&&(j===1||j===4)){
          box("satin",ink,a,1.531,.079,2.25,3.04,.091);
          for(const s of [-1,1]){
            box("oak",0x59402e,a+.53*s,1.409,.158,1.025,2.746,.11);
            box("satin",teal,a+.53*s,1.86,.221,.702,1.346,.045);
            post("brass",honey,a+s*.119,1.25,.279,.023,.55,.023);
          }
          box("jade",celadon,a,3.12,.13,.65,.063,.071);
        }else{
          // Backlit panels recall a faceted piece of bottle-green glass.
          box("brass",honey,a,1.998,.094,1.916,2.686,.08);
          box("satin",teal,a,2,.161,1.804,2.572,.083);
          const gem=form("gem",()=>new T.OctahedronGeometry(1,0));
          for(let k=0;k<6;k++){
            const t=k*PI/3;
            put(gem,"satin",[0x9ca85a,0x4c945a,0x1d6651][(j+k)%3],a+.291*cos(t),2+.438*sin(t),.247,.297,.561,.058,0,0,.39-t);
          }
          box("lamp",champagne,a,3.228,.294,1.661,.021,.036);
          if(side&&Math.abs(z-sin(yaw)*a-3.25)>.2)vendor(a,j);
        }
      }
      if(!side)panel("house",0,4.947,1.723,4.164,.756);
    });
    walls.push({mesh:flush("Slavie · balkon"),hide});
  }
  wall(10,14.5,half,27,true,c=>c.x<10.36);
  wall(32,14.5,-half,27,true,c=>c.x>31.64);
  wall(21,28,PI,22,false,c=>c.z>27.64);
  // A shallow gable of slatted acoustic baffles above the stage lighting.
  for(const a of [-1,1]){
    box("satin",0x2a2119,21+a*5.5,10.03,14.5,11.44,.253,27,0,0,-.213*a);
    for(let i=0;i<86;i++){
      const delta=.064+i*.128;
      box("oak",i%3?0xf1dfc2:0xdebe99,21+a*delta,11.042-.218*delta,14.5,.098,.275,27);
    }
  }
  for(const z of [7.28,13.69,20.23,25.63]){
    const y=7.712;
    for(const a of [-1,1])for(const b of [-1,1]){
      post("satin",ink,21,y+.189*a,z+.18*b,.054,19.1,.054,0,0,half);
    }
    for(let j=-19;j<=19;j++){
      const x=21+j*.471;
      box("satin",ink,x,y,z+.18,.042,.618,.049,0,0,j%2?.903:-.903);
      if(j%8===0)box("satin",ink,x,9.12,z,.051,2.77,.053);
      if(j%3)continue;
      box("satin",ink,x,y-.221,z,.256,.256,.297);
      post("satin",0x182126,x,y-.454,z+.082,.167,.406,.167,-.49);
      post(j%4?"lamp":"satin",cream,x,y-.643,z+.185,.123,.035,.123,-.49);
    }
  }
  walls.push({mesh:flush("Slavie · reflektory"),hide:c=>c.y>6.49});

  // North stage, stepped deck and a single pleated velvet surface per wing.
  box("satin",ink,21,5.62,.859,22,11.31,.381);
  box("oak",0xb08051,21,.339,2.669,21.97,.698,3.338);
  box("satin",0x142521,21,.291,4.341,21.98,.594,.03);
  box("brass",honey,21,.603,4.337,21.98,.049,.048);
  box("lamp",champagne,21,.071,4.362,21.98,.022,.031);
  box("satin",0x1d2826,21,4.386,1.218,13.61,7.4,.215);
  for(let k=0;k<3;k++){
    const w=12.91+.278*k,d=4.935+.264*k;
    for(const a of [-1,1]){
      box(k===1?"lamp":"brass",champagne,21,4.34+a*d*.5,1.401,w+.048,.04,.05);
      box(k===1?"lamp":"brass",champagne,21+a*w*.5,4.34,1.402,.041,d,.05);
    }
  }
  panel("stage",21,4.34,1.412,12.77,4.79);
  for(const s of [-1,1]){
    const cloth=form("curtain",()=>{
      const geo=new T.PlaneGeometry(4.5,8.52,84,8);
      const p=geo.attributes.position;
      for(let i=0;i<p.count;i++){
        const x=p.getX(i),y=p.getY(i);
        p.setZ(i,.19*cos(18*x+.21*y)+.035*sin(36*x-.34*y)+.012*y);
      }
      geo.computeVertexNormals();return geo;
    });
    put(cloth,"felt",0xc79c69,21+s*8.94,4.937,1.756,1,1,1);
    for(let k=0;k<9;k++){
      const a=21+s*(7.04+.348*k);
      box("brass",honey,a,4.563,2.017,.041,6.35,.067);
      box(k%3===0?"jade":"lamp",cream,a,5.08+.39*sin(k*.82),2.055,.019,3.641+.76*cos(k),.035);
    }
    for(let k=0;k<3;k++){
      const x=21+s*(6.617+.672*k),y=1.9+.318*k;
      box("satin",0x1b2b24,x,(y+.689)/2,3.459,.622,y-.689,.729);
      box("brass",honey,x,y,3.459,.626,.077,.736);
      box("jade",celadon,x,y+.042,3.459,.512,.033,.582);
    }
    // Suspended line arrays. The space above the raised stage is kept open.
    for(let k=0;k<6;k++){
      box("satin",ink,21+9.64*s,6.29+.357*k,3.772,1.061,.333,.69,.291-.04*k);
      for(const a of [-1,1])post("satin",0x2a2a27,21+9.64*s+a*.227,6.247+.357*k,4.116,.115,.057,.115,half);
    }
  }
  box("brass",0x393834,21,7.994,3.41,18.75,.093,.092);
  for(let j=-7;j<=7;j++){
    const x=21+j*1.25;
    post("satin",ink,x,7.727,3.41,.148,.511,.148,-.395);
    post(j%3?"lamp":"jade",champagne,x,7.478,3.516,.127,.039,.127,-.395);
  }
  walls.push({mesh:flush("Slavie · jeviště"),hide:c=>c.z<4.39});

  // Reception desk, individual score sheets and reading lights.
  box("oak",0xb08358,21,.485,5.48,4.25,.975,.496);
  box("satin",teal,21,.505,5.737,4.22,.875,.033);
  for(let j=0;j<46;j++)box("oak",0xd1a678,18.94+j*.0915,.499,5.762,.049,.897,.049);
  box("brass",honey,21,.933,5.48,4.32,.058,.548);
  box("oak",0x806041,21,.999,5.48,4.35,.061,.57);
  box("brass",honey,21,.525,5.796,2.58,.486,.056);
  panel("jury",21,.523,5.832,2.525,.445);
  for(const x of [19.8,21,22.2]){
    box("satin",cream,x,1.037,5.42,.301,.014,.249,0,.135);
    box("brass",honey,x+.166,1.049,5.437,.018,.018,.174,0,.135);
    post("brass",honey,x-.366,1.051,5.47,.089,.045,.089);
    post("brass",honey,x-.366,1.176,5.47,.014,.246,.014);
    box("brass",honey,x-.366,1.282,5.41,.264,.098,.125,-.166);
    box("lamp",cream,x-.366,1.237,5.398,.227,.029,.127,-.166);
    post("glass",0xabcddd,x+.367,1.136,5.436,.043,.209,.043);
    post("satin",0x255347,x+.367,1.239,5.436,.032,.031,.032);
  }
  flush("Slavie · porota",true);

  // The cut, erosion and pose follow the specimen ID when the player
  // transfers it between cases. The five loan specimens have named forms.
  const sphere=new T.IcosahedronGeometry(1,14);
  function shapeGem(gem,key){
    let hash=0;
    for(const letter of key)hash=(Math.imul(hash,31)+letter.charCodeAt(0))>>>0;
    const type=/^ukazka-[0-4]$/.test(key)?Number(key.slice(-1)):hash%5;
    const phase=(hash%209)*.581;
    const geo=gem.geometry,p=geo.attributes.position,source=sphere.attributes.position;
    const colors=geo.attributes.color;
    const [w,d,l]=[[.144,.228,.139],[.165,.201,.096],[.217,.129,.101],[.155,.162,.133],[.226,.101,.161]][type];
    let bottom=0;
    for(let i=0;i<p.count;i++){
      const x=source.getX(i),y=source.getY(i),z=source.getZ(i);
      const rib=sin(22*x+sin(7*y)+phase)*cos(z*24-x*4)+.48*cos(24*y+16*z+phase);
      const fault=sin(6*x+y*4+phase)*cos(y*5-z*4);
      const a=1+.088*rib+.121*fault;
      const taper=type===0?1-.478*y:type===1?1+.31*sin(y*5+phase):1;
      const tip=type===3?Math.max(0,rib-.44)*.42:0;
      const dx=x*(a+tip)*taper+(type===1?.26*y:0);
      const dy=y*(a+tip)+(type===2?1.19*x*x-.38:0);
      const dz=z*(a+tip)*taper;
      p.setXYZ(i,w*dx,d*dy,l*dz);
      bottom=Math.min(bottom,d*dy);
      const k=.48+.31*rib+.13*fault+.21*tip;
      colors.setXYZ(i,.071*k,.157*k,.009*k);
    }
    p.needsUpdate=colors.needsUpdate=true;
    geo.computeVertexNormals();geo.computeBoundingSphere();
    gem.rotation.y=((hash%83)-41)*.011;
    gem.position.y=1.22-bottom;
  }
  const gemMat=new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.165,
    emissive:0x122804,emissiveIntensity:.76,envMapIntensity:1.55});
  gemMat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
      float rim=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.1);
      outgoingLight+=rim*vec3(.133,.29,.031);
      #include <opaque_fragment>
    `);
  };
  function showcase(x,z,index){
    const y=1.074;
    box("satin",ink,x,.055,z,.895,.114,.895);
    box("lamp",champagne,x,.123,z,.77,.033,.77);
    box("satin",0x0c3227,x,.562,z,.815,.856,.815);
    box("brass",champagne,x,.992,z,.894,.054,.894);
    box("satin",ink,x,1.036,z,.9,.043,.9);
    box("jade",celadon,x,y-.007,z,.737,.017,.737);
    post("brass",honey,x,1.129,z,.214,.103,.214);
    post("satin",teal,x,1.199,z,.167,.047,.167);
    for(let j=0;j<4;j++)local(x,0,z,j*half,()=>{
      panel("case"+(index+1),0,.598,.411,.38,.38);
      for(const a of [-1,1])box("brass",honey,.351*a,.55,.407,.013,.744,.019);
      box("brass",honey,.393,1.441,.393,.018,.783,.018);
      box("brass",champagne,0,1.828,.395,.795,.017,.019);
    });
    box("glass",0xb4e3d8,x,1.446,z,.785,.751,.785);
    const group=flush("Slavie · vitrína 0"+(index+1),true);
    const geo=sphere.clone();
    geo.setAttribute("color",new T.BufferAttribute(new Float32Array(geo.attributes.position.count*3),3));
    const gem=new T.Mesh(geo,gemMat);
    gem.castShadow=true;gem.visible=false;
    gem.position.set(x,1.22,z);
    group.add(gem);cases.push({x,z,group,gem});
  }
  positions.forEach(([x,z],i)=>showcase(x,z,i));
  for(const [x,y,z,c,strength,r] of [[21,5.6,6.89,0xffdb94,69,11],[15,4,16,0xffca7a,52,10],[26.5,4.6,13,0xffdf98,58,11]]){
    const light=new T.PointLight(c,strength,r,2);light.position.set(x,y,z);scene.add(light);
  }
  for(const geo of geometries.values())geo.dispose();
  const ground=()=>0;
  return {ground,terrain,trunks:[],tick(t,point,camera){
    for(const {mesh,hide} of walls)mesh.visible=!camera||!hide(camera.position);
    for(let i=0;i<cases.length;i++){
      const {x,z,gem,group}=cases[i];
      const key=world.runtime?.slots?.[i];
      gem.visible=!!key;
      if(key!==gem.userData.slot){
        gem.userData.slot=key;
        if(key)shapeGem(gem,String(key));
      }
      group.visible=true;
      if(!camera)continue;
      const p=camera.position,dx=p.x-point.x,dz=p.z-point.z;
      const f=((x-point.x)*dx+(z-point.z)*dz)/(dx*dx+dz*dz+.0001);
      if(f>.025&&f<1.135&&1+f*(p.y-1)<1.957&&hypot(point.x+dx*f-x,point.z+dz*f-z)<.615)group.visible=false;
    }
  }};
};
