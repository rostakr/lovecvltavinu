// The gameplay canvas stays 2D. Keep a single material pass for the active
// location. Only the water and changing sun need work from frame to frame.
(() => {
  "use strict";
  const W=1536,H=1024, N=256, lim=v=>Math.min(1,Math.max(0,v));
  function surface(w,h,read=false) {
    const canvas=document.createElement("canvas");
    canvas.width=w; canvas.height=h;
    return canvas.getContext("2d",{willReadFrequently:read});
  }
  // Directional ridges with small tributaries. A droplet carries sediment down
  // the steepest neighbouring slope. Low spots receive the suspended material.
  function erodedHeight(){
    const a=new Float32Array(N*N);
    let seed=21737;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let n=4;n<=128;n*=2){
      const grid=Float32Array.from({length:n*n},random);
      const at=(x,y)=>grid[(x&(n-1))+n*(y&(n-1))];
      for(let y=0;y<N;y++)for(let x=0;x<N;x++){
        const s=(x+y)*n/N,t=y*n/N,i=s|0,j=t|0;
        const u=(s-i)**2*(3-2*(s-i)), v=(t-j)**2*(3-2*(t-j));
        const b=at(i,j)*(1-u)+at(i+1,j)*u, c=at(i,j+1)*(1-u)+at(i+1,j+1)*u;
        a[y*N+x]+=(1-Math.abs(2*(b+(c-b)*v)-1))*6/n;
      }
    }
    const idx=(x,y)=>(x&255)+((y&255)<<8);
    for(let n=0;n<14500;n++){
      let i=random()*a.length|0,load=0;
      for(let k=0;k<14;k++){
        const x=i&255,y=i>>8;
        let next=i;
        for(let j=0;j<4;j++){
          const p=idx(x+(j===0)-(j===1),y+(j===2)-(j===3));
          if(a[p]<a[next])next=p;
        }
        if(i===next)break;
        const transfer=(a[i]-a[next])*.12-load*.25;
        load+=transfer; a[i]-=transfer; i=next;
      }
      a[i]+=load;
    }
    return a;
  }
  let relief, active;
  // Approximate height from local contrast and model fine soil separately.
  // Cache a directional diffuse and GGX specular pass in map coordinates.
  function bake(image,id){
    const base=surface(W,H,true);
    base.drawImage(image,0,0,W,H);
    const rgba=base.getImageData(0,0,W,H), b=rgba.data;
    const wet=id==="chlum"||id==="besednice", dark=id==="besednice", city=id==="malse";
    const grain=city?.025:id==="nesmen"?.09:wet?.24:.19;
    const lut=new Uint8ClampedArray(768);
    for(let i=0;i<256;i++){
      const l=i/255;
      const curve=i+((l-.44)*l*(1-l))*68;
      const toe=(1-l)**3, warm=l*l*(1-l)*5;
      lut[i]=curve+toe*(dark?2:1)+warm*(dark?4:11);
      lut[256+i]=curve+toe*(dark?5:3)+warm*2;
      lut[512+i]=curve+toe*(dark?11:7)-warm*(dark?1:6);
    }
    const fresnel=wet?.038:.043;
    const rough=city?.58:wet?.39:.76, a2=rough**4,k=(rough+1)**2/8;
    const lx=id==="chlum"||id==="locenice"?-.56:.57,ly=-.58,lz=Math.sqrt(1-lx*lx-ly*ly);
    const half=1/Math.sqrt(2+2*lz);
    const heights=relief||(relief=erodedHeight());
    let lastRow=new Uint8Array(W), prev=0;
    for(let y=0,p=0;y<H;y++){
      // Cache the pre-graded channel above and to the left of the current pixel.
      const row=(y&255)<<8,row1=((y+1)&255)<<8;
      for(let x=0;x<W;x++,p+=4){
        const g=b[p+1], ht=heights[row+(x&255)], veg=Math.max(0,g-b[p]-4);
        const rock=lim((g-35)*.008)*lim(1-veg*.05);
        const s=.0020+.0020*rock;
        const dx=(x?prev-g:0)*s+grain*(ht-heights[row+((x+1)&255)])*4;
        const dy=(y?lastRow[x]-g:0)*s+grain*(ht-heights[row1+(x&255)])*4;
        prev=g;lastRow[x]=g;
        const nv=1/Math.sqrt(1+dx*dx+dy*dy);
        const nl=lim((lx*dx+ly*dy+lz)*nv),nh=(nl+nv)*half;
        const ggx=a2/(Math.PI*(1+(a2-1)*nh*nh)**2);
        const geom=nl/(nl*(1-k)+k)*nv/(nv*(1-k)+k);
        const gloss=Math.min(24,ggx*geom*fresnel*180/(4*nv))*(wet?.86:rock*.60);
        const light=1+(nl-lz)*.34-(1-nv)*.19;
        b[p]=lut[b[p]]*light+gloss*(dark?.75:1);
        b[p+1]=lut[256+g]*light+gloss*.94;
        b[p+2]=lut[512+b[p+2]]*light+gloss*(dark?1.12:.8);
      }
    }
    base.putImageData(rgba,0,0);
    const all=surface(W,H);
    all.drawImage(base.canvas,0,0);
    const water=wet||city?makeWater(id,base,b):null;
    return {image,base:all.canvas,water,last:-1,cam:null};
  }

  // The river shader is confined to the actual bank. Its framebuffer never
  // contains sprites, leaves, railings, labels or any controls.
  const frag=`#version 300 es
    precision highp float;
    uniform sampler2D river;
    uniform vec2 size;
    uniform float t, sun;
    out vec4 color;
    void main(){
      vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y);
      vec2 uv=p/size;
      vec4 mask=texture(river,uv);
      if(mask.a<0.005){color=vec4(0.);return;}
      float a=sin(dot(p,vec2(.064,.171))-t*1.95);
      float b=sin(dot(p,vec2(-.112,.239))+t*1.38+a*.65);
      float c=sin(dot(p,vec2(.24,.47))-t*2.7+b*.87);
      float d=sin(dot(p,vec2(-.034,.073))-t*1.05+a*.43);
      vec2 r=vec2(.55*a+.4*b+.16*c,.38*d+.68*b+.36*c);
      vec4 source=texture(river,uv+r*vec2(2.55,3.8)*mask.a/size);
      vec3 albedo=mix(mask.rgb,source.rgb,source.a);
      vec3 n=normalize(vec3(r*vec2(.24,.31),1.));
      vec3 view=vec3(0.,-.6,.8);
      vec3 light=normalize(vec3(.43,.67,.67));
      float fresnel=.022+.978*pow(1.-clamp(dot(n,view),0.,1.),5.);
      float spark=pow(max(0.,dot(n,normalize(view+light))),166.);
      vec3 sky=mix(vec3(.25,.5,.61),vec3(1.,.79,.45),.5+.47*d);
      vec3 reflected=mix(albedo,sky,fresnel+.04)+sun*spark*vec3(.56,.45,.26);
      color=vec4(reflected,mask.a*.86);
    }`;
  function riverGPU(input){
    const canvas=document.createElement("canvas");
    canvas.width=input.width;canvas.height=input.height;
    const gl=canvas.getContext("webgl2",{alpha:true,antialias:false,depth:false,
      premultipliedAlpha:false,preserveDrawingBuffer:true,failIfMajorPerformanceCaveat:true});
    if(!gl)return null;
    const pr=gl.createProgram();
    function attach(type,src){
      const sh=gl.createShader(type);
      gl.shaderSource(sh,src);gl.compileShader(sh);gl.attachShader(pr,sh);gl.deleteShader(sh);
    }
    attach(gl.VERTEX_SHADER,`#version 300 es
      void main(){
        gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);
      }`);
    attach(gl.FRAGMENT_SHADER,frag);
    gl.linkProgram(pr);
    if(!gl.getProgramParameter(pr,gl.LINK_STATUS))return null;
    gl.useProgram(pr);
    const tex=gl.createTexture(), target=gl.TEXTURE_2D;
    gl.bindTexture(target,tex);
    gl.texParameteri(target,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(target,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(target,dir,gl.CLAMP_TO_EDGE);
    gl.texImage2D(target,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,input);
    const time=gl.getUniformLocation(pr,"t"),light=gl.getUniformLocation(pr,"sun");
    gl.uniform2f(gl.getUniformLocation(pr,"size"),canvas.width,canvas.height);
    return {canvas,draw(t,sun){
      if(gl.isContextLost())return false;
      gl.uniform1f(time,t);gl.uniform1f(light,sun);gl.drawArrays(gl.TRIANGLES,0,3);
      return true;
    }, dispose(){gl.deleteTexture(tex);gl.deleteProgram(pr);gl.getExtension("WEBGL_lose_context")?.loseContext()}};
  }

  // Sparse software rasterizer for pools and for devices with WebGL disabled.
  // Store only wet samples. The four waves also perturb the reflected sun.
  function makeWater(id,base,b){
    if(!window.Hydrology)return null;
    const river=id==="malse", night=id==="besednice";
    const mask=surface(W,H,true);
    mask.save();window.Hydrology.paint(mask,id);mask.restore();
    const data=mask.getImageData(0,0,W,H).data;
    let x0=W,y0=H,x1=0,y1=0,count=0;
    for(let p=3;p<data.length;p+=4)if(data[p]){
      const x=(p>>2)%W,y=(p/4/W)|0;
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);count++;
    }
    if(!count)return null;
    const w=x1-x0+1,h=y1-y0+1;
    const out=surface(w,h);
    let gpu;
    if(river){
      out.drawImage(base.canvas,-x0,-y0);
      out.globalCompositeOperation="destination-in";out.drawImage(mask.canvas,-x0,-y0);
      out.globalCompositeOperation="source-over";
      try{gpu=riverGPU(out.canvas)}catch{gpu=null}
    }
    const samples=new Int32Array(count*6),pixels=out.createImageData(w,h),dst=pixels.data;
    for(let y=0,i=0;y<h;y++)for(let x=0;x<w;x++){
      const j=((y+y0)*W+x+x0)*4;
      if(!data[j+3])continue;
      const p=(y*w+x)*4;
      dst[p+3]=data[j+3]*(river?.88:.84);
      samples[i++]=j;samples[i++]=p;
      samples[i++]=x*10.4+y*27.9;samples[i++]=y*39-x*18.2;
      samples[i++]=x*39+y*76;samples[i++]=y*12-x*5.5;
    }
    const sine=Float32Array.from({length:1024},(_,i)=>Math.sin(i*Math.PI/512));
    const env=night?[84,99,127]:river?[119,171,180]:[255,221,160];
    function update(t,sun){
      if(gpu?.draw(t,sun))return;
      gpu=null;
      const phase=t*(river?163:103);
      for(let k=0;k<samples.length;k+=6){
        const j=samples[k],p=samples[k+1];
        const a=sine[(samples[k+2]-phase*1.95)&1023];
        const b1=sine[(samples[k+3]+phase*1.38+a*106)&1023];
        const c=sine[(samples[k+4]-phase*2.7+b1*142)&1023];
        const d=sine[(samples[k+5]-phase*1.05+a*70)&1023];
        const rx=a*.55+b1*.4+c*.16,ry=d*.38+b1*.68+c*.36;
        const offset=j+4*(Math.round(rx*(river?2.55:1))+W*Math.round(ry*(river?3.8:1)));
        const src=data[offset+3]>64?offset:j;
        const sheen=.035+.012*(ry+1)**2;
        const spec=lim(1-2.15*(rx-.82)**2-2.95*(ry-.16)**2);
        const shine=(river?1:.8)*sun*spec*spec*spec;
        dst[p]=b[src]*(1-sheen)+env[0]*sheen+shine*143;
        dst[p+1]=b[src+1]*(1-sheen)+env[1]*sheen+shine*114;
        dst[p+2]=b[src+2]*(1-sheen)+env[2]*sheen+shine*64;
      }
      out.putImageData(pixels,0,0);
    }
    return {update,x:x0,y:y0,get canvas(){return gpu?.canvas||out.canvas},
      get backend(){return gpu?"webgl2":"cpu"},dispose(){gpu?.dispose()}};
  }
  function draw(ctx,image,{id,time,sun,x,y,w,h,reduced}){
    if(active?.image!==image){
      active?.water?.dispose();
      try{active=bake(image,id)}catch(e){
        // Some browsers prohibit pixel sampling of local file:// images.
        active={image,base:image,water:null,cam:null,limited:true};
        if(e.name!=="SecurityError")console.warn("Povrch terénu:",e.message);
      }
    }
    const a=active,water=a.water;
    const width=w+8,height=h+8;
    ctx.drawImage(a.base,-4,-4,width,height);
    if(water){
      const tick=reduced?0:Math.floor(time*24);
      if(a.last!==tick){water.update(reduced?4:time,sun);a.last=tick}
      ctx.drawImage(water.canvas,water.x*width/W-4,water.y*height/H-4,
        water.canvas.width*width/W,water.canvas.height*height/H);
    }
    // Approximate a 1/100 s exposure from camera displacement, in world units.
    // Two extra taps are enough at sprint speed. Keep UI and people sharp.
    const dt=a.cam?time-a.cam.time:0;
    let blur=0;
    if(!reduced&&dt>0&&dt<.1){
      const dx=(x-a.cam.x)/dt,dy=(y-a.cam.y)/dt,v=Math.hypot(dx,dy);
      if(v>160&&v<560){
        blur=Math.min(2.25,(v-160)/95);
        const bx=dx/v*blur,by=dy/v*blur;
        ctx.save();
        ctx.globalAlpha=.22;ctx.drawImage(a.base,-4+bx,-4+by,width,height);
        ctx.globalAlpha=.18;ctx.drawImage(a.base,-4-bx,-4-by,width,height);
        ctx.restore();
      }
    }
    a.blur=blur;a.cam={x,y,time};
  }
  window.FieldSurface={draw,reset(){active?.water?.dispose();active=null},
    info:()=>({water:active?.water?.backend||null,blur:active?.blur||0,
      shaded:!!active&&!active.limited,frame:active?.last})};
})();
