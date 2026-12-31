/* Local-space lighting for cutout characters, with the origin between the boots. */
(() => {
  'use strict';
  // Direction and length of a standing person's shadow, in body heights.
  // Match the tree shadows on the clearings and the railing on the embankment.
  const scenes = {
    field:  { x: .43, y: .51, opacity: .53, warmth: .96 },
    meadow: { x: .61, y: .51, opacity: .51, warmth: 1 },
    forest: { x: .33, y: .44, opacity: .40, warmth: .81 },
    night:  { x:-.35, y: .39, opacity: .43, warmth: .93 },
    city:   { x: .74, y: .54, opacity: .56, warmth: 1.06 }
  };
  const clamp = n => Math.max(0, Math.min(1, n));
  const cache = new Map(), ids = new WeakMap(), scratch = [];
  let nextId = 0, ambient;

  function surface(w,h,slot) {
    const canvas = slot===undefined ? document.createElement('canvas') :
      (scratch[slot] ||= document.createElement('canvas'));
    // Reset the buffer and compositing state, including reused scratch layers.
    canvas.width = Math.max(1, Math.ceil(w));
    if (canvas.height!==Math.ceil(h)) canvas.height = Math.max(1, Math.ceil(h));
    return canvas.getContext('2d');
  }

  // Masking uses only drawImage and Porter-Duff compositing. No atlas, game
  // framebuffer or cross-origin pixel reads, including in the offline edition.
  function bake(img, rect, flip, night) {
    const [sx,sy,sw,sh] = rect;
    const k = Math.min(1, 144 / Math.max(sw,sh));
    const w = Math.ceil(sw*k), h = Math.ceil(sh*k);
    const shape = surface(w,h,0);
    function pose(x,y) {
      shape.save();
      shape.translate(x + (flip ? w : 0),y);
      if (flip) shape.scale(-1,1);
      shape.drawImage(img,sx,sy,sw,sh,0,0,w,h);
      shape.restore();
    }
    pose(0,0);

    // Low-frequency occlusion in the penumbra; a sharper core close to the soles.
    const soft = surface(w*.18,h*.18,1), cast = surface(w*.42,h*.42,2);
    const cw = cast.canvas.width, ch = cast.canvas.height;
    soft.drawImage(shape.canvas,0,0,soft.canvas.width,soft.canvas.height);
    cast.globalAlpha = .72;
    cast.drawImage(soft.canvas,0,0,cw,ch);
    cast.globalAlpha = .69;
    cast.drawImage(shape.canvas,0,0,cw,ch);
    cast.globalAlpha = 1;
    cast.globalCompositeOperation = 'source-in';
    const fade = cast.createLinearGradient(0,0,0,ch);
    fade.addColorStop(0,'rgba(9,15,23,.42)');
    fade.addColorStop(.43,'rgba(7,12,17,.75)');
    fade.addColorStop(1,'#060806');
    cast.fillStyle = fade;
    cast.fillRect(0,0,cw,ch);

    // Retain the current stride's actual shoe positions, including a lifted heel.
    const sole = surface(cw,10,3);
    sole.drawImage(cast.canvas,0,ch*.8,cw,ch*.2,0,0,cw,10);
    sole.globalCompositeOperation = 'destination-in';
    const weight = sole.createLinearGradient(0,0,0,10);
    weight.addColorStop(0,'transparent');
    weight.addColorStop(.74,'#000');
    weight.addColorStop(1,'rgba(0,0,0,.6)');
    sole.fillStyle = weight;
    sole.fillRect(0,0,cw,10);

    // Grade only the original silhouette. Warm sky on upward-facing fabric,
    // a cooler fill facing away from the sky, and muted reflected ground light.
    const finish = surface(w,h+ch+14);
    finish.drawImage(shape.canvas,0,0);
    finish.globalCompositeOperation = 'source-in';
    const fill = finish.createLinearGradient(0,0,w*.7,h*.85);
    fill.addColorStop(0, night ? 'rgba(144,178,213,.13)' : 'rgba(255,214,155,.17)');
    fill.addColorStop(.36, night ? 'rgba(51,75,117,.13)' : 'rgba(255,208,129,.035)');
    fill.addColorStop(.70, night ? 'rgba(14,32,63,.24)' : 'rgba(20,35,48,.09)');
    fill.addColorStop(1, night ? 'rgba(9,18,37,.36)' : 'rgba(43,30,17,.20)');
    finish.fillStyle = fill;
    finish.fillRect(0,0,w,h);

    // Subtract a shifted copy to isolate lit edges of the hat, folded sleeves,
    // bag and trousers. The light stays on the same side when the person turns.
    shape.globalCompositeOperation = 'destination-out';
    pose(night ? -1.65 : 2.2,2.4);
    shape.globalCompositeOperation = 'source-in';
    const rim = shape.createLinearGradient(0,0,0,h);
    rim.addColorStop(0, night ? 'rgba(254,165,83,.51)' : 'rgba(255,226,164,.61)');
    rim.addColorStop(.45, night ? 'rgba(254,147,62,.32)' : 'rgba(255,212,129,.36)');
    rim.addColorStop(1,'rgba(255,179,93,.035)');
    shape.fillStyle = rim;
    shape.fillRect(0,0,w,h);
    finish.globalCompositeOperation = 'source-over';
    finish.drawImage(shape.canvas,0,0);
    // Pack the three layers into one small texture with transparent gutters.
    finish.drawImage(cast.canvas,0,h+2);
    finish.drawImage(sole.canvas,0,h+ch+4);
    return {image:finish.canvas,w,h,cw,ch};
  }

  // Bound memory independently of play duration, facing and number of outfits.
  // Scale, boot pivot, gait phase and changing sunlight never create new masks.
  function masks(img,rect,flip,night) {
    if (!img || !rect || img.naturalWidth===0 || rect[2]<=0 || rect[3]<=0) return null;
    if (!ids.has(img)) ids.set(img,++nextId);
    const key = ids.get(img)+'/'+rect[0]+'/'+rect[1]+'/'+rect[2]+'/'+rect[3]+'/'+
      (flip ? 1 : 0)+(night ? 1 : 0);
    let entry = cache.get(key);
    if (!entry) {
      entry = bake(img,rect,flip,night);
      if (cache.size>=64) cache.delete(cache.keys().next().value);
      cache.set(key,entry);
    }
    return entry;
  }

  function footprint() {
    const c = surface(64,64);
    const g = c.createRadialGradient(32,32,0,32,32,32);
    g.addColorStop(0,'rgba(5,6,6,.76)');
    g.addColorStop(.4,'rgba(7,10,9,.49)');
    g.addColorStop(1,'rgba(11,14,12,0)');
    c.fillStyle = g;
    c.fillRect(0,0,64,64);
    return c.canvas;
  }

  function ground(ctx,img,rect,scale,flip,h,light,info) {
    if (!(h>0 && scale>0)) return;
    const scene = scenes[light.theme] || scenes.field;
    const night = light.theme==='night';
    const mask = light.enabled && masks(img,rect,flip,night);
    const spread = info?.moving && !light.reduced ?
      Math.abs(Math.cos(info.angle || 0)*Math.cos(info.step || 0)) : 0;
    const radius = h*(.238 + spread*.093);
    ambient ||= footprint();
    ctx.save();
    const opacity = ctx.globalAlpha;
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha = opacity*(mask ? .76 : 1);
    ctx.drawImage(ambient,-radius,-h*.075,radius*2,h*.155);
    if (mask) {
      const [x,y,w,b,px,py] = rect;
      const left = (flip ? px-x-w : x-px)*scale, top = (y-py)*scale;
      const sun = night ? .84 : clamp(light.sun ?? 1);
      ctx.save();
      ctx.transform(1,0,-scene.x,-scene.y,0,0);
      ctx.globalAlpha = opacity*scene.opacity*sun;
      ctx.drawImage(mask.image,0,mask.h+2,mask.cw,mask.ch,left,top,w*scale,b*scale);
      ctx.restore();
      ctx.globalAlpha = opacity*.68;
      ctx.drawImage(mask.image,0,mask.h+mask.ch+4,mask.cw,10,left,(top+b*scale)*.5-h*.048,w*scale,h*.088);
    }
    ctx.restore();
  }

  function finish(ctx,img,rect,scale,flip,h,light,info) {
    if (!light.enabled || !(h>0 && scale>0)) return;
    const scene = scenes[light.theme] || scenes.field;
    const night = light.theme==='night';
    const mask = masks(img,rect,flip,night);
    if (!mask) return;
    const [x,y,w,b,px,py] = rect;
    const left = (flip ? px-x-w : x-px)*scale;
    const strength = night ? (info?.type==='player' ? .86 : 1) : .42+.58*clamp(light.sun ?? 1);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.globalAlpha *= Math.min(1,scene.warmth*strength);
    ctx.drawImage(mask.image,0,0,mask.w,mask.h,left,(y-py)*scale,w*scale,b*scale);
    ctx.restore();
  }

  window.PersonLight = Object.freeze({ground,finish});
})();
