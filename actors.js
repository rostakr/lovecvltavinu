/* Photographic actor atlases. Positions are ground contacts, angles are in radians. */
(() => {
  'use strict';
  const names = ['hunter', 'people', 'tractor', 'machines', 'car', 'standing', 'stride', 'dash', 'locals', 'search', 'franta'];
  const images = {};
  const ready = Promise.all(names.map(name => new Promise(resolve => {
    const img = images[name] = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = './art/actors/' + name + '.webp';
  }))).then(results => results.every(Boolean));

  // Each rectangle uses an independent boot pivot so the torso stays aligned
  // as the leading foot changes. [x, y, w, h, pivotX, pivotY] in atlas pixels.
  const walk = [
    [[32, 8, 278, 389, 162, 382], [387, 8, 170, 389, 472, 382],
     [668, 8, 278, 389, 793, 378], [1017, 8, 170, 389, 1104, 381]],
    [[68, 412, 185, 415, 154, 815], [383, 412, 181, 415, 472, 790],
     [693, 412, 186, 415, 784, 816], [1009, 412, 184, 415, 1102, 810]],
    [[52, 834, 200, 420, 158, 1241], [379, 834, 187, 420, 473, 1223],
     [682, 834, 196, 420, 784, 1246], [1010, 834, 185, 420, 1103, 1237]]
  ];
  const people = {
    farmer: [[490, 0, 270, 406, 620, 382], [128, 0, 200, 415, 225, 405], [920, 0, 208, 415, 1026, 401]],
    ranger: [[486, 414, 282, 416, 619, 809], [114, 416, 229, 414, 226, 823], [917, 416, 220, 414, 1028, 823]],
    rival: [[480, 832, 291, 422, 617, 1232], [118, 832, 214, 422, 224, 1246], [914, 832, 219, 422, 1025, 1245]],
    digger: [[329, 15, 292, 379, 455, 378], [69, 13, 204, 397, 170, 398], [688, 12, 201, 400, 787, 402]]
  };
  const longStride = {
    farmer: [16, 422, 296, 399, 156, 811], ranger: [328, 420, 299, 402, 464, 810],
    rival: [634, 431, 300, 385, 766, 806], digger: [943, 16, 293, 369, 1108, 372],
    player: [945, 426, 302, 383, 1076, 797]
  };
  const diagonal = [
    [[53, 839, 226, 415, 166, 1240], [375, 835, 192, 406, 471, 1228]],
    [[664, 831, 231, 423, 772, 1241], [1001, 836, 176, 401, 1085, 1222]]
  ];
  const still = {
    farmer: [[450, 7, 126, 387, 510, 386], [110, 7, 180, 386, 200, 384], [724, 7, 184, 387, 816, 386]],
    ranger: [[437, 395, 142, 385, 509, 773], [105, 395, 190, 385, 199, 770], [717, 395, 193, 385, 813, 773]],
    rival: [[444, 781, 117, 376, 499, 1150], [111, 781, 176, 376, 198, 1148], [729, 781, 172, 376, 814, 1149]],
    digger: [[442, 1157, 125, 379, 499, 1529], [106, 1157, 182, 379, 196, 1529], [724, 1157, 178, 379, 813, 1528]]
  };
  const truck = {
    tractor: [[15, 25, 621, 535, 324, 539], [743, 0, 397, 616, 945, 603],
      [114, 632, 410, 599, 319, 1207], [645, 624, 596, 630, 926, 1196]],
    car: [[16, 753, 609, 355, 321, 1091], [113, 24, 419, 580, 322, 585],
      [739, 81, 390, 480, 933, 542], [660, 679, 594, 543, 938, 1170]]
  };
  const tau = Math.PI * 2;
  const phase = step => ((step % tau + tau) % tau);
  const loaded = name => images[name]?.naturalWidth > 0;
  const light = {enabled:false, reduced:false, time:0, sun:1, theme:'field'};
  function setLighting({enabled=false, reduced=false, time=0, sun=1, theme='field'}={}) {
    light.enabled = !!enabled;
    light.reduced = !!reduced;
    light.time = reduced || !Number.isFinite(time) ? 0 : time;
    light.sun = Number.isFinite(sun) ? Math.min(1, Math.max(0, sun)) : 1;
    light.theme = theme;
  }

  // Ellipses measured inside each painted panel or exposed bevel, in atlas pixels.
  // [centre x, centre y, radii, tilt, material]. Glass, tyres and empty pixels
  // never receive a painted-metal reflection. Excavator coordinates are cell-local.
  const panels = {
    tractor: [
      [[455,267,125,17,-.01,0],[119,290,51,5,-.04,1],[236,109,117,13,-.04,0]],
      [[943,309,50,45,0,0],[940,81,104,11,0,1],[822,385,38,10,.05,0]],
      [[317,716,110,14,0,0],[185,904,34,14,-.02,0],[450,904,34,14,.02,0]],
      [[1080,970,100,21,.62,0],[747,857,48,7,.52,1],[865,698,95,20,-.16,0]]
    ],
    car: [
      [[275,853,75,5,0,1],[538,935,57,9,.22,0],[312,971,136,18,0,0]],
      [[322,409,144,42,0,0],[318,130,67,41,0,0],[315,498,97,5,0,1]],
      [[930,192,87,46,0,0],[937,444,117,19,0,0],[932,122,99,5,0,1]],
      [[1057,1007,99,47,-.42,0],[807,792,81,29,-.45,0],[871,1025,70,6,.72,1]]
    ],
    excavator: [
      [[297,305,62,7,-.52,1],[438,302,70,10,.42,0]],
      [[314,293,74,7,-.58,1],[442,278,70,11,.19,0]],
      [[309,215,85,7,-.9,1],[458,102,55,9,.11,0]],
      [[312,215,71,7,-.67,1],[454,173,46,9,.45,0]]
    ]
  };
  const housing = [[106,328,66,15,.08,0],[121,386,76,5,0,1]];
  // Cache a GGX normal distribution for each finish. Across a curved panel
  // radial distance approximates tangent slope relative to the half vector.
  // Canvas gradients keep the profile smooth without any per-frame pixel work.
  const materials = [{roughness:.43, f0:.048}, {roughness:.30, f0:.44}];
  function makeLobe(m) {
    const tile = document.createElement('canvas');
    tile.width = tile.height = 96;
    const c = tile.getContext('2d');
    const g = c.createRadialGradient(48,48,0,48,48,48);
    const alpha2 = m.roughness ** 4;
    for (let i=0; i<=32; i++) {
      const r = i/32, nh2 = 1/(1 + .26*r*r);
      const d = (alpha2 / (1 + nh2*(alpha2-1))) ** 2;
      g.addColorStop(r, 'rgba(255,230,191,' + (d*(1-r*r)) + ')');
    }
    c.fillStyle = g;
    c.fillRect(0,0,96,96);
    return tile;
  }
  function highlights(ctx, patches, angle, step, moving) {
    const night = light.theme === 'night';
    // At Besednice the warm work lamps remain on after sunset.
    const energy = night ? .50 : light.sun;
    if (!energy) return;
    const travel = moving && !light.reduced ? step : 0;
    const azimuth = angle + .45 + .62*Math.sin(light.time*.58 + travel*.22);
    const nl = .54 + .3*Math.cos(azimuth), nv = .74;
    const vh = Math.sqrt((1 + nl*nv + .63*Math.sqrt(1-nl*nl)*Math.cos(azimuth))*.5);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const opacity = ctx.globalAlpha;
    for (const [x,y,a,b,tilt,mat] of patches) {
      const m = materials[mat];
      if (!m.tile) m.tile = makeLobe(m);
      const f = m.f0 + (1-m.f0)*(1-vh)**5; // Schlick Fresnel
      const k = (1+m.roughness)**2/8;
      const geometry = nl*nv / ((nl*(1-k)+k)*(nv*(1-k)+k));
      const peak = f*geometry / (4*nv*Math.PI*m.roughness**4);
      const drift = Math.sin(azimuth + tilt*2 + x*.006);
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(tilt);
      ctx.beginPath();
      ctx.ellipse(0,0,a,b,0,0,tau);
      ctx.clip();
      ctx.globalAlpha = opacity * energy * (.3 + .15*nl) * peak/(peak+.2);
      ctx.drawImage(m.tile, a*(drift*.7-.93), -1.35*b, a*1.86, 2.7*b);
      ctx.restore();
    }
    ctx.restore();
  }
  function sprite(ctx, atlas, rect, scale, flip) {
    if (!loaded(atlas)) return;
    const [sx, sy, sw, sh, px, py] = rect;
    ctx.save();
    ctx.scale(flip ? -scale : scale, scale);
    ctx.drawImage(images[atlas], sx, sy, sw, sh, sx - px, sy - py, sw, sh);
    ctx.restore();
  }

  // Elliptical falloff follows the footprint; no opaque platform around actors.
  function falloff(ctx, x, y, w, h, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  function contact(ctx, width, depth) {
    falloff(ctx, width * .17, depth * .13, width * 1.33, depth * 1.34, 'rgba(6,9,7,.54)');
    falloff(ctx, 0, 0, width, depth, 'rgba(4,6,5,.88)');
  }

  // Boot contacts for the run, reach / kneel / inspect and local gestures.
  // Pivots sit under the hips, even when the figure leans or a foot is airborne.
  const run = [
    [[28,18,376,380,206,375],[494,18,249,380,604,383],[847,16,351,389,1023,390]],
    [[95,426,222,396,207,788],[512,426,221,377,619,780],[935,430,221,381,1035,782]],
    [[77,836,242,409,196,1219],[503,836,218,409,615,1226],[913,829,223,415,1024,1219]]
  ];
  const pickup = [
    [[61,44,274,372,179,401],[468,113,272,302,563,392],[904,20,282,399,1012,400]],
    [[111,427,218,402,210,804],[505,477,244,357,607,772],[949,420,211,410,1051,806]],
    [[64,843,260,409,163,1227],[470,900,267,350,567,1220],[902,830,253,420,1014,1226]]
  ];
  const localRows = { farmer:0, ranger:1, rival:2, digger:3 };
  const locals = [
    [[73,1,234,364,182,339],[429,2,225,358,534,339],[775,3,226,357,893,352]],
    [[77,365,233,358,185,703],[427,365,225,358,537,697],[778,365,229,358,894,713]],
    [[73,723,220,362,178,1061],[419,723,234,361,537,1055],[798,752,201,323,895,1066]],
    [[83,1086,227,361,185,1419],[424,1084,226,358,531,1414],[781,1084,232,361,889,1435]]
  ];

  function person(ctx, type, h, angle, step, moving, actor={}) {
    const player = type === 'player', franta = actor.name === 'franta' || actor.arrivalFranta;
    const heading = Number.isFinite(actor.bodyAngle) ? actor.bodyAngle : angle;
    const sin = Math.sin(heading), left = Math.cos(heading) < 0;
    const dir = Math.abs(sin) > .705 ? (sin > 0 ? 1 : 2) : 0;
    const frame = moving ? Math.round(phase(step) * 4 / tau) % 4 : 1;
    const passing = frame % 2 === 1;
    let flip = dir === 0 && left;
    const diagonalView = Math.abs(sin) > .383 && Math.abs(sin) < .924;
    const fast = moving && (player ? actor.running : actor.dashTime > 0 || franta);
    const row = localRows[type];
    const gestures = loaded('locals') && row !== undefined && !franta;
    const resting = type === 'rival' && actor.stunTimer > .12;
    const greeting = (type === 'ranger' || type === 'farmer') && actor.greeting > .19 && !moving;
    const watching = type === 'digger' && !moving && actor.behavior === 'look' && Math.sin(angle)>0;
    let atlas, pose, pixels;
    if (player && actor.reach > 0 && loaded('search')) {
      const stage = actor.reach > .76 ? 0 : actor.reach > .39 ? 1 : 2;
      atlas = 'search';
      pose = pickup[dir][stage];
      pixels = dir === 2 ? 462 : 444;
    } else if (player && fast && loaded('dash')) {
      atlas = 'dash';
      pose = run[dir][passing ? 1 : frame];
      flip = !dir ? left : frame===3 || (dir===2 && frame===2);
      pixels = dir===0 ? 403 : 414;
    } else if (franta && loaded('franta')) {
      atlas = 'franta';
      pose = escapeRun[dir][passing ? 1 : frame];
      pixels = (pose[5]-pose[1]) / (moving ? .94 : .99);
    } else if (gestures && (greeting || resting || watching)) {
      atlas = 'locals';
      pose = locals[row][2];
      pixels = resting ? 365 : 340;
      flip = left;
    } else if (player && moving && loaded('stride') && diagonalView) {
      atlas = 'stride';
      pose = diagonal[sin > 0 ? 0 : 1][passing ? 1 : 0];
      pixels = pose[5] - pose[1] - 6;
      flip = left;
    } else if (gestures && diagonalView && moving && !passing) {
      atlas = 'locals';
      pose = locals[row][sin>0 ? 0 : 1];
      pixels = pose[5]-pose[1]-3;
      flip = left;
    } else if (frame === 2 && !dir && longStride[type] && loaded('stride')) {
      atlas = 'stride';
      pose = longStride[type];
      pixels = pose[5] - pose[1];
      if (type === 'digger') flip=!flip;
    } else if (player) {
      if (dir && (frame===2 || frame===3)) flip = true;
      atlas = 'hunter';
      pose = walk[dir][frame];
      pixels = dir===0 ? 370 : dir===1 && frame===1 ? 374 : 390;
    } else {
      const idle = still[type] && loaded('standing') && (passing || !people[type]);
      atlas = idle ? 'standing' : type === 'digger' ? 'stride' : 'people';
      pose = idle ? still[type][dir] : (people[type] || people.ranger)[dir];
      if (dir && (frame===2 || frame===3)) flip = true;
      pixels = pose[5] - pose[1] - 5;
    }
    if (!loaded(atlas)) return;
    const scale = h / pixels;
    const info = {angle:heading,step,moving,type};
    const img = images[atlas];
    PersonLight.ground(ctx,img,pose,scale,flip,h,light,info);
    // Stance is anchored to the ground. Only shift the centre of mass between
    // plants. Do not keep bobbing when the player pushes against a wall.
    if (!light.reduced) {
      const t = actor.animTime ?? actor.habits?.clock ?? light.time;
      const breath = Math.sin(t * (resting ? 6.3 : 2.12) + (actor.x||0)*.023);
      const lift = moving ? Math.sin(step)**2 * (fast ? .032 : .014) : 0;
      const sway = moving ? Math.cos(step)*sin*.014 : breath*.004;
      ctx.translate(h*sway, -h*lift);
      if (!moving && !actor.reach) ctx.scale(1,1+breath*(resting ? .012 : .005));
      if (moving) ctx.rotate((actor.lean||0) * .028 * Math.cos(heading));
    }
    sprite(ctx,atlas,pose,scale,flip);
    PersonLight.finish(ctx,img,pose,scale,flip,h,light,info);
  }

  // Franta keeps his document folder under his right arm.
  const escapeRun = [
    [[34,5,323,390,209,385],[560,2,110,403,613,395],[896,7,330,389,1025,379]],
    [[128,419,197,403,220,817],[534,419,181,401,626,810],[945,419,194,403,1037,816]],
    [[106,835,213,401,215,1226],[536,836,183,408,626,1234],[927,835,199,407,1027,1232]]
  ];

  // Apply the stored axle angle on every draw, including at a standstill.
  // The near wheel in a 3/4 view projects to an ellipse. Steering changes its
  // apparent width but keeps the axle and the point of contact in place.
  function wheel(ctx, atlas, x, y, rx, ry, tilt, turn, steer=0) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(tilt);
    ctx.scale(rx,ry);
    ctx.beginPath();
    ctx.arc(0,0,1,0,tau);
    ctx.clip();
    if (steer) {
      ctx.fillStyle = '#211d18';
      ctx.fillRect(-1,-1,2,2);
      ctx.scale(Math.cos(steer*.49),1);
    }
    ctx.rotate(turn);
    ctx.scale(1/rx,1/ry);
    ctx.rotate(-tilt);
    const r = Math.max(rx,ry) + 1;
    ctx.drawImage(images[atlas], x-r,y-r,2*r,2*r,-r,-r,2*r,2*r);
    ctx.restore();
  }

  function hubs(ctx,type,dir,step,steer) {
    const tractor = type === 'tractor';
    if (dir===0) {
      if (tractor) {
        wheel(ctx,type,161,424,68,70,0,step);
        wheel(ctx,type,526,461,48,50,0,step*1.44,steer);
      } else {
        wheel(ctx,type,132,1046,37,37,0,step);
        wheel(ctx,type,514,1046,37,37,0,step,steer);
      }
    } else if (dir===3) {
      if (tractor) {
        wheel(ctx,type,732,983,35,65,-.19,step);
        wheel(ctx,type,936,1140,27,45,-.32,step*1.44,steer);
      } else {
        wheel(ctx,type,710,946,15,37,-.29,step);
        wheel(ctx,type,930,1129,19,43,-.29,step,steer);
      }
    }
  }

  function stopLamps(ctx,dir) {
    if (dir===1) return; // tail lights are occluded head-on
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (dir===2) {
      for (const x of [819,1054]) {
        falloff(ctx,x,395,76,45,'rgba(255,24,7,.8)');
        falloff(ctx,x,396,45,17,'rgba(255,61,24,.92)');
      }
      falloff(ctx,937,279,63,12,'rgba(255,22,4,.86)');
      ctx.fillStyle = 'rgba(255,35,7,.9)';
      ctx.fillRect(904,277,66,4);
    } else if (dir===0) {
      falloff(ctx,55,946,46,32,'rgba(245,30,4,.82)');
      falloff(ctx,52,946,22,14,'rgba(255,56,11,.82)');
    } else {
      falloff(ctx,683,823,22,36,'rgba(255,36,8,.78)');
    }
    ctx.restore();
  }

  // A short, distance-driven wake on the cultivated soil. Each tyre has its
  // own sequence; stopping the machine cannot spawn a cloud at rest.
  function soilWake(ctx,h,dx,dy,distance,pace) {
    ctx.save();
    ctx.globalAlpha *= Math.min(.38,pace*.36);
    for (const side of [-1,1]) {
      for (let i=0;i<5;i++) {
        const age = (distance/(h*.73) + i*.2 + side*.073 + 1)%1;
        const trail = h*(.42+.59*age);
        const offset = h*(side*.19 + .038*Math.sin(i*31+distance*.013));
        const x = -dx*trail-dy*offset;
        const y = -dy*trail*.56+dx*offset*.24-h*(.1+.09*age);
        const r = h*(.052+.149*age);
        const alpha = Math.sin(age*Math.PI)*(.94-age*.52);
        falloff(ctx,x,y,r*1.2,r*.66,'rgba(201,165,114,'+alpha+')');
      }
    }
    ctx.restore();
  }

  function vehicle(ctx, type, h, angle, step, moving, speed, drive) {
    if (!loaded(type)) return;
    const dx=Math.cos(angle), dy=Math.sin(angle), depth=Math.abs(dy);
    const tractor=type==='tractor';
    const velocity = Math.abs(Number.isFinite(speed) ? speed : tractor ? 115 : 190);
    const pace = moving && !light.reduced ? Math.min(1,velocity/(tractor?115:190)) : 0;
    const steer = Math.max(-1,Math.min(1,drive?.turnAmount||0))*Math.min(1,pace*2);
    const acceleration = Math.max(-1,Math.min(1,(drive?.accel||0)/165))*Math.min(1,pace*2);
    const distance = drive?.distanceTravelled ?? Math.abs(step)*25;

    // Select a single camera view, never dissolve two silhouettes. Side and
    // oblique photographs can be mirrored. Both end views retain their real
    // orientation when the heading crosses north or south.
    const dir = dy > .925 ? 1 : dy > .401 ? 3 : dy < -.757 ? 2 : 0;
    const flip = dx<0 && (dir===0 || dir===3);
    const heading = dir===1 ? Math.PI/2 : dir===2 ? -Math.PI/2 :
      dir===3 ? (flip?3:1)*Math.PI/4 : flip ? Math.PI : 0;
    const residual = Math.sin(angle-heading);
    const pose = truck[type][dir];
    const scale = h/(tractor ? [480,582,549,560] : [302,526,455,494])[dir];
    // Project the wheelbase onto the horizontal axis. Limit corrections around
    // each measured view to preserve circular tyres and keep the roof upright.
    const width = h*Math.hypot((tractor ? 1.23 : 1.75)*dx,(tractor ? .65 : .81)*dy);
    const nativeWidth = (tractor?[589,359,375,548]:[593,392,359,547])[dir]*scale;
    const sx = scale*Math.min(1.13,Math.max(.83,width/nativeWidth));
    const sy = scale*(tractor ? .975+.035*depth : .869+.136*depth);
    if (pace && tractor && drive?.working) soilWake(ctx,h,dx,dy,distance,pace);
    // The suspension reacts to the ground, pitch to acceleration and roll to
    // steering. All offsets are bounded and approach zero with ground speed.
    const road = Math.sin(distance*.094)+.35*Math.sin(distance*.239);
    const pitch = -acceleration*dx*.021;
    const roll = dy*steer*.026;
    const yaw = residual*(dir===0 ? .17 : .12);
    ctx.save();
    // Keep the shadows under the axles when the car rotates. The road surface
    // stays fixed as the sprung mass responds to braking and uneven ground.
    ctx.rotate(yaw);
    contact(ctx,width*.55,h*(.12+.099*depth));
    const rearX = (flip ? 1 : -1)*width*(dir===3 ? .36 : .31);
    const rearY = dir===3 ? -h*(tractor ? .18 : .35) : 0;
    const shade = 'rgba(7,6,3,.78)';
    falloff(ctx,rearX,rearY,h*.205,h*.06,shade);
    falloff(ctx,dir===3 ? 0 : -rearX,0,h*.18,h*.06,shade);
    ctx.translate(0,h*(tractor ? .005 : .0018)*pace*road);
    ctx.rotate(pitch+roll);
    ctx.scale((flip?-1:1)*sx,sy);
    ctx.translate(-pose[4],-pose[5]);
    const [x,y,w,b] = pose;
    const paint = (u,v)=>ctx.drawImage(images[type],x,y,w,b,x+u,y+v,w,b);
    paint(0,0);
    // A sub-pixel exposure along the road, not a second view during a turn.
    if (light.enabled && pace && velocity>75) {
      const blur = Math.min(1.45,(velocity-75)/82);
      ctx.save();
      ctx.globalAlpha *= Math.min(.13,blur*.12);
      const u = dx*blur/(flip?-sx:sx), v=dy*blur/sy;
      paint(-u,-v);
      paint(u,v);
      ctx.restore();
    }
    hubs(ctx,type,dir,step,steer);
    if (light.enabled) highlights(ctx,panels[type][dir],angle,step,moving);
    if (!tractor && (drive?.braking || drive?.yielding)) stopLamps(ctx,dir);
    ctx.restore();
  }
  function excavator(ctx, h, angle, step, moving) {
    if (!loaded('machines')) return;
    const f = Math.round(phase(step) * 4 / tau) % 4;
    const sx = f % 2 * 627, sy = f > 1 ? 627 : 0;
    const scale = h / 328;
    contact(ctx, h * .56, h * .105);
    if (Math.cos(angle) < 0) ctx.scale(-1, 1);
    ctx.scale(scale, scale);
    ctx.drawImage(images.machines, sx, sy, 627, 627, -164, -505, 627, 627);
    if (light.enabled) {
      ctx.save();
      ctx.translate(-164,-505);
      highlights(ctx, housing, angle, step, moving);
      highlights(ctx, panels.excavator[f], angle + step*.2, step, moving);
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'lighter';
    const glow = 46 + 18 * Math.sin(step * 4);
    falloff(ctx, -28, -328, glow, glow, 'rgba(255,131,32,.69)');
  }
  function draw(ctx, type, x, y, height, angle = 0, step = 0, moving = false, speed, drive) {
    if (!(height > 0)) return;
    ctx.save();
    ctx.translate(x, y);
    if (type === 'excavator') excavator(ctx, height, angle, step, moving);
    else if (type === 'tractor' || type === 'car') vehicle(ctx, type, height, angle, step, moving, speed, drive);
    else person(ctx, type, height, angle, step, moving, drive);
    ctx.restore();
  }
  window.Actors = Object.freeze({ draw, ready, setLighting });
})();
