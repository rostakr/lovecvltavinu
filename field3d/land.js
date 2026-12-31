// Heights, foot contacts, scenery and pointer picking use the same triangles.
// Keep all detail in world coordinates, in metres, including the wet tyre marks.
window.FieldLand=function(T,scene,world,texture,small){
  const city=world.id==="malse",mine=world.id==="besednice",field=world.id==="chlum",forest=world.id==="nesmen";
  let seed=8147+world.id.charCodeAt(0);
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  const {sin,cos,hypot,floor,max,min,abs,PI}=Math,tau=PI*2;
  const smooth=x=>x*x*(3-2*x),clamp=x=>max(0,min(1,x)),mix=(a,b,t)=>a+(b-a)*t;
  const hash=Float32Array.from({length:65536},random);
  function n(x,z,mask=255){
    const i=floor(x),j=floor(z),u=smooth(x-i),v=smooth(z-j);
    const a=i&mask,b=(i+1)&mask,c=(j&mask)<<8,d=((j+1)&mask)<<8;
    return mix(mix(hash[c+a],hash[c+b],u),mix(hash[d+a],hash[d+b],u),v);
  }

  // A seamless packed texture for the near material. Coarse clods supply
  // cavities, their slopes and the fine grains caught by grazing sunlight.
  function soilDetail(){
    const data=new Uint8Array(256*256*4),height=new Float32Array(256*256);
    for(let i=0;i<height.length;i++){
      const u=i&255,v=i>>8;
      const lumps=n(u/16,v/16,15)*.59+n(u/8,v/8,31)*.41;
      height[i]=1-abs(lumps-.56)*1.57+n(u/4,v/4,63)*.28+n(u/2,v/2,127)*.16+hash[i]*.108;
      data[4*i+2]=255*clamp((height[i]-.57)*1.18);
      data[4*i+3]=255*lumps;
    }
    for(let i=0;i<height.length;i++){
      const row=i&65280;
      data[4*i]=255*clamp(.5+(height[row+((i-1)&255)]-height[row+((i+1)&255)])*.97);
      data[4*i+1]=255*clamp(.5+(height[(i-256)&65535]-height[(i+256)&65535])*.97);
    }
    const map=new T.DataTexture(data,256,256);
    map.wrapS=map.wrapT=T.RepeatWrapping;
    map.minFilter=T.LinearMipmapLinearFilter;map.magFilter=T.LinearFilter;
    map.generateMipmaps=true;map.needsUpdate=true;
    return map;
  }

  const banks=world.props.filter(p=>["minepit","earthbank","sandpit","sandmound","soilheap"].includes(p.type)).map(p=>({
    x:p.x/42,z:p.y/42,r:(p.w/76||p.scale),h:(p.w?-1:1)*(mine?.62:field?.15:.34)
  }));
  function row(x,z){
    return z+.294*x+.078*sin(.49*x+.128*z)+.045*n(x*.61,z*.62);
  }
  function crest(x,z){
    const a=row(x,z)*10.06+.92*n(x*.46,z*.32);
    return .5+.39*sin(a)+.11*sin(a*2-.92);
  }
  function pressed(x,z){
    const track=abs(abs((row(x,z)+.82)%5-2.5)-.8);
    return smooth(clamp((.277-track)*5.85));
  }
  const pads=[];
  function relief(x,z){
    if(city)return 0;
    const edge=max(0,-x,x-43,-z,z-29);
    const rain=n(x*.12,z*.12)*.75+n(x*.43,z*.43)*.23+n(x*1.52,z*1.52)*.066;
    let h=(rain-.5)*(field?.64:mine?1.12:1.04)+.048*sin(.52*x+z*.37);
    if(field&&edge<2){
      const tyre=pressed(x,z);
      h+=((crest(x,z)-.48)*.128*(1-tyre*.68)-tyre*.04)*(1-smooth(clamp(edge/2)));
    }
    if(edge<4)h+=(n(x*3.1,z*3.25)-.5)*(mine?.079:field?.056:.032);
    for(const b of banks){
      const d=((x-b.x)**2+1.6*(z-b.z)**2)/(b.r*b.r);
      if(d<1)h+=b.h*(1-d)**2;
    }
    for(const pad of pads){
      const d=(pad.x-x)**2+(pad.z-z)**2;
      if(d<9)h=mix(pad.h,h,smooth(clamp((d-3.49)/5.51)));
    }
    const ridge=1-abs(2*n(x*.018+rain*.08,z*.019)-1);
    return h+smooth(clamp((edge-10)/75))*(ridge**2*9+rain*2+n(x*.036,z*.039)*3);
  }
  // Heavy tracks compact level pads in the quarry, including over pit lips.
  if(mine)for(const p of world.props)if(p.type==="excavator"){
    const x=p.x/42,z=p.y/42;
    pads.push({x,z,h:relief(x,z)});
  }
  function green(x,z){
    if(city)return smooth(clamp(max((x-26)*.55,min((x-9)*2,(14-x)*1.6))+n(x,z)*.4-.25))*smooth(clamp((z-10)*.9+max(0,22-x)));
    const a=n(x*.29,z*.29), b=n(x*.87,z*.87),patch=a*.79+b*.21;
    const outer=clamp(max(-x+2,x-41,2-z,z-27)*.62+patch);
    if(field||mine)return max(smooth(outer)*.94,clamp((patch-.65)*1.45));
    return clamp((patch-.29)*1.85+.167*sin(x*.49+z*.19)+(forest?.19:0));
  }
  const X=city?160:field?224:276,Z=city?120:field?352:208;
  const stepX=64/X,stepZ=48/Z,heights=new Float32Array((X+1)*(Z+1));
  function landscape(size,div,near){
    const geo=new T.PlaneGeometry(...size,...div).rotateX(-PI/2).translate(21,0,14);
    const pos=geo.attributes.position,uv=geo.attributes.uv,weights=new Float32Array(pos.count*4);
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),h=relief(x,z);
      if(near)heights[i]=h;
      const d=max(abs(x-21)-31,abs(z-14)-23);
      pos.setY(i,h+(near?0:-.13-1.6*clamp((2-d)*.5)));
      uv.setXY(i,x,-z);
      const patch=n(x*.36,z*.36), k=.55+n(x*.13,z*.13)*.38+patch*.24;
      const g=green(x,z), f=field?crest(x,z):patch;
      const water=n(x*.46+13,z*.77)*.42+n(x*.13,z*.29+5)*.24+n(x*1.4,z*1.25)*.21;
      weights[4*i]=k;weights[4*i+1]=near?g:1;
      weights[4*i+2]=f;
      weights[4*i+3]=water+(field?.29*(1-f)+pressed(x,z)*.182:.06)-h*.105;
    }
    geo.setAttribute("biome",new T.BufferAttribute(weights,4));
    geo.computeVertexNormals();
    const tex=near?city?"town":field?"field":forest?"wood":"path":"meadow";
    const mat=new T.MeshStandardMaterial({map:texture(tex),normalMap:texture(tex+"-n"),roughness:.93});
    mat.normalScale.setScalar(near?.95:.2);
    if(!near)for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*.146,uv.getY(i)*.146);
    if(near){
      // A material-owned map is disposed with the rest of the scene on level change.
      mat.soil=soilDetail();
      mat.customProgramCacheKey=()=>"earth-"+world.id;
      mat.onBeforeCompile=shader=>{
        shader.uniforms.moss={value:texture("meadow")};
        shader.uniforms.grassN={value:texture("meadow-n")};
        shader.uniforms.clods={value:mat.soil};
        shader.vertexShader="attribute vec4 biome; varying vec4 vGround;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\n vGround=biome;");
        shader.fragmentShader="uniform sampler2D moss,grassN,clods; varying vec4 vGround;\n"+shader.fragmentShader
          .replace("#include <map_fragment>",`
            vec2 metres=vMapUv;
            vec4 fleck=texture2D(clods,metres*.814);
            vec4 blot=texture2D(clods,metres*.029+vec2(.31,.18));
            vec2 twist=mat2(.825,-.565,.565,.825)*metres;
            vec2 dirtUV=metres*${city?".416667":".478"}${city?"":"+(.046*blot.rg+.023*blot.ba)"};
            vec2 coarseUV=twist*.294+vec2(.312,.651);
            vec2 herbUV=twist*.482;
            vec3 a=texture2D(map,dirtUV).rgb;
            vec3 b=texture2D(map,coarseUV).rgb;
            vec3 turf=texture2D(moss,herbUV).rgb;
            float blend=${city?"0.":"smoothstep(.19,.835,blot.a+.286*(blot.b-.6))"};
            float mask=smoothstep(.22,.835,vGround.g+.36*(blot.a-.5)+.19*(fleck.b-.51));
            float rowValue=vGround.b;
            float tyre=0.,lug=0.;
            ${field?`
            // Previous passes through the field leave twin compacted ruts.
            float line=-metres.y+metres.x*.294+.078*sin(.49*metres.x-.128*metres.y)+.034*blot.b;
            float spoke=abs(mod(line+.82,5.)-2.5)-.8;
            float crossTyre=abs(spoke)+.052*(fleck.a-.5);
            tyre=1.-smoothstep(.105,.259,crossTyre);
            float tooth=fract((metres.x+metres.y*.294)*3.041-crossTyre*2.88+fleck.b*.086);
            lug=tyre*smoothstep(.23,.379,tooth)*(1.-smoothstep(.573,.695,tooth));
            rowValue=mix(rowValue,.47,tyre*.7);`:""}
            float seep=vGround.a+(blot.a-.5)*.185-(fleck.b-.55)*.17+lug*.09;
            float damp=smoothstep(.37,.757,seep)*(1.-.85*mask)*${field?"1.":mine?".84":forest?".52":city?".36":".34"};
            float film=smoothstep(.762,.852,seep)*(1.-mask)*${field?"1.":mine?".87":city?".35":"0."};
            vec3 earth=mix(a,b,blend)*${mine?"vec3(.69,.46,.32)":field?"vec3(.999,.846,.669)":forest?"vec3(.78,.68,.57)":city?"vec3(.936,.992,1.)":"vec3(.762,.722,.685)"};
            vec3 base=mix(earth,turf*vec3(.591,.798,.473),mask);
            float clumping=clamp(.46+fleck.b*.72+blot.a*.356,.55,1.51);
            base*=mix(1.,clumping,${city?".44":"1."})*vGround.r;
            base*=mix(${field?".6+.67*rowValue":".76+.44*rowValue"},.925,mask);
            base*=1.-.254*damp-.21*tyre-.218*lug;
            diffuseColor.rgb*=base;`)
          .replace("#include <roughnessmap_fragment>",`
            #include <roughnessmap_fragment>
            roughnessFactor=mix(clamp(.875-.312*damp+(fleck.b-.45)*.237,.4,.97),.158,film);`)
          .replace("#include <normal_fragment_maps>",`
            vec3 soilNormal=mix(texture2D(normalMap,dirtUV).xyz,texture2D(normalMap,coarseUV).xyz,blend);
            vec3 bumped=mix(soilNormal,texture2D(grassN,herbUV).xyz,mask)*2.-1.;
            bumped.xy=bumped.xy*normalScale+(fleck.rg-.5)*${city?".18":field?"1.18":".774"}*(1.-mask*.59);
            bumped.xy+=vec2(.061,-.19)*lug;
            normal=normalize(tbn*bumped);
            vec3 sheet=normalize(mat3(viewMatrix)*vec3((fleck.r-.5)*.072,1.,(fleck.g-.5)*.072));
            normal=normalize(mix(normal,sheet,film));`);
      };
    }
    const mesh=new T.Mesh(geo,mat);mesh.receiveShadow=near;scene.add(mesh);return mesh;
  }
  const terrain=landscape([64,48],[X,Z],true);
  if(!city)landscape([350,350],[108,108],false);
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
    const a=(x+11)/stepX,b=(z+10)/stepZ,i=floor(a),j=floor(b);
    if(i<0||j<0||i>=X||j>=Z)return relief(x,z);
    const k=j*(X+1)+i,u=a-i,v=b-j;
    if(u+v<=1)return heights[k]*(1-u-v)+heights[k+1]*u+heights[k+X+1]*v;
    return heights[k+X+2]*(u+v-1)+heights[k+1]*(1-v)+heights[k+X+1]*(1-u);
  }
  const clock={value:0},view={value:new T.Vector3()},trunks=[];
  const tmp=new T.Object3D(),axis=new T.Vector3(0,1,0),dir=new T.Vector3(),tint=new T.Color();
  // Group a trunk with all of its roots, branches and foliage for sightline
  // culling. Their individual pivots can be metres apart.
  let treeRoot=null;
  function batch(geo,mat,count,shadow=true,treeLayer=false){
    const roots=treeLayer?new T.InstancedBufferAttribute(new Float32Array(count*3),3):null;
    if(roots)geo.setAttribute("treeRoot",roots);
    const m=new T.InstancedMesh(geo,mat,count);
    m.count=0;m.castShadow=shadow;m.receiveShadow=true;m.frustumCulled=false;scene.add(m);
    return (x,y,z,sx,sy,sz,c,rot,tilt=0,roll=0)=>{
      if(m.count>=count)return;
      if(roots&&treeRoot)roots.setXYZ(m.count,treeRoot.x,treeRoot.z,treeRoot.r);
      tmp.position.set(x,y,z);tmp.scale.set(sx,sy,sz);
      if(typeof rot==="number")tmp.rotation.set(tilt,rot,roll,"YXZ");
      else tmp.quaternion.setFromUnitVectors(axis,rot);
      tmp.updateMatrix();m.setMatrixAt(m.count,tmp.matrix);
      m.setColorAt(m.count++,tint.set(c).multiplyScalar(.69+random()*.43));
    };
  }
  const ao=[];
  const rootDeclaration="uniform vec3 hunter; attribute vec3 treeRoot;\n";
  const excludeTree=`
    vec2 ray=cameraPosition.xz-hunter.xz;
    float u=clamp(dot(treeRoot.xy-hunter.xz,ray)/max(.001,dot(ray,ray)),0.,1.1);
    float width=treeRoot.z*(.8+.51*u);
    if(u>.012 && length(hunter.xz+ray*u-treeRoot.xy)<width)transformed=vec3(0.);
  `;
  function conceal(shader){
    shader.uniforms.hunter=view;
    shader.vertexShader=rootDeclaration+shader.vertexShader
      .replace("#include <uv_vertex>",`
        #include <uv_vertex>
        vMapUv.y*=clamp(length(instanceMatrix[1].xyz)*.63,1.,4.);
        vNormalMapUv=vMapUv;`)
      .replace("#include <begin_vertex>",`
        #include <begin_vertex>
        ${excludeTree}
      `);
  }
  const bark=new T.MeshStandardMaterial({map:texture("bark"),normalMap:texture("bark-n"),roughness:.98});
  bark.onBeforeCompile=conceal;
  const trunk=batch(new T.CylinderGeometry(.167,.519,1,8),bark,2100,true,true);
  const bole=batch(new T.CylinderGeometry(.411,.504,1,9),bark,225,true,true);
  const cuts=batch(new T.CylinderGeometry(.384,.398,1,10),new T.MeshStandardMaterial({color:0xb99768}),175);
  const atlas=texture("foliage");
  function foliage(kind,capacity,distant=false){
    const fir=kind==="spruce",oak=kind==="oak",shade=fir||oak,fern=kind==="fern";
    const g=new T.PlaneGeometry(1,1,distant?1:2,shade&&!distant?2:1);
    const {position,uv}=g.attributes,colors=[];
    for(let i=0;i<position.count;i++){
      const u=uv.getX(i),v=uv.getY(i),x=u-.5;
      // Anchor the photographed branch at its woody end. Sagging needles
      // catch the light very differently from the sides of leafy boughs.
      if(fir){
        position.setXYZ(i,x*(.78+.22*v),v,distant?.141*v:.89*x*x+.28*v*v-.166*v);
        uv.setXY(i,.51+u*.484,.546+v*.412);
      }else if(oak){
        position.setXYZ(i,u,v-.468,distant?0:.58*(v-.5)**2+.093*sin(PI*u));
        uv.setXY(i,.009+u*.479,.518+v*.465);
      }else{
        position.setXYZ(i,x*(.56+.515*v),v*(1.-.86*x*x)-.163,.58*x*x+.156*v*v);
        uv.setXY(i,(fern?.509:.011)+u*.48,.067+v*.39);
      }
      const light=shade?(fir?.621+.527*v:.586+.581*u)*(.894+.16*v):.374+.771*v;
      colors.push(light,light,light*.966);
    }
    g.setAttribute("color",new T.Float32BufferAttribute(colors,3));
    const mat=new T.MeshLambertMaterial({map:atlas,alphaTest:shade?.51:.651,vertexColors:true,side:T.DoubleSide});
    mat.customProgramCacheKey=()=>kind;
    mat.onBeforeCompile=s=>{
      s.uniforms.season=clock;
      if(shade){s.uniforms.hunter=view;s.vertexShader=rootDeclaration+s.vertexShader;}
      s.vertexShader="uniform float season;\n"+s.vertexShader
        .replace("#include <begin_vertex>",`
          #include <begin_vertex>
          vec3 p=instanceMatrix[3].xyz;
          float span=max(.0,position.${oak?"x":"y"});
          float sway=sin(season*1.52+p.z*.55+p.x*1.5)+.37*sin(season*3.1+p.y*.76+p.x*.72);
          transformed.${oak?"z":"x"}+=sway*span*span*${shade?".028":".068"};
          ${shade?excludeTree:""}
        `)
        .replace("#include <defaultnormal_vertex>",`
          #include <defaultnormal_vertex>
          vec3 direction=normalize(instanceMatrix[${oak?"0":"1"}].xyz);
          vec3 sideVec=normalize(instanceMatrix[${oak?"1":"0"}].xyz);
          vec3 outwards=direction*${shade?".76":".14"}+sideVec*position.${oak?"y":"x"}*.66;
          transformedNormal=normalize(normalMatrix*(vec3(.07,1.,.04)+outwards));
        `);
      if(kind==="meadow")s.fragmentShader=s.fragmentShader.replace("#include <alphatest_fragment>",`
        vec2 stemUV=(vMapUv-vec2(.011,.067))/vec2(.48,.39);
        float sideMask=abs(stemUV.x-.5);
        // Omit the translucent halo at the edge of the photographed blades.
        float wisp=sin(stemUV.x*114.5+stemUV.y*1.35)*.143+cos(stemUV.x*52.71-stemUV.y*3.3)*.146;
        if(stemUV.y+sideMask*.67+wisp>1.015||diffuseColor.a<.62+.51*sideMask)discard;`);
      s.fragmentShader=s.fragmentShader.replace("#include <normal_fragment_begin>",`
        #include <normal_fragment_begin>
        normal=normalize(vNormal);`);
    };
    return batch(g,mat,capacity,shade&&!distant,shade);
  }
  const crown=foliage("oak",3350),spruce=foliage("spruce",4900);
  // Distant branches use flat cards outside the directional shadow frustum.
  const outerLeaves=foliage("oak",3350,true),outerNeedles=foliage("spruce",5000,true);
  const tuft=foliage("meadow",6900),fern=foliage("fern",1600);
  function limb(x,y,z,dx,dy,dz,w,c=0xb6aea0){
    trunk(x+dx/2,y+dy/2,z+dz/2,w,hypot(dx,dy,dz),w,c,dir.set(dx,dy,dz).normalize());
  }
  function tree(x,z,h,pine,far){
    const leaves=far?outerLeaves:crown,needles=far?outerNeedles:spruce;
    const y=ground(x,z)-(far&&!city?.81:.13);
    const w=h*(pine?.042:city?.047:.056),turn=random()*tau;
    const dx=h*(random()-.5)*.084,dz=h*(random()-.5)*.084;
    const extent=pine?.974:.762;
    const barkTone=pine?0xba9575:random()<.37?0xd4cabe:0xa99e8d;
    treeRoot={x,z,r:.548+.51*w};
    if(!far)trunks.push({x,z,r:w*.5+.2});
    limb(x,y,z,dx,h*extent,dz,w,barkTone);
    if(!far)for(let k=0;k<6;k++){
      const a=k*tau/6+turn,r=w*(.81+random()*.91),u=cos(a)*r,v=sin(a)*r;
      limb(x,y+.24,z,u,ground(x+u,z+v)-y-.32,v,w*.46,barkTone);
    }
    if(pine){
      const count=far?28:67;
      const start=.249+random()*.224;
      const spread=h*(.194+random()*.091),blue=random()<.42;
      for(let j=0;j<count;j++){
        const f=j/count,a=j*2.39+turn+.287*random(),t=mix(start,.971,f);
        const length=spread*(1.14-.731*f-.236*f*f*f)*(.727+random()*.467);
        const tilt=1.98-.498*f+.78*(random()-.5);
        const shade=f<.24?0x8c9283:f<.62?0xa9b79e:0xd9d3be;
        const tint=blue?(f<.61?0x7f9ba9:0xadc2c8):shade;
        needles(x+dx*t/extent,y+h*t,z+dz*t/extent,length*(.921+random()*.52),length,length,
          tint,PI*.5-a,tilt,random()*.85-.425);
      }
      for(let j=0;j<4;j++)needles(x+dx,y+h*.953,z+dz,h*.035,h*.043,h*.042,0xbec589,turn+j*1.571,.514,.04);
      if(!far)for(let j=0;j<7;j++){
        const a=turn+j*2.39,s=.172+random()*.42,t=start*(.69+.38*random());
        limb(x+dx*t,y+h*t,z+dz*t,cos(a)*s,s*(random()-.51),sin(a)*s,.043);
      }
    }else{
      const k=far?7:13;
      const hue=random(),top=hue<.18?0xffbe76:hue<.56?0xbcb88c:0x8cb5a2;
      for(let j=0;j<k;j++){
        const f=j/k,a=j*2.39+turn;
        const r=h*(.106+.075*random())*(1-f*.773),t=.309+f*.23;
        const ox=x+dx*t/extent,oz=z+dz*t/extent,oy=y+h*t;
        const vx=cos(a)*r,vz=sin(a)*r,vy=h*(.09+.18*f+.052*random());
        if(!far)limb(ox,oy,oz,vx,vy,vz,w*(.43-.173*f),barkTone);
        const size=h*(far?.354:.249)*(.85+.371*random());
        const color=j<3?0x8d9173:top;
        if(!far&&j%2===0){
          leaves(ox,oy+.11,oz,size,size*.959,size,0x899770,-a,.361,.622);
          limb(ox+vx*.5,oy+vy*.5,oz+vz*.5,vx*.5+.28,vy*.71,vz*.52-.336,w*.173,barkTone);
        }
        for(let l=0;l<(far?3:4);l++){
          const bearing=a+(l-1.24)*.911+random()*.744;
          const tilt=-.13+.522*f+random()*.612;
          leaves(ox+vx,oy+vy,oz+vz,size,size*(.85+.22*random()),size,color,-bearing,random()*2.9-1.45,tilt);
        }
      }
    }
    treeRoot=null;
  }
  function shrub(x,z,height){
    const y=ground(x,z),a=random()*tau;
    for(let j=0;j<6;j++){
      const s=height*(.73+.35*random());
      crown(x,y+.02,z,s,s*.824,s,random()<.27?0xd8af5c:0x98a66a,a+j*2.39,random()*1.7-.85,.48+.84*random());
    }
    ao.push([x,z,height*1.65,.71]);
  }
  const fixed=[...world.items,...world.hotspots,...world.props.filter(p=>p.type==="npc"),world.exit];
  for(const p of world.props){
    const x=p.x/42,z=p.y/42,y=ground(x,z);
    if(/^(tree|pine|realpine)$/.test(p.type)&&fixed.every(f=>hypot(f.x/42-x,f.y/42-z)>1.65)){
      if(world.id==="locenice"&&z>19&&x<10)continue;
      if(city&&x>26&&z<10)continue;
      if(!trunks.some(t=>hypot(t.x-x,t.z-z)<2.7))tree(x,z,(p.scale||1)*(4.3+random()*1.7),p.type!=="tree",false);
    }else if(p.type==="log"||p.type==="fallenpine"){
      const dx=2*cos(p.angle),dz=2*sin(p.angle),dy=ground(x+dx,z+dz)-y;
      const axis=dir.set(dx,dy,dz).normalize();
      bole(x+dx/2,y+.094+dy/2,z+dz/2,.281,hypot(dx,dy,dz),.281,0xbab5a5,axis);
      cuts(x+dx,y+.094+dy,z+dz,.286,.018,.286,0xecc78d,axis);
      cuts(x,y+.094,z,.316,.018,.316,0xecc78d,axis);
      for(let k=0;k<=6;k++)ao.push([x+k*dx/6,z+k*dz/6,.311,.47]);
    }else if(p.type==="stump"){
      bole(x,y+.161,z,.54,.595,.54,0xc0ad95,0);
      cuts(x,y+.458,z,.512,.015,.512,0xe9c296,.08);
      ao.push([x,z,.71,.67]);
    }else if(p.type==="bush")shrub(x,z,p.scale*.779);
    else if(p.type==="fern")for(let j=0;j<3;j++)fern(x,y,z,.848,.513,1,0xa69e6e,j*1.94,.13);
  }
  for(let i=0;i<(city?62:154);i++){
    const a=random()*tau,r=1+random()**2*1.44,x=21+cos(a)*r*35,z=14+sin(a)*r*26;
    if(city&&(x>-18&&x<10||x>22&&z<6))continue;
    if(!forest&&z<0&&x>7&&x<26&&z>-29)continue;
    tree(x,z,4.2+random()*8.8,!city&&random()<(forest?.81:.21),true);
  }
  if(!city){
    // Scrub skirts the lots, leaving the view towards the village open.
    for(let i=0;i<115;i++){
      const a=tau*random(),x=21+cos(a)*(24+random()*4),z=14+sin(a)*(18+random()*3);
      if(x>1&&x<40&&z<5||x<2&&z>19&&z<29)continue;
      shrub(x,z,.49+random()*1.11);
    }
  }
  // Blades, harvested cereal stems and broadleaf weeds have different
  // silhouettes. A common anchored mesh bends from the tip in gusts.
  function stems(kind,capacity){
    const verts=[],colors=[],normals=[],indices=[];
    function point(x,y,z,light){
      verts.push(x,y,z);colors.push(light,light,light*.935);
      normals.push(.46*x,1,.46*z);
    }
    const cut=kind==="stubble",weed=kind==="rosette";
    for(let k=0;k<(weed?7:cut?6:small?9:12);k++){
      const a=k*2.39,dx=cos(a),dz=sin(a),r=(weed?.025:cut?.294:.218)*Math.sqrt(random());
      const x=dx*r,z=dz*r;
      const height=cut?.33+.71*random():weed?.84-.076*k:.39+random()*.61;
      const turn=cut?random()*tau:a, width=cut?.024:weed?.081:.021;
      const u=width*sin(turn),v=-width*cos(turn),origin=verts.length/3,shade=.76+random()*.33;
      const spread=cut?.232:weed?.36:.183;
      const tx=dx*spread+.056,tz=dz*spread+.008;
      if(cut){
        point(x-u,-.17,z-v,.243);point(x+u,-.17,z+v,.227);
        point(x+tx-u,height,z+tz-v,shade);point(x+tx+u,height,z+tz+v,shade*.82);
        indices.push(origin,origin+1,origin+2,origin+2,origin+1,origin+3);
      }else{
        const base=weed?.165:1;
        point(x-u*base,-.153,z-v*base,.173);point(x+u*base,-.153,z+v*base,.239);
        point(x+tx*.33-u,height*.61,z+tz*.33-v,shade*.641);
        point(x+tx*.33+u,height*.61,z+tz*.33+v,shade*.51);
        point(x+tx,height,z+tz,shade);
        indices.push(origin,origin+1,origin+2,origin+2,origin+1,origin+3,origin+2,origin+3,origin+4);
      }
    }
    const geo=new T.BufferGeometry();
    for(const [key,data] of [["position",verts],["color",colors],["normal",normals]])
      geo.setAttribute(key,new T.Float32BufferAttribute(data,3));
    geo.setIndex(indices);
    const mat=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide});
    mat.onBeforeCompile=shader=>{
      shader.uniforms.wind=clock;shader.uniforms.walker=view;
      shader.vertexShader="uniform float wind; uniform vec3 walker;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
        #include <begin_vertex>
        vec3 anchor=instanceMatrix[3].xyz;
        vec2 delta=anchor.xz-walker.xz;
        float contact=1.-smoothstep(.06,.497,length(delta));
        float bend=.101*sin(wind*1.7+.66*anchor.x+.23*anchor.z)+.037*sin(wind*4.06+anchor.z*2.11);
        vec2 sway=vec2(1.,.51)*bend+contact*delta*.86;
        vec2 local=vec2(dot(sway,normalize(instanceMatrix[0].xz)),dot(sway,normalize(instanceMatrix[2].xz)));
        transformed.xz+=local*max(.0,position.y)*position.y;
        transformed.y-=contact*max(.0,position.y)*.45;
      `);
      shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_begin>",`
        #include <normal_fragment_begin>
        normal=normalize(vNormal);`);
    };
    return batch(geo,mat,capacity,false);
  }
  const shoots=stems("grass",small?3100:4520);
  const herbs=stems("rosette",small?660:1170);
  const stubble=field?stems("stubble",small?2240:4340):null;
  const rockMat=new T.MeshStandardMaterial({map:texture("rock"),normalMap:texture("rock-n"),roughness:mine?.64:.84});
  const stone=city?null:batch(new T.IcosahedronGeometry(1,0),rockMat,small?1760:3130,false);
  const tawny=new T.Color(0xf4ca94).multiplyScalar(1.79),flint=new T.Color(0xdcd4c6).multiplyScalar(1.6);
  const straw=new T.Color(0xcead67).multiplyScalar(1.036),hay=new T.Color(0xab8b4e).multiplyScalar(.959);
  const dryGrass=[0xb8b463,0xbb994a,0x93904a,0xa49540],grass=[0x8e9b46,0x6a873f,0x848645,0xa5a855];
  const patches=small?14600:26900;
  for(let i=0;i<patches;i++){
    const x=random()*49-3,z=random()*35-3;
    if(city&&x<9)continue;
    const g=green(x,z),patch=n(x*1.42,z*1.51),y=ground(x,z),a=random()*tau;
    if(!city&&i<(small?1770:3110)){
      const size=.012+random()**3.8*(mine?.182:forest?.106:field?.077:.094);
      const c=random();
      stone(x,y+size*.078,z,size,size*(.418+c*.287),size*(.6+random()*.481),
        c<.17?tawny:c<.49?flint:0xb8a486,a,.21,.2);
      if(size>.027)ao.push([x,z,.087+size*1.21,.48]);
    }
    if(field&&g<.481){
      // Harvest residue follows the former rows and thins in compressed soil.
      const ridge=crest(x,z),track=pressed(x,z);
      if(track>.52||ridge<.23||n(x*.34+5,z*.42)+patch<.716)continue;
      if(i<(small?12800:23300)&&random()<.441){
        const height=(.058+.184*random())*(.63+.52*ridge)*(.69+.576*patch),w=.117+random()*.159;
        stubble(x,y-.009,z,w,height,w,random()<.65?straw:hay,a);
        ao.push([x,z,.122,.215]);
      }
      if(patch>.61&&random()<.143){
        const h=.087+random()*.144;
        herbs(x,y-.011,z,h*1.75,h,h*1.75,grass[i%4],a);
      }
      if(g<.16||random()>.14)continue;
    }
    if(city&&g<.29)continue;
    if((g+.077)*(patch+.44)<random())continue;
    const thick=patch>.612,edge=field||mine;
    const h=(.13+random()*.322)*(.635+g*.49)*(.86+patch*.329)*(city?.67:1);
    const color=(edge?dryGrass:grass)[i%4];
    const spread=.163+h*.762;
    if(patch>.505||random()<.2)shoots(x,y-.006,z,spread,h,spread,color,a);
    if((forest&&random()<.118||!city&&random()<.035)&&g>.544){
      const size=h*(1.025+random()*.83);
      for(let j=0;j<3;j++)fern(x,y,z,size*1.59,size,1,0xbfbc8a,a+j*1.933,.198);
    }else if(g>.47&&patch>.379&&random()<.421){
      const size=thick?h*1.29:h*.84;
      const tint=forest?0x8c9b6f:edge?0xb8a76a:0xa7ac79;
      tuft(x,y,z,size*1.13,size,size,tint,a,.126);
      if(thick)tuft(x,y,z,size*.976,size*1.03,size,tint,a+1.51,.087);
    }else if(!city&&random()<.166)herbs(x,y-.006,z,.32,.184,.32,color,a);
    ao.push([x,z,max(.136,h*.748),.259]);
  }
  for(const t of trunks){
    ao.push([t.x,t.z,t.r*3.25,.78]);
    for(let j=0;j<18;j++){
      const a=tau*random(),r=t.r*(.795+1.722*random()),x=t.x+cos(a)*r,z=t.z+sin(a)*r;
      if(city&&green(x,z)<.419)continue;
      const size=.106+.167*random();
      herbs(x,ground(x,z)-.009,z,size*1.8,size,size*1.8,j%2?0xa79554:0x84a448,a);
    }
  }
  // Straw on the furrows and scattered pine litter on sandy ground. The two
  // ends sample the same ground mesh as feet so slivers never bridge a bank.
  if(!city&&!mine){
    const verts=[],colors=[],normals=[],indices=[];
    const straw=field?new T.Color(0xc69a4c):new T.Color(forest?0x9e6235:0x6a462e);
    const count=small?1250:2450;
    for(let i=0;i<count;i++){
      const x=random()*44,z=random()*29;
      if(field&&pressed(x,z)>.744)continue;
      for(let j=0;j<(i%4)+1;j++){
        const a=random()*tau,dx=x+.163*cos(a),dz=z+.163*sin(a);
        const turn=field?-.286+random()*1.7-.85:a;
        const l=.065+.183*random(),w=.0038+random()*.0027;
        const u=cos(turn),v=sin(turn),offset=verts.length/3,shade=.45+.617*random();
        for(let k=0;k<3;k++){
          const px=dx+u*.5*l*k,pz=dz+v*.5*l*k,py=ground(px,pz)+(k===1?.017:.006);
          for(const s of [-1,1]){
            verts.push(px-v*s*w,py,pz+u*s*w);
            normals.push(.091,1,.021);
            colors.push(straw.r*shade,straw.g*shade,straw.b*shade);
          }
          if(k>0){
            const q=offset+2*k;
            indices.push(q-2,q-1,q,q,q-1,q+1);
          }
        }
      }
    }
    const geo=new T.BufferGeometry();
    for(const [name,array] of [["position",verts],["color",colors],["normal",normals]])
      geo.setAttribute(name,new T.Float32BufferAttribute(array,3));
    geo.setIndex(indices);
    const litter=new T.Mesh(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
    litter.receiveShadow=true;scene.add(litter);
  }

  // Umbels of yarrow and dry seed heads at the edge of the lane.
  if(!mine){
    const verts=[],colors=[],normals=[],indices=[];
    for(let j=0;j<4;j++){
      const u=j*2.39,x=.27*cos(u),z=.26*sin(u),h=.631+.41*random(),id=verts.length/3;
      verts.push(-.008,-.099,.003,.008,-.099,-.003,x-.006,h,z,x+.006,h,z);
      for(let i=0;i<4;i++){colors.push(.172,.211,.049);normals.push(.113,1,.031)}
      indices.push(id,id+1,id+2,id+2,id+1,id+3);
      for(let k=0;k<5;k++){
        const a=k*tau/5,b=verts.length/3,dx=.051*cos(a),dz=.051*sin(a);
        verts.push(x,h,z,x+dx-dz*.56,h+.046,z+dz+dx*.56,x+dx+dz*.56,h+.031,z+dz-dx*.56);
        for(let i=0;i<3;i++){colors.push(.92,.887,.681);normals.push(.06,1,.065)}
        indices.push(b,b+1,b+2);
      }
    }
    const geo=new T.BufferGeometry();
    for(const [name,array] of [["position",verts],["color",colors],["normal",normals]])
      geo.setAttribute(name,new T.Float32BufferAttribute(array,3));
    geo.setIndex(indices);
    const flowers=batch(geo,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}),small?160:325,false);
    for(let i=0;i<1570;i++){
      const x=random()*46-1,z=random()*33-1;
      if(city&&x<9||green(x,z)<.522||n(x*.73,z*.67)<.555)continue;
      const h=.216+.312*random(),color=i%4?0xffeed4:0xfbb33e;
      flowers(x,ground(x,z),z,h,h,h,color,random()*tau);
    }
  }
  // Bake contact darkening directly into the terrain's lighting mask.
  const color=terrain.geometry.attributes.biome;
  for(const [x,z,r,amount] of ao){
    const l=max(0,floor((x+11-r)/stepX)),u=min(X,(x+11+r)/stepX),t=max(0,floor((z+10-r)/stepZ)),b=min(Z,(z+10+r)/stepZ);
    for(let i=l;i<=u;i++)for(let j=t;j<=b;j++){
      const d=((i*stepX-x-11)**2+(j*stepZ-z-10)**2)/(r*r);
      if(d<1){
        const index=i+j*(X+1);
        color.setX(index,max(.18,color.getX(index)*(1-(1-d)**2*amount)));
      }
    }
  }
  return {ground,terrain,trunks,tick(time,pos){clock.value=time;view.value.copy(pos)}};
};
