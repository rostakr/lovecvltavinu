// South Bohemia in metres. Heights, surface masks, actor contacts and ray hits
// share a sampled ground grid, including the lip of each excavation.
window.FieldLand=function(T,scene,world,texture,small){
  const city=world.id==="malse",mine=world.id==="besednice",field=world.id==="chlum",forest=world.id==="nesmen";
  let seed=8147+world.id.charCodeAt(0);
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {sin,cos,hypot,floor,max,min,PI}=Math,tau=PI*2;
  const smooth=(x)=>x*x*(3-2*x),clamp=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
  const hash=Float32Array.from({length:65536},random);
  function n(x,z){
    const i=floor(x),j=floor(z),u=smooth(x-i),v=smooth(z-j),k=i+j*256;
    return mix(mix(hash[k&65535],hash[k+1&65535],u),mix(hash[k+256&65535],hash[k+257&65535],u),v);
  }
  const banks=world.props.filter(p=>["minepit","earthbank","sandpit","sandmound","soilheap"].includes(p.type)).map(p=>({
    x:p.x/42,z:p.y/42,r:(p.w/76||p.scale),h:(p.w?-1:1)*(mine?.62:field?.15:.34)
  }));
  function relief(x,z){
    if(city)return 0;
    const edge=max(0,-x,x-43,-z,z-29);
    const rain=n(x*.12,z*.12)*.75+n(x*.43,z*.43)*.23+n(x*1.52,z*1.52)*.066;
    let h=(rain-.5)*(field?.71:mine?1.12:1.04)+.048*sin(.52*x+z*.37);
    if(field)h+=.059*sin(9.8*(z+x*.286)+rain*2);
    for(const b of banks){
      const d=((x-b.x)**2+1.6*(z-b.z)**2)/(b.r*b.r);
      if(d<1)h+=b.h*(1-d)**2;
    }
    const ridge=1-Math.abs(2*n(x*.018+rain*.08,z*.019)-1);
    return h+smooth(clamp((edge-10)/75))*(ridge**2*9+rain*2+n(x*.036,z*.039)*3);
  }
  function green(x,z){
    if(city)return smooth(clamp(max((x-26)*.55,min((x-9)*2,(14-x)*1.6))+n(x,z)*.4-.25))*smooth(clamp((z-10)*.9+max(0,22-x)));
    const a=n(x*.29,z*.29), b=n(x*.87,z*.87),patch=a*.79+b*.21;
    const outer=clamp(max(-x+2,x-41,2-z,z-27)*.62+patch);
    if(field||mine)return max(smooth(outer)*.94,clamp((patch-.65)*1.45));
    return clamp((patch-.34)*1.7+.18*sin(x*.49+z*.19)+(forest?.19:0));
  }
  const step=.2,X=320,Z=240,heights=new Float32Array((X+1)*(Z+1));
  function landscape(size,div,near){
    const geo=new T.PlaneGeometry(...size,...div).rotateX(-PI/2).translate(21,0,14);
    const pos=geo.attributes.position,uv=geo.attributes.uv,weights=[];
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),h=relief(x,z);
      if(near)heights[i]=h;
      const d=max(Math.abs(x-21)-31,Math.abs(z-14)-23);
      pos.setY(i,h+(near?0:-.13-1.6*clamp((2-d)*.5)));
      uv.setXY(i,x/(city?2.4:2.75),-z/(city?2.4:2.75));
      const patch=n(x*.36,z*.36), k=.52+n(x*.13,z*.13)*.38+patch*.24;
      const g=green(x,z);
      weights.push(k,near?g:1,field?.5+.45*sin(9.8*(z+x*.286)+patch):patch);
    }
    geo.setAttribute("biome",new T.Float32BufferAttribute(weights,3));
    geo.computeVertexNormals();
    const tex=near?city?"town":field?"field":forest?"wood":"path":"meadow";
    const mat=new T.MeshStandardMaterial({map:texture(tex),normalMap:texture(tex+"-n"),roughness:field?.77:.95});
    mat.normalScale.setScalar(near?.95:.3);
    if(near)mat.onBeforeCompile=shader=>{
      shader.uniforms.moss={value:texture("meadow")};
      shader.uniforms.grassN={value:texture("meadow-n")};
      shader.vertexShader="attribute vec3 biome; varying vec3 vGround;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vGround=biome;");
      shader.fragmentShader="uniform sampler2D moss,grassN; varying vec3 vGround;\n"+shader.fragmentShader
        .replace("#include <map_fragment>",`
          vec2 uv2=mat2(.71,-.58,.58,.71)*vMapUv*.54;
          vec3 a=texture2D(map,vMapUv).rgb;
          vec3 b=texture2D(moss,uv2).rgb;
          float mask=smoothstep(.13,.88,vGround.g+(.26-a.g)*.42);
          vec3 soil=mix(a,texture2D(map,uv2).rgb,${city?"0.":"0.32"});
          vec3 base=mix(soil*${mine?"vec3(.69,.46,.32)":field?"vec3(.91,.73,.54)":forest?"vec3(.86,.74,.62)":"vec3(.93,.87,.79)"},b*vec3(.67,.87,.46),mask);
          diffuseColor.rgb*=base*vGround.r*(.62+.52*vGround.b);`)
        .replace("#include <normal_fragment_maps>",`
          vec3 bumped=mix(texture2D(normalMap,vMapUv).xyz,texture2D(grassN,uv2).xyz,mask)*2.-1.;
          bumped.xy*=normalScale; normal=normalize(tbn*bumped);`);
    };
    const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=near;scene.add(mesh);return mesh;
  }
  const terrain=landscape([64,48],[X,Z],true);
  if(!city)landscape([350,350],[152,152],false);
  else{
    // Raised granite embankments leave an open channel, including below the bridge.
    const wall=new T.MeshStandardMaterial({map:texture("town"),color:0x95877a});
    const geo=new T.BoxGeometry(1,1,1);
    for(const [x,w] of [[-45,58],[67,117.7]]){
      const bank=new T.Mesh(geo,wall);bank.position.set(x,-2.015,0);bank.scale.set(w,4,225);scene.add(bank);
    }
    const idx=terrain.geometry.index,indices=[],pos=terrain.geometry.attributes.position;
    for(let i=0;i<idx.count;i+=3)if((pos.getX(idx.getX(i))+pos.getX(idx.getX(i+1))+pos.getX(idx.getX(i+2)))/3>=8.15)
      indices.push(idx.getX(i),idx.getX(i+1),idx.getX(i+2));
    terrain.geometry.setIndex(indices);
  }
  function ground(x,z){
    const a=(x+11)/step,b=(z+10)/step,i=floor(a),j=floor(b);
    if(i<0||j<0||i>=X||j>=Z)return relief(x,z);
    const k=j*(X+1)+i,u=a-i,v=b-j;
    if(u+v<=1)return heights[k]*(1-u-v)+heights[k+1]*u+heights[k+X+1]*v;
    return heights[k+X+2]*(u+v-1)+heights[k+1]*(1-v)+heights[k+X+1]*(1-u);
  }

  const clock={value:0},view={value:new T.Vector3()},trunks=[];
  const tmp=new T.Object3D(),axis=new T.Vector3(0,1,0),dir=new T.Vector3(),tint=new T.Color();
  function batch(geo,mat,count,shadow=true){
    const m=new T.InstancedMesh(geo,mat,count);
    m.count=0;m.castShadow=shadow;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);
    return (x,y,z,sx,sy,sz,c,rot,tilt=0,roll=0)=>{
      if(m.count>=count)return;
      tmp.position.set(x,y,z);tmp.scale.set(sx,sy,sz);
      if(typeof rot==="number")tmp.rotation.set(tilt,rot,roll,"YXZ");
      else tmp.quaternion.setFromUnitVectors(axis,rot);
      tmp.updateMatrix();m.setMatrixAt(m.count,tmp.matrix);
      m.setColorAt(m.count++,tint.set(c).multiplyScalar(.69+random()*.43));
    };
  }
  function conceal(shader){
    shader.uniforms.hunter=view;
    shader.vertexShader="uniform vec3 hunter;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 center=instanceMatrix[3].xyz;
      vec2 ray=cameraPosition.xz-hunter.xz;
      float u=clamp(dot(center.xz-hunter.xz,ray)/max(.001,dot(ray,ray)),0.,1.1);
      if(length(hunter.xz+ray*u-center.xz)<.57 && center.y<3.6 && u>.01)transformed*=.001;
    `);
  }
  const bark=new T.MeshStandardMaterial({map:texture("bark"),normalMap:texture("bark-n"),roughness:.98});
  bark.onBeforeCompile=conceal;
  const trunk=batch(new T.CylinderGeometry(.31,.53,1,9),bark,1800);
  const stone=batch(new T.DodecahedronGeometry(1,0),new T.MeshStandardMaterial({map:texture("rock"),normalMap:texture("rock-n"),roughness:.9}),1600,false);
  const atlas=texture("foliage");
  function foliage(u,v,capacity,shade,wind){
    const g=new T.PlaneGeometry(1,1),uv=g.attributes.uv;
    for(let i=0;i<4;i++)uv.setXY(i,u+.012+uv.getX(i)*.476,v+(v?.024:.066)+uv.getY(i)*(v?.458:.41));
    const mat=new T.MeshLambertMaterial({map:atlas,alphaTest:shade?.55:.58,side:T.DoubleSide});
    mat.onBeforeCompile=s=>{
      s.uniforms.season=clock;
      s.vertexShader="uniform float season;\n"+s.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec3 p=instanceMatrix[3].xyz;
        transformed.x+=sin(season*1.74+p.z*.55+p.x*1.5)*${wind}*(.5+position.y);
      `).replace("#include <defaultnormal_vertex>",`
        #include <defaultnormal_vertex>
        transformedNormal=normalize(normalMatrix*vec3(.09,1.,.04));
      `);
      s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>",`
        #include <normal_fragment_begin>
        normal=normalize(vNormal);
      `);
    };
    mat.customProgramCacheKey=()=>String(wind);
    return batch(g,mat,capacity,shade);
  }
  const crown=foliage(0,.5,5000,true,.016),spruce=foliage(.5,.5,6000,true,.025),tuft=foliage(0,0,5600,false,.056),fern=foliage(.5,0,1300,false,.032);
  function limb(x,y,z,dx,dy,dz,w){
    trunk(x+dx/2,y+dy/2,z+dz/2,w,hypot(dx,dy,dz),w,0xae9e87,dir.set(dx,dy,dz).normalize());
  }
  function tree(x,z,h,pine,far){
    const y=ground(x,z)-.1;
    const b=h*(pine?.82:.61),w=h*(pine?.042:.06),turn=random()*tau;
    if(!far)trunks.push({x,z,r:w*.5+.2});
    limb(x,y,z,0,b,0,w);
    if(!far)for(let k=0;k<4;k++){
      const a=k*1.57+turn;
      limb(x,y+.07,z,cos(a)*w*1.36,-.09,sin(a)*w*1.36,w*.54);
    }
    if(pine){
      const count=far?19:45;
      for(let j=0;j<count;j++){
        const f=j/count,a=j*2.39+turn,r=h*(.107-.079*f),s=r*(far?4.1:3.26);
        spruce(x+cos(a)*r,y+h*(.34+.658*f),z+sin(a)*r,s,s*.83,1,j<count*.33?0x78966d:0xb1be91,-a+PI*.5,1.65+random()*.88,PI);
      }
    }else{
      const k=far?6:11;
      for(let j=0;j<k;j++){
        const a=j*2.39+turn,r=h*(.15+.088*random())*(1-j/k*.61),dy=h*(.1+.36*j/k);
        const dx=cos(a)*r,dz=sin(a)*r;
        if(!far)limb(x,y+h*.37,z,dx,dy,dz,w*.48*(1-j/k*.55));
        const s=h*(far?.63:.45)*(.84+random()*.33),c=j<3?0x76916a:0xb4b887;
        for(let l=0;l<(far?2:4);l++)crown(x+dx,y+h*.37+dy,z+dz,s,s*.86,1,c,a+l*1.9,random()*.97-.42,random()*2);
      }
    }
  }
  const fixed=[...world.items,...world.hotspots,...world.props.filter(p=>p.type==="npc"),world.exit];
  for(const p of world.props){
    const x=p.x/42,z=p.y/42,y=ground(x,z);
    if(/^(tree|pine|realpine)$/.test(p.type)&&fixed.every(f=>hypot(f.x/42-x,f.y/42-z)>1.65)){
      if(world.id==="locenice"&&z>19&&x<10)continue;
      if(city&&x>26&&z<10)continue;
      if(!trunks.some(t=>hypot(t.x-x,t.z-z)<2.7))tree(x,z,(p.scale||1)*(4.3+random()*1.7),p.type!=="tree",false);
    }else if(p.type==="log"||p.type==="fallenpine")limb(x,y+.085,z,2*cos(p.angle),-.09,2*sin(p.angle),.26);
    else if(p.type==="stump")limb(x,y-.15,z,0,.62,0,.54);
  }
  for(let i=0;i<(city?62:154);i++){
    const a=random()*tau,r=1+random()**2*1.44,x=21+cos(a)*r*35,z=14+sin(a)*r*26;
    if(city&&(x>-18&&x<10||x>22&&z<6))continue;
    if(!forest&&z<0&&x>7&&x<26&&z>-29)continue;
    tree(x,z,4.2+random()*8.8,!city&&random()<(forest?.81:.21),true);
  }
  // Instanced tapered blades follow the slope at their roots. Their tips
  // receive more light and flex into the prevailing wind.
  const blades=new T.BufferGeometry(),verts=[],colors=[],normals=[],ao=[];
  for(let k=0;k<22;k++){
    const a=k*2.39,r=.36*Math.sqrt(random()),turn=random()*tau;
    const x=cos(a)*r,z=sin(a)*r,height=.22+random()*.79;
    const u=.038*cos(turn),v=.038*sin(turn);
    verts.push(x-u,-.12,z-v,x+u,-.12,z+v,x*1.63+.18,height,z*1.57);
    const hue=.54+.45*random();
    colors.push(.23,.18,.13,.28,.25,.19,hue,hue,.87*hue);
    for(let i=0;i<3;i++)normals.push(.08,1,-.05);
  }
  for(const [key,data] of [["position",verts],["color",colors],["normal",normals]])blades.setAttribute(key,new T.Float32BufferAttribute(data,3));
  const bladesMat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
  bladesMat.onBeforeCompile=shader=>{
    shader.uniforms.wind=clock;
    shader.vertexShader="uniform float wind;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 anchor=instanceMatrix[3].xyz;
      transformed.x+=.17*max(0.,position.y)*sin(wind*2.1+anchor.x+anchor.z*.68);
    `);
    shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_begin>",`
      #include <normal_fragment_begin>
      normal=normalize(vNormal);
    `);
  };
  const shoots=batch(blades,bladesMat,small?3800:7400,false);
  for(let i=0;i<(small?10800:19800);i++){
    const x=random()*49-3,z=random()*35-3;
    if(city&&x<9)continue;
    const y=ground(x,z),g=green(x,z),a=random()*tau;
    if(i<1550&&!city){
      const size=.017+random()**4*(mine?.2:.095);
      stone(x,y+size*.12,z,size,size*.61,size*.78,random()>.56?0xb7a388:0x8c785f,a,.3,.2);
      if(size>.055)ao.push([x,z,size*1.42,.51]);
    }
    const patch=n(x*1.48,z*1.48);
    if((g+.024)*(patch+.44)<random())continue;
    const tall=forest||g>.68, f=random()<(forest?.1:.027)&&tall;
    const height=(.12+random()*.33)*(tall?1:.52)*(.37+patch);
    if(f){
      for(let j=0;j<3;j++)fern(x,y+height*.31,z,height*1.87,height,1,0x959c67,a+j*1.89,.1);
    }else{
      const width=.16+height*1.11;
      shoots(x,y-.009,z,width,height,width,field?0xc1aa5d:forest?0x83943e:0xa7af4c,a);
      if(g>.58&&height>.27&&random()<.11)tuft(x,y+height*.28,z,height*.92,height*.71,1,0x95945d,a);
    }
    ao.push([x,z,height*.9,.27]);
  }
  for(const t of trunks)ao.push([t.x,t.z,t.r*3.25,.78]);
  // Bake contact darkening directly into the terrain's light mask.
  const color=terrain.geometry.attributes.biome;
  for(const [x,z,r,amount] of ao){
    const l=max(0,floor((x+11-r)/step)),u=min(X,(x+11+r)/step),t=max(0,floor((z+10-r)/step)),b=min(Z,(z+10+r)/step);
    for(let i=l;i<=u;i++)for(let j=t;j<=b;j++){
      const d=((i*step-x-11)**2+(j*step-z-10)**2)/(r*r);
      if(d<1){
        const index=i+j*(X+1);
        color.setX(index,max(.18,color.getX(index)*(1-(1-d)**2*amount)));
      }
    }
  }
  return {ground,terrain,trunks,tick(time,pos){clock.value=time;view.value.copy(pos)}};
};
