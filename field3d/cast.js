// Build each local in the motion library's reference T pose, then bind a
// single indexed skin. The same skin deforms through joints and clothing.
window.FieldCast=function(T,parent,person,role,faces){
  const rig=FieldMotion, bones=rig.names.map((name,i)=>{
    const bone=new T.Bone();bone.name=name;bone.position.fromArray(rig.offsets[i]);return bone;
  });
  for(let i=1;i<bones.length;i++)bones[rig.parents[i]].add(bones[i]);
  const hunter=role==="hunter",farmer=role==="farmer",warden=role==="ranger",digger=role==="digger",red=role==="karel",thief=role==="franta";
  const jacket=hunter?0xe39a30:farmer?0x516277:warden?0x49543e:digger?0xd7751c:red?0xa82d21:0x24454a;
  const pants=hunter?0x47493b:farmer?0x594638:warden?0x4c4936:digger?0x303c49:0x30363c;
  const skin=0xbd8260,leather=0x5e3a23,hair=farmer?0x9a9284:warden?0x493a2e:thief?0x853d1d:0x422f23;
  const web=0x39362b,strap=0x968264,metal=0xc0ad81,sole=0x262522;
  const {PI,sin,cos,min,max}=Math;
  const pos=[],uv=[],col=[],joint=[],weight=[],index=[],colour=new T.Color(),pt=new T.Vector3();
  let finish=1;
  // Eye centre, projected portrait width, vertical scale and eye-line tilt.
  const face=hunter?[1310,666,1510,1720,-.116]:farmer?[279,186,1650,1720,-.08]:
    red?[265,717,1480,1710,-.024]:thief?[776,702,1640,1680,.12]:
    warden?[782,178,1550,1780,-.136]:[1253,162,1500,1610,-.19];
  function vertex(x,y,z,c,j,shade=1,facial=false){
    const skinning=typeof j==="function"?j(x,y,z):j;
    const [a,b=0,w=0]=typeof skinning==="number"?[skinning]:skinning;
    joint.push(a,b,0,0);weight.push(1-w,w,0,0);pos.push(x,y,z);
    colour.setHex(c).multiplyScalar(shade);
    col.push(colour.r,colour.g,colour.b);
    if(facial){
      const offset=x*face[2];
      uv.push((face[0]+offset)/1536,1-(face[1]+offset*face[4]+(1.664-y)*face[3])/1024);
    }else uv.push(0,finish);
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
  function oval(...args){
    const small=max(args[5],args[6],args[7])<.045;
    part(new T.SphereGeometry(1,small?8:10,small?5:7),...args);
  }
  function box(...args){part(new T.BoxGeometry(1,1,1),...args)}
  // Sections are measured in metres in the undistorted rest pose. A boxier
  // cross section gives the loaded canvas bags soft sides and rolled edges.
  function loft(c,j,x,rows,rough=0,faceUV=false,side=0,power=1,N=faceUV?36:20){
    const start=pos.length/3, shape=v=>Math.sign(v)*Math.pow(Math.abs(v),power);
    for(let k=0;k<rows.length;k++){
      const [y,w,d,z=0,light=1]=rows[k];
      for(let i=0;i<N;i++){
        const a=i*PI*2/N, sa=sin(a),ca=cos(a);
        const fold=sin(a*4.0+y*21+1.6*sin(a*2.0+y*14))*cos(a+y*36+side);
        const wrinkle=rough*(.8*fold+.33*sin(a*7+k*1.6+x*9));
        let px=x+(w+wrinkle)*shape(sa),py=y+rough*.66*sin(3*a+y*32),pz=z+(d+wrinkle)*shape(ca);
        if(side){
          py=1.457+(w+wrinkle)*sa;
          px=y*side;
        }
        if(faceUV && ca>0){
          const nose=Math.exp(-px*px/.00017-((py-1.638)**2)/.00057);
          const orbit=Math.exp(-((py-1.664)**2)/.000091-((Math.abs(px)-.032)**2)/.00048);
          pz+=.023*nose-.006*orbit+.003*Math.exp(-((py-1.603)**2)/.00014);
        }
        const ao=faceUV ? .99 : light*(1+wrinkle*16);
        vertex(px,py,pz,faceUV && ca<-.43 && y>1.593?hair:c,j,ao,faceUV);
        if(k>0){
          const m=start+k*N+i,t=start+k*N+(i+1)%N;
          if(side===1)index.push(m-N,m,t-N,t-N,m,t);else index.push(m-N,t-N,m,t-N,t,m);
        }
      }
    }
  }
  // Continuous piping, webbing and metal fasteners. The four-sided ribbon
  // follows the shoulder and bends again with the bones when the torso turns.
  function band(c,j,points,w,d,axis=0){
    const start=pos.length/3;
    for(let k=0;k<points.length;k++){
      const [x,y,z,shade=1]=points[k],a=points[max(0,k-1)],b=points[min(points.length-1,k+1)];
      const l=(axis+1)%3,m=(axis+2)%3,u=b[l]-a[l],v=b[m]-a[m],r=d/(Math.hypot(u,v)||1);
      for(let i=0;i<8;i++){
        const t=i*.25*PI,p=[x,y,z],h=sin(t)*r;
        p[axis]+=max(-1,min(1,cos(t)*1.23))*w;
        p[l]-=v*h;p[m]+=u*h;
        vertex(p[0],p[1],p[2],c,j,shade*(.9+.12*Math.abs(sin(t))));
        if(k){
          const f=start+k*8+i,g=start+k*8+(i+1)%8;
          index.push(f-8,g-8,f,g-8,g,f);
        }
      }
    }
  }
  function hardware(c,j,x,y,z,w,h,d){
    const old=finish;
    finish=4;box(c,j,x,y,z,w,h,d);finish=old;
  }
  function buckle(j,x,y,z,size,direction){
    const w=.026*size,h=.021*size;
    for(const s of [-1,1]){
      hardware(metal,j,x+s*w,y,z,.007*size,2*h,.009);
      hardware(metal,j,x,y+s*h,z,2*w,.007*size,.009);
    }
    hardware(0x916b3f,j,x,y,z+.004*direction,.008,h*1.5,.008);
  }
  const split=(a,b,v)=>[a,b,max(0,min(1,v))];
  const body=(x,y)=>y<1.14?split(0,1,(y-1.02)/.12):split(1,2,(y-1.14)/.18);
  oval(pants,0,0,.958,-.014,.178,.128,.12);
  for(const s of [-1,1]){
    finish=1;
    const hip=s===1?13:17,knee=hip+1,foot=hip+2,x=.097*s;
    const legs=(x,y)=>y>.76?split(hip,0,(y-.889)/.116):y>.25?split(knee,hip,(y-.454)/.123):split(foot,knee,(y-.082)/.11);
    loft(pants,legs,x,[[.15,.064,.071],[.18,.065,.067],[.205,.076,.087],[.235,.065,.068],[.267,.067,.077,-.012],[.356,.077,.091,-.019],[.43,.068,.072],[.473,.07,.07],[.51,.075,.08,.007],[.558,.071,.085,.014],[.603,.078,.084,.008],[.736,.092,.098,.005],[.84,.103,.119],[.933,.106,.12,-.008],[.996,.07,.094,-.01]],.006);
    loft(0x404237,hip,.18*s,[[.62,.02,.065,-.004,.55],[.633,.034,.084,-.005],
      [.718,.036,.089,-.005],[.741,.032,.082,-.003]],.002,false,0,.51,12);
    box(pants,hip,s*.201,.757,-.006,.02,.049,.156,0,0,s*.04);
    box(sole,hip,s*.211,.742,.025,.007,.023,.02);
    // Stitched boot uppers, padding, toe caps and tread.
    band(0x302f2a,legs,[[x+s*.065,.219,0],[x+s*.071,.339,-.01],[x+s*.071,.468,-.003],
      [x+s*.077,.552,.009],[x+s*.081,.62,.007],[x+s*.091,.748,.005],[x+s*.101,.839,0]],.0035,.003,2);
    loft(pants,legs,x,[[.182,.064,.076,0,.7],[.203,.082,.084],
      [.221,.079,.077,0,.81],[.23,.068,.071]],.002);
    finish=3;
    const boot=(x,y,z)=>split(foot,foot+1,(z-.125)/.065);
    oval(leather,boot,x,.083,.05,.067,.072,.135,-.19);
    oval(0x392c22,boot,x,.062,.133,.066,.042,.076);
    oval(sole,boot,x,.033,.063,.071,.028,.147);
    box(sole,boot,x,.021,-.014,.115,.038,.105);
    oval(leather,knee,x,.152,0,.069,.061,.079);
    oval(sole,knee,x,.192,0,.074,.022,.082);
    for(let k=0;k<5;k++)box(0xa48a68,boot,x,.096+k*.012,.113-k*.012,.08,.006,.008,0,0,k%2?.1:-.1);
    for(let k=0;k<6;k++)box(sole,boot,x,.011,.04+k*.026,.109,.013,.012);

    loft(leather,knee,x,[[.12,.068,.069],[.164,.071,.074],[.18,.075,.08],
      [.19,.072,.077]],.001,false,0,.81,12);
    band(0x714628,knee,[[x,.083,-.07],[x,.117,-.078],[x,.174,-.084],[x,.199,-.078]],.014,.006);
    hardware(metal,knee,x,.133,-.085,.009,.009,.005);
    finish=farmer?7:1;
    const arm=s===1?6:10,elbow=arm+1,hand=arm+2;
    const arms=x=>Math.abs(x)<.32?split(arm-1,arm,(Math.abs(x)-.168)/.103):split(arm,elbow,(Math.abs(x)-.46)/.124);
    const sleeve=digger?0x313d4d:jacket;
    loft(sleeve,arms,0,[[.104,.042,.076],[.144,.059,.087],[.176,.059,.093],
      [.207,.061,.092],[.228,.066,.089],[.258,.073,.082],[.287,.073,.078],[.318,.069,.074],
      [.355,.068,.07],[.386,.071,.071],[.421,.065,.066],[.449,.067,.068],[.474,.062,.062],
      [.491,.058,.059],[.511,.062,.067],[.527,.066,.068],[.547,.061,.061],[.564,.058,.06],
      [.583,.065,.066],[.609,.062,.062],[.648,.059,.058],[.684,.057,.055],[.71,.053,.054],
      [.723,.05,.052],[.734,.055,.053],[.753,.051,.05],[.777,.043,.043],[.781,.035,.039]],.0048,false,s);
    finish=1;
    loft(web,elbow,0,[[.746,.05,.052],[.751,.056,.055],[.777,.048,.05],
      [.787,.039,.037],[.787,.021,.022]],0,false,s);
    finish=farmer?7:1;
    oval(sleeve,arm,.229*s,1.451,0,.068,.071,.078);
    oval(sleeve,elbow,.538*s,1.457,0,.052,.054,.056);
    finish=1;
    if(digger)loft(0xe3dbbf,arm,0,[[.32,.078,.079],[.361,.078,.079]],0,false,s);
    if(hunter||warden)loft(warden?0x353c32:0xa87129,arm,0,[[.301,.075,.078],
      [.308,.075,.078],[.313,.075,.078]],0,false,s);
    if(hunter && s===1){
      loft(0x302d28,elbow,0,[[.756,.056,.055],[.781,.054,.054]],0,false,s);
      hardware(metal,elbow,.77,1.512,0,.036,.009,.035);
      box(0x192a29,elbow,.77,1.517,0,.028,.004,.028);
    }
    finish=digger?3:5;
    const handColor=digger?0x514433:0xaf7451;
    oval(handColor,hand,.798*s,1.455,0,.033,.026,.034);
    oval(handColor,hand,.824*s,1.458,0,.052,.025,.041);
    for(let k=0;k<4;k++){
      const dz=-.029+k*.0185,l=.038-.005*Math.abs(k-1);
      oval(handColor,hand,s*(.87-.002*Math.abs(k-1)),1.452,dz,l,.0105,.009,0,0,-.22*s);
      oval(handColor,hand,s*(.866+l),1.438,dz,.016,.0088,.0087,0,0,-.72*s);
    }
    oval(handColor,hand,.834*s,1.44,.039,.04,.016,.016,0,-.55*s,-s*.34);
    finish=3;
    if(thief&&s===-1){
      box(0xc39553,hand,-.93,1.457,0,.32,.034,.23);
      box(0xffefd6,hand,-.937,1.457,0,.287,.032,.24);
      box(0x573822,hand,-.93,1.456,0,.04,.038,.237);
    }
  }

  // Anatomical slopes from the waist to the shoulder. The closely spaced
  // rings at cuffs, elbows, hem and collar hold narrow garment creases.
  finish=farmer?7:1;
  loft(jacket,body,0,[
    [.93,.163,.114,0,.68],[.946,.184,.131,0,.8],[.97,.192,.136],
    [1.01,.188,.139,0,.79],[1.032,.193,.144,.003,.98],[1.049,.183,.137,0,.8],
    [1.063,.193,.144,.003],[1.084,.18,.13,0,.9],[1.119,.174,.133],
    [1.176,.175,.133],[1.202,.178,.14],[1.218,.174,.137,0,.95],
    [1.25,.182,.135],[1.348,.203,.146,.003],[1.406,.217,.138,.005],
    [1.438,.214,.132],[1.462,.197,.119],[1.49,.157,.102],[1.51,.107,.094],
    [1.519,.04,.05]
  ],.0052,false,0,.91,24);
  finish=5;
  oval(0x815238,3,0,1.553,-.008,.061,.089,.063);
  finish=3;
  loft(farmer?pants:web,body,0,[[.957,.198,.14,0,.73],[.963,.2,.145],
    [1.006,.198,.145],[1.011,.195,.141,0,.82]],.0008);
  hardware(0xa88761,0,0,.985,.147,.079,.04,.012);
  box(web,0,0,.985,.154,.059,.025,.007);
  for(const s of [-1,1]){
    box(0x553826,0,s*.119,.982,-.118,.032,.069,.021,0,s*.6,0);
    hardware(metal,0,s*.119,.983,-.131,.01,.01,.006);
  }
  finish=1;
  if(farmer){
    band(pants,body,[[0,.99,.126],[0,1.068,.149],[0,1.178,.151],[0,1.258,.144],[0,1.273,.138]],.141,.017);
    band(0x6a5235,body,[[-.105,1.21,.153],[0,1.205,.168],[.105,1.21,.153]],.006,.004,1);
    for(const s of [-1,1])hardware(0xb89353,body,s*.119,1.253,.151,.02,.02,.007);
  }else{
    band(0x383728,body,[[0,1.01,.143],[0,1.058,.151],[0,1.13,.14],[0,1.23,.143],
      [0,1.352,.158],[0,1.416,.15],[0,1.474,.126],[0,1.5,.105]],.009,.006);
    hardware(0xc3b091,2,0,1.396,.157,.012,.039,.006);
  }
  if(digger)for(const y of [1.124,1.217]){
    loft(0xede8c5,body,0,[[y,.19,.148],[y+.044,.19,.148]],.002);
    loft(0xafa88f,body,0,[[y+.013,.191,.15],[y+.032,.191,.15]],.001);
  }
  for(const s of [-1,1]){
    if(hunter||warden||farmer){
      const tape=hunter?0x897146:farmer?0x61422b:strap;
      finish=farmer?3:2;
      const path=[[s*.159,1.038,.052],[s*.15,1.125,.078],[s*.126,1.232,.119],
        [s*.112,1.297,.14],[s*.109,1.372,.143],[s*.116,1.439,.123],
        [s*.122,1.481,.08],[s*.13,1.505,0],[s*.134,1.479,-.074],
        [s*.124,1.432,-.122],[s*.098,1.311,-.145]];
      if(farmer)path.push([s*.081,1.205,-.132],[s*.056,1.006,-.149]);
      band(web,body,path,farmer?.022:.032,.014);
      band(tape,body,path.map(([x,y,z])=>[x,y+.004,z+Math.sign(z)*.007]),farmer?.017:.026,.011);
      buckle(2,s*.112,1.323,.159,.9,1);
      finish=1;
    }
    if(!farmer && !digger){
      // Front storm flaps and zips follow the rib cage.
      band(jacket,body,[[s*.082,1.07,.126,.72],[s*.082,1.09,.132],[s*.079,1.18,.134],
        [s*.076,1.204,.128]],.052,.014);
      band(0x543819,body,[[s*.034,1.185,.151],[s*.076,1.179,.147],[s*.127,1.17,.131]],.004,.003,1);
      hardware(metal,body,.042*s,1.176,.154,.009,.023,.006);
    }
    if(!farmer){
      band(0x543222,2,[[.053*s,1.389,.151],[.055*s,1.451,.131],[.061*s,1.51,.103]],.0027,.003);
      oval(0x2d2721,2,.053*s,1.39,.151,.007,.015,.008);
    }
  }
  if(hunter||warden){
    band(0x52482d,2,[[-.106,1.362,.159],[.003,1.354,.164],[.106,1.362,.159]],.012,.006,1);
    box(web,2,.014,1.355,.174,.041,.031,.011);
  }
  if(hunter||warden){
    // Worn canvas daypack. All components attach to the same chest bone so
    // the load stays coherent when the wearer turns, runs or bends down.
    const bag=hunter?0x797850:0x735138,shade=hunter?0x4c5136:0x443123;
    const flap=hunter?0x8a8557:0x896541, hide=0x714026,edge=0xab7747;
    const pack=(c,x,rows,rough=.003,power=.63)=>loft(c,2,x,rows,rough,false,0,power);
    finish=2;
    pack(bag,0,[
      [1.035,.119,.047,-.209,.6],[1.046,.151,.078,-.207,.7],
      [1.085,.17,.101,-.211,.84],[1.14,.176,.107,-.211,.9],
      [1.21,.17,.108,-.209,.93],[1.26,.172,.12,-.204,.85],
      [1.34,.182,.113,-.206,1],[1.375,.178,.117,-.208,.7],
      [1.407,.163,.107,-.21,.72],[1.458,.165,.099,-.209,.73],
      [1.49,.132,.075,-.217,.9],[1.512,.062,.032,-.214,1]
    ],.005);
    // Expandable exterior pocket with a reinforced foot and stitched lip.
    pack(shade,0,[[1.095,.118,.027,-.306,.56],[1.119,.142,.042,-.303,.82],
      [1.205,.144,.051,-.302],[1.228,.137,.048,-.302],[1.242,.119,.038,-.297,.81]]);
    pack(bag,0,[[1.198,.14,.046,-.307,.46],[1.207,.146,.052,-.307,.92],
      [1.23,.147,.05,-.307],[1.247,.137,.034,-.302,.74],[1.252,.119,.022,-.303]],.002);
    pack(flap,0,[[1.312,.146,.085,-.249,.52],[1.326,.173,.104,-.245,.97],
      [1.373,.181,.1,-.245],[1.411,.178,.105,-.238,.96],
      [1.437,.165,.095,-.228,.75],[1.463,.138,.078,-.217,.56]],.003);
    finish=3;
    pack(hide,0,[[1.025,.07,.041,-.217,.53],[1.035,.138,.069,-.213,.67],
      [1.052,.168,.104,-.215,.91],[1.087,.176,.109,-.213],[1.103,.174,.107,-.214,.76]],.002);
    band(edge,2,[[-.157,1.329,-.318],[-.131,1.323,-.335],[-.067,1.32,-.35],
      [0,1.317,-.353],[.067,1.32,-.35],[.131,1.323,-.335],[.157,1.329,-.318]],.0038,.003,1);
    band(hide,2,[[-.136,1.206,-.337],[-.09,1.205,-.355],[0,1.204,-.362],
      [.09,1.205,-.355],[.136,1.206,-.337]],.0036,.003,1);
    // Stitched leather patch. Two small ventilation holes.
    box(0xa06232,2,0,1.368,-.353,.054,.054,.008,0,0,.785);
    for(const s of [-1,1])box(0x372c23,2,s*.008,1.368,-.358,.005,.021,.005);
    for(const s of [-1,1]){
      const x=.097*s;
      band(hide,2,[[x,1.103,-.336,.64],[x,1.124,-.346],[x,1.202,-.364],
        [x,1.232,-.358],[x,1.265,-.336],[x,1.31,-.34],[x,1.349,-.349],
        [x,1.406,-.345],[x,1.437,-.333],[x,1.459,-.31],[s*.111,1.492,-.296]],.018,.007);
      band(edge,2,[[x+s*.013,1.2,-.37],[x+s*.013,1.267,-.343],
        [x+s*.013,1.33,-.351],[x+s*.013,1.394,-.352]],.0018,.0018);
      buckle(2,x,1.285,-.349,.95,-1);
      hardware(metal,2,x,1.144,-.355,.011,.011,.005);
      finish=2;
      if(s===1){
        // A battered blue enamel water bottle peeks out of an elastic sleeve.
        finish=4;
        pack(0x42737a,.189,[[1.208,.049,.049,-.224],[1.341,.048,.048,-.224],
          [1.356,.047,.047,-.224],[1.371,.031,.031,-.224],[1.378,.023,.023,-.224]],0,1);
        pack(0xaaa994,.189,[[1.373,.031,.031,-.224],[1.38,.032,.032,-.224],[1.381,.029,.029,-.224],[1.403,.029,.029,-.224],
          [1.406,0,0,-.224]],0,1);
        finish=2;
      }
      const top=s===1?1.246:1.291;
      pack(shade,s*.18,[[1.092,.024,.038,-.22,.55],[1.119,.054,.067,-.218,.9],
        [top-.014,.06,.076,-.217],[top,.058,.075,-.219,.7]],.003);
      pack(bag,s*.18,[[top-.026,.062,.079,-.219,.72],[top-.003,.062,.078,-.219],[top+.006,.054,.066,-.219]],.001);
      if(s===-1){
        pack(flap,s*.18,[[top-.008,.061,.079,-.222,.69],[top+.024,.06,.074,-.218],
          [top+.041,.054,.069,-.218],[top+.057,.01,.015,-.218]],.002);
        band(hide,2,[[-.18,1.238,-.299],[-.18,1.306,-.302],[-.18,1.342,-.264]],.012,.006);
        hardware(metal,2,-.18,1.25,-.307,.012,.013,.008);
      }
      finish=3;
    }
    // The compressed crown follows the curvature of the load.
    band(0x383323,2,[[-.145,1.429,-.292],[-.109,1.436,-.307],[0,1.44,-.312],[.109,1.436,-.307],[.145,1.429,-.292]],.006,.005,1);
    // A compact storm cape rolled across the top. Rumpled concentric ends
    // and two dark compression straps keep the silhouette readable at distance.
    finish=2;
    const roll=hunter?0xb7a078:0x737b55;
    const tube=(c,rows,rough,shade=1)=>{
      const start=pos.length;
      loft(c,2,0,rows.map(([x,r])=>[x,r,r,-.233,shade]),rough,false,1,1,16);
      for(let i=start+1;i<pos.length;i+=3)pos[i]+=.036;
    };
    tube(roll,[[-.203,0],[-.202,.034],[-.199,.055],[-.183,.06],[-.135,.059],[-.11,.05],
      [-.085,.058],[-.017,.061],[.046,.06],[.093,.059],[.112,.052],[.133,.06],[.183,.059],[.201,.053],[.203,.031],[.203,.001]],.0027);
    for(const s of [-1,1]){
      tube(shade,[[s*.093,.06],[s*.101,.059],[s*.12,.058],[s*.129,.06]],.0006);
      tube(0x65533b,[[s*.2,.04],[s*.204,.036],[s*.205,.014]],0);
      tube(roll,[[s*.205,.031],[s*.207,.028],[s*.208,.006]],.001,.81);
      hardware(0x9c8558,2,s*.111,1.499,-.294,.037,.014,.006);
    }
    finish=1;
  }
  if(farmer){
    finish=7;
    loft(jacket,2,0,[[1.469,.129,.124],[1.503,.111,.106],[1.531,.094,.099],
      [1.536,.074,.081]],.002);
    for(const s of [-1,1]){
      band(0x354551,2,[[.049*s,1.447,.134],[.068*s,1.5,.092],[.056*s,1.528,.075]],.025,.008);
    }
    finish=1;
  }
  if(!farmer){
    // Soft, folded hood at the back below the nape.
    loft(jacket,2,0,[[1.413,.099,.063,-.093,.71],[1.456,.143,.095,-.074,.89],
      [1.5,.144,.106,-.052],[1.527,.125,.099,-.064],[1.522,.105,.087,-.048,.63]],.004);
    loft(jacket,2,0,[[1.449,.102,.107,0,.8],[1.492,.119,.118],
      [1.506,.116,.113],[1.525,.122,.114],[1.538,.112,.105],[1.534,.081,.079,0,.52]],.002);
  }
  const headStart=pos.length;
  // The atlas is projected across a continuous mesh, including the sides of
  // the head. Feathering at the temples avoids dragging UVs into other faces.
  finish=5;
  loft(skin,4,0,[[1.544,.012,.036,.034],[1.551,.038,.061,.028],[1.565,.056,.075,.02],
    [1.581,.066,.083,.012],[1.599,.072,.089,.009],[1.61,.075,.092,.008],
    [1.625,.078,.096,.008],[1.638,.081,.098,.007],[1.648,.082,.099,.007],
    [1.657,.082,.1,.006],[1.665,.082,.1,.005],[1.677,.083,.101,.004],
    [1.686,.083,.104,.002],[1.709,.083,.102],[1.731,.076,.085],
    [1.756,.059,.067],[1.775,.006,.006]],0,true);
  for(const s of [-1,1]){
    oval(skin,4,s*.081,1.635,-.002,.015,.034,.02);
    oval(0x8c4c35,4,s*.091,1.639,.003,.006,.021,.011);
  }
  finish=6;
  loft(hair,4,0,[[1.568,.046,.023,-.067,.55],[1.584,.07,.041,-.066,.74],
    [1.615,.078,.053,-.069],[1.649,.082,.069,-.054],[1.675,.091,.077,-.05],
    [1.709,.095,.082,-.034],[1.741,.081,.072,-.02,.58]],.004);
  for(const s of [-1,1]){
    oval(hair,4,s*.069,1.662,-.039,.028,.052,.059);
    oval(hair,4,s*.079,1.67,.022,.011,.036,.023);
  }
  // A soft broken silhouette around the temples and the nape.
  for(let i=0;i<11;i++){
    const t=(i-5)*.237;
    oval(hair,4,sin(t)*.077,1.61+.008*sin(i*3.67),-.049-.045*cos(t),
      .014+.003*cos(i),.034+.004*sin(i*2.7),.015,.15*sin(i),t*.3,.28*cos(i*2));
  }
  if(farmer||warden||thief){
    const beard=farmer?0xa99c82:hair;
    loft(beard,4,0,[[1.535,.025,.022,.049,.65],[1.548,.047,.042,.044],
      [1.567,.062,.047,.042],[1.579,.067,.041,.041],[1.59,.065,.037,.039]],.0019);
  }
  finish=1;
  if(red){
    loft(jacket,4,0,[[1.523,.074,.053,-.058,.56],[1.565,.115,.094,-.054],
      [1.635,.117,.099,-.046],[1.72,.114,.122,-.023],[1.771,.108,.13],
      [1.8,.081,.099],[1.821,0,0]],.003);
    for(const s of [1,-1]){
      oval(jacket,4,s*.096,1.633,.013,.029,.117,.086);
      band(0x621417,4,[[s*.081,1.536,.049],[s*.089,1.597,.076],[s*.083,1.681,.086],[s*.059,1.745,.089]],.008,.022);
      band(jacket,4,[[s*.091,1.53,.042],[s*.105,1.593,.079],[s*.1,1.683,.079],
        [s*.077,1.744,.09],[s*.034,1.769,.079],[0,1.776,.073]],.021,.035);
    }
    oval(jacket,4,0,1.77,.062,.1,.039,.07);
  }else if(thief){
    finish=8;
    loft(0x242729,4,0,[[1.681,.089,.109],[1.699,.099,.117],[1.722,.102,.118],
      [1.729,.102,.117],[1.737,.094,.112],[1.771,.086,.092,-.008],
      [1.795,.071,.071,-.014],[1.812,0,0,-.026]],.001);
  }else if(digger){
    finish=9;
    loft(0xe5d6aa,4,0,[[1.688,.113,.132,.007],[1.697,.113,.131,.007],
      [1.701,.101,.115],[1.763,.093,.109],[1.791,.061,.065],[1.795,0,0]]);
    loft(0x31332f,4,0,[[1.71,.105,.12],[1.736,.1,.119]]);
    box(sole,4,0,1.731,.12,.076,.045,.025);
    hardware(0xffefb4,4,0,1.732,.135,.051,.026,.008);
  }else{
    const hat=farmer?0xc7a269:warden?0x5b5940:0x6e6847;
    const w=farmer?.195:warden?.148:.156;
    finish=farmer?8:2;
    // The undulating brim closes back onto its underside to keep a thin,
    // continuous silhouette under the camera and above the face.
    const start=pos.length;
    loft(hat,4,0,[[1.705,.089,.101],[1.703,w*.84,w*.95],[1.7,w,w*1.08],
      [1.707,w*1.01,w*1.09],[1.71,w*.986,w*1.067],[1.714,w*.83,w*.96],
      [1.724,.097,.113],[1.743,.099,.113],[1.779,.09,.101],
      [1.798,.084,.093],[1.804,.073,.082],[1.796,.052,.059],[1.788,0,0]],0,false,0,1,32);
    for(let i=start;i<pos.length;i+=3){
      const x=pos[i],z=pos[i+2],a=Math.atan2(x,z);
      const bend=max(0,(Math.hypot(x,z)-.098)/(w-.098));
      pos[i+1]+=bend*(.008*cos(3*a+.6)-.009*cos(a*2)+.009*cos(a)-.003);
    }
    finish=3;
    loft(warden?0x422c1f:farmer?0x533627:0x51472e,4,0,[[1.721,.103,.119],
      [1.726,.104,.12],[1.749,.102,.115],[1.752,.1,.114]],.0006,false,0,1,28);
    for(const s of [-1,1]){
      box(hat,4,.063*s,1.736,-.093,.014,.036,.009,0,-s*.64,.09*s);
      hardware(metal,4,.097*s,1.761,.009,.008,.012,.012);
      if(warden && s===1){
        finish=2;
        loft(0x918257,4,.104,[[1.724,.002,.003,.018],[1.75,.004,.014,.009],
          [1.777,.004,.017,-.008],[1.802,.003,.01,-.029],[1.816,.001,.002,-.045]],0,false,0,1,8);
        band(0xd0ba86,4,[[.106,1.724,.018],[.11,1.756,.006],[.109,1.783,-.011],[.105,1.808,-.034]],.001,.001);
      }
    }
  }
  for(let i=headStart;i<pos.length;i+=3){
    pos[i]*=1.054;
    pos[i+1]=1.603+(pos[i+1]-1.603)*1.045;
    pos[i+2]=.003+pos[i+2]*1.05;
  }
  const geo=new T.BufferGeometry();
  for(const [name,data,size] of [["position",pos,3],["color",col,3],["uv",uv,2],["skinWeight",weight,4]])geo.setAttribute(name,new T.Float32BufferAttribute(data,size));
  geo.setAttribute("skinIndex",new T.Uint16BufferAttribute(joint,4));geo.setIndex(index);geo.computeVertexNormals();
  const blink={value:0};
  const material=new T.MeshStandardMaterial({roughness:.88,vertexColors:true,side:T.DoubleSide});
  // Surface IDs share the existing UV attribute with the portrait sheet.
  // Stable rest-space fibres follow deformation without screen-space noise.
  material.onBeforeCompile=shader=>{
    shader.uniforms.portraits={value:faces};shader.uniforms.blink=blink;
    shader.vertexShader="varying vec3 rest; varying vec2 portrait;\n"+shader.vertexShader.replace("#include <begin_vertex>","#include <begin_vertex>\nrest=position; portrait=uv;");
    shader.fragmentShader=`
      uniform sampler2D portraits;
      uniform float blink;
      varying vec3 rest;
      varying vec2 portrait;
      float fibre(vec3 p){
        vec3 q=fract(p*.1031);
        q+=dot(q,q.yzx+33.33);
        return fract((q.x+q.y)*q.z);
      }
    `+shader.fragmentShader.replace("#include <color_fragment>",`
      #include <color_fragment>
      bool facePatch=portrait.x>0.;
      float kind=facePatch?5.:floor(portrait.y+.5);
      float rough=.82;
      float relief=0.;
      float metallic=0.;
      vec3 widthPx=fwidth(rest);
      float visibleThreads=1.-smoothstep(.002,.011,max(widthPx.x,max(widthPx.y,widthPx.z)));
      float fleck=fibre(floor(rest*278.))-.5;
      float grain=fibre(floor(rest*87.))-.5;
      float mottling=fibre(floor(rest*131.))-.5;
      vec3 albedo=diffuseColor.rgb;
      if(kind==5.){
        rough=.68;
        if(facePatch){
          vec2 coords=portrait;
          float eyelids=exp(-pow(abs(rest.y-1.664)*108.,2.))*(1.-smoothstep(.048,.069,abs(rest.x)));
          coords.y-=.022*blink*eyelids;
          vec3 skin=texture2D(portraits,coords).rgb;
          float projection=smoothstep(.017,.068,rest.z)*smoothstep(1.539,1.56,rest.y)*(1.-smoothstep(1.698,1.731,rest.y));
          albedo=mix(albedo,skin*1.16,projection);
        }
      } else if(kind==4.){
        metallic=.64;rough=.41+.095*grain;
        albedo*=1.+grain*.16;
      } else if(kind==6.){
        float strands=sin(rest.x*1018.+rest.z*779.+sin(rest.y*157.+rest.x*97.)*2.4);
        relief=.000096*strands*visibleThreads;
        albedo*=.92+strands*.13*visibleThreads+grain*.16;
        rough=.69;
      } else {
        vec2 st=vec2(rest.x+.61*rest.z,rest.y-.29*rest.z);
        vec2 weave=sin(st*1180.);
        float threads=weave.x*weave.y*visibleThreads;
        float coarse=.52*sin(31.*rest.x+14.*rest.y+55.*rest.z)+.48*cos(55.*rest.y-29.*rest.z);
        if(kind==7.){
          // Václav's check shirt, including the sleeves.
          vec2 check=abs(fract(st*10.)-.5);
          float broad=step(.24,check.x)+step(.24,check.y);
          float thin=step(.44,check.x)+step(.44,check.y);
          albedo*=.59+.37*broad;
          albedo+=vec3(.21,.146,.072)*thin;
        }else if(kind==8.){
          float rib=sin(127.*atan(rest.x,rest.z)+rest.y*3.);
          albedo*=1.+rib*.22*visibleThreads+.18*grain;
        }else if(kind==3.){
          rough=.54+.08*grain;
          albedo*=1.+.14*coarse+.16*grain;
        }else if(kind==9.){
          rough=.49;
        }else if(kind==2.){
          float seams=smoothstep(.05,.13,abs(rest.x))*(1.-smoothstep(.16,.18,abs(rest.x)));
          albedo*=.96+.12*coarse+.09*mottling+.055*threads;
          if(rest.z<-.29)albedo*=1.-.14*seams;
        }else{
          rough=.77;
          // Low frequency folds, disrupted by the tailoring of the panel.
          float folds=sin(rest.y*85.+rest.z*33.+sin(rest.x*27.+rest.y*13.)*2.7);
          albedo*=.98+.054*coarse+.06*folds;
          if(rest.y<.34)albedo+=vec3(.04,.023,.011)*(.63+grain)*(1.-smoothstep(.025,.34,rest.y));
        }
        // Larger folds follow the sleeve or torso. This height field drives
        // lighting via derivatives of the skinned view-space position.
        float sleeve=step(.24,abs(rest.x))*step(1.33,rest.y)*step(rest.y,1.55);
        vec2 warp=mix(vec2(rest.x+.61*rest.z,rest.y),vec2(rest.y+.55*rest.z,abs(rest.x)),sleeve);
        float arc=sin(warp.x*41.+warp.y*21.)+cos(warp.x*10.+rest.z*33.);
        float pleat=sin(warp.y*99.+2.2*arc+warp.x*28.)+.37*sin(warp.y*193.-arc+warp.x*43.);
        float join=smoothstep(.15,.38,rest.y)*(1.-smoothstep(1.53,1.59,rest.y));
        if(kind==1. || kind==7.){
          float elbow=1.-smoothstep(.04,.19,abs(warp.y-.52));
          float drape=mix(.52+.3*elbow,.67+.24*elbow,sleeve);
          relief=mix(.0001,.00174,join)*drape*pleat;
          albedo*=1.+.053*join*drape*pleat;
          // Suede elbow panels follow the sleeve surface through every pose.
          if(kind==1. && sleeve>.5 && rest.z<-.018){
            float panel=length(vec2((abs(rest.x)-.54)*11.8,(rest.y-1.457)*20.));
            float rim=1.-smoothstep(.0,.08,abs(panel-.94));
            float suede=1.-smoothstep(.94,1.01,panel);
            albedo*=mix(vec3(1.),vec3(.57,.48,.45),suede);
            albedo*=1.-rim*.32;
            relief+=.0015*suede-.0012*rim;
          }
        }else if(kind==2.){
          relief=.00077*pleat;
        }else if(kind==3.){
          float stitch=step(.525,fract(rest.y*98.))*(1.-smoothstep(.001,.0026,abs(abs(rest.x)-.108)));
          if(rest.z<-.32 && rest.y>1.113)albedo+=vec3(.17,.097,.043)*stitch;
          relief=.0004*pleat;
        }
        relief+=.00017*visibleThreads*(fleck+.56*threads);
        albedo*=1.+.08*grain+.07*mottling+visibleThreads*(.138*fleck+.036*threads);
      }
      diffuseColor.rgb=albedo;
    `).replace("#include <roughnessmap_fragment>","#include <roughnessmap_fragment>\nroughnessFactor=rough;")
       .replace("#include <metalnessmap_fragment>","#include <metalnessmap_fragment>\nmetalnessFactor=metallic;")
       .replace("#include <normal_fragment_maps>",`
          #include <normal_fragment_maps>
          vec3 dx=-dFdx(vViewPosition),dy=-dFdy(vViewPosition);
          vec3 du=cross(dy,normal),dv=cross(normal,dx);
          float det=dot(dx,du);
          vec3 slope=(dFdx(relief)*du+dFdy(relief)*dv)*sign(det)/max(abs(det),.000002);
          normal=normalize(normal-slope*min(1.,.51/max(length(slope),.001)));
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
