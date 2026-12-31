// Built environment in metres. All surface maps and signs are generated locally.
(() => {
  "use strict";
  window.FieldPlaces = function FieldPlaces(T, root, world, ground, merge) {
    const { PI, sin, cos, atan2, hypot } = Math, half = PI / 2;
    const id = world.id;
    let seed = 39117;
    const random = () => (seed = Math.imul(1664525, seed) + 1013904223 >>> 0) / 4294967296;
    const h = (x, z) => ground(x, z) || 0;

    // Fine-grained albedo and relief. Keep the texture scale in metres across wall joints.
    function texture(width, height, paint, repeat = true) {
      const c = document.createElement('canvas');
      c.width = width; c.height = height;
      paint(c.getContext('2d'), width, height);
      const t = new T.CanvasTexture(c);
      if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
      t.colorSpace = T.SRGBColorSpace;
      t.anisotropy = 4;
      return t;
    }
    function surface(style) {
      return texture(256, 256, (g, w, h) => {
        const image = g.createImageData(w, h);
        for (let y = 0, k = 0; y < h; ++y) {
          for (let x = 0; x < w; ++x) {
            const u = x * PI / 128, v = y * PI / 128;
            const clouds = sin(u*3 + sin(v*4)) * 4 + sin(v*2 - 2*cos(u)) * 6 + sin(u*11+v*7) * 2;
            let value = 223 + clouds + (random()-.5) * 28;
            if (style === 'wood') {
              const grain = x + sin(v + sin(u*3)) * 1.8 + .6*sin(v*4 + u*6);
              value += 17*sin(grain*2.7) - 36*Math.pow(cos(grain*.78), 12) - 12*Math.pow(cos(grain*1.6), 6);
              value += 16*sin(grain*.295+sin(v)*.46) - 28*Math.pow(cos(grain*.15),20);
            } else if (style === 'roof') {
              const row = y >> 5, tile = (x + (row & 1)*8) % 16;
              const course = (y + Math.floor(2.5 * cos(tile*.39))) & 31;
              value -= 14 + 29*cos(tile*.3927) + 13*cos(Math.floor((x+(row&1)*8)/16)*31 + row*37);
              if (course < 7) value *= .43 + course*.08;
              if (tile === 0) value *= .72;
              if (course === 31) value += 23;
            } else if (style === 'plaster') {
              const erosion = .6 * sin(7*u+cos(v)*4) + .5 * cos(v*19+sin(u*9)) + .3*sin(24*u+v*39);
              value += 5*erosion + clouds*.6 - (erosion>1.02?26:0);
            } else if (style === 'stone') {
              value += (random() - .5) * 54;
              if (random() < .045) value -= 76;
            }
            image.data[k++] = value; image.data[k++] = value;
            image.data[k++] = value; image.data[k++] = 255;
          }
        }
        g.putImageData(image, 0, 0);
      });
    }
    const mats = {};
    function finish(name, roughness, metalness, scale, map, bump = 0, glow = 0) {
      const material = new T.MeshStandardMaterial({ roughness, metalness, vertexColors: true });
      if (map) material.map = map;
      if (bump) { material.bumpMap = map; material.bumpScale = bump; }
      if (glow) { material.emissive.setHex(glow); material.emissiveIntensity = 1.2; }
      material.userData.uv = scale;
      material.name = 'places/' + name;
      mats[name] = material;
      return name;
    }
    const plaster = finish('stucco', .93, 0, 2.8, surface('plaster'), .019);
    const timber = finish('oak', .84, 0, 1.4, surface('wood'), .014);
    const tile = finish('tile', .75, .02, 2.4, surface('roof'), .027);
    const stone = finish('stone', .94, 0, 1.7, surface('stone'), .022);
    const iron = finish('iron', .44, .54, 1);
    const brass = finish('brass', .33, .59, 1);
    const paint = finish('paint', .79, .04, 1);
    const pane = finish('pane', .14, .26, 0, texture(256, 256, g => {
      const sky = g.createLinearGradient(0,0,42,256);
      sky.addColorStop(0,'#ccdae3'); sky.addColorStop(.4,'#a4b9bf');
      sky.addColorStop(.67,'#7a8d91'); sky.addColorStop(1,'#25313d');
      g.fillStyle = sky; g.fillRect(0,0,256,256);
      g.fillStyle='#19282f6e';
      for(let x=0;x<256;x+=6) g.fillRect(x,145+28*sin(x*.032)+random()*22,6,180);
      for(let i=0;i<18;i++) {
        g.fillStyle=i%2?'#ffffff0d':'#1116191c';
        g.fillRect(random()*256,0,random()*30,256);
      }
      const inset=g.createLinearGradient(0,0,0,55);
      inset.addColorStop(0,'#080c18a6'); inset.addColorStop(1,'#080c1800');
      g.fillStyle=inset;g.fillRect(0,0,256,55);
    },false));
    // View-dependent depth between the reflective glass and the interior blinds.
    // Bake the window orientation in world space with the rest of the facade.
    mats[pane].onBeforeCompile = shader => {
      shader.vertexShader='varying vec3 vSash;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        vec3 dir=cameraPosition-position;
        vSash=vec3(dot(dir,vec3(normal.z,0.,-normal.x)),dir.y,dot(dir,normal));
      `);
      shader.fragmentShader='varying vec3 vSash;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
        vec2 st=vMapUv;
        vec2 delta=vSash.xy/max(.35,vSash.z);
        vec2 room=st-clamp(.19*delta,-1.,1.);
        float hem=.207+.04*sin(room.y*6.);
        float pleat=.82+.17*sin(room.x*88.);
        float curtain=(1.-smoothstep(hem-.02,hem+.02,min(room.x,1.-room.x)))*pleat;
        float edge=min(min(room.x,room.y),min(1.-room.x,1.-room.y));
        float trim=smoothstep(.0,.09,edge);
        vec3 reflection=texture2D(map,st+.11*clamp(delta,-1.,1.)).rgb;
        float rim=pow(clamp(1.-normalize(vSash).z,0.,1.),2.);
        vec3 inside=mix(vec3(.064,.046,.026),vec3(.69,.50,.30),curtain)*(.235+.63*room.y);
        diffuseColor.rgb*=(reflection*(.73+.85*rim)+inside*trim)*(.71+.29*trim);
      `);
    };
    const bulb = finish('opal',.36,.1,1,null,0,0xffc475);
    const bone=0xf5ebd6, ash=0xb3a99a, sand=0xe1c999, umber=0x5c4232;
    const bark=0x77563c, ink=0x343936, bronze=0xc5944e, patina=0x4c7567;
    const clay=0xb4502b, slate=0x494945, glass=0x7d93a1, pine=0x385146;
    const bare=0xcfa77a;
    const shapes = new Map(), batches = new Map(), occluders = [];
    let frame = new T.Matrix4();
    const matrix = new T.Matrix4(), tint = new T.Color(), q = new T.Quaternion(), e = new T.Euler();
    const v = new T.Vector3(), s = new T.Vector3();
    function local(x,y,z, yaw,fn) {
      const parent = frame;
      frame = new T.Matrix4().makeRotationY(yaw).setPosition(x,y,z).premultiply(parent);
      fn();
      frame = parent;
    }
    function primitive(key, factory) {
      if (!shapes.has(key)) shapes.set(key,factory());
      return shapes.get(key);
    }
    // Local geometry is baked once. Vertex colour keeps varied tones in one draw per finish.
    function stamp(base, mat, color, x,y,z, sx=1,sy=1,sz=1, rx=0,ry=0,rz=0) {
      const geo = base.clone(), {normal, uv, position} = geo.attributes;
      const repeat = mats[mat].userData.uv;
      const data = new Float32Array(position.count*3);
      tint.setHex(color);
      const shade = mat===plaster||mat===stone||mat===timber;
      const piece = shade?.963+.062*sin(x*17+y*43+z*13):1;
      const roofSlope = mat===tile && base===cube;
      for (let i=0; i<position.count; i++) {
        const top=normal.getY(i),vertical=position.getY(i);
        const light=piece*(shade?(top<-.7?.56:top>.7?1.06:vertical<0?(sy>2.6?.66:.82):.98):1);
        data[3*i]=tint.r*light;data[3*i+1]=tint.g*light;data[3*i+2]=tint.b*light;
        if (repeat && uv) {
          const u = uv.getX(i)*(Math.abs(normal.getX(i))>.85?sz:sx)/repeat;
          const v = uv.getY(i)*(Math.abs(normal.getY(i))>.85?sz:sy)/repeat;
          if(roofSlope && top>.8) uv.setXY(i,v,rz<0?-u:u);
          else if(mat===timber && sx>sy*2) uv.setXY(i,v,u);
          else uv.setXY(i,u,v);
        }
      }
      geo.setAttribute('color',new T.BufferAttribute(data,3));
      matrix.compose(v.set(x,y,z),q.setFromEuler(e.set(rx,ry,rz,'YXZ')),s.set(sx,sy,sz)).premultiply(frame);
      geo.applyMatrix4(matrix);
      if (!batches.has(mat)) batches.set(mat,[]);
      batches.get(mat).push(geo);
    }
    const cube = primitive('box',()=>new T.BoxGeometry());
    const box = (m,c,x,y,z,w,d,l,rx,ry,rz) => stamp(cube,m,c,x,y,z,w,d,l,rx,ry,rz);
    function post(m,c,x,y,z,r,length,top=r,n=10,rx=0,rz=0,ry=0) {
      const taper = top/r;
      const base = primitive('post'+n+':'+taper,()=>new T.CylinderGeometry(taper,1,1,n));
      stamp(base,m,c,x,y,z,r,length,r,rx,ry,rz);
    }
    function beam(m,c,x,y,z,X,Y,Z,r,thickness=r) {
      const dx=X-x,dy=Y-y,dz=Z-z;
      box(m,c,(x+X)/2,(y+Y)/2,(z+Z)/2,r,hypot(dx,dy,dz),thickness,atan2(hypot(dx,dz),dy),atan2(dx,dz));
    }
    function arc(m,c,x,y,z,r,t,angle=2*PI,n=24) {
      const base = primitive('ring'+n+':'+angle+':'+t/r,()=>new T.TorusGeometry(1,t/r,6,n,angle));
      stamp(base,m,c,x,y,z,r,r,r);
    }
    function flush(name, hidden) {
      const group = new T.Group(); group.name=name;
      for (const [m,list] of batches) {
        const geo = merge(list,false);
        const mesh = new T.Mesh(geo,mats[m]);
        mesh.castShadow = m!==bulb && m!==pane && !m.startsWith('label') && !mats[m].transparent;
        mesh.receiveShadow = true;
        group.add(mesh);
        for (const part of list) part.dispose();
      }
      batches.clear();
      if(hidden) occluders.push({group,hidden});
      root.add(group);
    }

    function plaque(text,x,y,z,w,d,fg='#eddab0',bg='#293d38',font='Georgia') {
      const label = 'label/' + text;
      if (!mats[label]) {
        const height = Math.round(640*d/w);
        finish(label,.72,.05,0,texture(640,height,(g,width,height)=>{
          g.fillStyle=bg;g.fillRect(0,0,width,height);
          g.strokeStyle=fg;g.lineWidth=2;g.strokeRect(7,7,width-14,height-14);
          g.fillStyle=fg; g.font='bold '+Math.floor(height*.57)+'px '+font;
          g.textAlign='center';g.textBaseline='middle';g.fillText(text,width/2,height*.53,width-44);
        },false));
      }
      stamp(primitive('plane',()=>new T.PlaneGeometry()),label,0xffffff,x,y,z,w,d);
    }
    function gable(m,c,x,y,z,w,rise,depth) {
      const shape=primitive('gable',()=> {
        const shape=new T.Shape();
        shape.moveTo(-.5,0);shape.lineTo(.5,0);shape.lineTo(0,1);shape.closePath();
        const geo=new T.ExtrudeGeometry(shape,{depth:1,bevelEnabled:false});
        geo.translate(0,0,-.5);
        geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
        return geo;
      });
      stamp(shape,m,c,x,y,z,w,rise,depth);
    }
    // Local front faces +Z, eaves run front to back.
    function roof(w,length,y,rise,wall,color=clay) {
      gable(plaster,wall,0,y,0,w,rise,length);
      const slope=atan2(rise,w/2), run=w/2+.24;
      for(const side of [-1,1]) {
        box(tile,color,side*run/2,y+rise-run/2*Math.tan(slope)+.052,0,
          run/cos(slope)+.035,.13,length+.61,0,0,-side*slope);
        box(timber,umber,side*run,y-.24*Math.tan(slope)-.04,0,.12,.17,length+.59);
        for(const z of [-1,1]) beam(timber,bark,0,y+rise,z*(length/2+.27),side*run,y-.24*Math.tan(slope),z*(length/2+.27),.16,.11);
      }
      post(tile,color,0,y+rise+.12,0,.11,length+.65,.11,8,half);
    }
    function sash(x,y,z,w,d,trim=bone,shutters=false) {
      box(paint,0x423930,x,y,z+.03,w+.24,d+.22,.082);
      box(pane,glass,x,y,z+.077,w,d,.031);
      box(plaster,trim,x,y-d/2-.08,z+.115,w+.37,.135,.29);
      box(plaster,trim,x,y+d/2+.09,z+.07,w+.3,.15,.19);
      for(const side of [-1,1]) {
        box(plaster,trim,x+side*(w+.11)/2,y,z+.07,.11,d+.1,.17);
        if(shutters) {
          const sx=x+side*(w*.75+.16);
          box(timber,pine,sx,y,z+.045,w*.43,d,.08);
          for(const j of [-.36,.36]) box(timber,0x47604d,sx,y+j*d,z+.1,w*.44,.083,.05);
        }
      }
      box(timber,trim,x,y,z+.105,.052,d,.048);
      box(timber,trim,x,y+.10*d,z+.105,w,.06,.048);
    }
    function door(x,z,w,d) {
      box(timber,0x3e261c,x,d/2+.07,z+.042,w+.17,d+.14,.12);
      for(const side of [-1,1]) {
        const a=x+side*w*.25;
        box(timber,bark,a,d/2+.06,z+.112,w*.49,d,.045);
        box(timber,umber,a,d*.24,z+.143,w*.38,d*.33,.03);
        box(pane,glass,a,d*.71,z+.14,w*.38,d*.47,.029);
        box(timber,umber,a,d*.70,z+.17,w*.38,.052,.04);
        post(brass,bronze,x+side*.096,d*.51,z+.195,.023,.34);
      }
    }
    function fence(x,z,X,Z,sections) {
      let px=x,pz=z,py=h(x,z);
      for(let i=0;i<=sections;i++) {
        const f=i/sections, a=x+(X-x)*f,b=z+(Z-z)*f,y=h(a,b);
        const ht=.94+random()*.2;
        box(timber,i%3?bark:0x896e51,a,y+ht/2-.12,b,.128,ht+.24,.128,random()*.08-.04);
        if(i) for(const j of [.35,.8]) beam(timber,0x846b51,px,py+j,pz,a,y+j,b,.075,.106);
        px=a;pz=b;py=y;
      }
    }
    function woodpile(x,z,yaw) {
      if(!mats.endgrain)finish('endgrain',.95,0,0,texture(128,128,g=>{
        g.fillStyle='#cc955f';g.fillRect(0,0,128,128);
        for(let i=0;i<24;i++){
          g.strokeStyle=i%3?'#ac623842':'#f6d79aab';
          g.lineWidth=1.6;
          g.beginPath();g.ellipse(65,62,i*2.7,i*2.52,.57,0,2*PI);g.stroke();
        }
        g.strokeStyle='#4b2e20b0';g.lineWidth=2;
        g.beginPath();g.moveTo(117,25);g.lineTo(95,43);g.lineTo(100,33);g.lineTo(69,53);g.stroke();
      },false));
      const circle=primitive('cut',()=>new T.CircleGeometry(1,9));
      local(x,h(x,z),z,yaw,()=>{
        for(let i=0;i<5;i++)for(let j=0;j<12-i;j++) {
          const a=(j-5.5+i/2)*.216,b=.094+i*.19,r=.093+random()*.015;
          const back=random()*.184-.042;
          post(timber,j%4?umber:0x705238,a,b,back,r,1.42,r,9,half);
          stamp(circle,'endgrain',i%3?0xffead0:0xe5ccbb,a,b,back+.712,r*.89,r*.89,1,0,0,j*.63+i);
        }
        for(const a of [-1.354,1.354])box(timber,bark,a,.387,.293,.123,1.087,.112,0,0,-.041*a);
      });
    }
    // A coopered rain barrel, work drums, the wheel from a hay cart and
    // an axe block break up unoccupied edges without changing player paths.
    function barrel(x,z,steel=false) {
      local(x,h(x,z),z,0,()=>{
        const mat=steel?iron:timber;
        const color=steel?(x>11?0x9d3e28:0x245d67):0x724a2b;
        post(mat,color,0,.159,0,.309,.569,steel?.309:.343,14);
        post(mat,color,0,.643,0,steel?.309:.343,.41,.309,14);
        for(const y of [.054,.29,.617,.841])
          post(iron,steel?0x99938c:ink,0,y,0,steel?.323:y>.2&&y<.7?.35:.325,.034,undefined,14);
        post(mat,color,0,.866,0,.293,.019,.293,14);
        if(steel)post(iron,ink,.12,.885,.11,.041,.045);
        else for(let j=0;j<14;j++){
          const t=j*PI/7,a=cos(t),b=sin(t);
          beam(timber,0x462e1b,.311*a,0,.311*b,.343*a,.45,.343*b,.011);
          beam(timber,0x462e1b,.343*a,.45,.343*b,.311*a,.846,.311*b,.011);
        }
      });
    }
    function cartwheel(x,z,angle) {
      local(x,h(x,z)+.61,z,angle,()=>{
        arc(timber,bark,0,0,0,.531,.063);
        arc(iron,ink,0,0,0,.59,.021);
        for(let j=0;j<14;j++)beam(timber,0x88572e,0,0,0,.543*cos(PI*j/7),.543*sin(PI*j/7),0,.044);
        post(timber,umber,0,0,0,.108,.226,.103,12,half);
        post(iron,ink,0,0,.123,.078,.045,.077,12,half);
      });
    }
    function axeBlock(x,z,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        post(timber,umber,0,.236,0,.352,.538,.275,11);
        post(timber,bare,0,.499,0,.255,.017,.255,11);
        beam(timber,bare,-.128,.582,0,.61,1.139,0,.046,.039);
        box(iron,0x374043,-.114,.587,0,.135,.185,.06,0,0,.368);
        box(iron,ash,-.077,.515,0,.136,.047,.049,0,0,.368);
        for(let j=0;j<7;j++){
          const a=j*.372;
          box(timber,j%2?bare:0x935e33,.42*cos(a),.045,.471*sin(a),.11,.12,.489,0,a,.25);
        }
      });
    }
    // Small-scale planting is baked into two layers of leaf cards and repeated
    // around exposed stone and planter boxes. No per-frame CPU billboarding.
    function leaves(x,y,z,w,d,flowers=false,angle=0) {
      const key=flowers?'pelargonium':'hedge';
      if(!mats[key]){
        const map=texture(512,256,(g,width,height)=>{
          const colors=flowers?['#405022','#79862b','#263820','#617f29']:['#303d18','#4f6128','#34431c','#68702a','#596927','#818343'];
          for(let i=0;i<6200;i++){
            const t=random(), k=t*5;
            const px=10+t*492,py=137+16*sin(5*k)+random()*(122+31*sin(3*k))-66;
            const bloom=flowers&&i>4600&&sin(k*7+1)>-.55;
            const r=(flowers?5:3)+random()*(flowers?9:5);
            g.fillStyle=bloom?['#a1142b','#d74b4d','#f07167','#6a0924'][i%4]:colors[i%colors.length];
            g.beginPath();g.ellipse(px,bloom?py-25:py,r,r*(bloom?.84:.58),random()*4,0,PI*2);g.fill();
          }
        },false);
        finish(key,.91,0,0,map);
        mats[key].alphaTest=.5;
        mats[key].side=T.DoubleSide;
      }
      const plane=primitive('plane',()=>new T.PlaneGeometry());
      stamp(plane,key,0xffffff,x,y,z,w,d,1,0,angle);
      stamp(plane,key,0xb6c589,x,y+.035,z,w*.99,d*.86,1,-1.16,angle);
    }
    function boxGarden(x,y,z,w) {
      box(timber,0x563724,x,y-.081,z+.21,w,.173,.257);
      box(timber,0x865534,x,y-.026,z+.22,w+.04,.05,.27);
      for(const s of [-1,1])box(iron,ink,x+s*w*.34,y-.13,z+.228,.044,.247,.279);
      leaves(x,y+.084,z+.343,w+.133,.39,true);
    }
    function hedge(x,z,X,Z,n) {
      for(let j=0;j<n;j++){
        const f=(j+.5)/n,u=x+(X-x)*f,v=z+(Z-z)*f;
        const d=1.27+random()*.83;
        leaves(u,h(u,v)+d*.24,v,1.63*hypot(x-X,z-Z)/n,d,false,atan2(z-Z,X-x));
      }
    }
    // Local farmhouses have elevated, painted gables with volutes and a date tablet.
    function farmhouseFront(w,y,z) {
      const shell=primitive('farmFront',()=>{
        const a=new T.Shape();
        a.moveTo(-.5,0);
        a.lineTo(-.5,.27);
        a.bezierCurveTo(-.18,.27,-.38,.83,-.17,.83);
        a.quadraticCurveTo(0,1.28,.17,.83);
        a.bezierCurveTo(.38,.83,.18,.27,.5,.27);
        a.lineTo(.5,0);a.closePath();
        const geo=new T.ExtrudeGeometry(a,{depth:1,bevelEnabled:false,curveSegments:12});
        geo.setIndex(Array.from({length:geo.attributes.position.count},(_,i)=>i));
        return geo;
      });
      const rise=w*.476;
      stamp(shell,plaster,0xf2daac,0,y,z,w,rise,.21);
      stamp(shell,plaster,bone,0,y,z+.21,w*.93,rise*.949,.028);
      stamp(shell,plaster,0xe3ad62,0,y,z+.24,w*.88,rise*.912,.028);
      for(const sign of [-1,1]){
        const a=sign*w*.13;
        box(plaster,0xffefcf,a,y+.89,z+.291,.571,.984,.16);
        box(timber,0x3e3224,a,y+.89,z+.394,.357,.751,.049);
        for(let j=0;j<4;j++)box(timber,bark,a,y+.61+j*.174,z+.423,.355,.043,.061,.14);
        box(plaster,bone,sign*(w/2-.165),y+.24,z+.167,.368,1.02,.244);
        post(plaster,bone,sign*(w/2-.165),y+.886,z+.169,.178,.378,.038);
        arc(plaster,bone,sign*.282*w,y+.745,z+.29,.263,.052,PI*1.73,15);
        box(plaster,bone,sign*.205*w,y+.831,z+.276,.143,1.52,.144);
        box(plaster,bone,sign*.205*w,y+1.55,z+.31,.269,.119,.172);
      }
      box(plaster,bone,0,y+.021,z+.217,w+.24,.207,.406);
      box(tile,clay,0,y+.177,z+.184,w+.28,.093,.494);
      arc(plaster,bone,0,y+rise*.688,z+.308,.32,.067);
      post(paint,0x9b472d,0,y+rise*.688,z+.299,.24,.082,.24,16,half);
      plaque('1864',0,y+.955,z+.303,.847,.371,'#643e25','#efdfba');
    }
    function farmGate(x,z,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        for(const sign of [-1,1]){
          const a=sign*1.87;
          box(plaster,0xe0c491,a,.952,0,.632,3.55,.56);
          box(plaster,bone,a,1.17,.247,.47,2.39,.16);
          box(stone,0x95836b,a,-.038,0,.71,1,.659);
          box(plaster,bone,a,2.642,0,.774,.194,.725);
          post(tile,clay,a,2.918,0,.562,.385,.069,4,0,0,PI/4);
          post(plaster,bone,a,3.179,0,.102,.214,.052);
        }
        box(plaster,0xe9ce99,0,2.646,0,3.42,.77,.41);
        box(tile,clay,0,3.07,0,3.56,.166,.613);
        for(let j=-8;j<=8;j++) {
          const y=2.79-.555*(j/8)**2;
          box(timber,j%2?0x573822:0x68422b,j*.185,(y-.41)/2,.118,.181,y+.41,.24);
        }
        for(const sign of [-1,1])for(const y of [.473,1.92])
          box(iron,ink,sign*1.045,y,.247,1.087,.078,.044);
        post(iron,ink,.12,1.04,.263,.061,.191,.047,8,half);
      });
    }
    function cottage(x,z,yaw,log=false,estate=false) {
      local(x,h(x,z),z,yaw,()=>{
        const w=log?5.3:7.1, l=log?6:9, d=log?2.75:3.28;
        box(stone,0x857867,0,-.19,0,w+.18,1.15,l+.18);
        box(log?timber:plaster,log?bark:0xe9ddb7,0,d/2,0,w,d,l);
        if(log) {
          for(let k=0;k<15;k++) {
            const y=.43+.161*k;
            const color=[0x66412a,0x684732,0x714b31,0x795137][k%4];
            for(const sign of [-1,1]) {
              post(timber,color,sign*w/2,y,0,.097,l+.42,.097,8,half);
              post(timber,color,0,y,sign*l/2,.095,w+.42,.095,8,0,half);
              post(timber,bare,sign*w/2,y,l/2+.213,.079,.014,.079,8,half);
            }
          }
        }
        const face=l/2+(log?.09:0);
        const wall=log?0x8c6544:0xf0e3c9;
        roof(w,l,d,w*(log?.44:estate?.36:.42),wall,log?slate:clay);
        door(0,face,1.05,2.1);
        for(const sign of [-1,1]) {
          sash(sign*w*.29,1.54,face,.83,1.08,bone,!log);
          boxGarden(sign*w*.29,.97,face,.94);
          local(sign*w/2,0,0,sign*half,()=>{
            for(const a of [-.28,0,.28])sash(a*l,1.56,log?.09:0,.83,1.1,bone,!log);
          });
          box(timber,umber,sign*(w/2-.13),1.52,face+.08,.16,2.61,.12);
        }
        if(estate)farmhouseFront(w,d,face+.334);
        else sash(0,d+.82,l/2,.66,.82);
        if(!log) {
          box(plaster,bone,0,d-.02,face+.11,w+.15,.15,.22);
          box(plaster,bone,0,d-.24,face+.08,w+.1,.062,.15);
        }
        box(plaster,0xc0ad94,w*.24,d+w*.19,-l*.18,.63,2.97,.55);
        box(stone,0x7b5541,w*.24,d+w*.19+1.52,-l*.18,.76,.14,.7);
        box(stone,ash,0,.02,face+.32,1.62,.21,.6);
        box(timber,umber,0,2.44,face+.35,1.83,.12,.92,.19);
        for(const a of [-.71,.71])beam(timber,bark,a,1.96,face,a,2.38,face+.62,.086);
        for(const sign of [-1,1]) {
          post(iron,slate,sign*(w*.5+.131),1.48,face-.027,.047,3.126);
          post(iron,slate,sign*(w*.5+.234),d-.135,0,.082,l+.8,.082,8,half);
        }
        if(log){
          plaque('LESNÍ SPRÁVA',0,2.26,face+.09,1.04,.21);
          for(let j=-13;j<=13;j++){
            const height=2.24-Math.abs(j)*.162;
            if(Math.abs(j)>2)box(timber,j%2?umber:0x705238,j*.179,d+height/2,face,.171,height,.042);
          }
          box(timber,0x563526,0,d-.031,face,w,.21,.24);
          for(const j of [-1,1])beam(timber,umber,j*.52,d+.95,face+.04,j*1.41,d,face+.04,.091);
        }else plaque('31',.819,1.94,face+.035,.338,.23,'#f8e6d3','#85231e');
      });
    }
    // Small settlement seen beyond the furrows. Tall roofs and limewashed gables.
    function villageHouse(x,z,w,yaw,color,floors=1,style=0) {
      local(x,h(x,z),z,yaw,()=>{
        const town=id==='malse', mansard=town&&style%3!==0;
        const d=3*floors+.26,length=town?9+style%3:w*1.25;
        const white=color===0xffefd1 || color===0xeed7bc;
        const frames=color===0xc89069||color===0xe7d9bd||color===0xf6e4bc;
        box(plaster,color,0,(d-2)/2,0,w,d+2,length);
        box(stone,0x89796a,0,.14,0,w+.12,.41,length+.1);
        const rise=w*(.28+((color>>8)&31)*.005);
        if(mansard){
          local(0,0,0,half,()=>roof(length,w,d,3.07,color,style%2?0x584e4c:0xa44329));
          // Projecting dormers, zinc aprons and segmented eaves.
          for(const a of [-1,1]){
            local(a*w*.224,0,length/2-1.11,0,()=>{
              box(plaster,color,0,d+.692,-.725,1.497,1.49,1.64);
              roof(1.48,1.91,d+1.4,.51,bone,slate);
              sash(0,d+.849,.1,.757,.777);
            });
          }
          box(stone,0x806d5d,0,d-.27,length/2+.116,w+.31,.157,.45);
          for(let i=-9;i<=9;i++)box(plaster,bone,i*w/19,d-.397,length/2+.168,.196,.185,.236);
        }else roof(w,length,d,rise,white?bone:color,[0xa84628,0x963c26,0xc2633b,0x854531][Math.floor(random()*4)]);
        box(plaster,0xc0ad96,w*.27,d+w*.15,-.88,.59,2.4,.51);
        box(stone,umber,w*.27,d+w*.15+1.23,-.88,.68,.15,.61);
        const z=length/2;
        for(let i=0;i<floors;i++){
          for(let a=-1;a<=1;a++){
            const main = a===0&&!i;
            if(main) door(0,z,w*.17,2.14);
            else {
              const x=w*.292*a;
              if(town&&!i){
                box(timber,ink,x,1.39,z+.078,1.943,2.371,.16);
                box(pane,0xb7b19c,x,1.43,z+.173,1.728,2.105,.073);
                box(timber,pine,x,2.01,z+.22,1.8,.087,.09);
                box(timber,pine,x,1.41,z+.223,.068,2.09,.071);
              }else {
                sash(x,1.75+3*i,z,town?1.194:1.04,town?1.565:1.43,white?0xead8b4:bone,frames && i===0);
                if(i===1&&(a||!frames)&&(style+3*a)%3)boxGarden(x,.897+3*i,z,1.26);
              }
            }
          }
          box(plaster,bone,0,3*i+3.1,z+.02,w+.16,.17,.22);
          for(const side of [-1,1]) local(side*w/2,0,0,side*half,()=>{
            for(const b of [-.3,0,.3]) {
              const x=b*length;
              box(pane,glass,x,1.72+3*i,0,1.03,1.5,.1);
              box(timber,bone,x,1.72+3*i,.066,.067,1.53,.071);
              box(plaster,bone,x,.923+3*i,.065,1.37,.121,.23);
            }
          });
        }
        if(town) {
          const awning=[0x8c3323,0x255e54,0x4f5c69,0xb7702e][style%4];
          for(let j=-8;j<=8;j++) {
            const color=style%2===0&&j%2?0xebd2a3:awning;
            box(paint,color,j*w*.051,2.59,z+.771,w*.051,.072,1.55,.333);
            box(paint,color,j*w*.051,2.221,z+1.491,w*.051,.243,.062);
          }
          box(stone,0xbba58c,0,.098,z+.337,2.012,.202,.695);
          post(iron,patina,w*.428,d*.5,z+.19,.058,d);
          if(style===1||style===5)plaque(style===1?'K A V Á R N A':'K N I H Y',0,3.339,z+.17,w*.61,.48,'#ecdbbc','#3c3128');
        }
        if(!mansard&&frames) sash(0,d+.87,z,.71,.83);
        else if(!mansard) {
          post(paint,ink,0,d+.67,z+.04,.33,.15,.33,12,half);
          arc(plaster,bone,0,d+.67,z+.113,.341,.067,2*PI,16);
        }
        if(floors>1) {
          for(const side of [-1,1]) {
            const x=side*(w*.5-.16);
            box(plaster,bone,x,d/2,z+.065,.27,d,.195);
            box(plaster,ash,x,.32,z+.123,.44,.7,.167);
          }
          if(frames) {
            box(stone,ash,0,3.98,z+.385,2.36,.196,.86);
            box(iron,ink,0,4.939,z+.777,2.351,.044,.049);
            for(let j=-7;j<=7;j++)box(iron,ink,j*.165,4.5,z+.777,.033,.88,.033);
            for(const sign of [-1,1])box(iron,ink,sign*1.152,4.939,z+.389,.044,.044,.78);
          }
        }
      });
    }
    function church(x,z,small=false) {
      local(x,h(x,z),z,small?-.25:-.174,()=>{
        const height=small?5.7:8.6, w=small?2.35:3.38, nave=small?4.7:7.25;
        const centre = 1.62 - nave*.76;
        box(plaster,0xf2e5be,0,height*.22,centre,nave,height*.82,nave*1.52);
        local(0,0,centre,0,()=>roof(nave,nave*1.52,height*.63,nave*.37,bone,0x963f2c));
        for(const side of [-1,1]){
          const a=side*(nave+w)/4;
          box(plaster,0xf2daac,a,height*.285,1.661,(nave-w)*.375,height*.52,.158);
          box(stone,0x927c65,a,-.137,1.68,(nave-w)*.52,1.37,.271);
          box(plaster,bone,a,height*.595,1.684,(nave-w)*.54,.291,.357);
          box(plaster,bone,side*nave*.48,height*.288,1.638,.347,height*.642,.31);
          const r=nave*.055,spring=height*.431;
          box(pane,glass,a,spring*.777,1.765,r*2,spring*.46,.088);
          post(pane,glass,a,spring,1.767,r,.092,r,12,half);
          arc(plaster,bone,a,spring,1.783,r+.043,.098,PI,12);
          box(timber,umber,a,spring*.818,1.829,.054,spring*.588,.056);
          box(stone,bone,a,spring*.534,1.799,r*2+.32,.124,.258);
          local(side*nave*.5,0,centre,side*half,()=>{
            for(let j=-1;j<=1;j++){
              const a=j*nave*.481;
              box(pane,glass,a,spring*.74,.051,r*2,spring*.56,.087);
              post(pane,glass,a,spring,.049,r,.092,r,12,half);
              box(plaster,bone,a,spring*.46,.102,r*2+.276,.146,.271);
            }
          });
        }
        box(plaster,0xe4b65d,0,height*.5-1,2.12,w,height+2,w);
        for(const corner of [-1,1])for(const a of [-1,1])
          box(plaster,bone,a*(w*.5-.09),height*.5,2.12+corner*(w*.5-.09),.325,height,.325);
        for(const [k,extra] of [[.06,.22],[.53,.14],[.551,.4],[.924,.18],[.96,.28],[1,.433]])
          box(plaster,bone,0,height*k,2.12,w+extra,.152,w+extra);
        if(!small&&!mats['dial']){
          finish('dial',.65,.03,0,texture(256,256,g=>{
            g.fillStyle='#efe4c5';g.fillRect(0,0,256,256);
            g.translate(128,128);
            for(let i=0;i<60;i++){
              g.fillStyle='#2d251a';g.fillRect(-1,-124,2,i%5?7:13);
              g.rotate(PI/30);
            }
            g.fillStyle='#382a22';g.font='bold 31px Georgia';g.textAlign='center';g.textBaseline='middle';
            for(const numeral of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']){
              g.fillText(numeral,0,-88);
              g.rotate(PI/6);
            }
          },false));
        }
        for(let i=0;i<4;i++) local(0,0,2.12,i*half,()=>{
          box(timber,0x342c28,0,height*.77,w/2+.033,w*.29,height*.194,.11);
          post(timber,0x342c28,0,height*.86,w/2+.033,w*.145,.10,w*.145,16,half);
          for(let j=0;j<5;j++)box(timber,bark,0,height*.69+.18*j,w/2+.1,w*.29,.065,.09);
          arc(plaster,bone,0,height*.86,w/2+.087,w*.158,.098,PI,14);
          for(const s of [-1,1])box(plaster,bone,s*.158*w,height*.77,w/2+.088,.161,height*.21,.122);
          box(plaster,bone,0,height*.659,w/2+.087,w*.483,.156,.318);
          if(!small) {
            post(paint,ink,0,height*.41,w/2+.04,.787,.12,.787,24,half);
            stamp(primitive('dial',()=>new T.CircleGeometry(1,36)),'dial',0xffffff,0,height*.41,w/2+.121,.694,.694,1);
            arc(brass,bronze,0,height*.41,w/2+.112,.748,.037,PI*2,24);
            beam(iron,ink,0,height*.41,w/2+.15,-.31,height*.41+.25,w/2+.15,.065);
            beam(iron,ink,0,height*.41,w/2+.15,.16,height*.41+.48,w/2+.15,.054);
          }
        });
        const face=2.12+w/2;
        door(0,face,1.45,2.1);
        arc(plaster,bone,0,2.014,face+.131,.822,.119,PI,18);
        stamp(primitive('chapel',()=>new T.CircleGeometry(1,20,0,PI)),timber,umber,0,2.023,face+.122,.816,.801);
        for(const sign of [-1,1])box(plaster,bone,sign*.84,.982,face+.083,.246,2.055,.265);
        for(let i=0;i<3;i++)box(stone,ash,0,.053-.089*i,face+.258+i*.338,2.243+.296*i,.181,.35);
        // Eight-sided copper onion dome and lantern.
        const profile=[[.61,0],[.4,.13],[.45,.23],[.48,.33],[.4,.46],[.19,.62],
          [.16,.72],[.17,.85],[.24,.89],[.17,.98],[.07,1.09],[.009,1.51]];
        for(let i=1;i<profile.length;i++) {
          const [a,b]=profile[i-1],[u,v]=profile[i];
          post(iron,i===7?ink:patina,0,height+(b+v)*w*.5,2.12,a*w,(v-b)*w,u*w,8,0,0,PI/8);
          if(i<=7)for(let k=0;k<8;k++){
            const angle=PI/8+k*PI/4;
            beam(iron,0x345248,w*a*cos(angle),height+b*w,2.12+w*a*sin(angle),w*u*cos(angle),height+v*w,2.12+w*u*sin(angle),.052);
          }
        }
        post(brass,bronze,0,height+1.49*w,2.12,.166,.231,.159,10);
        post(brass,bronze,0,height+1.63*w,2.12,.036,.52*w);
        box(brass,bronze,0,height+1.76*w,2.12,.255*w,.057,.058);
      });
    }
    function huntingStand(x,z,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        for(const sign of [-1,1]){
          for(const side of [-1,1])
            beam(timber,bark,sign*1.31,-.42,side*1.01,sign*1.04,3.1,side*.79,.158);
          beam(timber,umber,sign*1.30,0,1.01,-sign*1.03,2.84,.79,.082);
          beam(timber,umber,sign*1.3,0,-1.01,sign*1.06,2.84,.79,.082);
          box(timber,bark,0,3,sign*.77,2.29,.22,.21);
          box(timber,bark,sign,.0+3.81,0,.14,1.64,1.66);
          beam(timber,bare,sign*.34,0,2.28,sign*.34,3.4,.84,.087);
        }
        box(timber,umber,0,3.13,0,2.4,.14,1.98);
        for(let i=0;i<11;i++)box(timber,bark,0,.21+i*.28,2.18-i*.118,.75,.083,.086);
        for(let i=0;i<12;i++)
          box(timber,i%3?bark:0x94684b,-.935+i*.17,3.69,.85,.158,1.09,.09);
        box(timber,umber,0,4,.79,2.15,.095,.15);
        box(timber,0x504033,0,3.95,-.8,2.1,1.7,.1);
        box(iron,slate,0,4.87,0,2.58,.11,2.36,-.09);
      });
    }
    function marker(x,z,text,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        box(timber,0x684528,0,.86,0,.145,2.1,.148);
        box(timber,umber,0,1.54,.08,1.74,.493,.115);
        plaque(text,0,1.54,.142,1.59,.38,'#f2deb9','#1b392d');
        for(const side of [-1,1]){
          box(timber,bark,side*.49,1.95,.075,1.06,.105,.52,0,0,-side*.22);
          box(iron,patina,side*.49,2.015,.075,1.08,.026,.55,0,0,-side*.22);
          box(timber,bark,.835*side,1.54,.13,.074,.463,.069);
          for(const j of [1.38,1.70])post(brass,bronze,.836*side,j,.171,.014,.017,.014,7,half);
          beam(timber,umber,0,1.74,.028,.642*side,1.904,.028,.085);
        }
        post(iron,patina,0,.14,0,.133,.387,.124,4,0,0,PI/4);
        for(let i=0;i<3;i++)box(paint,i===1?0xb22d24:bone,0,1.03-i*.056,.071,.135,.056,.014);
      });
    }
    function workLight(x,z,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        for(let k=0;k<3;k++) {
          const a=k*2*PI/3;
          beam(iron,0xd99529,0,.63,0,.46*cos(a),.018,.46*sin(a),.038);
        }
        post(iron,0xedaf43,0,1.42,0,.036,2.03);
        post(iron,ink,0,1.95,0,.058,.164);
        box(iron,ink,0,2.49,0,.62,.39,.19,.33);
        box(iron,0x987045,0,2.459,.094,.59,.36,.04,.33);
        box(bulb,0xffddb4,0,2.45,.119,.527,.30,.03,.33);
        for(let j=0;j<7;j++)box(iron,ink,-.24+.08*j,2.49,-.103,.028,.34,.11,.33);
      });
    }
    function quarry(x,z) {
      const amber=finish('siteLight',.41,.03,1,null,0,0xff983b);
      mats[amber].emissiveIntensity=3.1;
      const glow=texture(128,128,g=>{
        const ramp=g.createRadialGradient(64,64,0,64,64,64);
        for(const [offset,alpha] of [[0,1],[.12,.61],[.29,.34],[.51,.138],[.86,.014],[1,0]])
          ramp.addColorStop(offset,'rgba(255,255,255,'+alpha+')');
        g.fillStyle=ramp;g.fillRect(0,0,128,128);
      },false);
      mats.lampHalo=new T.MeshBasicMaterial({map:glow,transparent:true,opacity:.37,vertexColors:true,
        depthWrite:false,fog:false,blending:T.AdditiveBlending,side:T.DoubleSide});
      const flood=(x,z,r)=>{
        const pool=new T.PlaneGeometry(1,1,16,16).rotateX(-half), p=pool.attributes.position;
        for(let i=0;i<p.count;i++)p.setY(i,h(x+p.getX(i)*r,z+p.getZ(i)*r)+.06);
        stamp(pool,'lampHalo',0xff9832,x,0,z,r,1,r);
        pool.dispose();
      };
      local(x,h(x,z),z,-.18,()=>{
        box(iron,0x445850,0,1.18,0,6.1,2.85,2.43);
        for(let j=0;j<30;j++)box(iron,0x546960,-2.9+j*.2,1.32,1.22,.13,2.44,.105);
        for(const a of [-1,1]){
          box(iron,ink,a*3.04,1.34,1.22,.11,2.68,.11);
          box(iron,ink,0,1.33+a*1.28,1.24,6.16,.13,.12);
        }
        box(iron,slate,1.75,1.1,1.31,1.08,2.16,.133);
        box(iron,ash,1.39,1,1.42,.19,.045,.04);
        sash(-1.27,1.59,1.28,1.74,1.04,ash);
        for(const j of [-1,1]){
          box(amber,0xffdb9c,-1.27+j*.435,1.384,1.38,.801,.548,.013);
          box(amber,0xffecb2,-1.27+j*.435,1.917,1.38,.801,.348,.013);
          for(let k=0;k<6;k++)box(iron,0x594738,-1.27+j*.435,2.065-.085*k,1.412,.845,.035,.063,.331);
        }
        box(iron,ink,1.735,2.38,1.393,.839,.142,.248);
        box(amber,bone,1.735,2.329,1.49,.753,.105,.132);
        stamp(primitive('plane',()=>new T.PlaneGeometry()),'lampHalo',0xff9d3e,1.735,2.31,1.59,2.8,1.67);
        box(stone,ash,1.74,.048,1.63,1.41,.162,.75);
        for(let j=0;j<4;j++)box(iron,ink,1.22, .36+j*.478,1.398,.135,.064,.043);
        post(iron,ash,2.64,3.54,.54,.035,3.08,.015,8);
        for(let j=0;j<4;j++)box(iron,ash,2.64,4.24+j*.214,.54,1.19-.187*j,.023,.023);
        plaque('B E S E D N I C E',-.93,.68,1.31,2.47,.36,'#1c1b19','#efb84b');
      });
      flood(x+1.47,z+2.55,5.48);
      for(const [x,z] of [[4.84,-.24],[4.32,.224],[3.97,-.43],[12.72,-.34],[13.31,-.23],[13.16,.47],[43.42,14],[43.87,14.61]])barrel(x,z,true);
      // A perimeter marker on a telescopic, braced light mast.
      for(const [x,z,a] of [[-1.6,4,.65],[21.5,-1.34,.234],[42.66,1.01,-.65]]){
        local(x,h(x,z),z,a,()=>{
          box(iron,slate,0,.493,0,.804,1.24,.767);
          box(paint,0xc58b28,0,.581,.361,.691,.874,.061);
          post(iron,slate,0,3.181,0,.099,4.17,.071);
          post(iron,ash,0,5.494,0,.053,2.65,.046);
          box(iron,ink,0,6.182,0,1.64,.075,.08);
          stamp(primitive('plane',()=>new T.PlaneGeometry()),'lampHalo',0xff9842,0,6.33,.32,5.4,4.85);
          post(amber,0xff7011,0,6.867,0,.067,.117,.054);
          for(const side of [-1,1]){
            beam(iron,slate,side*.877,0,.169,0,1.797,0,.071);
            box(iron,ink,side*.52,6.408,.063,.604,.431,.237,.425);
            box(amber,bone,side*.52,6.355,.189,.535,.346,.023,.425);
          }
        });
        flood(x+sin(a)*5,z+cos(a)*5,11.8);
      }
      for(const [x,z] of [[1.8,.85],[3.25,.84],[14.5,1.19],[16,1.29],[17.46,1.47],[43.1,14.82],[43.2,15.88]]){
        const y=h(x,z);
        box(iron,ink,x,y+.019,z,.43,.062,.43);
        post(paint,0xf0601f,x,y+.361,z,.175,.633,.041,12);
        post(paint,bone,x,y+.412,z,.125,.129,.094,12);
      }
      for(const [a,b,angle] of [[-.12,7,half],[43.12,12,-half],[32,-.53,0],[35,-.53,0],[13,29,PI]]) {
        local(a,h(a,b),b,angle,()=>{
          for(const side of [-1,1]) {
            box(iron,ash,side*.96,.55,0,.055,1.15,.055);
            box(iron,ink,side*.96,.052,0,.28,.11,.53);
          }
          box(paint,bone,0,.87,0,2.58,.29,.097);
          for(let j=-4;j<=4;j++)box(paint,0xc54027,.27*j,.87,0,.125,.301,.104,0,0,-.39);
          post(iron,ink,-.958,1.179,0,.082,.102,.082,8);
          post(amber,0xff7809,-.958,1.279,0,.071,.11,.053,8);
        });
      }
    }

    function archBay(x,y,z,w,height,entry) {
      const r=w/2, spring=y+height-r;
      const halfDisk=primitive('fan',()=>new T.CircleGeometry(1,24,0,PI));
      stamp(halfDisk,pane,entry?0xe9b578:glass,x,spring,z+.119,r,r,1);
      const n=11;
      for(let j=0;j<n;j++){
        const key=j===(n-1)/2;
        const stonework=primitive('arch'+r+key,()=>new T.RingGeometry(r+.047,r+(key?.343:.254),3,1,.009,PI/n-.018));
        stamp(stonework,plaster,key?0xfff0cc:j%2?0xefdec0:0xe6d4b8,x,spring,z+.153,1,1,1,0,0,j*PI/n);
      }
      arc(plaster,bone,x,spring,z+.167,r+.025,.053,PI);
      arc(plaster,bone,x,spring,z+.166,r+.24,.036,PI);
      for(let i=1;i<=5;i++) {
        const a=i*PI/6;
        beam(timber,umber,x,spring,z+.159,x+cos(a)*r,spring+sin(a)*r,z+.159,.039);
      }
      arc(timber,umber,x,spring,z+.17,r*.42,.023,PI);
      box(timber,umber,x,spring,z+.152,w,.112,.105);
      if(entry) {
        door(x,z,w,spring-.08);
      } else {
        const ht=spring-y;
        box(pane,glass,x,y+ht/2,z+.082,w,ht,.1);
        for(const sign of [-1,1])
          box(timber,umber,x+sign*w*.19,y+ht/2,z+.164,.062,ht,.06);
        box(timber,umber,x,y+ht*.7,z+.164,w,.072,.062);
        box(plaster,ash,x,y-.14,z+.09,w+.35,.24,.3);
        box(plaster,bone,x,y-.052,z+.12,w+.54,.11,.41);
      }
      for(const sign of [-1,1]) {
        const a=x+sign*(r+.138);
        box(plaster,0xeedebe,a,(spring+y)*.5,z+.105,.202,spring-y,.153);
        box(plaster,bone,a,spring-.035,z+.14,.341,.13,.281);
        box(plaster,bone,a,(spring+y)*.5,z+.19,.058,spring-y,.049);
        if(entry)box(stone,ash,a,.23,z+.167,.296,.46,.184);
      }
      box(plaster,bone,x,spring+r+.19,z+.16,.216,.32,.156);
    }
    function pilaster(x,z) {
      box(plaster,0xc0ad8e,x,5.48,z+.031,.44,10.64,.15);
      box(plaster,bone,x,7.46,z+.17,.354,6.52,.194);
      for(let j=-1;j<=1;j++) box(plaster,0xd1bc9e,x+j*.093,7.47,z+.274,.035,5.58,.018);
      for(const [y,w,d] of [[4.39,.58,.13],[4.52,.471,.131],[10.34,.437,.079],[10.44,.55,.105],[10.56,.593,.128]])
        box(plaster,bone,x,y,z+.189,w,d,.315);
        for(let i=0;i<9;i++) box(plaster,i%3?0xe5d1b3:0xf0dfc5,x,.246+i*.389,z+.166,.48,.374,.222);
    }
    function slavie() {
      // Exhibition placards make the certificate destination recognisable
      // from both the riverside approach and the entrance steps.
      const event=texture(384,576,(g,w,d)=>{
        const bg=g.createLinearGradient(0,0,w,d);
        bg.addColorStop(0,'#1f463a');bg.addColorStop(1,'#0c191d');
        g.fillStyle=bg;g.fillRect(0,0,w,d);
        g.strokeStyle='#be9c54';g.lineWidth=2;g.strokeRect(13,13,w-26,d-26);
        g.textAlign='center';g.fillStyle='#ffe2a8';
        g.font='bold 22px Georgia';g.fillText('K D    S L A V I E',192,69);
        g.font='bold 49px Georgia';g.fillText('VLTAVÍNY',192,148);
        g.font='bold 31px Georgia';g.fillText('V Ý S T A V A',192,512);
        g.translate(w/2,314);g.rotate(.328);
        for(let i=11;i>0;i--){
          g.beginPath();
          for(let j=0;j<=96;j++){
            const a=j*PI/48,r=i*(.85+.22*random());
            g.lineTo(9*r*cos(a),12*r*sin(a));
          }
          g.closePath();
          g.fillStyle=['#427a43','#96b045','#224729','#63923b'][i%4];
          g.fill();g.strokeStyle='#a1c653';g.stroke();
        }
      },false);
      finish('label/exhibition',.38,0,0,event);
      function poster(x,z){
        box(iron,ink,x,1.887,z,1.24,1.832,.085);
        box(brass,bronze,x,1.887,z+.062,1.164,1.764,.049);
        stamp(primitive('plane',()=>new T.PlaneGeometry()),'label/exhibition',0xffffff,x,1.887,z+.091,1.112,1.684);
        box(iron,patina,x,2.833,z+.064,1.31,.064,.276,.124);
      }
      local(34.52,h(34.52,5.95),4.34,0,()=>{
        const w=19.25, length=13;
        box(plaster,sand,0,4.78,-length/2,w,12.39,length);
        box(stone,ash,0,.087,-length/2,w+.11,.81,length+.1);
        box(plaster,0xdfc298,0,5.54,.014,w-.33,10.81,.06);
        // Ground-storey rustication and the shallow projecting central pavilion.
        for(let i=1;i<10;i++)
          box(plaster,0xe7d1ad,0,.188+i*.364,.051,w,.338,.098);
        box(plaster,0xe9cc9e,0,5.38,.092,8.48,10.89,.2);
        for(const [y,d,widen,depth,color] of [
          [.375,.11,.21,.23,ash],[3.62,.105,.15,.25,bone],[3.803,.282,.23,.27,0xd9bf94],
          [4.063,.16,.49,.43,bone],[4.21,.082,.66,.54,bone],[7.95,.09,.19,.16,bone],
          [10.72,.224,.19,.28,bone],[11,.148,.52,.45,ash],[11.17,.146,.65,.53,bone]
        ]) box(plaster,color,0,y,-length/2+depth/2,w+widen,d,length+depth*1.35);
        for(let j=-3;j<=3;j++) {
          const x=j*2.69, z=Math.abs(j)<2?.192:.109;
          if(!j)archBay(0,.01,z,1.91,3.239,true);
          else sash(x,1.868,z,1.46,2.13);
          if(Math.abs(j)===1) poster(x,z+.223);
          if(Math.abs(j)===3) boxGarden(x,.763,z,1.486);
          archBay(x,4.66,z,1.52,2.924,false);
          sash(x,9.118,z,1.35,1.639);
          box(plaster,0xe3c493,x,10.263,z+.02,1.3,.326,.137);
          box(plaster,bone,x,10.278,z+.105,1.071,.223,.071);
        }
        for(let i=0;i<8;i++)pilaster((i-3.5)*2.69,i<2||i>5?.108:.196);
        for(let j=-3;j<=3;j++)for(const side of [-1,1]){
          const a=j*2.69+side*.891;
          box(plaster,bone,a,1.85,j===0?.34:.24,.076,2.99,.105);
        }
        for(const side of [-1,1]) local(side*w/2,0,-length/2,side*half,()=>{
          for(let j=-2;j<=2;j++){
            const x=j*2.51;
            sash(x,1.83,0,1.39,2.15);
            archBay(x,4.65,0,1.39,2.89,false);
            sash(x,9.11,0,1.369,1.632);
          }
          for(let i=0;i<4;i++)pilaster((i-1.5)*2.51,0);
          if(side<0){
            poster(0,.222);
            plaque('ZÁTKOVO NÁBŘEŽÍ',-5.01,3.246,.143,1.956,.41,'#f8ead8','#932e26','Arial');
          }
        });
        // Copper roof flashing, cornice dentils, tympanum and radial oculus.
        for(let i=-22;i<=22;i++)box(plaster,bone,i*.426,10.902,.29,.135,.158,.172);
        local(0,0,-length/2,half,()=>roof(length,w,11.21,2.1,bone,slate));
        gable(plaster,sand,0,11.202,-1.23,9.55,2.32,3.32);
        for(const side of [-1,1]) {
          beam(plaster,bone,0,13.55,.46,side*4.86,11.21,.46,.169,.324);
          beam(plaster,bone,0,13.23,.444,side*4.22,11.21,.444,.099,.206);
          beam(iron,patina,0,13.669,.468,side*4.91,11.31,.468,.069,.365);
        }
        post(pane,glass,0,12.103,.45,.579,.112,.579,32,half);
        arc(plaster,bone,0,12.103,.504,.584,.101);
        arc(plaster,0xe9d2af,0,12.103,.513,.729,.054);
        for(let i=0;i<8;i++)beam(brass,bronze,0,12.103,.529,.5*cos(i*PI/4),12.103+.5*sin(i*PI/4),.529,.039);
        box(plaster,bone,0,3.816,.397,4.22,.565,.215);
        plaque('S L A V I E',0,3.812,.51,3.979,.512,'#e7cc88','#263934');
        for(const sign of [-1,1]){
          const a=sign*1.883;
          box(brass,bronze,a,1.811,.243,.492,.803,.081);
          box(paint,pine,a,1.81,.294,.424,.731,.043);
          box(brass,bronze,a,2.358,.32,.072,.257,.122);
          box(bulb,bone,a,2.521,.377,.146,.317,.149);
          box(iron,ink,a,2.711,.377,.213,.071,.216);
          post(iron,patina,sign*8.944,5.359,.261,.052,10.734);
          for(const y of [.8,2.89,4.84,7.577,9.42])post(iron,ink,sign*8.944,y,.261,.078,.073,.078,8);
          for(const y of [.571,1.014]) {
            const a=.477*sign;
            box(timber,0x76513b,a,y,.376,.586,.196,.035);
            box(timber,0x3e2c22,a,y,.394,.477,.139,.014);
          }
        }
        // The dark bronze threshold lies just in front of the gameplay exit.
        box(stone,ash,0,.025,.537,3.12,.13,.39);
        box(stone,0xc1ac8d,0,.012,.88,3.59,.07,.316);
      });
    }
    function streetLamp(x,z) {
      local(x,h(x,z),z,0,()=>{
        box(stone,ash,0,.122,0,.516,.31,.516);
        for(const [y,length,r,top] of [
          [.32,.115,.209,.206],[.466,.26,.162,.126],[.612,.044,.154,.151],
          [.728,.19,.122,.11],[1.961,2.39,.085,.054],[3.16,.104,.104,.09],
          [3.26,.139,.081,.178],[3.342,.04,.221,.208]
        ])post(iron,ink,0,y,0,r,length,top);
        post(bulb,0xffdb9b,0,3.605,0,.211,.49,.292,6);
        for(let j=0;j<6;j++){
          const a=j*PI/3;
          beam(iron,ink,sin(a)*.215,3.35,cos(a)*.215,sin(a)*.297,3.866,cos(a)*.297,.03);
        }
        post(iron,ink,0,3.877,0,.346,.075,.342,6);
        post(iron,patina,0,4.011,0,.33,.204,.059,6);
        post(brass,bronze,0,4.188,0,.065,.185,.012,8);
      });
    }
    function bench(x,z,yaw) {
      local(x,h(x,z),z,yaw,()=>{
        for(const x of [-.769,.769]){
          for(const j of [-.21,.21]) beam(iron,ink,x,0,j,x,.42,j*.7,.054);
          beam(iron,ink,x,.41,.26,x,.41,-.25,.062);
          beam(iron,ink,x,.28,-.158,x,.96,-.316,.064);
          beam(iron,ink,x,.413,.18,x,.651,.18,.042);
          box(iron,ink,x,.651,-.021,.062,.047,.432);
        }
        for(let j=-2;j<=2;j++)box(timber,bark,0,.46,j*.104,1.94,.053,.092);
        for(let j=0;j<4;j++)box(timber,0x86583c,0,.581+j*.119,-.208-j*.026,1.94,.101,.063,-.186);
      });
    }
    function quay() {
      const y=h(8.15,10);
      box(stone,ash,8.331,y-1.218,10,.64,2.49,65);
      for(let j=-9;j<=18;j++){
        const z=2.3*j;
        box(stone,0xbfb5a1,8.229,y+.035,z,.483,.202,2.278);
      }
      local(8.144,y,0,half,()=>{
        for(const height of [.256,.887,1.012])
          box(iron,ink,-3,height,0,53,.045,.045);
        for(let i=-13;i<=9;i++){
          const a=i*2.3;
          post(iron,ink,a,.563,0,.052,1.088,.039,8);
          post(iron,ink,a,.197,0,.094,.141,.064,8);
          post(brass,bronze,a,1.069,0,.067,.067,.048,8);
          for(let j=1;j<=9;j++)
            box(iron,ink,a+j*.23,.579,0,.019,.65,.026);
          for(const k of [.46,1.15,1.84])
            arc(iron,ink,a+k,.562,0,.211,.014,2*PI,12);
        }
      });
      for(const z of [-11,-3,4,11,18,25,32,39])streetLamp(8.48,z);
      for(const z of [-2.4,6.9,13.8,20.7,27.6]){
        local(8.061,y,z,half,()=>boxGarden(0,.857,-.281,1.46));
      }
      for(const z of [8.6,17.4,26.2])bench(42.97,z,-half);
      for(const z of [-12,3,18,33]) streetLamp(43.42,z);
      // Granite perimeter bands flank a service route through the square.
      for(const x of [19.9,26.37]){
        box(stone,0xb2a693,x,h(x,10)+.002,13,.245,.023,65);
        for(let j=-3;j<7;j++){
          const z=j*4.7;
          box(iron,ink,x,h(x,z)+.018,z,.233,.018,.51);
          for(let k=0;k<8;k++)box(iron,0x766f64,x,h(x,z)+.035,z-.213+.06*k,.224,.017,.024);
        }
      }
      local(-16.1,h(8,10),0,half,()=>{
        box(stone,ash,0,-1.061,-.492,135,2.38,1.4);
        box(stone,0xafa388,0,-.418,-7.76,135,1.04,15);
        for(let j=-21;j<=21;j++) box(stone,0xb9a893,3.09*j,.147,0,3.045,.23,.784);
      });
      // Shallow historic spans with cutwaters, mouldings and a wrought balustrade.
      local(-3.925,0,-15,0,()=>{
        box(stone,0xad9981,0,1.53,0,26.5,.38,4.7);
        for(const z of [-2.27,2.27]){
          box(stone,0xe1d2b7,0,1.73,z,26.5,.12,.33);
          box(iron,ink,0,2.69,z,26.5,.074,.071);
          box(iron,ink,0,2.4,z,26.5,.04,.04);
          for(let j=-49;j<=49;j++)box(iron,ink,.27*j,2.22,z,.037,.89,.037);
        }
        for(let i=0;i<4;i++){
          const x=(i-1.5)*8.05;
          box(stone,ash,x,.165,0,.94,2.9,4.73);
          post(stone,ash,x,.145,2.39,.53,2.39,.47,8);
          box(stone,bone,x,2.202,2.27,.41,1.008,.41);
          if(!i)continue;
          for(let j=0;j<20;j++){
            const u=j/20,v=(j+1)/20;
            const left=x-8.05+8.05*u, right=x-8.05+8.05*v;
            const a=1.35-6.04*(u-.5)**2, b=1.35-6.04*(v-.5)**2;
            const y=Math.max(a,b);
            box(stone,0x95836f,(left+right)*.5,(1.59+y)*.5,0,.412,1.59-y,4.61);
            beam(stone,j%2?0xc0ad92:0xd9c4a4,left,a,0,right,b,0,4.88,.34);
          }
        }
        for(const side of [-1,1])box(stone,ash,side*16.5,.48,0,9,.55,4.69,0,0,-.246*side);
      });
    }
    // Preserving the camera-to-player sight line also keeps touch targets
    // accessible behind a counter. The dimensions are in world metres.
    function crosses(x,z,width,depth,top) {
      return (p,target)=>{
        if(!target)return false;
        let lo=0,hi=.99;
        for(const [a,b,size] of [[p.x-x,target.x-x,width*.5+.106],[p.z-z,target.z-z,depth*.5+.106]]){
          const d=b-a;
          if(Math.abs(d)<.00001){if(Math.abs(a)>size)return false;continue}
          const u=(-size-a)/d,v=(size-a)/d;
          lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v));
          if(lo>hi)return false;
        }
        return p.y+(target.y+.94-p.y)*hi<top+.15;
      };
    }

    // Na zelené vlně. The low outdoor cabinets use the same material palette
    // and contour-line motif as the indoor exhibition and jury desk.
    const wind={value:0};
    function exhibition(){
      const jade=0x104a3a,deep=0x072d24,gold=0xd7ac61,ivory=0xffeed2,linen=0xeed4a8;
      const front=primitive("face",()=>new T.PlaneGeometry());
      const mark=finish("fairCanvas",.94,.008,1);
      const lens=finish("fairGlass",.155,.14,1);
      mats[lens].transparent=true;mats[lens].opacity=.16;mats[lens].depthWrite=false;
      const gems=finish("moldavite",.234,.13,1,null,0,0x0d2003);
      const crag=primitive("crag",()=>{
        const geo=new T.IcosahedronGeometry(1,2),p=geo.attributes.position;
        for(let i=0;i<p.count;i++){
          const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
          const f=1+.168*sin(x*11+y*3)*cos(z*12)+.13*sin(21*z-17*y);
          p.setXYZ(i,x*f+.16*z*z,y*f,z*f);
        }
        geo.computeVertexNormals();
        geo.setIndex(Array.from({length:p.count},(_,i)=>i));
        return geo;
      });
      function sample(x,y,z,r,i) {
        stamp(crag,gems,[0x617b26,0x598434,0x2b6b27,0x436d19][i%4],x,y,z,r*1.14,r*.786,r*.613,.21,i*1.783,.239);
      }
      function print(id,w,d,draw) {
        const name="label/fair-"+id;
        const map=texture(w,d,draw,false);
        finish(name,.67,.015,0,map);
        mats[name].emissive.setHex(0xffffff);mats[name].emissiveMap=map;
        mats[name].emissiveIntensity=.33;
        return name;
      }
      function meshPrint(m,x,y,z,w,d,rz=0){stamp(front,m,0xffffff,x,y,z,w,d,1,0,0,rz)}
      function wave(g,w,d) {
        g.fillStyle="#0c382f";g.fillRect(0,0,w,d);
        g.strokeStyle="#e1bb75";g.lineWidth=3;g.strokeRect(9,9,w-18,d-18);
        for(let i=0;i<14;i++){
          g.strokeStyle=i%4?"#78c2918c":"#e6bb6d";g.lineWidth=1.6;
          g.beginPath();
          for(let j=0;j<=96;j++){
            const t=j/96;
            g.lineTo(12+(w-24)*t,d*(.86+.038*sin(t*9+i*.296)+.046*cos(t*13+i*.074)-.007*i));
          }
          g.stroke();
        }
        g.fillStyle="#ffedd1";g.textAlign="center";
      }
      const show=print("title",1536,344,(g,w,d)=>{
        wave(g,w,d);
        g.font="bold 44px Arial";g.fillText("V Ý S T A V A    V L T A V Í N Ů     /     K D   S L A V I E",w/2,80);
        g.font="italic 154px Georgia, serif";g.fillText("Na zelené vlně",w/2,214);
      });
      const way=print("entrance",768,174,(g,w,d)=>{
        wave(g,w,d);
        g.font="bold 77px Arial";g.fillText("REGISTRACE",w*.432,104);
        g.strokeStyle="#ffd686";g.lineWidth=14;g.beginPath();g.moveTo(629,90);g.lineTo(700,37);
        g.lineTo(645,37);g.moveTo(700,37);g.lineTo(700,90);g.stroke();
      });
      const titles=["Lupa","Fotoarchiv","Kniha nálezů","REGISTRACE"].map((label,i)=>
        print(i,1024,204,(g,w,d)=>{
          wave(g,w,d);
          if(i!==3){
            g.fillStyle="#ffdc97";g.font="bold 94px Georgia, serif";g.fillText("0"+(i+1),116,119);
            g.fillRect(218,32,3,111);
          }
          g.fillStyle="#fff1cd";g.font=i===3?"bold 101px Arial":"bold 109px Georgia, serif";
          g.fillText(label,i===3?w*.5:w*.603,121,i===3?916:716);
        }));
      const facades=["Lupa","Fotoarchiv","Kniha nálezů"];
      function desk(index,width,depth) {
        const f=depth/2;
        box(mark,deep,0,.481,0,width-.073,.897,depth-.08);
        for(let j=0;j<21;j++)box(timber,j%2?0xa97b4c:0xc39a71,width*(j-10)/22,.492,f-.034,.071,.826,.069);
        box(brass,gold,0,.107,0,width-.03,.063,depth-.032);
        box(timber,0x975e39,0,.949,0,width,.091,depth);
        box(brass,gold,0,.892,f-.019,width,.026,.046);
        box(mark,jade,0,.505,f+.012,1.971,.469,.036);
        meshPrint(index===3?titles[index]:show,0,.505,f+.034,1.953,.432);
        if(index===3)return;
        for(const side of [-1,1]){
          const x=side*(width*.5-.087);
          post(brass,gold,x,1.213,-f+.092,.045,2.426);
          box(timber,bark,x,1.926,-f+.092,.077,.862,.091);
          post(bulb,ivory,x,2.115,.21,.057,.127);
          box(brass,gold,x,2.202,.21,.154,.064,.148);
          beam(timber,bark,x,1.81,-f+.085,x,2.284,.164,.058);
          box(timber,bark,x,2.342,0,.083,.086,depth+.15);
        }
        const color=[jade,0x82422c,0x2c4752][index];
        // Pitched linen sun shades and contrasting woven panels.
        for(let j=-5;j<=5;j++){
          box(mark,j%2?ivory:linen,j*width/11,2.52,0,width/11+.002,.058,depth+.18,.153);
          box(mark,j%2?ivory:linen,j*width/11,2.32,f+.073,width/11,.177,.054);
        }
        box(mark,color,0,2.424,f+.098,width+.056,.551,.066);
        meshPrint(titles[index],0,2.42,f+.136,width,.506);
        local(0,2.356,-f-.109,PI,()=>{
          box(mark,color,0,0,-.027,width,.508,.04);
          meshPrint(show,0,0,0,width-.055,.488);
        });
      }
      const lensDisk=primitive("lens",()=>new T.CircleGeometry(1,36));
      local(17.2,0,18.75,0,()=>{
        desk(0,2.64,1.35);
        for(let j=-1;j<=1;j++){
          const x=j*.799;
          box(timber,umber,x,1.043,.133,.756,.097,.774);
          box(mark,0xc0ad83,x,1.094,.133,.691,.024,.72);
          for(let i=0;i<4;i++){
            const a=x+(i%2?.162:-.162),z=i<2?-.009:.302;
            sample(a,1.162,z,.073+.039*random(),i+2);
            box(paint,ivory,a,1.113,z+.136,.17,.01,.063);
          }
        }
        // A suspended geological loupe framing a large sculpted specimen.
        box(brass,gold,0,1.179,-.296,.626,.045,.276);
        post(brass,gold,0,1.314,-.313,.022,.263);
        sample(0,1.56,-.207,.229,1);
        arc(brass,gold,0,1.564,.044,.349,.036,PI*2,36);
        arc(iron,ink,0,1.564,.043,.308,.011,PI*2,36);
        stamp(lensDisk,lens,0xb8eee8,0,1.564,.044,.309,.309,1);
        beam(brass,gold,.271,1.355,.044,.469,1.227,.044,.052);
        beam(timber,bark,.385,1.283,.044,.764,1.046,.044,.106);
      });
      flush(facades[0],crosses(17.2,18.75,2.71,1.56,2.655));

      // Contact sheet. Miniature archival landscape illustrations on rag paper.
      const photos=print("archive",1024,512,(g,w,d)=>{
        g.fillStyle="#433021";g.fillRect(0,0,w,d);
        const names=["Chlum","Ločenice","Nesměň","Besednice"];
        for(let j=0;j<4;j++){
          g.save();g.translate(158+j*226,218+(j%2?28:0));g.rotate(sin(j*2.39)*.118-.048);
          g.fillStyle="#f1debb";g.fillRect(-111,-137,222,295);
          const sky=g.createLinearGradient(0,-120,0,80);
          sky.addColorStop(0,"#796f60");sky.addColorStop(.52,"#f2dfb6");sky.addColorStop(1,"#bfa37e");
          g.fillStyle=sky;g.fillRect(-98,-123,196,208);
          for(let k=0;k<4;k++){
            g.fillStyle=["#928874","#766b55","#483d29","#c5a374"][k];
            g.beginPath();g.moveTo(-98,85);
            for(let x=-98;x<=98;x+=2)g.lineTo(x,-33+sin(j+x*.023+k)*19+30*k-random()*12);
            g.lineTo(98,85);g.fill();
          }
          for(let n=0;n<14;n++){
            const x=random()*164-82,y=random()*42;
            g.fillStyle="#332d21";g.fillRect(x-2,y-25,4,50);
            for(let k=0;k<4;k++){
              const ht=y-77+k*19;
              g.beginPath();g.moveTo(x,ht);g.lineTo(x-10-k*2,ht+30);g.lineTo(x+10+k*2,ht+30);g.fill();
            }
          }
          g.textAlign="center";g.fillStyle="#443225";g.font="italic 32px Georgia, serif";g.fillText(names[j],0,132);
          g.fillStyle="#b49857";g.beginPath();g.arc(0,-136,8,0,PI*2);g.fill();
          g.restore();
        }
      });
      local(26.45,0,11.86,0,()=>{
        desk(1,2.58,1.25);
        box(timber,bark,0,1.608,-.494,2.291,1.069,.066);
        meshPrint(photos,0,1.612,-.449,2.197,1.005);
        for(let j=0;j<4;j++){
          box(timber,j%2?bare:umber,-.735,1.034+.061*j,.114,.659,.067,.449,0,.12*sin(j*4));
          box(paint,bone,-.735,1.038+.061*j,.114,.652,.04,.47,0,.12*sin(j*4));
        }
        // Period folding camera with bellows and an offset finder.
        box(iron,ink,.279,1.169,.167,.633,.331,.24);
        box(brass,gold,.279,1.338,.167,.654,.044,.255);
        box(iron,ink,.451,1.408,.174,.165,.099,.206);
        for(let j=0;j<5;j++)box(iron,j%2?0x29251e:0x151514,.271,1.17,.273+.042*j,.293-.017*j,.246-.016*j,.05);
        post(brass,gold,.271,1.17,.498,.102,.069,.102,20,half);
        post(iron,ink,.271,1.17,.544,.082,.035,.082,20,half);
      });
      flush(facades[1],crosses(26.45,11.86,2.63,1.48,2.655));
      const ledger=print("book",512,512,(g,w,d)=>{
        g.fillStyle="#eddbb6";g.fillRect(0,0,w,d);g.strokeStyle="#9f6949";
        g.lineWidth=2;g.strokeRect(28,26,w-56,d-52);
        g.fillStyle="#67492f";g.font="bold 26px Georgia, serif";g.fillText("Kniha nálezů",51,77);
        for(let i=0;i<11;i++){
          g.fillStyle="#a98867";g.fillRect(43,119+i*33,427,2);
          for(let j=0;j<3;j++){
            g.beginPath();g.moveTo(53+136*j,115+i*33);
            for(let k=0;k<24;k++)g.lineTo(53+136*j+4*k,115+i*33-(k%2?4:16)*random());
            g.strokeStyle="#443d30";g.stroke();
          }
        }
      });
      local(30.10,0,6.70,0,()=>{
        desk(2,2.64,1.10);
        box(timber,umber,0,1.211,-.074,1.267,.101,.83,.393);
        for(const sign of [-1,1]){
          box(timber,0x572a19,.311*sign,1.266,-.021,.629,.075,.831,.393);
          box(paint,bone,.303*sign,1.329,.019,.576,.103,.778,.393);
          stamp(front,ledger,0xffffff,.303*sign,1.382,.041,.568,.771,1,-1.178);
          box(brass,gold,.302*sign,1.141,.387,.578,.054,.039);
        }
        for(let j=0;j<3;j++){
          post(iron,ink,.876,1.074,.146,.11,.138,.081,12);
          beam(brass,gold,.876,1.13,.14,.739+j*.115,1.504+.061*j,.082,.021);
        }
        post(brass,gold,-.854,1.236,.091,.022,.473);
        box(iron,0x32624e,-.853,1.469,.091,.432,.124,.239);
        box(bulb,ivory,-.853,1.405,.091,.378,.037,.177);
      });
      flush(facades[2],crosses(30.10,6.7,2.69,1.36,2.655));
      local(36.77,0,6.57,0,()=>{
        desk(3,2.64,.70);
        for(let i=0;i<5;i++){
          box(mark,ivory,-.749,1.022+.021*i,.049,.364,.02,.245,0,.065*sin(i*3));
          box(mark,jade,-.749,1.032+.021*i,.049,.366,.005,.247,0,.065*sin(i*3));
        }
        box(iron,ink,.496,1.013,-.009,.533,.029,.354);
        box(iron,0x282e2e,.499,1.194,.163,.540,.376,.033,.122);
        post(brass,gold,.499,1.204,.183,.041,.041,.041,12,half);
        box(timber,bark,.995,1.1,.008,.155,.184,.131);
        for(let j=-1;j<=1;j++)beam(brass,gold,.995,1.18,.008,.995+.088*j,1.356,.06,.021);
      });
      flush("Registrace",crosses(36.77,6.57,2.67,.76,1.37));
      // The service lane remains open under a lightweight double truss.
      const west=19.93,east=25.56,centre=(west+east)/2;
      for(const x of [west,east])local(x,0,14.75,0,()=>{
        box(iron,ink,0,.084,0,.486,.157,.613);
        for(const a of [-1,1])for(const b of [-1,1])
          post(iron,0x645542,a*.13,2.547,b*.112,.031,5.095);
        for(let i=0;i<15;i++){
          const a=i%2?.13:-.13;
          beam(brass,gold,a,.339*i,.112,-a,.339*(i+1),.112,.03);
          beam(iron,ink,a,.339*i,-.112,-a,.339*(i+1),-.112,.03);
        }
        box(mark,jade,0,.725,0,.347,1.361,.364);
        box(brass,gold,0,1.395,0,.376,.056,.398);
        post(brass,gold,0,5.114,0,.137,.107);
        post(bulb,ivory,0,5.251,0,.084,.173,.051,9);
      });
      for(const a of [3.384,4.608,4.906])box(iron,ink,centre,a,14.75,east-west,.067,.228);
      for(let j=0;j<20;j++){
        const a=west+j*.2815;
        beam(brass,gold,a,4.608,14.832,a+.28,4.906,14.832,.027);
        if(j%3===0){
          post(iron,ink,a+.121,4.538,14.948,.092,.23,.09,9,-.639);
          post(bulb,ivory,a+.121,4.432,15.027,.073,.018,.071,9,-.639);
        }
      }
      box(mark,jade,centre,3.994,14.75,5.376,1.186,.095);
      meshPrint(show,centre,3.995,14.806,5.354,1.17);
      local(centre,3.995,14.694,PI,()=>meshPrint(show,0,0,0,5.354,1.17));
      meshPrint(way,centre,3.148,14.835,2.331,.489);
      box(mark,deep,centre,3.14,14.79,2.394,.512,.077);
      // The right leg is near the photo archive. Use a little more clearance
      // here so the "02" header remains legible over the player's shoulder.
      const westLeg=crosses(west,14.75,.76,.45,5.36);
      const eastLeg=crosses(east,14.75,1.34,.45,5.36);
      flush("Brána", (p,t)=>westLeg(p,t)||eastLeg(p,t)||
        (p.y>2.91&&p.y<5.55&&Math.abs(p.z-14.75)<.48&&Math.abs(p.x-centre)<3.1));

      // Suspended cloth pennants and festoon lighting. A shared breeze bends
      // the free corner of every triangle, while both endpoints stay fixed.
      const flag=finish("fairFlags",.92,0,0);
      mats[flag].side=T.DoubleSide;
      mats[flag].onBeforeCompile=shader=>{
        shader.uniforms.fairTime=wind;
        shader.vertexShader="uniform float fairTime;\n"+shader.vertexShader.replace("#include <begin_vertex>",`
          #include <begin_vertex>
          float gust=sin(position.x*.69+position.z*.47+fairTime*2.35);
          transformed.xz+=uv.y*vec2(.07,.17)*gust;
          transformed.y+=uv.y*.046*gust*gust;
        `);
      };
      const banner=primitive("pennant",()=>{
        const geo=new T.BufferGeometry();
        geo.setAttribute("position",new T.Float32BufferAttribute([-.5,0,0,0,-1,.057,.5,0,0],3));
        geo.setAttribute("uv",new T.Float32BufferAttribute([0,0,.5,1,1,0],2));
        geo.setIndex([0,1,2]);geo.computeVertexNormals();return geo;
      });
      const globe=primitive("fairBulb",()=>new T.SphereGeometry(1,6,5));
      function festoon(x,y,z,X,Y,Z,sag){
        const dist=hypot(X-x,Z-z),angle=atan2(z-Z,X-x),n=Math.ceil(dist/.709);
        local(x,0,z,angle,()=>{
          const height=t=>y+t*(Y-y)-4*sag*t*(1-t);
          for(let j=0;j<n;j++){
            const l=j/n,r=(j+1)/n,u=(l+r)/2;
            beam(iron,ink,l*dist,height(l),0,r*dist,height(r),0,.017);
            if(j%3!==2)stamp(banner,flag,[jade,ivory,gold,0x358478][j%4],dist*u,height(u),0,.445,.651,.58,0,0,atan2(height(r)-height(l),dist/n));
            else{
              post(iron,ink,u*dist,height(u)-.096,0,.026,.186);
              stamp(globe,bulb,ivory,u*dist,height(u)-.241,0,.072,.089,.072);
            }
          }
        });
      }
      festoon(west,4.947,14.75,8.48,4.08,25,.537);
      festoon(west,4.947,14.75,8.48,4.08,11,.548);
      festoon(east,4.947,14.75,34.41,6.035,4.792,.834);
      festoon(east,4.947,14.75,43.42,4.08,18,.74);
      festoon(8.48,4.08,4,24.83,6.037,4.46,.63);
      // The long green streamers frame the entrance without masking the doors.
      const pennant=print("flag",256,768,(g,w,d)=>{
        wave(g,w,d);g.translate(161,299);g.rotate(-half);
        g.font="italic 64px Georgia, serif";g.fillText("Na zelené vlně",0,0,482);
      });
      for(const x of [29.14,39.9]){
        box(brass,gold,x,7.538,4.98,1.197,.039,.037);
        box(mark,deep,x,6.087,4.947,1.027,2.851,.032);
        meshPrint(pennant,x,6.087,4.974,1.011,2.842);
      }
      for(const z of [4,11,18,25])local(8.48,0,z,.764,()=>{
        box(brass,gold,.324,3.114,0,.754,.033,.039);
        box(mark,deep,.379,2.171,-.009,.584,1.845,.021);
        meshPrint(pennant,.379,2.171,.008,.578,1.839);
      });
      // Fixed plaques remain legible on either approach to the quay.
      for(const [x,z,r] of [[8.81,23.37,.99],[43.186,9.96,-1.23]]){
        local(x,0,z,r,()=>{
          post(iron,ink,0,.987,0,.047,1.99);
          box(brass,gold,0,1.653,0,1.77,.462,.045);
          meshPrint(way,0,1.651,.034,1.733,.422);
        });
      }
      flush("Slavnosti na nábřeží");
    }
    function signpost(){
      const names={chlum:"LOČENICE",locenice:"NESMĚŇ",nesmen:"BESEDNICE",besednice:"MALŠE"};
      if(!names[id])return;
      const x=39.268,z=-.235;
      local(x,h(x,z),z,-.308,()=>{
        post(timber,bark,0,.947,0,.079,2.428);
        box(timber,0x624329,0,1.653,.018,2.114,.447,.113);
        plaque(names[id],-.084,1.648,.081,1.731,.366,"#f7e3bb","#1a4036");
        for(const s of [-1,1])box(paint,bone,.899,1.65+.062*s,.096,.178,.043,.039,0,0,-.745*s);
        for(let j=0;j<3;j++)box(paint,j===1?0xb12118:bone,0,1.13-.068*j,.064,.148,.065,.044);
        box(iron,slate,0,2.161,0,.281,.069,.243);
      });
    }
    if (id === 'malse') {
      slavie();
      flush('Slavie', p=>p.z<4.96 && p.z>-10 && p.x>24.5 && p.x<44.6);
      quay();
      flush('Zátkovo nábřeží');
      for(let j=0;j<7;j++)
        villageHouse(-26.7-1.6*cos(j*2.7),-26+10.7*j,8.375+random(),half+.026*sin(j*2),[0xc89069,0xf6e4bc,0x99a6a0,0xeccba7][j%4],[2,3,3,4,2,3,2][j],j);
      for(let j=0;j<4;j++)villageHouse(12.5+j*9.276,-29.4+sin(2.15*j)*2.65,8.65,0,[0xc3ac78,0xc47c5b,0xeed7bc,0x91a69f][j],[3,2,4,3][j],j+4);
      hedge(9.4,-12,16,-14,5);
      for(const z of [-17,3.8,24.3,36.4])streetLamp(-16.88,z);
      for(const z of [-10.3,7.68,25.15])bench(-17.27,z,half);
      for(const z of [-5,15,29])hedge(-17.42,z,-17.42,z+5.23,5);
      church(-25,-39);
      flush('Town roofs');
      exhibition();
    } else {
      if (id==='chlum' || id==='nesmen') {
        const hut=id==='nesmen', x=hut?-3.9:-5.4,z=hut?18.6:18.5;
        cottage(x,z,half,hut);
        if(hut){
          woodpile(-.96,23.41,half);
          axeBlock(-.356,21.787,.6);
          barrel(-.542,16.237);
          cartwheel(-.61,19.74,half-.1);
        }else{
          barrel(-.539,21.283);
          cartwheel(-.608,15.489,half);
        }
        flush(hut?'Hájovna':'Statek',p=>p.x<.11 && p.x>-11 && Math.abs(p.z-z)<4);
      }
      signpost();
      if(id==='chlum') {
        fence(-.42,13.89,-.42,-.57,6);
        fence(-.42,23.1,-.42,29,3);
        fence(-.42,-.57,36.4,-.57,16);
        fence(43.19,7.8,43.19,29.3,9);
        marker(.08,13.79,'CHLUM',.39);
        cottage(2.36,-10.11,.146,false,true);
        farmGate(8.33,-6.625,.154);
        cartwheel(4.326,-5.22,.13);
        barrel(-.422,-4.943);
        hedge(-2.44,-2.14,5.63,-3.9,5);
        hedge(22.91,-2.41,40.5,-8.25,8);
        hedge(-1.3,9.3,-1.3,1.8,6);
        woodpile(-.54,10.43,half);
        axeBlock(-.47,12.285,half);
        flush('Field margins');
      } else if(id==='locenice') {
        huntingStand(5.5,-2.62,.21);
        woodpile(-.925,12.411,half);
        axeBlock(-.214,14.709,.914);
        marker(.21,17.42,'LOČENICE',.6);
        woodpile(43.65,7,-half);woodpile(43.67,9.97,-half);
        fence(.6,-.84,16.3,-.84,7);
        hedge(8.65,-1.52,18.96,-1.12,7);
        hedge(-.62,14.61,-1.7,6.41,5);
        flush('Pine clearing');
      } else if(id==='nesmen') {
        marker(.21,14.4,'NESMĚŇ',.56);
        woodpile(7,-1.7,-.31);
        fence(-.49,14.61,-.49,6.41,4);
        hedge(-.72,14.68,-1.33,4.27,6);
        flush('Forest track');
      } else if(id==='besednice') {
        for(const lamp of world.props.filter(p=>p.type==='lamp'))
          workLight(lamp.x/42,lamp.y/42,lamp.x<700?.5:-.47);
        quarry(9,-2.2);
        flush('Quarry');
      }
      if(id==='chlum'||id==='locenice') {
        if(id==='chlum'){
          church(17.68,-22.2);
          for(const [x,z,a,w,color] of [[-11,-18,.488,6.41,0xb58561],[5,-29,.674,6.55,0xd7b669],
            [23.91,-11,-.513,7.25,0xd59f6b],[31.87,-21,-.19,7.64,0xd2c6a9],[44.2,-17,-.265,8.66,0xe6bf93],
            [18.1,-43,-.221,7.3,0xe2dbb9],[41.8,-34.2,.51,8.11,0xd5a059]])
            villageHouse(x,z,w,a,color);
          hedge(5.5,-11.2,15,-9,6);
          hedge(15.85,-10,21.5,-9.25,4);
          fence(9.7,-9.04,16.4,-8.56,4);
          fence(17.8,-8.51,22.64,-6.81,3);
        }else{
          church(19.31,-34,true);
          villageHouse(28,-21,6.6,-.49,0xebd2a4);
          villageHouse(-6,-19,7.6,.35,0xc98e69);
          villageHouse(10.98,-35,7,.55,0xf6e4bc);
          hedge(12,-10.4,29,-17,9);
        }
        flush('Jihočeská náves');
      }
    }
    for(const shape of shapes.values()) shape.dispose();
    return (time,camera,point) => {
      wind.value=time;
      for(const entry of occluders) entry.group.visible = !entry.hidden(camera.position,point);
    };
  };
})();
