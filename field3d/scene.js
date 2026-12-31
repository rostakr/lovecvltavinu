// The adventure state remains serializable. Only this view owns GPU objects.
window.FieldExpedition=function(canvas,small,fallback){
  "use strict";
  const T=window.T3,merge=window.join3D;
  if(!T||!window.WebGL2RenderingContext)return null;
  const gl=canvas.getContext("webgl2",{alpha:false,antialias:!small,powerPreference:"high-performance"});
  if(!gl)return null;
  const info=gl.getExtension("WEBGL_debug_renderer_info");
  const software=!!info&&/swiftshader|llvmpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL));
  small=small||software;
  const renderer=new T.WebGLRenderer({canvas,context:gl,antialias:!small,alpha:false});
  canvas.addEventListener("webglcontextlost",e=>{e.preventDefault();fallback()});
  renderer.toneMapping=T.ACESFilmicToneMapping;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;
  const camera=new T.PerspectiveCamera(54,1,.07,205);
  const supportsHDR=!software&&!!gl.getExtension("EXT_color_buffer_float");
  const lens=supportsHDR?FieldOptics(T,renderer,camera,small):null;
  // Include reflection and full screen passes in the render statistics.
  renderer.info.autoReset=false;
  let skyTick,steps,cinematic=false;
  const source=new T.Vector3();
  const loader=new T.TextureLoader(),cache=new Map(),ray=new T.Raycaster(),ndc=new T.Vector2();
  const {min,max,sin,cos,hypot,PI}=Math,clamp=(n,a,b)=>min(b,max(a,n));
  function texture(id){
    if(cache.has(id))return cache.get(id);
    const url=id==="faces"?"./art/actors/faces.webp":"./field3d/"+id+".webp";
    const map=loader.load(url,undefined,undefined,()=>fallback("Chybí textura "+id));
    if(!id.endsWith("-n"))map.colorSpace=T.SRGBColorSpace;
    if(id==="sky"||id==="light")map.mapping=T.EquirectangularReflectionMapping;
    else if(id!=="faces"&&id!=="foliage")map.wrapS=map.wrapT=T.RepeatWrapping;
    map.anisotropy=small?2:4;cache.set(id,map);
    return map;
  }
  let scene,world,land,sun,places,river,night,hero,beam,ring,route,paths,torch;
  // Forward scattering into the sun and a shallow band of morning ground mist.
  T.ShaderChunk.fog_pars_vertex+="\n#ifdef USE_FOG\nvarying vec3 vAir;\n#endif\n";
  T.ShaderChunk.fog_pars_fragment+="\n#ifdef USE_FOG\nvarying vec3 vAir;\n#endif\n";
  T.ShaderChunk.fog_vertex+="\n#ifdef USE_FOG\nvAir=mvPosition.xyz*mat3(viewMatrix);\n#endif\n";
  T.ShaderChunk.fog_fragment=`
    #ifdef USE_FOG
      float distanceAir=length(vAir);
      float scatter=pow(max(0.,dot(normalize(vAir),normalize(vec3(-.48,.33,-.94)))),6.);
      float haze=exp(-abs(cameraPosition.y+vAir.y-.5)*.49);
      float skyDepth=distanceAir*fogDensity*(.86+.28*haze);
      float veil=1.-exp(-skyDepth*skyDepth);
      float warmth=smoothstep(.145,.35,fogColor.r);
      vec3 air=fogColor+vec3(.23,.095,-.024)*warmth*scatter;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
      gl_FragColor.rgb+=vec3(.053,.027,.009)*scatter*warmth*smoothstep(0.,22.,distanceAir);
    #endif`;
  let oldYaw=0,indoor=false,armScale=1,obstruction=0;
  const guests=[];
  let time=0,last=0,frameCount=0,yaw=0,incline=.192,distance=4.52,lift=0,held=null;
  let w=1,h=1,scale=1,sample=0,samples=0,slow=0,hits=[],ready=false;
  const cast=new Map(),machines=new Map(),objects=new Map(),hazards=[];
  const point=new T.Vector3(),v=new T.Vector3();
  function release(){
    if(!scene)return;
    const discard=new Set(),keep=new Set(cache.values());
    scene.traverse(o=>{
      if(o.isInstancedMesh)discard.add(o);
      if(o.geometry)discard.add(o.geometry);
      if(o.skeleton)discard.add(o.skeleton);
      if(o.shadow)discard.add(o.shadow);
      if(o.material)for(const m of [].concat(o.material)){
        discard.add(m);
        for(const x of Object.values(m))if(x?.isTexture&&!keep.has(x))discard.add(x);
      }
    });
    discard.forEach(o=>o.dispose());
    guests.length=0;cast.clear();machines.clear();objects.clear();hazards.length=0;hits=[];
  }
  function mesh(geo,mat,parent=scene){
    const o=new T.Mesh(geo,mat);parent.add(o);return o;
  }
  function circle(color,r=.4){
    const o=mesh(new T.RingGeometry(r*.94,r,52),new T.MeshBasicMaterial({color,transparent:true,opacity:.78,side:T.DoubleSide,depthWrite:false}));
    o.rotation.x=-PI/2;return o;
  }
  function addPerson(p,role){
    const root=new T.Group();
    const model=FieldCast(T,root,p,role,texture("faces"));
    scene.add(root);
    const shade=mesh(new T.PlaneGeometry(1.05,.8),new T.ShaderMaterial({
      vertexShader:"varying vec2 v;void main(){v=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
      fragmentShader:"varying vec2 v;void main(){gl_FragColor=vec4(.034,.024,.013,.46*(1.-smoothstep(.0,.48,length(v-.5))));}",
      transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2
    }));
    shade.rotation.x=-PI/2;
    const entry={...model,root,role,shade};cast.set(p,entry);return entry;
  }
  // Adapt the shared field rig for staff behind the registration and jury
  // tables. Preserve the skinning weights and use the game's portrait sheet.
  function staff(a,seat){
    const geometry=a.mesh.geometry;
    const {position,uv,color}=geometry.attributes;
    const hair=new T.Color(seat===0?0x888076:seat===1?0x9a8b7b:0x493227);
    const profile=seat===1?[279,186,1650,1720,-.08]:seat===2?[782,178,1550,1780,-.136]:null;
    const skip=new Set();
    for(let i=0;i<position.count;i++){
      const kind=uv.getY(i);
      if(uv.getX(i)>0){
        if(!profile)continue;
        const across=(uv.getX(i)*1536-1253)/1500;
        const down=((1-kind)*1024-162+across*1500*.19)/1610;
        const offset=across*profile[2];
        uv.setXY(i,(profile[0]+offset)/1536,1-(profile[1]+offset*profile[4]+down*profile[3])/1024);
      }else if(kind===6){
        color.setXYZ(i,hair.r,hair.g,hair.b);
      }else if(position.getY(i)>1.67 && (kind===2||kind===3||kind===4)){
        skip.add(i);
      }
    }
    const indices=geometry.index.array,kept=[];
    for(let i=0;i<indices.length;i+=3){
      if(!skip.has(indices[i]))kept.push(indices[i],indices[i+1],indices[i+2]);
    }
    geometry.setIndex(kept);
    const scalp=new T.SphereGeometry(1,20,12),points=scalp.attributes.position;
    for(let i=0;i<points.count;i++){
      const x=points.getX(i),y=points.getY(i),z=points.getZ(i);
      const wave=.003*sin(x*11+z*2.7)*cos(y*8.6);
      points.setXYZ(i,.098*x,.101+.089*y+.032*max(0,z)+wave,.112*z-.016);
    }
    scalp.computeVertexNormals();
    mesh(scalp,new T.MeshStandardMaterial({color:hair,roughness:.82}),a.bones[4]);
    // The white lapels and small brass staff pin move with the chest.
    const lapel=new T.BufferGeometry();
    lapel.setAttribute("position",new T.Float32BufferAttribute([
      -.08,.19,.132,-.013,.177,.142,-.014,.055,.166,
       .08,.19,.132,.013,.177,.142,.014,.055,.166,
       .088,.10,.146,.119,.10,.146,.105,.067,.153
    ],3));
    lapel.setAttribute("color",new T.Float32BufferAttribute([
      .81,.78,.64,.76,.73,.68,.94,.88,.79,.81,.78,.64,.76,.73,.68,.94,.88,.79,
      .94,.66,.18,.94,.66,.18,.67,.39,.09
    ],3));
    lapel.computeVertexNormals();
    mesh(lapel,new T.MeshStandardMaterial({side:T.DoubleSide,vertexColors:true}),a.bones[2]);
  }
  // Exhibition guests only exist in this scene. They use the captured gait
  // without joining the list of patrols or participating in save data.
  function exhibition(){
    function add(role,style,tint,size,pace,path){
      const [x,z,wait,u,v]=path[0];
      const angle=Math.atan2(v-z,u-x);
      const p={x:x*42,y:z*42,angle,bodyAngle:angle,greeting:0};
      const a=addPerson(p,style);
      a.role=role;a.guest=true;
      a.root.scale.set(size,size,size);
      // Dye the fabric in the rest pose. Preserve portrait UVs, leather
      // webbing, steel hardware and skin tones.
      const {color,position,uv}=a.mesh.geometry.attributes;
      const dye=new T.Color(tint),c=new T.Color();
      for(let k=0;k<position.count;k++){
        if(uv.getX(k)>0||position.getY(k)<.93)continue;
        const finish=uv.getY(k);
        if(finish!==1&&finish!==7)continue;
        c.fromBufferAttribute(color,k);
        const lum=.3*c.r+.6*c.g+.1*c.b;
        if(lum<.025)continue;
        c.lerp(dye,.73).multiplyScalar(.77+min(.5,lum*2));
        color.setXYZ(k,c.r,c.g,c.b);
      }
      if(!pace)staff(a,guests.length);
      guests.push({p,a,path,pace,wait,index:0,turn:angle,velocity:0,watch:false,nod:0});
    }
    // A stop carries its position, dwell time and the object being viewed.
    if(indoor){
      add("juror","curator",0x293d54,.98,0,[[21,4.92,0,21,8]]);
      add("juror","curator",0x525545,.95,0,[[19.8,4.92,0,21,8]]);
      add("juror","curator",0x723e31,1.035,0,[[22.2,4.92,0,21,8]]);
      add("visitor","hunter",0x4c755c,.96,1.06,[
        [16.17,18.42,5,15,18],[16.19,16.9,.25,15,18],[13.31,13.54,.4,19,10],[17.75,10.69,7,19,10],
        [14.2,13.1,.2,15,18],[13.6,17.4,3,15,18],[15.74,16.32,.2,15,18]]);
      add("visitor","farmer",0x4e627d,1.04,.89,[
        [27.58,15.92,4,26.5,15],[28.42,17.7,.3,26,22],[25.87,22.07,6,21,14],
        [24.95,17.3,.3,26.5,15],[25.1,14.4,7,26.5,15],[27.83,13.58,1,26.5,15]]);
      if(!small)add("visitor","ranger",0x594a35,.93,.97,[
        [21.98,9.82,7,21,5.5],[23.09,12.85,1,26.5,15],[23.88,14.62,5,26.5,15],[22.75,9.1,3,21,5.5]]);
    }else{
      add("curator","curator",0x2d4062,1.01,0,[[36.78,5.81,0,35,8]]);
      add("visitor","farmer",0x68744c,.95,.93,[
        [16.04,20.05,6,17.2,18.75],[15.06,21.53,1,10,20],[14.58,18.85,6,17.2,18.75],[15.09,19.87,1,17.2,18.75]]);
      add("visitor","ranger",0x734c35,.98,1.07,[
        [28.18,13.1,3,26.45,11.86],[28.65,10.97,1,26.45,11.86],[28.67,7.99,7,30.1,6.7],
        [29.46,9.31,.2,26.45,11.86],[28.67,12.45,4,26.45,11.86]]);
      if(!small)add("visitor","hunter",0x457786,1.035,.85,[
        [31.43,7.82,5,30.1,6.7],[33.14,8.82,2,36.78,6.57],[35.96,8.2,7,36.78,6.57],[32.52,9.04,1,30.1,6.7]]);
    }
  }
  function visit(dt,player,reduced){
    for(const g of guests){
      const {p,path,pace}=g;
      const x=p.x/42,z=p.y/42;
      const dx=player.x/42-x,dz=player.y/42-z,gap=hypot(dx,dz);
      if(!g.watch && gap<(pace?2.45:3.85)){
        g.watch=true;g.nod=reduced?0:.8;
      }else if(gap>(pace?3.2:4.7))g.watch=false;
      g.nod=max(0,g.nod-dt);
      p.greeting=sin(PI*g.nod/.8)**2;
      if(pace && g.wait>0)g.wait=max(0,g.wait-dt);
      if(pace && g.wait===0){
        const next=(g.index+1)%path.length,[tx,tz,stay]=path[next];
        const d=hypot(tx-x,tz-z);
        if(d<.07){g.index=next;g.wait=stay;g.velocity=0}
        else{
          const heading=Math.atan2(tz-z,tx-x);
          g.turn+=clamp(Math.atan2(sin(heading-g.turn),cos(heading-g.turn)),-dt*3.1,dt*3.1);
          const speed=min(pace,Math.sqrt(2.4*d))*max(0,cos(g.turn-heading));
          g.velocity+=clamp(speed-g.velocity,-dt*2,dt*1.65);
          const step=min(d,dt*g.velocity);
          p.x+=cos(g.turn)*step*42;p.y+=sin(g.turn)*step*42;
        }
      }
      if(pace && gap<1.04 && gap>.001){
        // Yield without moving or blocking the protagonist.
        const d=min(dt*1.14,1.04-gap)*42/gap;
        const u=p.x-dx*d,v=p.y-dz*d;
        if(!paths?.blocked(u/42,v/42,x,z)){p.x=u;p.y=v}
      }
      const [, , ,u,v]=path[g.index];
      const resting=!pace||g.wait>0;
      const aim=resting?Math.atan2(v-z,u-x):g.turn;
      const look=g.watch?Math.atan2(dz,dx):aim+.1*sin(time*.89+u);
      const body=g.watch && resting?aim+.56*Math.atan2(sin(look-aim),cos(look-aim)):aim;
      p.bodyAngle+=clamp(Math.atan2(sin(body-p.bodyAngle),cos(body-p.bodyAngle)),-dt*2.7,dt*2.7);
      p.angle+=clamp(Math.atan2(sin(look-p.angle),cos(look-p.angle)),-dt*4,dt*4);
    }
  }
  // Keep the camera inside the hall, or on the public side of the facade.
  // With very little room behind the hunter, ease into a higher angle.
  function follow(x,z,s,c,arm,dt,reduced){
    const shoulder=clamp(w/h*.59,.26,1.04)*min(arm/4,1);
    const boom=arm*cos(incline),dx=c*shoulder+s*boom,dz=-s*shoulder+c*boom;
    let limit=1;
    if(indoor){
      if(dx>.001)limit=min(limit,(31.53-x)/dx);
      if(dx<-.001)limit=min(limit,(10.47-x)/dx);
      if(dz>.001)limit=min(limit,(27.53-z)/dz);
      if(dz<-.001)limit=min(limit,(1.24-z)/dz);
    }else if(world.id==="malse" && x+dx>24.46 && z+dz<5.13){
      limit=max(x<24.46 && dx>0?(24.46-x)/dx:0,z>5.13 && dz<0?(5.13-z)/dz:0);
    }
    limit=clamp(limit,0,1);
    const blend=reduced||!dt?1:1-Math.exp(-dt*7);
    armScale=min(limit,armScale+(limit-armScale)*blend);
    const cx=x+dx*armScale,cz=z+dz*armScale;
    const run=hypot(dx,dz)*armScale;
    const near=clamp((3.1-run)/2.75,0,1);
    const top=near*near*(3-2*near);
    // Raise the view over a vehicle crossing between camera and player.
    // The gameplay collision system continues to own the vehicle itself.
    let clearance=0;
    for(const [p] of machines){
      if(p.active===false)continue;
      const u=p.x/42-x,v=p.y/42-z;
      const along=(u*(cx-x)+v*(cz-z))/max(.01,run*run);
      if(along<=0||along>1.75)continue;
      const gap=hypot(u-(cx-x)*min(1,along),v-(cz-z)*min(1,along));
      const size=p.type==="car"?1.5:2.06;
      const weight=clamp((size+.6-gap)/.86,0,1)*clamp(along*4,0,1);
      clearance=max(clearance,weight*(p.type==="car"?1.53:3.08));
    }
    obstruction+=(clearance-obstruction)*(reduced||!dt?1:1-Math.exp(-dt*(clearance>obstruction?10:4)));
    const liftAim=top*3.16+obstruction;
    const y=max(land.ground(cx,cz)+.55,lift+1.27+armScale*arm*sin(incline)+liftAim);
    camera.position.set(cx,y,cz);
    const offset=shoulder*armScale;
    const lead=1.5-top*.46-min(.78,obstruction*.23);
    camera.lookAt(x+c*offset-s*lead,lift+1.15-.72*top,z-s*offset-c*lead);
    camera.updateMatrixWorld(true);
    return hypot(run,y-lift-1);
  }
  function exitTitle(){
    const r=world.runtime;
    if(indoor)return "Porota";
    if(world.id!=="malse")return world.exit.label;
    if(!r.registered)return "Registrace";
    if(r.bossDefeated)return "Vstup na výstavu";
    if(r.finalePlan==="secure")return "Vstup";
    return "Kontrola vzorku";
  }
  const stationNames=["Lupa","Fotoarchiv","Kniha nálezů"];
  function isStation(p){
    return world.id==="malse" && (Number.isInteger(p.station)||p.type==="paper") && p.special!=="certificate";
  }
  // A pair of shallow arcs straddles the next interaction. They are a
  // world-space mesh so cover, terrain and the actor's boots occlude them.
  function focusMark(){
    const geo=new T.BufferGeometry(),indices=[];
    const pos=new T.BufferAttribute(new Float32Array(2*2*15*3),3);
    for(let i=0;i<30;i++)if(i%15<14){
      const k=i*2;
      indices.push(k,k+1,k+2,k+2,k+1,k+3);
    }
    geo.setIndex(indices);geo.setAttribute("position",pos);
    const mark=mesh(geo,new T.MeshBasicMaterial({color:0xe9f9b9,transparent:true,opacity:.8,depthWrite:false,side:T.DoubleSide}));
    mark.frustumCulled=false;
    return (player,target,selected)=>{
      mark.visible=!!target&&!player.reach;
      if(!mark.visible)return;
      const a=target.x/42,b=target.y/42;
      const angle=Math.atan2(target.y-player.y,target.x-player.x);
      const r=target===world.exit?.94:target.needsFill?.69:target.type==="npc"?.48:.385;
      mark.material.color.setHex(selected?0xe9f9b9:0xffd88b);
      for(let j=0;j<30;j++){
        const d=(j%15-7)/7;
        const theta=angle+(j<15?1:-1)*PI*.5+d*.91;
        for(let side=0;side<2;side++){
          const radius=r+side*(.014+.037*(1-d*d));
          const x=a+cos(theta)*radius,z=b+sin(theta)*radius;
          pos.setXYZ(2*j+side,x,land.ground(x,z)+.023,z);
        }
      }
      pos.needsUpdate=true;
    };
  }
  // A fixed-size set of boot imprints. Sample the animated sole at contact,
  // then wrap a small grid over the ground. All steps share one draw call.
  function footprints(){
    if(indoor||world.id==="malse")return null;
    const capacity=24,cols=4,rows=7,count=cols*rows;
    const geo=new T.BufferGeometry(),indices=[];
    const pos=new T.BufferAttribute(new Float32Array(count*capacity*3),3);
    const uv=new T.BufferAttribute(new Float32Array(count*capacity*2),2);
    const stamp=new T.BufferAttribute(new Float32Array(count*capacity).fill(-100),1);
    for(let i=0;i<capacity;i++){
      for(let j=0;j<count;j++){
        const k=i*count+j;
        const x=j%cols,z=Math.floor(j/cols);
        uv.setXY(k,x/(cols-1),z/(rows-1));
        if(x<cols-1&&z<rows-1)indices.push(k,k+1,k+cols,k+1,k+cols,k+cols+1);
      }
    }
    geo.setIndex(indices);geo.setAttribute("position",pos);
    geo.setAttribute("uv",uv);geo.setAttribute("stamp",stamp);
    const age={value:0},heel=new T.Vector3(),toe=new T.Vector3();
    const mud=mesh(geo,new T.ShaderMaterial({
      uniforms:{age},depthWrite:false,transparent:true,side:T.DoubleSide,
      vertexShader:`
        uniform float age;attribute float stamp;varying vec3 sole;
        void main(){
          sole=vec3(uv*2.-1.,1.-smoothstep(6.,12.,age-stamp));
          gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec3 sole;
        void main(){
          vec2 p=sole.xy;
          float heel=length(vec2(p.x*1.41,(p.y+.52)*2.65));
          float toe=length(vec2(p.x*1.2,(p.y-.34)*1.58));
          float shape=1.-smoothstep(.76,1.,min(heel,toe));
          float tread=smoothstep(.22,.31,fract(p.y*6.-abs(p.x)*.44));
          gl_FragColor=vec4(.011,.005,.002,shape*sole.z*(.33+.36*tread));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }));
    mud.frustumCulled=false;mud.visible=false;
    const feet=[15,19].map(j=>({bone:hero.bones[j],down:false,x:0,z:0}));
    let next=0,end=-1;
    return (player,now,enabled)=>{
      age.value=now;
      mud.visible=enabled&&now<end;
      if(!enabled||!player.moving)return;
      for(const foot of feet){
        foot.bone.localToWorld(heel.set(0,-.081,-.063));
        foot.bone.localToWorld(toe.set(0,-.081,.19));
        const gap=min(heel.y-land.ground(heel.x,heel.z),toe.y-land.ground(toe.x,toe.z));
        if(gap>.055)foot.down=false;
        if(gap>.03||foot.down&&hypot(foot.x-heel.x,foot.z-heel.z)<.68)continue;
        foot.x=heel.x;foot.z=heel.z;foot.down=true;
        const angle=Math.atan2(toe.x-heel.x,toe.z-heel.z),cs=cos(angle),sn=sin(angle);
        for(let i=next*count;i<(next+1)*count;i++){
          const dx=(uv.getX(i)-.5)*.177,dz=uv.getY(i)*.351-.05;
          const x=foot.x+dx*cs+dz*sn,z=foot.z+dz*cs-dx*sn;
          pos.setXYZ(i,x,land.ground(x,z)+.009,z);
          stamp.setX(i,now);
        }
        next=(next+1)%capacity;end=now+12;mud.visible=true;
        pos.needsUpdate=stamp.needsUpdate=true;
      }
    };
  }
  // A low branch can reach the lens from a tree well outside the existing
  // trunk mask. Trim individual leaf cards along the camera sightline.
  function clearSightline(){
    for(const o of scene.children){
      if(!o.isInstancedMesh||!o.geometry.attributes.treeRoot||!o.material.alphaTest)continue;
      const mat=o.material,compile=mat.onBeforeCompile;
      // The oak atlas runs from the stem along X, spruce along Y.
      const axis=mat.customProgramCacheKey()==="oak"?0:1;
      mat.onBeforeCompile=function(shader,renderer){
        compile.call(this,shader,renderer);
        shader.vertexShader=shader.vertexShader.replace("#include <project_vertex>",`
          vec3 bough = instanceMatrix[${axis}].xyz;
          vec3 center = instanceMatrix[3].xyz + bough * .52;
          vec3 eye = cameraPosition - hunter - vec3(0.,1.,0.);
          float along = clamp(dot(cameraPosition-center,eye)/max(.01,dot(eye,eye)),0.,1.);
          vec3 gap = center - cameraPosition + eye*along;
          float widthAtEye = .69 + .61*length(bough);
          float limit2 = widthAtEye*widthAtEye;
          transformed *= smoothstep(.84*limit2,1.08*limit2,dot(gap,gap));
          #include <project_vertex>
        `);
      };
    }
  }
  function build(next,player){
    release();scene=new T.Scene();world=next;night=world.id==="besednice";
    yaw=0;distance=4.52;incline=.192;held=null;time=0;frameCount=0;oldYaw=0;
    indoor=world.id==="slavie";armScale=1;obstruction=0;
    const forest=world.id==="nesmen",city=world.id==="malse",morning=forest||world.id==="chlum";
    if(indoor){
      // A low, warm interior key below the ceiling, with no sky dome,
      // atmospheric scatter pass or outdoor reflection environment.
      source.set(-.31,.91,.26).normalize();
      scene.background=new T.Color(0x413326);
      scene.add(new T.HemisphereLight(0xffeed9,0xc0ad96,1.42));
      sun=new T.DirectionalLight(0xffe6bf,1.43);
      land=FieldHall(T,scene,world,merge);
      skyTick=river=places=null;
    }else{
      source.set(city?-.72:morning?-.31:-.49,night?.29:forest?.41:morning?.34:.54,-.94).normalize();
      skyTick=FieldSky(T,scene,texture(morning?"dawn":"sky"),source,night,morning,small);
      if(!software)scene.environment=texture("light");
      scene.environmentIntensity=night?.09:forest?.29:.335;
      scene.environmentRotation.y=1.65;
      scene.fog=new T.FogExp2(night?0x354763:forest?0xa9b8aa:morning?0xc5ac91:0xa7becb,night?.039:forest?.023:morning?.0104:.010);
      scene.add(new T.HemisphereLight(night?0x96baff:0xc9dfff,night?0x574439:0xa87a53,night?.68:forest?.98:1.04));
      sun=new T.DirectionalLight(night?0x91bbff:morning?0xffcb85:0xffe3b0,night?1.12:morning?5.7:3.85);
      land=FieldLand(T,scene,world,texture,small);
      clearSightline();
      const group=new T.Group();scene.add(group);
      places=FieldPlaces(T,group,world,land.ground,merge);
      river=city?FieldRiver(T,scene,texture,small):null;
    }
    sun.castShadow=true;
    const sc=sun.shadow.camera,extent=indoor?12:19;
    Object.assign(sc,{near:indoor?.15:.6,far:indoor?26:82,left:-extent,right:extent,top:extent,bottom:-extent});
    sun.shadow.mapSize.setScalar(small?1024:2048);sun.shadow.bias=-.00013;sun.shadow.normalBias=.022;sun.shadow.radius=1.38;
    scene.add(sun,sun.target);
    const fill=new T.DirectionalLight(night?0x92bdfa:0xc2dcff,indoor?.42:night?.66:.815);
    fill.position.set(.56,.37,1);scene.add(fill);
    paths=window.FieldPaths?.(world,land.trunks);
    beam=torch=null;
    if(night){
      for(const p of world.props.filter(p=>p.type==="lamp")){
        const lamp=new T.PointLight(0xffac54,64,11,2);lamp.position.set(p.x/42,3,p.y/42);scene.add(lamp);
      }
      torch=new T.SpotLight(0xffcc79,39,7.3,.51,.5,1.58);scene.add(torch,torch.target);
      beam=new T.SpotLight(0xffe7ba,22,10,.53,.74,1.65);scene.add(beam,beam.target);
    }
    hero=addPerson(player,"hunter");
    steps=footprints();
    if(city||indoor)exhibition();
    for(const p of [...world.props,...world.patrols]){
      if(["tractor","car","excavator"].includes(p.type)){
        const root=new T.Group();scene.add(root);
        machines.set(p,{root,animate:FieldMotors(T,root,p.type,merge)});
      }else if(world.patrols.includes(p))addPerson(p,p.type);
    }
    ring=indoor?null:scanner(land.terrain.material);route=focusMark();
    lift=ground(player);
  }
  const ground=o=>land.ground(o.x/42,o.y/42);
  // A glassy olive body with sculpted ridges and pitted faces. Keeping this
  // opaque and varying the inner tint avoids a second transmission pass.
  function glass(o,parent){
    const geometry=new T.IcosahedronGeometry(1,small?5:9);
    const pos=geometry.attributes.position;
    const seed=o.x*.79+o.y*.51;
    const color=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);
      const rib=sin(x*15+z*13+2*cos(y*5+seed))*sin(z*19-x*8+y*7);
      const pocket=sin(y*13+z*11+seed)*sin(x*28-z*5)*sin(z*20+x*16);
      const r=1+.184*sin(x*3+y*2+seed)*cos(z*4)+.138*rib+.14*pocket;
      pos.setXYZ(i,x*r+.11*y*y,(y+.09*x)*r,z*r);
      const glow=.68+.54*rib+.26*pocket;
      color.set([.17*glow,.48*glow,.027*glow],i*3);
    }
    geometry.setAttribute("color",new T.BufferAttribute(color,3));
    geometry.computeVertexNormals();
    const mat=new T.MeshStandardMaterial({vertexColors:true,metalness:.18,roughness:.173,envMapIntensity:1.55});
    mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace("#include <opaque_fragment>",`
        float edge=pow(1.-abs(dot(normal,normalize(vViewPosition))),2.1);
        outgoingLight+=diffuseColor.rgb*(.25+edge*1.65)+vec3(.11,.29,.036)*edge;
        #include <opaque_fragment>`);
    };
    const stone=mesh(geometry,mat,parent);
    stone.castShadow=stone.receiveShadow=true;
    stone.scale.set(.143,.075,.096);stone.position.y=.068;
    stone.rotation.set(.21,seed,.23);
  }
  function documentModel(o,parent){
    const certified=o.special==="certificate";
    const geo=new T.BoxGeometry(.4,.026,.29);
    const folder=mesh(geo,new T.MeshStandardMaterial({color:certified?0x9d5530:0xc49150,roughness:.87}),parent);
    folder.castShadow=true;folder.position.y=.035;folder.rotation.y=o.x*.026;
    const pieces=[];
    for(const [x,z,len] of [[-.037,-.07,.145],[.013,-.012,.244],[.013,.018,.244],[-.018,.048,.182]]){
      const line=new T.BoxGeometry(len,.002,.009);line.translate(x,.024,z);pieces.push(line);
    }
    const ink=mesh(merge(pieces),new T.MeshStandardMaterial({color:0x5d5743}),folder);
    pieces.forEach(geo=>geo.dispose());
    const page=mesh(new T.BoxGeometry(.336,.009,.246),new T.MeshStandardMaterial({color:0xe8ddbb,roughness:.96}),folder);
    page.position.y=.018;
    ink.rotation.y=page.rotation.y=.122;
    const seal=mesh(new T.CylinderGeometry(.026,.026,.005,16),new T.MeshStandardMaterial({color:certified?0x9b2b1c:0x406149}),page);
    seal.position.set(.103,.005,.079);
  }
  function prospect(o,parent){
    const geometry=new T.SphereGeometry(1,34,16,0,PI*2,0,PI*.5);
    const pos=geometry.attributes.position,colors=new Float32Array(pos.count*3);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),r=hypot(x,z);
      const edge=sin(x*24+o.x)*cos(z*21)*.14+sin(x*64+z*34)*.06;
      const a=x*(.51+edge*.21),b=z*(.44+edge*.26);
      const y=land.ground(o.x/42+a,o.y/42+b)-ground(o);
      const mound=Math.exp(-((r-.736)**2)*42);
      const dark=.14+.72*mound+.35*edge;
      colors.set([dark,dark,dark],i*3);
      pos.setXYZ(i,a,y+.018+mound*(.141+.32*edge)-.05*max(0,r-.85)*5,b);
    }
    geometry.setAttribute("color",new T.BufferAttribute(colors,3));geometry.computeVertexNormals();
    const pile=mesh(geometry,new T.MeshStandardMaterial({map:texture("field"),vertexColors:true,roughness:.97}),parent);
    pile.receiveShadow=pile.castShadow=true;
  }
  function marker(o){
    const group=new T.Group();scene.add(group);
    const paper=o.type==="paper",pit=o.type==="hole"||o.needsFill||o.special==="hedgehog",exit=o===world.exit;
    if(!exit){
      if(paper)documentModel(o,group);
      else if(pit)prospect(o,group);
      else glass(o,group);
    }
    const halo=circle(exit?0xccff82:paper||pit?0xffdb89:0xe1ffa2,exit?.92:pit?.63:.28);
    // Conform the fine locator line to the same triangles that drive foot IK.
    const pos=halo.geometry.attributes.position;
    for(let i=0;i<pos.count;i++)pos.setZ(i,land.ground(o.x/42+pos.getX(i),o.y/42-pos.getY(i))-ground(o)+.026);
    const item={group,halo};objects.set(o,item);return item;
  }
  // Shade the actual terrain instead of sending a flat disc through furrows.
  function scanner(mat){
    const sweep={value:new T.Vector4(0,0,0,0)},prepare=mat.onBeforeCompile;
    mat.onBeforeCompile=function(shader,gl){
      prepare.call(this,shader,gl);
      shader.uniforms.sweep=sweep;
      shader.fragmentShader="uniform vec4 sweep;\n"+shader.fragmentShader.replace("#include <opaque_fragment>",`
        if(sweep.w>0.){
          float offset=sweep.z-length(vMapUv-sweep.xy);
          float rim=1.-smoothstep(.012,.054,abs(offset));
          float wake=smoothstep(-.05,.03,offset)*exp(-abs(offset)*4.8);
          outgoingLight+=sweep.w*vec3(.69,.94,.33)*(rim*.92+.27*wake);
        }
        #include <opaque_fragment>`);
    };
    return sweep.value;
  }
  function project(o,height=0){
    v.set(o.x/42,ground(o)+height,o.y/42).project(camera);
    if(v.z< -1||v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.14)return null;
    return {x:(1+v.x)*w*.5,y:(1-v.y)*h*.5};
  }
  function record(o,title,color,y,draw,top){
    const p=project(o,y),feet=project(o,.06)||(o.type==="case"&&project(o,1.7));
    if(!p&&!feet)return;
    const spot=p||feet;
    if(spot.x<0||spot.x>w||spot.y<0||spot.y>h)return;
    if(title&&p&&draw){
      const half=max(28,title.length*4+10);
      p.x=clamp(p.x,half,w-half);
      if(indoor||world.id==="malse"){
        for(let i=0;i<hits.length;i++){
          const overlap=hits.find(q=>Math.abs(q.x-p.x)<q.width+half && Math.abs(q.y-p.y)<23);
          if(!overlap)break;
          p.y=overlap.y-24;
        }
      }
      draw(title,p.x,p.y,color);
    }
    hits.push({ref:o,x:spot.x,y:spot.y,end:feet?.y||spot.y,r:top?24:21,width:title?max(28,title.length*4+10):22});
  }
  function frame({world:next,player,mode,prefs,viewport,ctx,nearest,waypoint,scanPulse,radius,orbitKey,reducedMotion,goal,label}){
    if(next!==world){ready=false;build(next,player)}
    const paused=mode!=="playing";
    if(paused&&ready&&last>0&&frameCount>2&&viewport.w===w&&viewport.h===h)return;
    const now=performance.now(),playing=mode==="playing"&&ready,elapsed=frameCount?(now-last)*.001:0,dt=playing?clamp(elapsed,0,.14):0;
    if(playing&&ready&&elapsed<.5&&frameCount>22){
      sample+=elapsed;samples++;
      if(samples>=48){
        slow=sample/samples;
        scale=clamp(scale*(slow>.046?.86:slow<.025?1.06:1),.64,1);samples=sample=0;
      }
    }
    last=now;frameCount++;time+=dt;
    const fx=prefs.fx&&!reducedMotion,t=fx?time:0;
    w=viewport.w;h=viewport.h;
    if(!Array.from(cache.values()).every(map=>!!map.image))return;
    const density=lens&&prefs.fx&&!small?max(1.25,viewport.dpr):viewport.dpr;
    const ratio=min(density,Math.sqrt((software?244000:small?980000:2090000)/(w*h)))*scale;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    camera.aspect=w/h;camera.fov=clamp(57+(1.35-camera.aspect)*10,56,70);
    camera.updateProjectionMatrix();yaw+=orbitKey*dt*1.98;
    const x=player.x/42,z=player.y/42,g=ground(player),s=sin(yaw),c=cos(yaw);
    lift+=(g-lift)*(reducedMotion||Math.abs(g-lift)>.6?1:1-Math.exp(-dt*13));
    const focus=follow(x,z,s,c,distance+(w<h?.74:0),dt,reducedMotion);
    point.set(x,g,z);
    land.tick(t,point,camera);skyTick?.(t,point,fx);places?.(t,camera,point);river?.(t,camera);
    sun.target.position.set(Math.round(x*8)/8,0,Math.round(z*8)/8);
    sun.position.copy(sun.target.position).addScaledVector(source,indoor?8.3:38);
    if(beam){
      const observer=world.rival?.active?world.rival:world.patrols[0];
      const ox=observer.x/42,oz=observer.y/42;
      torch.position.set(ox,ground(observer)+1.54,oz);
      torch.target.position.set(ox+3.46*cos(observer.angle),ground(observer),oz+3.46*sin(observer.angle));
      torch.intensity=observer.stunTimer>0?0:observer.seesPlayer?61:38;
      beam.position.set(x,g+1.62,z);
      beam.target.position.set(x+4*cos(player.angle),g,z+4*sin(player.angle));
    }
    renderer.toneMappingExposure=indoor?1.04:night?1.23:1.1;
    renderer.shadowMap.enabled=prefs.fx&&!software;
    visit(dt,player,reducedMotion);
    for(const p of world.props)if(p.type==="npc"&&!cast.has(p))addPerson(p,p.arrivalFranta?"franta":p.role==="owner"?"ranger":"farmer");
    if(world.rival?.active&&!cast.has(world.rival))addPerson(world.rival,world.rival.name);
    for(const [p,a] of cast){
      const hiddenDouble=p.arrivalFranta&&world.rival?.active&&world.rival.name==="franta";
      const visible=a.guest||p===player||!hiddenDouble&&p.active!==false&&(world.rival===p||world.props.includes(p)||world.patrols.includes(p));
      a.root.visible=a.shade.visible=visible;
      if(!visible)continue;
      a.root.position.set(p.x/42,ground(p),p.y/42);a.root.rotation.y=PI/2-(p.bodyAngle??p.angle??0);
      a.shade.position.copy(a.root.position);a.shade.position.y+=.027;
      a.animate(dt,time,land.ground);
      if(a.guest){
        // No visitor should fill the image if the camera turns through them.
        const nearEye=a.root.position.distanceToSquared(camera.position)<4.4;
        a.mesh.visible=!(nearEye&&hypot(p.x/42-camera.position.x,p.y/42-camera.position.z)<.55);
        a.mesh.castShadow=a.mesh.visible&&!small;
      }
    }
    steps?.(player,time,prefs.fx);
    for(const [p,m] of machines){
      m.root.visible=p.active!==false;
      if(m.root.visible)m.animate(p,time,land.ground);
    }
    for(const m of objects.values())m.group.visible=m.halo.visible=false;
    const r=world.runtime;
    const targets=[...world.items.filter(p=>p.active&&!p.hidden&&(!isStation(p)||r.registered)),
      ...world.hotspots.filter(p=>p.active&&p.revealed)];
    if(indoor||goal||world.id==="malse"&&r.certificateRecovered)targets.push(world.exit);
    if(held&&player.reach>.4&&!targets.includes(held))targets.push(held);else if(!player.reach||player.reach<=.4)held=null;
    for(const p of targets){
      if(indoor||isStation(p))continue;
      const a=objects.get(p)||marker(p);
      a.group.visible=true;a.halo.visible=p!==held;
      a.group.position.set(p.x/42,ground(p),p.y/42);
      a.halo.position.copy(a.group.position);
      a.halo.material.opacity=nearest?.ref===p ? .87 : .5+.16*cos(t*4);
    }
    while(hazards.length<world.hazards.length)hazards.push(mesh(new T.DodecahedronGeometry(.15),new T.MeshStandardMaterial({color:0x875838,emissive:0x47180b})));
    hazards.forEach((m,i)=>{
      const p=world.hazards[i];m.visible=!!p;if(!p)return;
      m.position.set(p.x/42,ground(p)+.82,p.y/42);m.rotation.x=time*6;
    });
    ring?.set(x,-z,scanPulse*radius/42,scanPulse>0&&!reducedMotion?1-scanPulse**3:0);
    const candidate=nearest?.ref;
    const nearby=!indoor&&candidate&&!isStation(candidate)&&candidate!==world.exit?candidate:null;
    route(player,indoor?null:waypoint?.target||nearby,!!nearby);
    renderer.info.reset();
    const pan=fx?clamp((yaw-oldYaw)*w*.09,-4,4):0;oldYaw=yaw;
    cinematic=!!(!indoor&&lens&&renderer.shadowMap.enabled);
    if(cinematic)lens(scene,sun,night,world.id==="nesmen",width,height,pan,focus);
    else renderer.render(scene,camera);
    ready=Array.from(cache.values()).every(map=>!!map.image);
    hits=[];
    for(const p of targets){
      if(p===held)continue;
      if(p.type==="case"){
        const filled=!!r.slots?.[p.slot];
        record(p,p.label,filled?"#bce3a2":"#ffda87",2.15,label,true);
        continue;
      }
      if(isStation(p)){
        const station=p.station??world.items.filter(isStation).indexOf(p);
        record(p,stationNames[station]||p.label,"#f7d888",1.82,label,true);
        continue;
      }
      const title=p===world.exit?exitTitle():p.type==="paper"?(p.special==="certificate"?"Certifikáty":"Indicie"):p.type==="clue"?"Stopa":p.type==="hole"?"Zahrabat":p.needsFill?"Profil":p.special==="hedgehog"?"Ježkový profil":"";
      record(p,title,"#fcdf97",p===world.exit?(indoor?2.36:1.48):.61,label);
      if(!title){
        const q=project(p,.14);if(!q)continue;
        ctx.save();ctx.translate(q.x,q.y);
        const intensity=fx?.42+.56*Math.pow(.5+.5*cos(t*3+p.x),3):.62;
        const shine=ctx.createRadialGradient(0,0,0,0,0,22);
        shine.addColorStop(0,"#eeffd6");shine.addColorStop(.14,"#d4ff7399");shine.addColorStop(1,"#add75500");
        ctx.globalAlpha=intensity;ctx.fillStyle=shine;ctx.fillRect(-22,-22,44,44);
        ctx.fillStyle="#ffffdf";ctx.fillRect(-6,-.65,12,1.3);ctx.fillRect(-.65,-9,1.3,18);
        ctx.globalAlpha=1;
        ctx.translate(0,-29+sin(t*3)*1.5);ctx.rotate(PI/4);
        ctx.fillStyle="#1d2917b3";ctx.fillRect(-5,-5,10,10);
        ctx.strokeStyle="#e3ffa3";ctx.lineWidth=1.6;ctx.strokeRect(-5,-5,10,10);
        ctx.fillStyle="#e3ffa3";ctx.fillRect(-2,-2,4,4);ctx.restore();
      }
    }
    for(const [p,a] of cast)if(a.root.visible&&!a.guest&&p!==player){
      const rival=p===world.rival;
      const title=rival?(p.stunTimer>0?"Chyť ho!":p.name==="karel"?"Karel":"Franta"):p.type==="npc"&&!p.used?p.name:p.seesPlayer?"Pozor!":"";
      if(title)record(p,title,rival||p.seesPlayer?"#ffaf84":"#ffe6a9",2.08,label,true);
    }
    for(const [p,m] of machines)if(m.root.visible&&p.type!=="excavator"&&hypot(p.x-player.x,p.y-player.y)<270){
      const q=project(p,p.type==="tractor"?3.27:1.91);
      if(q)label("Pozor!",q.x,q.y,"#ffbe87");
    }
    record(player,"","",1.82,null,true);
  }
  return {
    frame,loading:w=>w!==world||!ready,get yaw(){return yaw},
    orbit(dx,dy){yaw+=dx;incline=clamp(incline+dy,-.105,1.32)},
    zoom(d){distance=clamp(distance+d,2.52,8.65)},
    center(p){yaw=-PI/2-p.angle;incline=.192;distance=4.52},
    collect(o){held=!isStation(o)&&!indoor?o:null},
    steer(p,wp){return paths?.steer(p,wp)||wp.target},
    blocked(x,y,p){
      if(paths)return paths.blocked(x/42,y/42,p.x/42,p.y/42);
      x/=42;y/=42;
      if(world.id==="malse"&&x>24.65&&y<5.16&&!(p.y/42<5.16&&p.x/42>24.65))return true;
      return land.trunks.some(t=>hypot(t.x-x,t.z-y)<t.r&&hypot(t.x-p.x/42,t.z-p.y/42)>hypot(t.x-x,t.z-y));
    },
    pick(x,y){
      const hit=hits.find(q=>Math.abs(x-q.x)<q.width&&y>=q.y-17&&y<=q.end+q.r);
      if(hit)return {target:hit.ref,ref:hit.ref};
      ray.setFromCamera(ndc.set(x*2/w-1,1-y*2/h),camera);
      const point=ray.intersectObject(land.terrain,false)[0]?.point;
      if(!point)return null;
      if(indoor)return {target:{x:42*clamp(point.x,11.3,30.7),y:42*clamp(point.z,4.55,27.4)}};
      return {target:{x:clamp(point.x*42,world.id==="malse"?356:25,1775),y:clamp(point.z*42,world.id==="besednice"?125:25,1175)}};
    },
    info(){
      return {active:true,ready,cinematic,scale,level:world.id,frame:frameCount,yaw,incline,distance,slow,
        camera:camera.position.toArray(),player:hero.root.position.toArray(),faces:renderer.info.render.triangles,
        calls:renderer.info.render.calls,bones:hero.bones.map(b=>b.quaternion.toArray()),
        people:[...cast.values()].filter(a=>a.root.visible).map(a=>a.role),motors:[...machines.keys()].map(p=>p.type),
        hits:hits.map(({ref,x,y,end})=>({kind:ref===world.exit?"exit":ref.type||ref.name||"hunter",x,y,end})),trees:land.trunks.length};
    }
  };
};
