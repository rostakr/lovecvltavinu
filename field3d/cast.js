// Build each local in the motion library's reference T pose, then bind a
// single indexed skin. The same skin deforms through joints and clothing.
window.FieldCast=function(T,parent,person,role,faces){
  const rig=FieldMotion, bones=rig.names.map((name,i)=>{
    const bone=new T.Bone();bone.name=name;bone.position.fromArray(rig.offsets[i]);return bone;
  });
  for(let i=1;i<bones.length;i++)bones[rig.parents[i]].add(bones[i]);
  const hunter=role==="hunter",farmer=role==="farmer",warden=role==="ranger",digger=role==="digger",red=role==="karel",thief=role==="franta";
  const jacket=hunter?0xc88027:farmer?0x516277:warden?0x49543e:digger?0xd7751c:red?0xa82d21:0x24454a;
  const pants=hunter?0x414333:farmer?0x594638:warden?0x4c4936:digger?0x303c49:0x30363c;
  const skin=0xbd8260,leather=0x5e3a23,hair=farmer?0x9a9284:warden?0x493a2e:thief?0x853d1d:0x34241a;
  const web=0x39362b,strap=0x968264,metal=0xa79a74,sole=0x262522;
  const {PI,sin,cos,min,max}=Math;
  const pos=[],uv=[],col=[],joint=[],weight=[],index=[],colour=new T.Color(),pt=new T.Vector3();
  const face=hunter?[487,256,51]:farmer?[103,77,50]:red?[97,275,44]:thief?[293,266,48]:warden?[286,84,48]:[476,70,50];
  function vertex(x,y,z,c,j,shade=1,facial=false){
    const skinning=typeof j==="function"?j(x,y,z):j;
    const [a,b=0,w=0]=typeof skinning==="number"?[skinning]:skinning;
    joint.push(a,b,0,0);weight.push(1-w,w,0,0);pos.push(x,y,z);
    colour.setHex(c).multiplyScalar(shade);
    col.push(colour.r,colour.g,colour.b);
    if(facial)uv.push((face[0]+x*face[2]*11.75)/576,1-(face[1]+(1.664-y)*560)/384);
    else uv.push(0,0);
  }
  function part(geo,c,j,x,y,z,w,h,d,rx=0,ry=0,rz=0){
    const start=pos.length/3,att=geo.attributes.position;
    geo.scale(w,h,d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    for(let i=0;i<att.count;i++){
      pt.fromBufferAttribute(att,i);vertex(pt.x,pt.y,pt.z,c,j);
    }
    for(const i of geo.index.array)index.push(i+start);
    geo.dispose();
  }
  function oval(...args){part(new T.SphereGeometry(1,12,8),...args)}
  function box(...args){part(new T.BoxGeometry(1,1,1),...args)}
  // Each cross section gives height, half width, depth, then fore/aft shift.
  // Creases vary around each ring to keep the cloth asymmetrical in motion.
  function loft(c,j,x,rows,rough=0,faceUV=false,side=0){
    const start=pos.length/3,N=faceUV?32:18;
    for(let k=0;k<rows.length;k++){
      const [y,w,d,z=0]=rows[k];
      for(let i=0;i<N;i++){
        const a=i*PI*2/N,wrinkle=rough*sin(a*4+k*3.86)*cos(a+k*5);
        let px=x+(w+wrinkle)*sin(a),py=y+wrinkle*.68,pz=z+(d+wrinkle)*cos(a);
        if(side){py=1.457+(w+wrinkle)*sin(a);px=y*side}
        const front=faceUV&&cos(a)>.18&&y>1.536&&y<1.735;
        if(front)pz+=.022*Math.exp(-px*px/.00017-(py-1.64)**2/.00067)-.006*Math.exp(-((py-1.665)**2)/.000095);
        vertex(px,py,pz,faceUV&&!front&&cos(a)<.16?hair:c,j,1+wrinkle*19,front);
        if(k>0){
          const m=start+k*N+i,t=start+k*N+(i+1)%N;
          if(side===1)index.push(m-N,m,t-N,t-N,m,t);else index.push(m-N,t-N,m,t-N,t,m);
        }
      }
    }
  }
  const split=(a,b,v)=>[a,b,max(0,min(1,v))];
  const body=(x,y)=>y<1.14?split(0,1,(y-1.02)/.12):split(1,2,(y-1.14)/.18);
  oval(pants,0,0,.958,-.014,.178,.128,.12);
  for(const s of [-1,1]){
    const hip=s===1?13:17,knee=hip+1,foot=hip+2,x=.097*s;
    const legs=(x,y)=>y>.76?split(hip,0,(y-.889)/.116):y>.25?split(knee,hip,(y-.454)/.123):split(foot,knee,(y-.082)/.11);
    loft(pants,legs,x,[[.15,.064,.071],[.18,.065,.067],[.205,.076,.087],[.235,.065,.068],[.267,.067,.077,-.012],[.356,.077,.091,-.019],[.43,.068,.072],[.473,.07,.07],[.51,.075,.08,.007],[.558,.071,.085,.014],[.603,.078,.084,.008],[.736,.092,.098,.005],[.84,.103,.119],[.933,.106,.12,-.008],[.996,.07,.094,-.01]],.006);
    oval(0x34362f,hip,s*.182,.71,-.008,.029,.094,.084);
    box(pants,hip,s*.201,.757,-.006,.02,.049,.156,0,0,s*.04);
    box(sole,hip,s*.211,.742,.025,.007,.023,.02);
    // Stitched boot uppers, padding, toe caps and tread.
    const boot=(x,y,z)=>split(foot,foot+1,(z-.125)/.065);
    oval(leather,boot,x,.083,.05,.067,.072,.135,-.19);
    oval(0x392c22,boot,x,.062,.133,.066,.042,.076);
    oval(sole,boot,x,.033,.063,.071,.028,.147);
    box(sole,boot,x,.021,-.014,.115,.038,.105);
    oval(leather,knee,x,.152,0,.069,.061,.079);
    oval(sole,knee,x,.192,0,.074,.022,.082);
    for(let k=0;k<5;k++)box(0xa48a68,boot,x,.096+k*.012,.113-k*.012,.08,.006,.008,0,0,k%2?.1:-.1);
    for(let k=0;k<6;k++)box(sole,boot,x,.011,.04+k*.026,.109,.013,.012);

    const arm=s===1?6:10,elbow=arm+1,hand=arm+2;
    const arms=x=>Math.abs(x)<.32?split(arm-1,arm,(Math.abs(x)-.152)/.099):split(arm,elbow,(Math.abs(x)-.46)/.124);
    const sleeve=digger?0x313d4d:jacket;
    loft(sleeve,arms,0,[[.139,.035,.057],[.184,.073,.082],[.224,.081,.087],[.26,.075,.078],[.318,.066,.069],[.399,.07,.066],[.47,.062,.063],[.49,.056,.055],[.523,.062,.067],[.546,.054,.06],[.575,.062,.058],[.606,.061,.061],[.686,.05,.05],[.734,.046,.048],[.753,.051,.05],[.777,.043,.043],[.781,.035,.039]],.0048,false,s);
    loft(web,elbow,0,[[.742,.052,.054],[.749,.056,.055],[.78,.05,.052],[.79,.038,.038]],0,false,s);
    if(!farmer){
      oval(sleeve,arm,.234*s,1.457,0,.086,.084,.085);
      oval(sleeve,elbow,.545*s,1.457,0,.055,.061,.064);
    }
    if(digger||hunter)loft(digger?0xe3dbbf:0x383c31,arm,0,[[.32,.074,.073],[.361,.074,.073]],0,false,s);
    if(hunter)box(metal,arm,.345*s,1.522,0,.029,.011,.045);
    const handColor=digger?0x514433:skin;
    oval(handColor,hand,.825*s,1.458,0,.062,.026,.043);
    for(let k=0;k<4;k++)oval(handColor,hand,s*(.881-.007*Math.abs(k-1)),1.448,-.029+k*.019,.043,.012,.011,0,0,-.26*s);
    oval(handColor,hand,.834*s,1.44,.039,.04,.016,.016,0,-.55*s,-s*.34);
    if(thief&&s===-1){
      box(0xc39553,hand,-.93,1.457,0,.32,.034,.23);
      box(0xffefd6,hand,-.937,1.457,0,.287,.032,.24);
      box(0x573822,hand,-.93,1.456,0,.04,.038,.237);
    }
  }

  loft(jacket,body,0,[[.922,.162,.117],[.949,.197,.133],[.98,.198,.136],[1.026,.183,.134],[1.05,.188,.139],[1.077,.176,.124],[1.115,.174,.133],[1.176,.168,.132],[1.25,.182,.135],[1.348,.203,.144],[1.413,.218,.14],[1.467,.216,.119],[1.495,.167,.099],[1.507,.103,.091],[1.507,.016,.025]],.006);
  oval(0x78503a,3,0,1.541,0,.071,.119,.078);
  box(web,body,0,1.244,.139,.014,.489,.013);
  loft(farmer?pants:web,body,0,[[.974,.207,.149],[1.026,.201,.147]]);
  box(metal,0,0,1.003,.151,.078,.043,.016);
  if(farmer)box(pants,body,0,1.153,.138,.25,.304,.024);
  if(digger)for(const y of [1.124,1.217])loft(0xe4e2bf,body,0,[[y,.19,.15],[y+.048,.19,.15]]);
  for(const s of [-1,1]){
    if(hunter||warden||farmer){
      const tape=hunter?0x64523b:farmer?pants:strap;
      box(tape,2,.126*s,1.369,.13,.046,.254,.036,-.1,0,-s*.06);
      box(tape,2,.135*s,1.486,.012,.049,.05,.243,.11);
      box(web,2,.124*s,1.314,.156,.05,.047,.021);
      box(metal,2,.124*s,1.321,.17,.034,.011,.008);
      box(tape,body,.129*s,1.198,.132,.037,.215,.026,.16,0,s*.15);
    }
    if(!farmer){
      box(jacket,body,.084*s,1.134,.129,.094,.135,.027,0,s*.36,s*.05);
      box(0x563924,body,.088*s,1.188,.146,.094,.006,.009,0,s*.36,s*.05);
      box(metal,body,.053*s,1.186,.16,.012,.023,.009);
    }
    if(hunter||warden){
      box(web,2,.042*s,1.432,.139,.006,.124,.006,.15,0,s*.14);
      oval(0x2d2721,2,.049*s,1.382,.149,.007,.015,.008);
    }
  }
  if(hunter||warden){
    // Worn canvas pack with a rolled rain cover, buckles and side pockets.
    const bag=hunter?0x666344:0x765737;
    oval(bag,2,0,1.292,-.184,.188,.261,.115);
    box(bag,2,0,1.295,-.19,.309,.354,.169);
    oval(0x454833,2,0,1.153,-.252,.162,.103,.061);
    oval(bag,2,0,1.444,-.226,.191,.085,.086);
    box(0x494532,2,0,1.327,-.276,.249,.129,.016);
    box(0xa37842,2,0,1.36,-.286,.062,.044,.008);
    for(const s of [-1,1]){
      box(web,2,.092*s,1.312,-.286,.026,.352,.018);
      box(metal,2,.092*s,1.306,-.3,.033,.037,.017);
      box(web,2,.092*s,1.309,-.313,.022,.023,.012);
      oval(0x464935,2,.157*s,1.228,-.21,.048,.111,.072);
      oval(strap,2,.167*s,1.29,-.213,.044,.017,.068);
    }
    oval(0x5f4231,2,0,1.077,-.21,.186,.047,.076);
  }
  if(!farmer)loft(jacket,2,0,[[1.452,.127,.106],[1.518,.14,.12],[1.544,.105,.091],[1.541,.077,.085]],.006);
  // UV projection of the game's own portrait sheet onto a shaped face.
  loft(skin,4,0,[[1.542,.016,.043,.029],[1.553,.041,.067,.02],[1.581,.066,.083,.012],[1.615,.078,.096,.008],[1.638,.079,.098,.007],[1.656,.081,.1,.006],[1.67,.082,.097,.003],[1.686,.083,.103,.002],[1.707,.082,.1],[1.731,.076,.085],[1.756,.059,.067],[1.775,.006,.006]],0,true);
  for(const s of [-1,1])oval(skin,4,s*.081,1.638,-.002,.015,.033,.02);
  oval(hair,4,0,1.694,-.034,.092,.089,.083);
  oval(hair,4,0,1.629,-.077,.076,.083,.042);
  if(farmer||warden)oval(hair,4,0,1.568,.049,.065,.047,.046);
  if(red){
    oval(jacket,4,0,1.675,-.053,.118,.15,.105);
    for(const s of [1,-1])oval(jacket,4,s*.092,1.627,.02,.024,.115,.086);
    oval(jacket,4,0,1.759,.01,.111,.05,.115);
  }else if(thief){
    oval(0x212327,4,0,1.74,-.014,.101,.082,.106);
    oval(0x191c21,4,0,1.711,-.014,.107,.041,.114);
  }else{
    const hat=farmer?0xbb9359:digger?0xe4dabc:warden?0x464b33:0x62563a;
    const w=farmer?.195:digger?.113:.154;
    oval(hat,4,0,1.713,.009,w,.014,w*1.099,-.064);
    loft(hat,4,0,[[1.71,.105,.119],[1.725,.106,.115],[1.773,.096,.109],[1.803,.082,.103],[1.812,.061,.083],[1.809,.001,.002]],.002);
    loft(leather,4,0,[[1.716,.111,.121],[1.743,.106,.118]]);
    if(digger){box(sole,4,0,1.742,.116,.076,.04,.024);oval(0xffefb4,4,0,1.742,.13,.024,.021,.01)}
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [["position",pos,3],["color",col,3],["uv",uv,2],["skinWeight",weight,4]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(joint,4));geo.setIndex(index);geo.computeVertexNormals();
  const blink={value:0};
  const material=new T.MeshStandardMaterial({roughness:.88,vertexColors:true,side:T.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.portraits={value:faces};shader.uniforms.blink=blink;
    shader.vertexShader="varying vec3 rest; varying vec2 portrait;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrest=position; portrait=uv;");
    shader.fragmentShader="uniform sampler2D portraits; uniform float blink; varying vec3 rest; varying vec2 portrait;\n"+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      float tooth=fract(sin(dot(floor(rest*274.),vec3(19.2,51.25,8.4)))*783.51);
      float seams=sin(rest.y*117.+sin(rest.x*32.+rest.z*11.)*1.6);
      float fold=sin(94.*rest.y+7.*sin(rest.x*11.)+rest.z*28.);
      float pocket=smoothstep(.04,.18,abs(rest.x))*.26;
      float cloth=step(.16,rest.y)*(1.-step(1.51,rest.y));
      float hem=1.-.26*exp(-abs(rest.y-1.026)*46.);
      diffuseColor.rgb*=.89+.19*tooth;
      diffuseColor.rgb*=mix(1.,hem*(.92+.094*seams+pocket*.41*fold),cloth);
      if(rest.y<.24)diffuseColor.rgb+=vec3(.061,.039,.021)*tooth*max(0.,1.-rest.y*3.);
      vec2 faceUV=portrait;
      if(abs(rest.x)<.064)faceUV.y-=.022*blink*exp(-pow(abs(rest.y-1.664)*91.,2.));
      if(portrait.x>.0001 && portrait.y>.0001 && rest.z>.04)diffuseColor.rgb=texture2D(portraits,faceUV).rgb;
    `);
  };
  const mesh=new T.SkinnedMesh(geo,material);
  mesh.add(bones[0]);mesh.bind(new T.Skeleton(bones));
  mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;
  parent.add(mesh);
  const animate=FieldAnimator(T,bones,person,role);
  const offset=(person.x*.031+person.y*.042)%4;
  return {bones,mesh,animate(dt,time,ground){
    const t=(time+offset)%4.18;
    blink.value=Math.max(0,1-Math.abs(t-.34)*14);
    animate(dt,time,ground);
  }};
};
