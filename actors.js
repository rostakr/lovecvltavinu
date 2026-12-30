/* Photographic actor atlases. Positions are ground contacts, angles are in radians. */
(() => {
  'use strict';
  const names = ['hunter', 'people', 'tractor', 'machines', 'car', 'standing', 'stride'];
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

  function person(ctx, type, h, angle, step, moving) {
    const sin = Math.sin(angle), left = Math.cos(angle) < 0;
    const dir = Math.abs(sin) > .705 ? (sin > 0 ? 1 : 2) : 0;
    const frame = moving ? Math.round(phase(step) * 4 / tau) % 4 : 1;
    const passing = frame % 2 === 1;
    let flip = dir === 0 && left;
    const lift = moving ? Math.sin(step) ** 2 : 0;
    contact(ctx, h * (dir ? .25 : .36 - .14 * lift), h * .09);
    ctx.translate(dir && moving ? h * Math.cos(step) * .013 : 0, -h * .013 * lift);
    if (type === 'player' && loaded('stride') && Math.abs(sin) > .383 && Math.abs(sin) < .924) {
      const pose = diagonal[sin > 0 ? 0 : 1][passing ? 1 : 0];
      sprite(ctx, 'stride', pose, h / (pose[5] - pose[1] - 6), left);
    } else if (frame === 2 && !dir && longStride[type] && loaded('stride')) {
      const pose = longStride[type];
      sprite(ctx, 'stride', pose, h / (pose[5] - pose[1]), type === 'digger' ? !flip : flip);
    } else if (type === 'player') {
      // Mirror the same model for alternating right/left vertical strides.
      if (dir && frame === 2) flip = true;
      const pose = walk[dir][frame];
      const pixels = dir === 0 ? 370 : dir === 1 && frame === 1 ? 374 : 390;
      sprite(ctx, 'hunter', pose, h / pixels, flip);
    } else {
      const idle = still[type] && loaded('standing') && (passing || !people[type]);
      const pose = idle ? still[type][dir] : (people[type] || people.ranger)[dir];
      if (dir && moving && frame === 2) flip = true;
      const height = pose[5] - pose[1];
      sprite(ctx, idle ? 'standing' : type === 'digger' ? 'stride' : 'people', pose, h / height, flip);
    }
  }

  // Preserve the detailed sidewall and fender; the physical hub turns with travel.
  function wheel(ctx, atlas, x, y, r, turn) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(turn);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, tau);
    ctx.clip();
    ctx.drawImage(images[atlas], x - r, y - r, 2*r, 2*r, -r, -r, 2*r, 2*r);
    ctx.restore();
  }
  function vehicle(ctx, type, h, angle, step, moving) {
    if (!loaded(type)) return;
    const sin = Math.sin(angle), flip = Math.cos(angle) < 0;
    const dir = sin > .93 ? 1 : sin > .37 ? 3 : sin < -.68 ? 2 : 0;
    const tractor = type === 'tractor';
    const pose = truck[type][dir];
    const scale = h / (tractor ? [480, 582, 549, 560] : [302, 526, 455, 494])[dir];
    const width = pose[2] * scale * .53;
    contact(ctx, width, h * (dir ? .2 : .13));
    if (moving) ctx.translate(0, h * Math.sin(step * 3) * .005);
    sprite(ctx, type, pose, scale, flip);
    if (!dir && moving) {
      ctx.scale(flip ? -scale : scale, scale);
      ctx.translate(-pose[4], -pose[5]);
      if (tractor) {
        wheel(ctx, type, 156, 421, 76, step);
        wheel(ctx, type, 520, 460, 54, step * 1.44);
      } else {
        wheel(ctx, type, 134, 1043, 40, step);
        wheel(ctx, type, 506, 1043, 40, step);
      }
    }
  }
  function excavator(ctx, h, angle, step) {
    if (!loaded('machines')) return;
    const f = Math.round(phase(step) * 4 / tau) % 4;
    const sx = f % 2 * 627, sy = f > 1 ? 627 : 0;
    const scale = h / 328;
    contact(ctx, h * .56, h * .105);
    if (Math.cos(angle) < 0) ctx.scale(-1, 1);
    ctx.scale(scale, scale);
    ctx.drawImage(images.machines, sx, sy, 627, 627, -164, -505, 627, 627);
    ctx.globalCompositeOperation = 'lighter';
    const glow = 46 + 18 * Math.sin(step * 4);
    falloff(ctx, -28, -328, glow, glow, 'rgba(255,131,32,.69)');
  }
  function draw(ctx, type, x, y, height, angle = 0, step = 0, moving = false) {
    if (!(height > 0)) return;
    ctx.save();
    ctx.translate(x, y);
    if (type === 'excavator') excavator(ctx, height, angle, step);
    else if (type === 'tractor' || type === 'car') vehicle(ctx, type, height, angle, step, moving);
    else person(ctx, type, height, angle, step, moving);
    ctx.restore();
  }
  window.Actors = Object.freeze({ draw, ready });
})();
