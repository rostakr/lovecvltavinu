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
      float scatter=pow(max(0.,dot(normalize(vAir),vec3(-.69,.36,-.63))),6.);
      float haze=exp(-abs(cameraPosition.y+vAir.y-.5)*.49);
      float skyDepth=distanceAir*fogDensity*(.86+.28*haze);
      float veil=1.-exp(-skyDepth*skyDepth);
      float warmth=smoothstep(.35,.68,fogColor.r);
      vec3 air=fogColor+vec3(.23,.095,-.024)*warmth*scatter;
      gl_FragColor.rgb=mix(gl_FragColor.rgb,air,veil);
      gl_FragColor.rgb+=vec3(.39,.24,.085)*scatter*warmth*smoothstep(0.,22.,distanceAir);
    #endif`;
  let oldYaw=0;
  let time=0,last=0,frameCount=0,yaw=0,incline=.229,distance=5.28,lift=0,held=null;
  let w=1,h=1,scale=1,sample=0,samples=0,slow=0,hits=[],ready=false;
  const cast=new Map(),machines=new Map(),objects=new Map(),hazards=[];
  const point=new T.Vector3(),v=new T.Vector3(),tmp=new T.Vector3();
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
    cast.clear();machines.clear();objects.clear();hazards.length=0;hits=[];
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
  function build(next,player){
    release();scene=new T.Scene();world=next;night=world.id==="besednice";
    yaw=0;distance=5.28;incline=.229;held=null;time=0;frameCount=0;
    const forest=world.id==="nesmen",city=world.id==="malse",sky=texture("sky");
    scene.background=sky;
    if(!software)scene.environment=texture("light");
    scene.backgroundIntensity=night?.039:1.04;scene.environmentIntensity=night?.14:.41;
    scene.backgroundRotation.y=scene.environmentRotation.y=1.65;
    scene.fog=new T.FogExp2(night?0x354763:forest?0x9cae9c:0xabc0ce,night?.037:forest?.031:.013);
    scene.add(new T.HemisphereLight(night?0x96baff:0xe4eeff,night?0x574439:0xbb9475,night?.87:1.57));
    sun=new T.DirectionalLight(night?0x91bbff:0xffdfae,night?.97:2.52);
    sun.castShadow=true;
    const sc=sun.shadow.camera;
    Object.assign(sc,{near:.6,far:69,left:-15,right:15,top:15,bottom:-15});
    sun.shadow.mapSize.setScalar(small?1024:2048);sun.shadow.bias=-.00023;sun.shadow.normalBias=.027;
    scene.add(sun,sun.target);
    const fill=new T.DirectionalLight(night?0x92bdfa:0xc2dcff,night?.62:.87);
    fill.position.set(1,.51,1);scene.add(fill);
    land=FieldLand(T,scene,world,texture,small);
    paths=window.FieldPaths?.(world,land.trunks);
    const group=new T.Group();scene.add(group);
    places=FieldPlaces(T,group,world,land.ground,merge);
    river=city?FieldRiver(T,scene,texture,small):null;
    beam=torch=null;
    if(night){
      for(const p of world.props.filter(p=>p.type==="lamp")){
        const lamp=new T.PointLight(0xffac54,64,11,2);lamp.position.set(p.x/42,3,p.y/42);scene.add(lamp);
      }
      torch=new T.SpotLight(0xffcc79,39,7.3,.51,.5,1.58);scene.add(torch,torch.target);
      beam=new T.SpotLight(0xffe7ba,22,10,.53,.74,1.65);scene.add(beam,beam.target);
    }
    hero=addPerson(player,"hunter");
    for(const p of [...world.props,...world.patrols]){
      if(["tractor","car","excavator"].includes(p.type)){
        const root=new T.Group();scene.add(root);
        machines.set(p,{root,animate:FieldMotors(T,root,p.type,merge)});
      }else if(world.patrols.includes(p))addPerson(p,p.type);
    }
    ring=circle(0xc9ff9a,1);route=circle(0xfde5a6,.29);
    lift=ground(player);
  }
  const ground=o=>land.ground(o.x/42,o.y/42);
  function marker(o){
    const group=new T.Group();scene.add(group);
    const paper=o.type==="paper",hole=o.type==="hole",pit=hole||o.needsFill||o.special==="hedgehog",exit=o===world.exit;
    if(!exit){
      const shape=paper?new T.BoxGeometry(.4,.046,.31):new T.DodecahedronGeometry(1,pit?1:0);
      const mat=new T.MeshStandardMaterial({color:paper?0xd4a753:pit?0x462e19:0x79ab42,roughness:paper?.81:pit?.97:.24,metalness:pit?0:.18,emissive:pit?0:paper?0x20180b:0x173b05});
      const obj=mesh(shape,mat,group);obj.position.y=paper?.055:pit?.04:.09;
      if(!paper)obj.scale.set(pit?.52:.138,pit?.12:.087,pit?.42:.089);
      obj.castShadow=true;
      if(paper)mesh(new T.BoxGeometry(.334,.01,.25),new T.MeshStandardMaterial({color:0xeae3cb}),group).position.y=.084;
      obj.rotation.y=o.x*.026;
    }
    const halo=circle(exit?0xccff82:paper||pit?0xffdb89:0xd2ff8a,exit?.92:pit?.63:.32);
    const item={group,halo};objects.set(o,item);return item;
  }
  function project(o,height=0){
    v.set(o.x/42,ground(o)+height,o.y/42).project(camera);
    if(v.z< -1||v.z>1||Math.abs(v.x)>1.1||Math.abs(v.y)>1.14)return null;
    return {x:(1+v.x)*w*.5,y:(1-v.y)*h*.5};
  }
  function record(o,title,color,y,draw,top){
    const p=project(o,y),feet=project(o,.06);
    if(!p&&!feet)return;
    const spot=p||feet;
    if(spot.x<0||spot.x>w||spot.y<0||spot.y>h)return;
    if(title&&p&&draw)draw(title,clamp(p.x,52,w-52),p.y,color);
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
    const ratio=min(viewport.dpr,Math.sqrt((software?244000:small?980000:2090000)/(w*h)))*scale;
    const width=Math.round(w*ratio),height=Math.round(h*ratio);
    if(canvas.width!==width||canvas.height!==height)renderer.setSize(width,height,false);
    camera.aspect=w/h;camera.fov=clamp(57+(1.35-camera.aspect)*10,56,70);
    camera.updateProjectionMatrix();yaw+=orbitKey*dt*1.98;
    const x=player.x/42,z=player.y/42,g=ground(player),s=sin(yaw),c=cos(yaw);
    lift+=(g-lift)*(reducedMotion||Math.abs(g-lift)>.6?1:1-Math.exp(-dt*13));
    const arm=distance+(w<h?.47:0);
    let boom=arm*cos(incline);
    if(world.id==="malse"&&x+s*boom>24&&z+c*boom<5.4&&c<0)boom=max(.5,(z-5.4)/-c);
    const cx=x+s*boom,cz=z+c*boom;
    camera.position.set(cx,max(land.ground(cx,cz)+.37,lift+1.23+arm*sin(incline)),cz);
    camera.lookAt(x-s*1.5,lift+1.01,z-c*1.5);camera.updateMatrixWorld(true);
    point.set(x,g,z);land.tick(t,point);places?.(t,camera);river?.(t,camera);
    sun.target.position.set(Math.round(x*8)/8,0,Math.round(z*8)/8);
    sun.position.copy(sun.target.position).add(tmp.set(-16,18,-13));
    if(beam){
      const observer=world.rival?.active?world.rival:world.patrols[0];
      const ox=observer.x/42,oz=observer.y/42;
      torch.position.set(ox,ground(observer)+1.54,oz);
      torch.target.position.set(ox+3.46*cos(observer.angle),ground(observer),oz+3.46*sin(observer.angle));
      torch.intensity=observer.stunTimer>0?0:observer.seesPlayer?61:38;
      beam.position.set(x,g+1.62,z);
      beam.target.position.set(x+4*cos(player.angle),g,z+4*sin(player.angle));
    }
    renderer.toneMappingExposure=night?1.26:1.17;
    renderer.shadowMap.enabled=prefs.fx&&!software;
    for(const p of world.props)if(p.type==="npc"&&!cast.has(p))addPerson(p,p.arrivalFranta?"franta":p.role==="owner"?"ranger":"farmer");
    if(world.rival?.active&&!cast.has(world.rival))addPerson(world.rival,world.rival.name);
    for(const [p,a] of cast){
      const visible=p===player||p.active!==false&&(world.rival===p||world.props.includes(p)||world.patrols.includes(p));
      a.root.visible=a.shade.visible=visible;
      if(!visible)continue;
      a.root.position.set(p.x/42,ground(p),p.y/42);a.root.rotation.y=PI/2-(p.bodyAngle??p.angle??0);
      a.shade.position.copy(a.root.position);a.shade.position.y+=.027;
      a.animate(dt,time,land.ground);
    }
    for(const [p,m] of machines){
      m.root.visible=p.active!==false;
      if(m.root.visible)m.animate(p,time,land.ground);
    }
    for(const m of objects.values())m.group.visible=m.halo.visible=false;
    const targets=[...world.items.filter(p=>p.active&&!p.hidden),...world.hotspots.filter(p=>p.active&&p.revealed)];
    if(goal||world.id==="malse"&&world.runtime.certificateRecovered)targets.push(world.exit);
    if(held&&player.reach>.4&&!targets.includes(held))targets.push(held);else if(!player.reach||player.reach<=.4)held=null;
    for(const p of targets){
      const a=objects.get(p)||marker(p);
      a.group.visible=true;a.halo.visible=p!==held;
      a.group.position.set(p.x/42,ground(p),p.y/42);
      a.halo.position.copy(a.group.position);a.halo.position.y+=.068;
      a.halo.material.opacity=.68+.25*cos(t*4);
    }
    while(hazards.length<world.hazards.length)hazards.push(mesh(new T.DodecahedronGeometry(.15),new T.MeshStandardMaterial({color:0x875838,emissive:0x47180b})));
    hazards.forEach((m,i)=>{
      const p=world.hazards[i];m.visible=!!p;if(!p)return;
      m.position.set(p.x/42,ground(p)+.82,p.y/42);m.rotation.x=time*6;
    });
    ring.visible=scanPulse>0;
    if(ring.visible){ring.scale.setScalar(scanPulse*radius/42);ring.material.opacity=1-scanPulse;ring.position.set(x,g+.115,z)}
    route.visible=!!waypoint;
    if(route.visible){const p=waypoint.target;route.position.set(p.x/42,ground(p)+.084,p.y/42)}
    renderer.render(scene,camera);
    // Keep tooltips sharp. A short directional shutter during rapid pans
    // uses the current GPU buffer before it is handed to the compositor.
    const delta=clamp((yaw-oldYaw)*w*.12,-9,9);oldYaw=yaw;
    if(fx&&Math.abs(delta)>1&&!software){
      ctx.save();ctx.globalAlpha=.12;ctx.drawImage(canvas,delta,0,w,h);ctx.restore();
    }
    if(fx&&!night){
      const lux=clamp(.65*cos(yaw)+.72*sin(yaw),0,1);
      const sunX=w*.5+(.65*sin(yaw)-.72*cos(yaw))*h*.82;
      const grad=ctx.createRadialGradient(sunX,0,0,sunX,0,h*.88);
      grad.addColorStop(0,"rgba(255,220,159,"+lux*.3+")");grad.addColorStop(.55,"rgba(255,226,164,"+lux*.069+")");grad.addColorStop(1,"rgba(255,231,173,0)");
      ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
    }
    ready=Array.from(cache.values()).every(map=>!!map.image);
    hits=[];
    for(const p of targets){
      if(p===held)continue;
      const title=p===world.exit?p.label:p.type==="paper"?(p.special==="certificate"?"Certifikáty":"Indicie"):p.type==="clue"?"Stopa":p.type==="hole"?"Zahrabat":p.needsFill?"Profil":p.special==="hedgehog"?"Ježkový profil":"";
      record(p,title,"#fcdf97",p===world.exit?1.48:.61,label);
      if(!title){
        const q=project(p,.41);if(!q)continue;
        ctx.save();ctx.translate(q.x,q.y+sin(t*3)*2);ctx.beginPath();
        ctx.moveTo(-5,-4);ctx.lineTo(0,3);ctx.lineTo(5,-4);
        ctx.strokeStyle="#11260b";ctx.lineWidth=5;ctx.stroke();
        ctx.strokeStyle="#d8ff9a";ctx.lineWidth=2.7;ctx.stroke();ctx.restore();
      }
    }
    for(const [p,a] of cast)if(a.root.visible&&p!==player){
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
    center(p){yaw=-PI/2-p.angle;incline=.229;distance=5.28},
    collect(o){held=o},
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
      return {target:{x:clamp(point.x*42,world.id==="malse"?356:25,1775),y:clamp(point.z*42,world.id==="besednice"?125:25,1175)}};
    },
    info(){
      return {active:true,ready,level:world.id,frame:frameCount,yaw,incline,distance,slow,
        camera:camera.position.toArray(),player:hero.root.position.toArray(),faces:renderer.info.render.triangles,
        calls:renderer.info.render.calls,bones:hero.bones.map(b=>b.quaternion.toArray()),
        people:[...cast.values()].filter(a=>a.root.visible).map(a=>a.role),motors:[...machines.keys()].map(p=>p.type),
        hits:hits.map(({ref,x,y,end})=>({kind:ref.type||ref.name||"hunter",x,y,end})),trees:land.trunks.length};
    }
  };
};
