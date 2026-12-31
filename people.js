// Walking people. Gameplay still owns detection, dialogue and physical interaction points.
(() => {
  "use strict";
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const move = (a, b, step) => a + clamp(b - a, -step, step);
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const turn = (a, b, step) => wrap(a + clamp(wrap(b - a), -step, step));
  const point = p => p && Number.isFinite(p.x) && Number.isFinite(p.y);
  const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const bearing = (a, b) => Math.atan2(b.y - a.y, b.x - a.x);
  const roles = {
    farmer: { pause: 1.15, reaction: .38, reach: 68,  stand: 72, time: 1.80, pace: .90, swivel: 2.45 },
    ranger: { pause: .82,  reaction: .24, reach: 112, stand: 60, time: 2.05, pace: 1.18, swivel: 3.40 },
    digger: { pause: .54,  reaction: .32, reach: 92,  stand: 76, time: 1.66, pace: 1.09, swivel: 2.92 }
  };

  // Only scalar fields go into saved worlds. Rehydrate old saves without storing
  // player, world or waypoint references, and never advance the game's random stream.
  const hydrated = new WeakSet();
  function memory(o, initial) {
    if (!hydrated.has(o)) {
      const defaults = {
        clock: 0, pause: 0, near: 0, nod: 0, cooldown: 0, side: 0, detour: 0,
        encounter: 0, lost: 0, returning: 0, originX: o.x, originY: o.y,
        seenX: o.x, seenY: o.y, stride: initial, giveWay: 0, aside: initial,
        seed: (o.x * .113 + o.y * .071) % 6.28
      };
      for (const k in defaults) {
        const val = o.habits?.[k];
        if (Number.isFinite(val) && Math.abs(val) < 1e6) defaults[k] = val;
      }
      o.habits = defaults;
      for (const key of ["velocity", "attention", "shiftX", "shiftY"]) {
        if (!Number.isFinite(o[key])) o[key] = 0;
      }
      if (!Number.isFinite(o.bodyAngle)) o.bodyAngle = initial;
      if (!Number.isFinite(o.angle) || !o.distanceTravelled && o.moving === false && o.angle === 0) o.angle = initial;
      hydrated.add(o);
    }
    return o.habits;
  }

  function orient(o, body, gaze, rate, dt) {
    const old = o.bodyAngle;
    o.bodyAngle = turn(old, body, rate * dt);
    o.visualAngle = o.bodyAngle;
    // The head leads the torso, but a direction change must still take time.
    o.angle = turn(o.angle, gaze, rate * 1.42 * dt);
    const cs = Math.cos(o.bodyAngle), sn = Math.sin(o.bodyAngle);
    if (Math.abs(cs) > .18) o.facing = cs < 0 ? -1 : 1;
    o.pose = Math.abs(sn) > .66 ? (sn < 0 ? "back" : "front") : "side";
    o.turnAmount = Math.abs(wrap(o.bodyAngle - old)) / Math.max(.001, dt * rate);
  }

  function notice(o, s, gap, range, friendly, dt) {
    // Separate enter and leave distances avoid repeated greetings at the boundary.
    const close = gap < range + (s.near ? 47 : 0);
    if (close && !s.near && friendly && s.cooldown <= 0) {
      s.nod = .84;
      s.cooldown = 4;
    }
    s.near = +close;
    s.cooldown = Math.max(0, s.cooldown - dt);
    s.nod = friendly ? Math.max(0, s.nod - dt) : 0;
    o.greeting = Math.sin(Math.PI * s.nod / .84) ** 2;
  }

  function bystander(o, dt, player, world) {
    if (!(dt > 0) || !point(o) || !point(player) || o.arrivalFranta || world?.referenceScene) return;
    const owner = o.role === "owner", rest = owner ? 1.36 : .85;
    const s = memory(o, rest), gap = distance(o, player);
    s.clock += dt;
    notice(o, s, gap, owner && !o.used ? 215 : 158, true, dt);
    o.attention = move(o.attention, s.near, (s.near ? 3.6 : 1.5) * dt);
    o.behavior = s.nod ? "greet" : s.near ? "listen" : "idle";
    const idle = rest + .38 * Math.sin(s.clock * .67 + s.seed) + .13 * Math.sin(s.clock * 1.38);
    const look = !s.near ? idle : gap > 2 ? bearing(o, player) : o.angle;
    orient(o, s.near ? look : rest + (idle - rest) * .46, look, owner ? 2.8 : 2.34, dt);

    // A small weight shift only. The quest hotspot remains at the authored coordinates.
    const shift = clamp((48 - gap) * .38, 0, 12);
    const amount = 1 - Math.exp(-dt * (shift ? 6 : 3.2));
    o.shiftX += (-Math.cos(look) * shift - o.shiftX) * amount;
    o.shiftY += (-Math.sin(look) * shift - o.shiftY) * amount;
  }

  // Probe a short section of the intended path, allowing a person already inside
  // a clearance margin to step out. Ignore decorative plants baked into the map.
  const machines = new WeakMap();
  function clear(p, world, player, x, y) {
    if (x < (world.id === "malse" ? 347 : 24) || y < (world.id === "besednice" ? 133 : 24)
        || x > world.w - 24 || y > world.h - 24) return false;
    const gap = Math.hypot(x - player.x, y - player.y);
    if (gap < 43 && gap < distance(p, player)) return false;
    for (const b of world.obstacles || []) {
      const hw = b.w * .5 + 17, hh = b.h * .5 + 17;
      const depth = Math.min(hw - Math.abs(x - b.x), hh - Math.abs(y - b.y));
      if (depth > 0 && depth > Math.min(hw - Math.abs(p.x - b.x), hh - Math.abs(p.y - b.y))) return false;
    }
    let list = machines.get(world);
    if (!list) {
      list = (world.props || []).filter(o => o.type === "excavator");
      machines.set(world, list);
    }
    for (const b of list) {
      const radius = 65 * (b.scale || 1) + 14;
      const d = Math.hypot(x - b.x, (y - b.y + 20) * 1.55);
      if (d < radius && d < Math.hypot(p.x - b.x, (p.y - b.y + 20) * 1.55)) return false;
    }
    return true;
  }

  function steer(p, s, world, player, aim, reach, dt) {
    s.detour = Math.max(0, s.detour - dt);
    if (s.detour <= 0) s.side = 0;
    // Test both shoulders. Retain the chosen side until clear to prevent oscillation.
    for (let i = 0; i <= 16; i++) {
      const side = i === 0 ? 0 : s.side ? (i <= 8 ? s.side : -s.side) : (i % 2 ? 1 : -1);
      const offset = s.side ? (i <= 8 ? i : i - 8) : Math.ceil(i / 2);
      const a = aim + side * offset * Math.PI / 12;
      const dx = Math.cos(a), dy = Math.sin(a);
      let free = clear(p, world, player, p.x + dx*.05, p.y + dy*.05);
      for (let d = 8; free && d < reach + 8; d += 8) {
        const r = Math.min(d, reach);
        if (!clear(p, world, player, p.x + dx*r, p.y + dy*r)) { free = false; break; }
      }
      if (free) {
        if (side) { s.side = side; s.detour = .8; }
        return a;
      }
    }
    return null;
  }

  // Predict a crossing from the player's actual velocity. Commit to one
  // shoulder for the whole sidestep, even if the player changes direction.
  function makeRoom(p, player, s, gap, dt) {
    s.giveWay = Math.max(0, s.giveWay - dt);
    if (s.giveWay || gap > 285) return;
    const speed = Math.hypot(player.vx, player.vy);
    if (!(speed > 48)) return;
    const ux = player.vx / speed, uy = player.vy / speed;
    const dx = p.x - player.x, dy = p.y - player.y;
    const eta = (ux * dx + uy * dy) / speed;
    const lateral = ux * dy - uy * dx;
    if (eta <= .04 || eta > .96 || Math.abs(lateral) >= 41) return;
    if (gap > 98 && dx * Math.cos(p.angle) + dy * Math.sin(p.angle) > 0) return;
    const side = Math.abs(lateral) > 3 ? Math.sign(lateral) : Math.sin(s.seed) < 0 ? -1 : 1;
    s.aside = Math.atan2(uy, ux) + side * Math.PI / 2;
    s.giveWay = clamp(eta + .1, .32, .94);
  }

  function patrol(p, dt, player, world, enabled) {
    if (!(dt > 0) || !point(p) || !point(player) || !world || world.referenceScene || p.active === false) return;
    const points = p.points;
    if (!Array.isArray(points) || !points.length) return;
    if (!Number.isInteger(p.index) || !point(points[p.index])) p.index = 0;
    let goal = points[p.index];
    if (!point(goal)) return;
    const role = roles[p.type] || roles.farmer;
    const speed = Number.isFinite(p.speed) ? clamp(p.speed, 0, 180) : 0;
    const s = memory(p, bearing(p, goal));
    const gap = distance(p, player);
    const look = gap > .1 ? bearing(p, player) : p.angle;
    s.clock += dt;
    s.pause = Math.max(0, s.pause - dt);
    notice(p, s, gap, enabled ? 90 : 135, !enabled, dt);

    // A confirmed sighting permits one short investigation. When the player
    // leaves the cone, walk only towards their last observed position.
    const seen = enabled && p.seesPlayer && gap <= (p.vision || 0) + (player.r || 17);
    if (seen && !s.encounter && !s.returning && s.cooldown <= 0) {
      s.encounter = role.time;
      s.originX = p.x; s.originY = p.y;
      s.pause = 0;
    }
    if (s.encounter) {
      if (seen) { s.seenX = player.x; s.seenY = player.y; s.lost = 0; }
      else s.lost += dt;
      s.encounter = Math.max(0, s.encounter - dt);
      if (!enabled || s.lost > .56 || !s.encounter) {
        s.encounter = 0;
        s.returning = 1;
        s.cooldown = 3.6;
      }
    }
    const offset = Math.hypot(p.x - s.originX, p.y - s.originY);
    if (s.returning && (offset < 21 || s.cooldown === 0)) s.returning = 0;

    let d = distance(p, goal);
    if (!s.encounter && !s.returning && !s.pause && points.length > 1 &&
        (d < 12 || (d < 59 && distance(goal, player) < 46))) {
      p.index = (p.index + 1) % points.length;
      goal = points[p.index];
      if (!point(goal)) return;
      d = distance(p, goal);
      s.pause = role.pause * (.86 + .21 * Math.sin(s.clock + s.seed));
    }

    const route = bearing(p, goal);
    let walk = route, gaze = route, torso = route, pace = speed;
    const scan = .14 * Math.sin(s.clock * 1.12 + s.seed) + .06 * Math.sin(s.clock * 2.3);
    const target = s.encounter || s.near ? 1 : 0;
    p.attention = move(p.attention, target, dt * (target ? 3.5 : 1.65));
    makeRoom(p, player, s, gap, dt);
    if (s.giveWay || gap < 41) {
      p.behavior = "yield";
      walk = s.giveWay ? s.aside : look + Math.PI;
      gaze = torso = look;
      pace = s.giveWay ? speed * 1.06 : Math.min(speed * .7, (46 - gap) * 3);
      d = s.giveWay ? 41 : 54 - gap;
    } else if (s.encounter) {
      const ready = role.time - s.encounter > role.reaction;
      walk = torso = gaze = Math.atan2(s.seenY - p.y, s.seenX - p.x);
      d = Math.min(role.reach - offset, Math.hypot(s.seenX - p.x, s.seenY - p.y) - role.stand);
      pace = ready && d > 2 ? Math.min(speed * role.pace, Math.sqrt(230 * d)) : 0;
      p.behavior = pace ? "approach" : "observe";
    } else if (s.returning) {
      p.behavior = "return";
      walk = torso = Math.atan2(s.originY - p.y, s.originX - p.x);
      gaze = walk + scan;
      d = offset;
      pace *= .89;
    } else if (s.pause || points.length < 2) {
      p.behavior = "look";
      gaze = route + .47 * Math.sin(s.pause * 5 + s.seed);
      pace = 0;
    } else {
      p.behavior = "patrol";
      // Ease into a bend and look ahead before stepping into the new direction.
      pace = Math.min(speed * (.96 + .04 * Math.sin(s.clock * 1.4 + s.seed)), Math.sqrt(215 * Math.max(1, d - 9)));
      const next = points[(p.index + 1) % points.length];
      const preview = point(next) ? clamp(wrap(bearing(goal, next) - route), -.73, .73) : 0;
      gaze += scan + preview * clamp(1 - d/62, 0, 1);
      if (s.near && (!enabled || s.cooldown === 0)) {
        const glance = clamp(wrap(look - route), -.72, .72);
        gaze = turn(gaze, route + glance, p.attention * .8);
        pace *= 1 - p.attention * .18;
      }
    }

    p.velocity = clamp(p.velocity, 0, speed * 1.2);
    if (pace > 0) {
      const heading = steer(p, s, world, player, walk, Math.min(42, d), dt);
      if (heading === null) pace = 0;
      else {
        const correction = wrap(heading - walk);
        if (p.behavior !== "yield") {
          torso = heading;
          if (!s.encounter) gaze += correction;
        }
        walk = heading;
        // Brake before committing to a sharp change of direction.
        pace *= clamp(1.35 - Math.abs(wrap(walk - s.stride)) * .69, 0, 1);
      }
    }
    orient(p, torso, gaze, role.swivel, dt);
    if (p.velocity < 2) s.stride = walk;
    else s.stride = turn(s.stride, walk, dt * (s.giveWay ? 5.4 : 3.65));
    p.velocity = move(p.velocity, pace, dt * (pace > p.velocity ? (s.giveWay ? 179 : 124) : 208));
    const step = p.velocity * dt;
    const x = p.x + Math.cos(s.stride) * step, y = p.y + Math.sin(s.stride) * step;
    if (step > 0 && clear(p, world, player, x, y)) {
      p.x = x; p.y = y;
    } else if (step > 0) p.velocity = 0;
  }
  window.People = Object.freeze({ patrol, bystander });
})();
