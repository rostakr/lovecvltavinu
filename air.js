// A low-altitude view: cloud cover is visible in the light reaching the
// ground. All densities, paths and motes are seeded in world coordinates.
(() => {
  "use strict";
  const N = 96, LAYERS = 10, SIZE = N * N, W = 1800, H = 1200;
  const clamp = f => Math.max(0, Math.min(1, f));
  const wrap = f => f - Math.floor(f);
  const smooth = f => f * f * (3 - 2 * f);
  const mix = (a, b, t) => a + (b - a) * t;
  const terrain = {
    chlum:     { shadow: .205, mist: .043, air: .31, rays: .18, pollen: 37, phase: .12 },
    locenice:  { shadow: .199, mist: .030, air: .25, rays: .14, pollen: 52, phase: .39 },
    nesmen:    { shadow: .160, mist: .045, air: .28, rays: .31, pollen: 70, phase: .67 },
    besednice: { shadow: .130, mist: .098, air: .15, rays: .03, pollen: 17, phase: .48 },
    malse:     { shadow: .185, mist: .044, air: .19, rays: .095,pollen: 20, phase: .83 }
  };
  function random(seed) {
    return () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    };
  }
  function bitmap(w, h, paint) {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d");
    const pixels = c.createImageData(w, h);
    let offset = 0;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      paint(pixels.data, offset, i, j);
      offset += 4;
    }
    c.putImageData(pixels, 0, 0);
    return canvas;
  }

  // Periodic value noise on a 32³ lattice. Sample multiple octaves without
  // paying for random hashes in the innermost volume loop.
  function volume() {
    const rng = random(0xb041ea);
    const lattice = new Float32Array(32 * 32 * 32);
    for (let k = 0; k < lattice.length; k++) lattice[k] = rng() - .5;
    function noise(x, y, z, period) {
      const fx = x | 0, fy = y | 0, fz = z | 0;
      const u = smooth(x - fx), v = smooth(y - fy), w = smooth(z - fz);
      const mask = period - 1;
      const x0 = fx & mask, x1 = (fx + 1) & mask;
      const y0 = (fy & mask) << 5, y1 = ((fy + 1) & mask) << 5;
      const z0 = (fz & 31) << 10, z1 = ((fz + 1) & 31) << 10;
      return mix(
        mix(mix(lattice[x0+y0+z0], lattice[x1+y0+z0], u), mix(lattice[x0+y1+z0], lattice[x1+y1+z0], u), v),
        mix(mix(lattice[x0+y0+z1], lattice[x1+y0+z1], u), mix(lattice[x0+y1+z1], lattice[x1+y1+z1], u), v), w);
    }
    const density = new Float32Array(SIZE * LAYERS);
    for (let k = 0; k < LAYERS; k++) {
      const z = (k + .5) / LAYERS;
      const falloff = .26 * (2 * z - 1) ** 2;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const x = i / N, y = j / N;
        const f = noise(4*x, 4*y, z*1.6+2.1, 4)
          + .52 * noise(8*x, 8*y, z*2.7+6.6, 8)
          + .28 * noise(16*x, 16*y, z*5.2+11, 16)
          + .15 * noise(32*x, 32*y, z*10.4+19, 32);
        density[k*SIZE + j*N + i] = smooth(clamp((f + .18 - falloff) * 2.8));
      }
    }

    // March oblique light from the upper left down through the cloud.
    // Along each vertical view ray accumulate scattered radiance once,
    // respecting both sun-side occlusion and attenuation toward the eye.
    const light = new Float32Array(SIZE).fill(1);
    const eye = new Float32Array(SIZE).fill(1);
    const scatter = new Float32Array(SIZE);
    const shadow = new Float32Array(SIZE);
    for (let k = 0; k < LAYERS; k++) {
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
        const ground = j * N + i;
        const cell = ((j + k) % N) * N + (i + k) % N;
        const tr = Math.exp(-density[k * SIZE + cell] * .4);
        const incident = light[ground];
        scatter[cell] += eye[cell] * (1 - tr) * (.28 + .72 * incident);
        eye[cell] *= tr;
        light[ground] = incident * tr;
      }
    }
    for (let n = 0; n < SIZE; n++) shadow[n] = 1 - light[n];
    const tile = (map, r, g, b) => bitmap(2*N+2, 2*N+2, (data, off, x, y) => {
      const at = ((y+N-1)%N)*N + ((x+N-1)%N);
      data[off] = r; data[off+1] = g; data[off+2] = b; data[off+3] = 255 * map[at];
    });
    const river = bitmap(64, 2*N+2, (data, off, x, y) => {
      const at = ((y+N-1)%N)*N + x;
      data[off] = 220; data[off+1] = 227; data[off+2] = 206;
      data[off+3] = 255 * scatter[at] * smooth(clamp(1.16 - x / 43));
    });
    return {
      shadow, river,
      clouds: tile(shadow, 7, 17, 26),
      haze: tile(scatter, 255, 216, 145),
      fog: tile(scatter, 174, 202, 221)
    };
  }

  // Single scattering from a low western sun, with a warmer forward lobe
  // through aerosols and cooler Rayleigh scattering away from the glare.
  function sky(id, scene) {
    const moon = id === "besednice", forest = id === "nesmen";
    const g = moon ? .54 : .65;
    const depth = moon ? .12 : forest ? .30 : .48;
    const red = Math.exp(-depth * .42), green = Math.exp(-depth), blue = Math.exp(-depth * 2.45);
    const slope = forest ? .62 : id === "locenice" ? 1.07 : .84;
    const beams = forest
      ? [[225,28,1],[280,12,.54],[326,35,.76],[506,26,.67],[568,17,.42],[843,60,.55]]
      : [[147,38,.68],[248,66,1],[386,22,.55],[603,61,.38],[729,37,.45]];
    return bitmap(300, 200, (data, off, i, j) => {
      const x = i * 6, y = j * 6;
      const dx = (x - (moon ? 1400 : 210)) / 1120, dy = (y + 90) / 1150;
      const cos = 1 / Math.sqrt(1 + dx*dx + dy*dy);
      const forward = ((1-g)**2 / (1 + g*g - 2*g*cos)) ** 1.5;
      const rayleigh = .5 * (1 + cos * cos);
      // Fan out the penumbra as the shafts pass through openings in the canopy.
      let shafts = 0;
      const taper = 1 + .00082 * y;
      for (let b = 0; b < beams.length; b++) {
        const beam = beams[b], gap = beam[0], width = beam[1], power = beam[2];
        const across = (x - gap - y * (slope + (gap-300)*.00034)) / (width*taper);
        if (Math.abs(across) < 3.2) shafts += power * Math.exp(-across*across);
      }
      const direct = (scene.air * forward + scene.rays * shafts * Math.exp(-y*.00265));
      const skyLight = (.006 + .028 * Math.exp(-y*.0022)) * rayleigh;
      const extinction = direct + skyLight;
      const ratio = direct / extinction;
      data[off]   = mix(128, moon ? 150 : 255, ratio);
      data[off+1] = mix(166, moon ? 189 : 245*green/red, ratio);
      data[off+2] = mix(210, moon ? 246 : 246*blue/red, ratio);
      data[off+3] = 255 * (1 - Math.exp(-extinction));
    });
  }

  const motes = (() => {
    const rng = random(0x261815);
    return Array.from({length: 70}, () => ({
      x: rng()*W, y: rng()*H, phase: rng()*6.28, speed: .32 + .44*rng(), size: .45 + rng()
    }));
  })();
  let cloud, dome, domeId;
  function sun(time, id, reduced) {
    cloud ||= volume();
    const scene = terrain[id] || terrain.chlum;
    const t = reduced ? 0 : time;
    const x = N*wrap(.5 + scene.phase - t*.0089);
    const y = N*wrap(.5 + scene.phase*.75 - t*.0038);
    const i = x|0, j = y|0, u = x-i, v = y-j;
    const next = (i+1)%N, row = ((j+1)%N)*N, s = cloud.shadow;
    const shade = mix(mix(s[j*N+i],s[j*N+next],u), mix(s[row+i],s[row+next],u),v);
    return (id === "besednice" ? .43 : 1) * (1 - .3 * shade);
  }

  function draw(ctx, {id, time, w, h, x, y, zoom, reduced}) {
    const scene = terrain[id];
    if (!scene || w <= 0 || h <= 0 || zoom <= 0) return;
    if (domeId !== id) { dome = sky(id, scene); domeId = id; }
    const t = reduced ? 0 : time;
    const moon = id === "besednice", daylight = sun(t, id, reduced);
    const camW = w / zoom, camH = h / zoom;
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "low";
    // The wrapped atlas allows a single bilinearly filtered draw per layer.
    function drift(layer, speedX, speedY, alpha, offset) {
      const u = wrap(x/W + offset - t*speedX);
      const v = wrap(y/H + offset*.75 - t*speedY);
      ctx.globalAlpha = alpha;
      ctx.drawImage(layer, 1+u*N, 1+v*N, N*camW/W, N*camH/H, 0,0,w,h);
    }
    drift(cloud.clouds,.0089,.0038,scene.shadow,scene.phase);
    ctx.globalAlpha = moon ? .86 : daylight;
    ctx.drawImage(dome,x/6,y/6,camW/6,camH/6,0,0,w,h);
    drift(moon ? cloud.fog : cloud.haze,.013,.0021,scene.mist,scene.phase+.24);
    if (id === "malse" && x < 640) {
      ctx.globalAlpha = .225;
      const anchor = (805 + Math.sin(t*.16)*29) * zoom;
      ctx.drawImage(cloud.river,0,1+N*wrap(y/H+t*.012),64,N*camH/H,-x*zoom,0,anchor,h);
    }

    // Sparse drifting pollen, lit by the sun. The same paths are paused
    // under reduced motion, including the insects by the night work lights.
    ctx.fillStyle = moon ? "#ffed92" : "#ffdf94";
    for (let i = 0; i < scene.pollen; i++) {
      const m = motes[i], a = t*m.speed + m.phase;
      const px = (m.x + 43*Math.sin(a*.41) - x) * zoom;
      const py = (m.y + 32*Math.cos(a*.75) - y) * zoom;
      if (px < -8 || py < -8 || px > w+8 || py > h+8) continue;
      const glint = (.5+.5*Math.sin(a*1.7)) ** 2;
      const radius = m.size * zoom * (.7 + .55 * glint);
      if (radius > 1) {
        ctx.globalAlpha = glint*.088;
        ctx.beginPath(); ctx.arc(px,py,radius*3.5,0,Math.PI*2); ctx.fill();
      }
      ctx.globalAlpha = (.20 + glint*.64) * (moon ? 1 : daylight);
      ctx.beginPath(); ctx.arc(px,py,radius,0,Math.PI*2); ctx.fill();
    }
    ctx.restore();
  }

  window.FieldAir = {draw, sun};
})();
