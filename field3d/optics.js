// Linear-light landscape rendering. All targets are shared by all five maps.
// The low resolution pass integrates visibility in the directional shadow map.
// Its alpha stores scattering, leaving RGB available for bright highlights.
window.FieldOptics=function(T,renderer,camera,small){
  "use strict";
  const hdr=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType)});
  const buffer=()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const lit=buffer(),blur=buffer(),screen=new T.OrthographicCamera(-1,1,1,-1,0,1);
  const scene=new T.Scene(),u={};
  for(const [name,value] of Object.entries({
    hdr:hdr.texture,zbuf:hdr.depthTexture,shine:lit.texture,soft:blur.texture,
    atlas:null,shadow:new T.Matrix4(),inv:new T.Matrix4(),origin:new T.Vector3(),light:new T.Vector3(),
    pixel:new T.Vector2(),stepUV:new T.Vector2(),night:0,mist:0,focus:5,shutter:0,
    clip:new T.Vector2(camera.near,camera.far)
  }))u[name]={value};
  const vertexShader=`
    varying vec2 v;
    void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}
  `;
  const base=`
    varying vec2 v;
    uniform sampler2D hdr,zbuf,shine,soft,atlas;
    uniform vec2 pixel,stepUV,clip;
    uniform mat4 shadow,inv;
    uniform vec3 light,origin;
    uniform float night,mist,focus,shutter;
    float depthAt(vec2 p){
      float z=texture2D(zbuf,p).x;
      return clip.x*clip.y/(clip.y-z*(clip.y-clip.x));
    }
    float grain(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
    float fieldLuma(vec3 c){return dot(c,vec3(.2126,.7152,.0722));}
    vec3 ray(){return mat3(inv)*vec3(v*2.-1.,1.);}
  `;
  function pass(src){
    return new T.ShaderMaterial({uniforms:u,vertexShader,fragmentShader:base+src,
      defines:{STEPS:small?8:16},depthTest:false,depthWrite:false});
  }
  const scatter=pass(`
    #include <packing>
    void main(){
      vec2 s=stepUV*.26;
      vec3 hot=texture2D(hdr,v+s).rgb+texture2D(hdr,v-s).rgb
              +texture2D(hdr,v+vec2(-s.x,s.y)).rgb+texture2D(hdr,v+vec2(s.x,-s.y)).rgb;
      hot*=.25;
      hot=min(hot,vec3(7.))*smoothstep(.42,1.9,fieldLuma(hot));
      vec3 r=ray();
      float lengthRay=min(depthAt(v),28.);
      vec3 delta=(shadow*vec4(r*lengthRay/float(STEPS),0.)).xyz;
      vec3 p=(shadow*vec4(origin,1.)).xyz+delta*grain(gl_FragCoord.xy);
      float vis=0.;
      for(int i=0;i<STEPS;i++){
        float sampleZ=unpackRGBAToDepth(texture2D(atlas,p.xy));
        float edge=max(abs(p.x-.5),abs(p.y-.5));
        vis+=mix(step(p.z-.0004,sampleZ),.4,smoothstep(.43,.5,edge));
        p+=delta;
      }
      gl_FragColor=vec4(hot,vis*lengthRay/(28.*float(STEPS)));
    }
  `);
  const diffuse=pass(`
    void main(){
      vec4 c=vec4(0.);
      for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++){
        vec2 o=vec2(float(i),float(j));
        c+=texture2D(shine,v+o*stepUV*1.7)*exp(-dot(o,o)*.35);
      }
      gl_FragColor=c*.118;
    }
  `);
  const finish=pass(`
    // Paired samples cancel a flat slope. Ignore silhouettes more than a
    // metre in front of a receiver so distant trees don't get black haloes.
    float valley(vec2 off,float depth,float len){
      float a=depth-depthAt(v+off);
      float b=depth-depthAt(v-off);
      float aa=a*inversesqrt(a*a+len*len),bb=b*inversesqrt(b*b+len*len);
      return max(0.,aa+bb-.12)*(1.-smoothstep(.48,1.,max(abs(a),abs(b))));
    }
    void main(){
      float d=depthAt(v);
      vec3 dir=normalize(ray());
      float angle=max(dot(dir,light),0.);
      float lobe=pow(angle,12.);
      float ao=0.;
      if(d<34.){
        float theta=.24;
        vec2 o=vec2(cos(theta),sin(theta));
        for(int i=0;i<4;i++){
          float r=(2.3+float(i)*3.2);
          ao+=valley(o*pixel*r,d,r*pixel.y*d);
          o=mat2(.707,.707,-.707,.707)*o;
        }
      }
      // Near and distant out-of-focus scenery, narrow blur on fast turns.
      float coc=.63+1.12*smoothstep(focus+6.,focus+38.,d)+2.*(1.-smoothstep(.75,focus*.57,d));
      vec2 px=pixel*vec2(coc+abs(shutter),coc);
      vec3 center=texture2D(hdr,v).rgb;
      vec3 ring=(texture2D(hdr,v+px*vec2(.88,.4)).rgb+texture2D(hdr,v-px*vec2(.88,.4)).rgb+
                 texture2D(hdr,v+px*vec2(.4,-.88)).rgb+texture2D(hdr,v-px*vec2(.4,-.88)).rgb)*.25;
      vec3 col=mix(center,ring,min(.78,.32+max(0.,coc-.60)*.55+abs(shutter)*.16));
      col*=1.-min(.46,ao*.119);
      vec4 haze=texture2D(soft,v);
      float shafts=mix(texture2D(shine,v).a,haze.a,.48)*mist;
      col+=mix(vec3(1.,.648,.29),vec3(.33,.56,1.),night)*shafts*(.117+.49*lobe);
      col+=haze.rgb*mix(.19,.32,night);
      float vignette=dot(v-.5,v-.5);
      col*=1.045-.69*vignette;
      gl_FragColor=vec4(col,1.);
      #include <tonemapping_fragment>
      vec3 film=gl_FragColor.rgb;
      float y=fieldLuma(film);
      film=mix(vec3(y),film,1.015);
      film+=vec3(.002,.006,.010)*(1.-smoothstep(0.,.33,y));
      film*=mix(vec3(.942,1.,1.067),vec3(1.025,1.,.966),smoothstep(.025,.46,y));
      gl_FragColor.rgb=film;
      #include <colorspace_fragment>
      gl_FragColor.rgb+=(grain(gl_FragCoord.yx)-.5)*.009;
    }
  `);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),scatter);
  quad.frustumCulled=false;scene.add(quad);
  return function render(world,sun,night,forest,w,h,pan,focus){
    const sw=Math.ceil(w/(small?4:3)),sh=Math.ceil(h/(small?4:3));
    hdr.setSize(w,h);lit.setSize(sw,sh);blur.setSize(sw,sh);
    u.pixel.value.set(1/w,1/h);u.stepUV.value.set(1/sw,1/sh);
    u.origin.value.copy(camera.position);
    u.light.value.subVectors(sun.position,sun.target.position).normalize();
    const m=camera.projectionMatrix.elements;
    u.inv.value.copy(camera.matrixWorld).scale(new T.Vector3(1/m[0],1/m[5],-1));
    u.night.value=night?1:0;u.mist.value=night?.14:forest?.65:.29;
    u.focus.value=focus;u.shutter.value=pan;
    try{
      renderer.setRenderTarget(hdr);renderer.render(world,camera);
      u.shadow.value.copy(sun.shadow.matrix);
      u.atlas.value=sun.shadow.map.texture;
      quad.material=scatter;renderer.setRenderTarget(lit);renderer.render(scene,screen);
      quad.material=diffuse;renderer.setRenderTarget(blur);renderer.render(scene,screen);
      quad.material=finish;renderer.setRenderTarget(null);renderer.render(scene,screen);
    }finally{renderer.setRenderTarget(null)}
  };
};

// The light disk and gloss on water use the same local sun vector.
// A sky sphere (instead of screen UVs) also renders in the reflection camera.
window.FieldSky=function(T,scene,sky,sunDir,night,morning,small){
  const u={photo:{value:sky},source:{value:sunDir},daylight:{value:night?0:1},
    drift:{value:0},phase:{value:morning?.611:.49}};
  const dome=new T.Mesh(new T.SphereGeometry(160,36,22),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:u,
    vertexShader:`
      varying vec3 v;
      void main(){
        v=position;
        gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
      }
    `,
    fragmentShader:`
      varying vec3 v;
      uniform sampler2D photo;
      uniform vec3 source;
      uniform float daylight,drift,phase;
      void main(){
        vec3 dir=normalize(v);
        float a=atan(dir.x,-dir.z)-atan(source.x,-source.z);
        vec2 st=vec2(phase+a*.159155+drift, .5+asin(max(0.,dir.y))*.31831);
        vec3 sky=texture2D(photo,vec2(fract(st.x),st.y)).rgb;
        float angle=max(0.,dot(dir,source));
        float n=pow(angle,17.);
        vec3 glow=vec3(1.,.603,.238);
        vec3 color=sky*vec3(1.15,1.15,1.08)+glow*(.86*n+2.4*pow(angle,280.)+12.*smoothstep(.99988,.99995,angle));
        if(daylight<.5){
          vec2 b=floor(dir.xy*693.+dir.z*119.);
          float stars=smoothstep(.997,1.,fract(sin(dot(b,vec2(19.25,43.89)))*8192.))*smoothstep(.06,.72,dir.y);
          color=vec3(.014,.028,.068)*sky+vec3(.011,.026,.057)*(1.-dir.y)+
              vec3(.6,.81,1.)*(.032*n+.18*pow(angle,610.)+1.6*smoothstep(.99989,.99992,angle)+stars*.36);
        }
        gl_FragColor=vec4(color,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  dome.renderOrder=-999;dome.frustumCulled=false;scene.add(dome);
  // Motes in the air near the player. Move inside a continuous wrapping volume.
  const count=small?126:280,points=new Float32Array(count*3);
  for(let i=0;i<points.length;i++)points[i]=(Math.sin(413.41*i+4.3)*18677.3)%1;
  const geo=new T.BufferGeometry();
  geo.setAttribute("position",new T.BufferAttribute(points,3));
  const dust=new T.Points(geo,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,uniforms:u,
    vertexShader:`
      uniform float drift,daylight;
      varying float opacity;
      void main(){
        float t=drift*3120.;
        vec3 p=fract(position+vec3(.026*t,.05*sin(t+position.x*23.),.013*t))-.5;
        vec4 mv=modelViewMatrix*vec4(p*vec3(15.,4.8,15.),1.);
        float d=-mv.z;
        opacity=(1.-smoothstep(.37,.5,length(p)))*smoothstep(.4,2.,d)*(.36+.24*sin(t*2.+position.z*46.));
        gl_Position=projectionMatrix*mv;
        gl_PointSize=clamp(8./max(d,.1),1.25,7.);
      }
    `,
    fragmentShader:`
      uniform float daylight;
      varying float opacity;
      void main(){
        gl_FragColor=vec4(mix(vec3(.44,.67,.95),vec3(1.7,1.15,.42),daylight),opacity*(1.-smoothstep(.05,.5,length(gl_PointCoord-.5))));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `
  }));
  dust.frustumCulled=false;scene.add(dust);
  return (t,p,fx)=>{
    dust.visible=fx;dust.position.copy(p);dust.position.y+=1.67;
    u.drift.value=t*.00021;
  };
};
