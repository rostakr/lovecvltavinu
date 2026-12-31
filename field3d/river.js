/* Malše. Displaced mesh, advected capillary waves, sky and local reflections. */
window.FieldRiver = function FieldRiver(T, scene, texture, small) {
  "use strict";
  const level = -.69, sky = texture("sky");
  // A periodic height field with directional interference. Store the derivatives
  // so each sample retains a well-filtered normal at long viewing distances.
  const n=128, height=new Float32Array(n*n), bytes=new Uint8Array(n*n*4);
  for (let k=1; k<=24; k++) {
    const dx=Math.round(2+16*Math.sin(k*7.3)), dy=Math.round(6+22*Math.cos(k*11.41));
    for(let i=0;i<n;i++)for(let j=0;j<n;j++)
      height[j*n+i] += Math.sin((dx*i+dy*j)*Math.PI*2/n + k*3.114);
  }
  for(let i=0;i<n;i++)for(let j=0;j<n;j++) {
    const a=4*(j*n+i);
    bytes[a]=Math.max(0,Math.min(255,128+Math.round(9*(height[j*n+(i+1)%n]-height[j*n+(i+n-1)%n]))));
    bytes[a+1]=Math.max(0,Math.min(255,128+Math.round(8*(height[((j+1)%n)*n+i]-height[((j+n-1)%n)*n+i]))));
    bytes[a+2]=128+Math.round(height[j*n+i]*9);
    bytes[a+3]=255;
  }
  const capillary=new T.DataTexture(bytes,n,n);
  capillary.wrapS=capillary.wrapT=T.RepeatWrapping;
  capillary.generateMipmaps=true;
  capillary.minFilter=T.LinearMipmapLinearFilter;
  capillary.magFilter=T.LinearFilter;
  capillary.needsUpdate=true;
  const uniforms={
    t:{value:0}, air:{value:sky}, waves:{value:capillary}, image:{value:null},
    mirrorVP:{value:new T.Matrix4()}, live:{value:0}
  };
  const shader=new T.ShaderMaterial({
    uniforms,
    vertexShader:`
      uniform float t;
      varying vec3 surface;
      varying vec2 gradient;
      void train(vec2 q, vec2 k, float a, float omega, inout float y, inout vec2 g){
        float phase = dot(q,k) + t*omega;
        y += a*sin(phase);
        g += a*k*cos(phase);
      }
      void main(){
        vec3 p=(modelMatrix*vec4(position,1.)).xyz;
        vec2 g=vec2(0.);
        float y=0.;
        train(p.xz,vec2(1.43,1.08),.018,1.60,y,g);
        train(p.xz,vec2(-1.85,2.2),.011,1.98,y,g);
        train(p.xz,vec2(3.13,-1.34),.006,1.37,y,g);
        train(p.xz,vec2(1.77,3.54),.005,2.54,y,g);
        p.y+=y;
        surface=p;
        gradient=g;
        gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
      }
    `,
    fragmentShader:`
      uniform float t,live;
      uniform sampler2D air, waves, image;
      uniform mat4 mirrorVP;
      varying vec3 surface;
      varying vec2 gradient;
      vec3 skyAt(vec3 ray,vec3 sun) {
        float angle=atan(ray.x,-ray.z)-atan(sun.x,-sun.z);
        vec2 uv=vec2(fract(.49+angle*.159155+t*.00021),asin(clamp(ray.y,.018,1.))*.31830989+.5);
        float alignment=max(0.,dot(ray,sun));
        return texture2D(air,uv).rgb*vec3(1.15,1.15,1.08)+vec3(1.,.603,.238)*.86*pow(alignment,17.);
      }
      void main(){
        vec3 view=cameraPosition-surface;
        float range=length(view);
        view/=range;
        vec2 p=surface.xz;
        vec3 a=texture2D(waves,p*vec2(.082,.126)+t*vec2(.014,.053)).rgb-.5;
        vec3 b=texture2D(waves,p.yx*vec2(.198,-.13)+t*vec2(.075,.019)+a.rg*.035).rgb-.5;
        vec3 c=texture2D(waves,p*vec2(.36,.51)+t*vec2(-.024,.12)+b.rg*.068).rgb-.5;
        // Wind dents come in patches. Backwash travels around the cutwaters
        // and the moored skiff leaves a small reflected ripple on the channel.
        float bank=min(p.x+16.,8.15-p.x);
        float wind=.69+.24*sin(dot(p,vec2(.74,.52))+t*.46)+.13*sin(p.y*1.41+t*.78);
        vec2 hull=(p-vec2(-14.63,11.44))*vec2(1.,.435);
        float wake=length(hull);
        vec2 tilt=gradient+wind*(a.rg*.218+b.gr*.136+c.rg*.112);
        tilt+=.049*sin(wake*13.-t*3.2)*max(0.,1.-wake*.255)*hull/max(wake,.25);
        tilt.x+=.052*cos(bank*15.-p.y*2.+t*2.7)*(1.-smoothstep(.2,2.,bank));
        vec3 normal=normalize(vec3(-tilt.x,1.,-tilt.y));
        vec3 ref=reflect(-view,normal);
        float cosEye=clamp(dot(view,normal),0.,1.);
        float fresnel=.034+.966*pow(1.-cosEye,4.23);
        vec3 sun=normalize(vec3(-.72,.54,-.94));
        vec3 env=skyAt(ref,sun);
        // A tree line on the distant bank for the lower-cost rendering path.
        float line=.12+.03*sin(ref.x*35.)+.014*sin(ref.z*113.);
        env=mix(vec3(.051,.082,.061),env,smoothstep(.02,line+.04,ref.y));
        if(live>.5){
          vec4 clip=mirrorVP*vec4(surface,1.);
          vec2 uv=clip.xy/clip.w*.5+.5;
          uv+=tilt*vec2(.146,.246)*smoothstep(.0,1.1,bank);
          vec2 edge=min(uv,1.-uv);
          float fade=smoothstep(.006,.065,min(edge.x,edge.y))*step(.001,clip.w);
          env=mix(env,texture2D(image,clamp(uv,.001,.999)).rgb,fade);
        }
        vec3 base=mix(vec3(.06,.141,.096),vec3(.016,.084,.085),smoothstep(.15,4.,bank));
        base*=.89+.19*dot(sun,normal)+.11*a.b+.09*b.b;
        vec3 col=mix(base,env,clamp(fresnel*.92+.108,.0,.94));
        float fringe=smoothstep(.22,.39,c.b+.61*a.b+.48*b.b);
        col+=vec3(.31,.28,.184)*fringe*(1.-smoothstep(.11,.87,bank));
        float shade=mix(.38,1.,smoothstep(.06,1.35,bank));
        shade*=mix(.54,1.,smoothstep(2.27,3.8,abs(p.y+14.2)));
        shade*=mix(.43,1.,smoothstep(.56,1.21,wake));
        col*=shade;
        float highlight=clamp(dot(ref,sun),0.,1.);
        float glint=pow(highlight,440.)*1.6+pow(highlight,1750.)*4.8;
        float sparkle=pow(clamp(dot(normal,normalize(sun+view)),0.,1.),45.)*max(0.,b.b+.72*c.b-.12);
        col+=vec3(1.,.788,.51)*(glint*1.54+1.71*sparkle)*smoothstep(.46,1.,shade);
        col=mix(col,vec3(.43,.58,.61),smoothstep(42.,107.,range)*.88);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  });
  const geo=new T.PlaneGeometry(24.15,208,small?39:73,small?216:405);
  geo.rotateX(-Math.PI/2);
  const water=new T.Mesh(geo,shader);
  water.position.set(-3.925,level,0);
  water.name="Malše";
  scene.add(water);

  // The actual buildings, lamps and moving players are reflected on desktop.
  // Limit reflection refreshes independently of the continuous wave animation.
  const target=small?null:new T.WebGLRenderTarget(576,320,{depthBuffer:true});
  if(target) {
    uniforms.image.value=target.texture;
    const eye=new T.PerspectiveCamera(), up=new T.Vector3(0,1,0);
    const look=new T.Vector3(), pos=new T.Vector3(), axis=new T.Vector3();
    const previous=new T.Vector3(),previousAim=new T.Vector3();
    let rendering=false, last=-1;
    water.onBeforeRender=(renderer,world,camera)=>{
      if(rendering || !camera.isPerspectiveCamera || renderer.xr.isPresenting) return;
      camera.getWorldPosition(pos);
      if(pos.y<level+.05)return;
      camera.getWorldDirection(axis);
      // The game can stop wave motion while the camera remains interactive.
      // Keep the reflection budget on a wall clock even when t stays at zero.
      const time=performance.now()*.001;
      const moved=pos.distanceToSquared(previous)>.063 || axis.dot(previousAim)<.997;
      if(time>=last && time-last<(moved?.066:.205))return;
      last=time; previous.copy(pos);previousAim.copy(axis);
      eye.position.copy(pos);eye.position.y=2*level-pos.y;
      look.copy(axis).reflect(up).add(eye.position);
      eye.up.setFromMatrixColumn(camera.matrixWorld,1).reflect(up).negate();
      eye.lookAt(look);
      eye.near=camera.near;eye.far=camera.far;
      eye.projectionMatrix.copy(camera.projectionMatrix);
      eye.updateMatrixWorld(true);
      uniforms.mirrorVP.value.multiplyMatrices(eye.projectionMatrix,eye.matrixWorldInverse);
      // The quay walls extend below water. Clip everything below the plane.
      const plane=new T.Plane(up.clone(),-level).applyMatrix4(eye.matrixWorldInverse);
      const oblique=new T.Vector4(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
      const far=new T.Vector4(Math.sign(oblique.x),Math.sign(oblique.y),1,1);
      far.applyMatrix4(camera.projectionMatrixInverse);
      oblique.multiplyScalar(2/oblique.dot(far));
      const m=eye.projectionMatrix.elements;
      m[2]=oblique.x;m[6]=oblique.y;m[10]=oblique.z+1;m[14]=oblique.w;
      eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert();
      const old=renderer.getRenderTarget(),shadows=renderer.shadowMap.autoUpdate;
      rendering=true; water.visible=false;
      try{
        renderer.shadowMap.autoUpdate=false;
        renderer.setRenderTarget(target);
        renderer.clear();
        renderer.render(world,eye);
        uniforms.live.value=1;
      } finally {
        renderer.setRenderTarget(old);
        renderer.shadowMap.autoUpdate=shadows;
        water.visible=true;rendering=false;
      }
    };
  }
  shader.addEventListener("dispose",()=>{
    if(target) target.dispose();
    capillary.dispose();
  });
  // A moored skiff across the channel. The painted strakes and gunwales
  // share one coloured mesh, so its pitch and roll use a single transform.
  const vertices=[], colors=[], tint=new T.Color();
  function quad(a,b,c,d,hex) {
    vertices.push(...a,...b,...c,...a,...c,...d);
    tint.setHex(hex);
    for(let i=0;i<6;i++) colors.push(tint.r,tint.g,tint.b);
  }
  const stern=[-2.24,-1.69,-.88,0,.88,1.72,2.24];
  const widths=[.31,.602,.734,.795,.736,.47,.03];
  const bands=[[-.23,.54,0x563e31],[.018,.836,0x1e514f],[.142,.903,0x275f61],
    [.246,.958,0x245552],[.298,.981,0xf7deab],[.344,1,0x77533c],[.388,1,0xb78552],[.388,.916]];
  const hull=(i,j,sign)=>{
    const [y,span]=bands[j];
    return [widths[i]*span*sign,y+Math.pow(stern[i]/2.24,4)*(.085+.064*i/6),stern[i]];
  };
  for(let i=0;i<stern.length-1;i++){
    for(const sign of [-1,1]) for(let j=0;j<bands.length-1;j++){
      quad(hull(i,j,sign),hull(i+1,j,sign),hull(i+1,j+1,sign),hull(i,j+1,sign),bands[j][2]);
    }
    quad(hull(i,1,1),hull(i+1,1,1),hull(i+1,1,-1),hull(i,1,-1),i%2?0x564738:0x5d4931);
  }
  for(const i of [0,6])quad(hull(i,0,1),hull(i,0,-1),hull(i,6,-1),hull(i,6,1),0x92633b);
  for(const i of [1,3,5]){
    const z=stern[i],w=widths[i]*.93;
    quad([-w,.291,z-.16],[w,.291,z-.16],[w,.291,z+.16],[-w,.291,z+.16],0xb8834d);
    quad([-w,.291,z+.16],[w,.291,z+.16],[w,.235,z+.16],[-w,.235,z+.16],0x83532d);
  }
  quad([-.02,.53,2.17],[.02,.53,2.17],[-1.28,.855,3.54],[-1.32,.855,3.54],0x89724d);
  const hullGeometry=new T.BufferGeometry();
  hullGeometry.setAttribute("position",new T.Float32BufferAttribute(vertices,3));
  hullGeometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  hullGeometry.computeVertexNormals();
  const boat=new T.Mesh(hullGeometry,new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.72}));
  boat.name="Pramice";boat.position.set(-14.63,level,11.44);boat.castShadow=true;boat.receiveShadow=true;
  scene.add(boat);
  return time=>{
    uniforms.t.value=time;
    boat.position.y=level+.025+.014*Math.sin(time*1.6)+.007*Math.sin(time*2.39);
    boat.rotation.set(.009*Math.sin(time*1.42),-.034+.007*Math.cos(time*.4),.027*Math.sin(time*1.94));
  };
};
