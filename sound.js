// All sounds are generated locally. A short noise buffer supplies both the
// landscape and the transients. The AudioContext opens on the first gesture.
(() => {
  "use strict";
  const random = (lo, hi) => lo + Math.random() * (hi - lo);
  const fields = [
    // Wind and surface noise centre frequencies (Hz), levels.
    [300, .036, 1950, .018], // field, rain
    [410, .029, 2600, .008], // pine needles
    [280, .034, 1600, .011], // forest
    [210, .021, 3900, .003], // night
    [480, .041, 1300, .018], // river
    [170, .018, 740, .005],  // quiet air in the timber hall
    [340, .022, 2000, .006]  // main menu
  ];

  class ExpeditionAudio {
    constructor() {
      this.enabled = true;
      this.paused = false;
      this.level = -1;
      this.foot = 1;
      this.footprints = new WeakMap();
      this.soles = [];
      this.strapIn = 3;
      this.lastStep = this.lastHover = this.lastAlert = -1;
      document.addEventListener("visibilitychange", () => this.sync());
      window.addEventListener("pagehide", () => this.silence());
      window.addEventListener("pageshow", () => this.sync());
    }

    unlock() {
      if (!this.enabled) return;
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        try {
          const ctx = new AC();
          this.master = ctx.createGain();
          this.master.gain.value = 0;
          this.master.connect(ctx.destination);
          this.noise = ctx.createBuffer(1, 96000, 24000);
          const samples = this.noise.getChannelData(0);
          for (let i = 0; i < samples.length; ++i) samples[i] = random(-1, 1);
          this.ctx = ctx;
          this.sync();
        } catch { return; }
      }
      // iOS also enters "interrupted" after calls or audio route changes.
      if (this.ctx.state !== "running") this.ctx.resume().catch(() => {});
    }

    setEnabled(enabled) {
      this.enabled = !!enabled;
      if (enabled) this.unlock();
      this.sync();
    }
    pause(paused) {
      this.paused = !!paused;
      this.sync();
    }
    setLevel(level) {
      if (level === this.level || !Number.isInteger(level) || level < -1 || level > 5) return;
      this.level = level;
      this.soles.length = 0;
      this.footprints = new WeakMap();
      this.stopField();
      this.sync();
    }
    get active() {
      return this.ctx && this.enabled && !this.paused && !document.hidden;
    }
    silence() {
      if (!this.ctx) return;
      this.master.gain.setTargetAtTime(0, this.ctx.currentTime, .012);
      this.stopField();
    }
    sync() {
      if (!this.active) return this.silence();
      this.master.gain.setTargetAtTime(.78, this.ctx.currentTime, .015);
      if (this.field) return;
      const c = this.ctx, t = c.currentTime, bus = c.createGain();
      bus.connect(this.master);
      bus.gain.value = 0;
      bus.gain.setTargetAtTime(1, t, .45);
      const sources = [];
      this.field = {bus, sources};
      const scene = fields[this.level] || fields[6];
      for (const side of [-1, 1]) {
        const pan = this.pan(.67 * side, bus);
        for (const i of [0, 2]) {
          const src = c.createBufferSource(), tone = c.createBiquadFilter(), amp = c.createGain();
          src.buffer = this.noise;
          src.loop = true;
          src.playbackRate.value = random(.87, 1.07);
          tone.type = "bandpass";
          tone.frequency.value = scene[i];
          tone.Q.value = .72;
          amp.gain.value = scene[i + 1];
          src.connect(tone).connect(amp).connect(pan);
          src.start(t, random(0, 3));
          sources.push(src);
          if (this.level === 5) continue;
          // Independent gusts keep the wind moving across the stereo field.
          const gust = c.createOscillator(), depth = c.createGain();
          gust.frequency.value = random(.055, .185);
          depth.gain.value = .35 * amp.gain.value;
          gust.connect(depth).connect(amp.gain);
          gust.start(t);
          sources.push(gust);
        }
      }
      this.timer = setTimeout(() => this.wildlife(), random(650, 2000));
    }
    stopField() {
      clearTimeout(this.timer);
      this.stopVehicle();
      this.stopSteps();
      if (!this.field) return;
      const t = this.ctx.currentTime;
      this.field.bus.gain.setTargetAtTime(0, t, .07);
      for (const src of this.field.sources) src.stop(t + .45);
      this.field = null;
    }
    pan(side, bus = this.master) {
      if (!side || !this.ctx.createStereoPanner) return bus;
      const node = this.ctx.createStereoPanner();
      node.pan.value = side;
      node.connect(bus);
      return node;
    }

    // Four cylinders, four strokes: two firings per revolution. Render a
    // slightly uneven train of pressure pulses once at 1440 RPM, then vary
    // playback rate continuously. Wrap the decay tails across the loop seam.
    engineBuffer(diesel) {
      const rate = 24000, period = 500, count = 128;
      const buffer = this.ctx.createBuffer(1, count * period, rate);
      const samples = buffer.getChannelData(0);
      const body = new Float32Array(period * 2);
      const clatter = new Float32Array(body.length);
      const exhaust = diesel ? 105 : 145;
      for (let i = 0; i < body.length; i++) {
        const t = i / rate, angle = 2 * Math.PI * exhaust * t;
        const attack = 1 - Math.exp(-t * 2700);
        body[i] = attack * (Math.sin(angle) * Math.exp(-t * 109)
          + .55 * Math.sin(2.43 * angle) * Math.exp(-t * 180));
        clatter[i] = attack * (diesel ? .78 : .33) * Math.exp(-t * 290);
      }
      for (let n = 0; n < count; n++) {
        const start = n * period + Math.floor(random(0, diesel ? 28 : 13));
        const amplitude = random(.86, 1.1) * (n % 4 === 0 ? 1.15 : 1);
        for (let i = 0; i < body.length; i++) {
          samples[(start + i) % samples.length] += amplitude * (body[i] + clatter[i] * random(-1, 1));
        }
      }
      return buffer;
    }

    startVehicle(type, diesel, rpm) {
      const c = this.ctx;
      const engine = c.createBufferSource(), road = c.createBufferSource();
      const tyre = c.createBiquadFilter(), roll = c.createGain();
      const air = c.createBiquadFilter(), level = c.createGain();
      const pan = c.createStereoPanner ? c.createStereoPanner() : null;
      this.engines ||= {};
      engine.buffer = this.engines[type] ||= this.engineBuffer(diesel);
      engine.loop = road.loop = true;
      engine.playbackRate.value = rpm / 1440;
      road.buffer = this.noise;
      tyre.type = "bandpass";
      tyre.frequency.value = diesel ? 510 : 1010;
      tyre.Q.value = .58;
      air.type = "lowpass";
      air.Q.value = .58;
      roll.gain.value = level.gain.value = 0;
      engine.connect(air);
      road.connect(tyre).connect(roll).connect(air);
      air.connect(level);
      if (pan) level.connect(pan).connect(this.master);
      else level.connect(this.master);
      engine.start();
      road.start(c.currentTime, random(0, 3));
      this.motor = {type, engine, road, roll, air, pan, level, updated: -1};
    }

    stopVehicle() {
      const m = this.motor;
      if (!m) return;
      this.motor = null;
      clearTimeout(m.timer);
      const t = this.ctx.currentTime;
      m.level.gain.cancelScheduledValues(t);
      m.level.gain.setTargetAtTime(0, t, .003);
      m.level.gain.setValueAtTime(0, t + .020);
      m.engine.stop(t + .023);
      m.road.stop(t + .023);
    }

    // Positions are relative to the listener in world pixels, not screen
    // coordinates. Smooth controls at the audio rate, even on slow displays.
    vehicle(type, speed = 0, accel = 0, dx = 0, dy = 0) {
      const diesel = type === "tractor";
      if (!this.active || !this.field || this.level < 0 || this.level === 5 || (!diesel && type !== "car")) {
        return this.stopVehicle();
      }
      const distance = Math.hypot(dx, dy), range = diesel ? 825 : 650;
      if (!(distance < range) || !Number.isFinite(speed) || !Number.isFinite(accel)) return this.stopVehicle();
      if (this.motor && this.motor.type !== type) this.stopVehicle();
      const t = this.ctx.currentTime;
      if (this.motor && t - this.motor.updated < .022) return;
      const velocity = Math.min(1, Math.abs(speed) / (diesel ? 115 : 190));
      const load = Math.max(-.55, Math.min(1, accel / (diesel ? 75 : 125)));
      const rpm = diesel ? 760 + 970 * velocity + 200 * load : 860 + 1420 * velocity + 355 * load;
      if (!this.motor) this.startVehicle(type, diesel, rpm);
      const m = this.motor;
      // Only a slight Doppler shift at field speeds. Ignore discontinuities
      // when the player is moved back to a checkpoint or a frame was dropped.
      const dt = t - m.updated;
      const approach = dt > 0 && dt < .15 ? (m.distance - distance) / dt : 0;
      const doppler = Math.abs(approach) < 510 ? 1 + approach / 13800 : 1;
      m.updated = t;
      m.distance = distance;
      const near = 1 / Math.hypot(1, distance / (diesel ? 147 : 111));
      const attenuation = near * (1 - (distance / range) ** 2) ** 2;
      const intensity = (diesel ? .059 : .035) * (.66 + .33 * velocity + .24 * load);
      m.engine.playbackRate.setTargetAtTime(rpm * doppler / 1440, t, .145);
      m.air.frequency.setTargetAtTime(400 + near * (diesel ? 2350 : 1850), t, .07);
      m.roll.gain.setTargetAtTime(velocity * (diesel ? .56 : 1.17), t, .095);
      m.pan?.pan.setTargetAtTime(.89 * dx / Math.hypot(72, distance), t, .05);
      const gain = m.level.gain;
      gain.cancelScheduledValues(t);
      gain.setTargetAtTime(attenuation * intensity, t, .039);
      // Fade on the audio clock if the animation loop stalls or a modal
      // opens. The wall-clock cleanup only releases already silent sources.
      gain.setTargetAtTime(0, t + .13, .018);
      gain.setValueAtTime(0, t + .30);
      clearTimeout(m.timer);
      m.timer = setTimeout(() => this.stopVehicle(), 450);
    }

    // A single decaying contact or filtered scrape. Durations are in seconds.
    sound(bus, t, hz, endHz, gain, length, attack = .003, noisy = false) {
      const c = this.ctx, amp = c.createGain();
      let src, pitch;
      if (noisy) {
        src = c.createBufferSource();
        src.buffer = this.noise;
        const filter = c.createBiquadFilter();
        filter.type = "bandpass";
        filter.Q.value = .9;
        pitch = filter.frequency;
        src.connect(filter).connect(amp);
      } else {
        src = c.createOscillator();
        pitch = src.frequency;
        src.connect(amp);
      }
      pitch.setValueAtTime(hz, t);
      pitch.exponentialRampToValueAtTime(endHz, t + length);
      amp.gain.setValueAtTime(0, t);
      amp.gain.linearRampToValueAtTime(gain, t + attack);
      amp.gain.exponentialRampToValueAtTime(.00001, t + length);
      amp.connect(bus);
      if (noisy) src.start(t, random(0, 2.5));
      else src.start(t);
      src.stop(t + length);
    }

    wildlife() {
      if (!this.active || !this.field) return;
      const bus = this.pan(random(-.85, .85), this.field.bus);
      const t = this.ctx.currentTime, level = this.level;
      let delay = random(3200, 8400);
      if (level === 5) {
        // A distant programme being turned in the audience.
        delay = random(7300, 16300);
        this.sound(bus, t, 930, 2100, .011, .57, .091, true);
        this.sound(bus, t + .18, 1940, 740, .014, .42, .047, true);
      } else if (level === 0 || level === 4) {
        // Drops landing on leaves or a small eddy in the river.
        delay = random(700, 2600);
        const f = level === 0 ? random(1000, 2500) : random(340, 800);
        this.sound(bus, t, f, f * 1.53, .011, .084);
        this.sound(bus, t, f * 2, f, .027, .18, .006, true);
      } else if (level === 3) {
        const f = random(3800, 4250);
        for (let i = 0; i < 5; i++) this.sound(bus, t + i * .041, f, f * .98, .004, .039, .01);
      } else if (Math.random() < .6) {
        const f = random(2050, 2800);
        this.sound(bus, t, f * .84, f * 1.31, .008, .17, .049);
        this.sound(bus, t + .13, f * 1.21, f * .73, .006, .22, .051);
      } else {
        this.sound(bus, t, 950, 3400, .026, 1.47, .47, true);
      }
      this.timer = setTimeout(() => this.wildlife(), delay);
    }

    // Bake stereo early reflections and a diffuse tail into each cached
    // indoor step. Short damped delays represent paths around the balconies,
    // without keeping a live reverb processor running on mobile.
    hallReflections(dry, rate) {
      const clip = this.ctx.createBuffer(2, Math.floor(rate * .74), rate);
      for (let side = 0; side < 2; side++) {
        const out = clip.getChannelData(side);
        out.set(dry);
        const lengths = side ? [463, 743, 1021, 1201, 1511] : [547, 661, 967, 1303, 1447];
        for (const delay of lengths) {
          const line = new Float32Array(delay);
          const decay = Math.exp(-6.91 * delay / (rate * 1.13));
          const gain = .108 * Math.sqrt(500 / delay);
          let smooth = 0;
          for (let i = 0; i < out.length; i++) {
            const j = i % delay;
            smooth += .53 * (line[j] - smooth);
            line[j] = (dry[i] || 0) + smooth * decay;
            out[i] += smooth * gain;
          }
        }
      }
      return clip;
    }

    // Bake a handful of short sole contacts lazily for the current locality.
    // Each step then needs only one source, regardless of how much gravel,
    // sand or leaf litter is displaced.
    bootPrint(run) {
      const rate = 24000, clip = this.ctx.createBuffer(1, 7680, rate);
      const data = clip.getChannelData(0), noise = this.noise.getChannelData(0);
      const stone = this.level === 4;
      const roll = run ? random(.026, .042) : random(.051, .079);
      function knock(at, seconds, hz, amount, bend = .5) {
        const from = Math.floor(at * rate), length = Math.floor(seconds * rate);
        const decay = Math.exp(-5 / length), pitch = 2 * Math.PI * hz / rate;
        let phase = 0, amp = amount;
        for (let i = 0; i < length; i++) {
          data[from + i] += Math.sin(phase) * amp * Math.min(1, i / 56);
          phase += pitch * (1 - bend * i / length);
          amp *= decay;
        }
      }
      // One band of contact noise, with a separate attack and release.
      function rub(at, seconds, hz, amount, rise = .1) {
        const from = Math.floor(at * rate), length = Math.floor(seconds * rate);
        const start = Math.floor(random(2, noise.length - length));
        const w = 2 * Math.PI * hz / rate, alpha = .66 * Math.sin(w);
        const b = alpha / (1 + alpha), a1 = 2 * Math.cos(w) / (1 + alpha);
        const a2 = (alpha - 1) / (1 + alpha), peak = length * rise;
        const gain = amount * .45 / Math.sqrt(b);
        let prev = 0, last = 0;
        for (let i = 0; i < length; i++) {
          const n = start + i;
          const sample = b * (noise[n] - noise[n - 2]) + a1 * last + a2 * prev;
          prev = last; last = sample;
          const env = i < peak ? i / peak : (length - i) / (length - peak);
          data[from + i] += sample * env * env * gain;
        }
      }
      // The heel lands on the animation event. The forefoot follows as
      // weight transfers forward, more rapidly in a run.
      if (this.level === 5) {
        // The parquet responds with a dull board resonance and a sharper
        // heel contact, then a short brush as the sole rolls forward.
        knock(0, .19, random(105, 121), .34, .07);
        knock(.001, .095, random(285, 332), .19, .08);
        rub(0, .045, 1260, .55, .045);
        rub(.003, .027, 3150, .26);
        knock(roll, .128, random(112, 128), .18, .09);
        rub(roll, .055, 820, .33);
        rub(roll + .02, .115, 1770, .103, .34);
        return this.hallReflections(data, rate);
      }
      knock(0, .134, stone ? 167 : 117, .48);
      rub(0, .119, stone ? 890 : 340, .62);
      knock(roll, .116, stone ? 122 : 92, .21);
      rub(roll, .119, stone ? 1550 : 615, .31);
      if (this.level === 0) { // Chlum: damp, newly turned soil
        rub(.008, .173, 630, .36, .24);
        rub(roll + .03, .14, 1310, .13, .52);
        knock(roll + .096, .039, random(365, 550), .058);
      } else if (this.level === 1) { // Ločenice: a sliding layer of fine sand
        rub(.005, .205, 2550, .32, .21);
        rub(roll + .033, .144, 4320, .125, .38);
      } else if (this.level === 2) { // Nesměň: needles and brittle leaves
        rub(.002, .191, 1710, .22, .18);
        for (let i = 0; i < 13; i++) rub(random(0, .13), random(.012, .044), random(1950, 6200), .25);
        knock(.063, .029, random(890, 1450), .09);
      } else if (this.level === 3) { // Besednice: loose stones in the spoil
        rub(.01, .144, 1160, .34);
        for (let i = 0; i < 7; i++) {
          const offset = random(.016, .15), f = random(720, 2100);
          rub(offset, .04, f * 1.7, .28);
          knock(offset, .032, f, .076);
        }
      } else { // Malše: hard soles on paving, short façade reflection
        rub(.001, .037, 2670, .47);
        knock(.004, .048, 496, .174);
        rub(.044, .079, 970, .18);
      }
      return clip;
    }

    stopSteps() {
      if (!this.stepsBus) return;
      const t = this.ctx.currentTime;
      this.stepsBus.gain.setTargetAtTime(0, t, .003);
      this.stepsBus.gain.setValueAtTime(0, t + .02);
      this.stepsBus = null;
      this.lastStep = -1;
    }

    landing(run, speed, side, pan, distance = 0, npc = false) {
      const c = this.ctx, t = c.currentTime, pace = Math.min(1, speed / 290);
      if (!this.stepsBus) {
        this.stepsBus = c.createGain();
        this.stepsBus.connect(this.master);
      }
      const bus = this.pan(pan, this.stepsBus);
      const source = c.createBufferSource(), gain = c.createGain();
      const variant = (run ? 4 : 0) + (side > 0 ? 2 : 0) + Math.floor(random(0, 2));
      source.buffer = this.soles[variant] ||= this.bootPrint(run);
      source.playbackRate.value = random(.93, 1.035) + pace * .08 + side * .016;
      const strength = (.085 + .055 * pace + (run ? .019 : 0)) * random(.86, 1.04);
      gain.gain.value = strength;
      if (npc) {
        const range = run ? 435 : 335;
        const near = 1 / Math.hypot(1, distance / 84);
        gain.gain.value *= .67 * near * (1 - (distance / range) ** 2) ** 2;
        const low = c.createBiquadFilter();
        low.type = "lowpass";
        low.Q.value = .56;
        low.frequency.value = 550 + near * 5250;
        source.connect(low).connect(gain);
      } else {
        source.connect(gain);
        if (--this.strapIn <= 0) {
          this.strapIn = Math.floor(random(3, run ? 6 : 9));
          // Fabric brushes the jacket, then the pack strap settles.
          this.sound(bus, t + .016, 1110, 3190, .033, .15, .043, true);
          this.sound(bus, t + .094, 2510, 830, .019, .142, .023, true);
        }
      }
      gain.connect(bus);
      source.start(t + distance / 13800);
    }

    step(run = false, speed = run ? 290 : 175, side = 0) {
      if (!this.active || !this.field || this.level < 0 || !Number.isFinite(speed) || speed <= 0) return;
      const t = this.ctx.currentTime;
      if (t - this.lastStep < .075) return;
      this.lastStep = t;
      this.foot = Math.sign(side) || -this.foot;
      this.landing(run, speed, this.foot, .15 * this.foot);
    }

    // Called after advancing a pedestrian's gait. Keep the audible plant
    // index outside the saved game, and never replay steps missed at distance.
    npcStep(actor, dx, dy, speed = actor?.speed, cycle = Math.floor(actor?.motionPhase / Math.PI)) {
      if (!this.active || !this.field || this.level < 0 || !actor || typeof actor !== "object"
          || actor.active === false || actor.moving === false || !Number.isFinite(cycle)
          || !Number.isFinite(speed) || speed < 5 || this.footprints.get(actor) === cycle) return;
      this.footprints.set(actor, cycle);
      const run = speed > 136, distance = Math.hypot(dx, dy);
      if (!(distance < (run ? 435 : 335))) return;
      const pan = .87 * dx / Math.hypot(45, distance);
      this.landing(run, speed, cycle % 2 ? 1 : -1, pan, distance, true);
    }

    play(name) {
      if (!this.active) return;
      const t = this.ctx.currentTime;
      const hit = (freq, end, vol, dur, delay = 0, attack = .003) =>
        this.sound(this.master, t + delay, freq, end, vol, dur, attack);
      const rub = (freq, end, vol, dur, delay = 0, attack = .004) =>
        this.sound(this.master, t + delay, freq, end, vol, dur, attack, true);
      switch (name) {
        case "hover":
          if (t - this.lastHover < .085) return;
          this.lastHover = t;
          rub(1900, 800, .051, .059);
          hit(725, 590, .018, .046);
          break;
        case "click":
          hit(420, 195, .084, .081);
          rub(2600, 690, .136, .074);
          rub(1270, 840, .062, .067, .042);
          break;
        case "scan":
          rub(430, 2900, .092, .89, 0, .17);
          hit(330, 1160, .027, .64, .02, .13);
          hit(1030, 790, .021, .51, .28, .024);
          break;
        case "dig":
          hit(182, 59, .119, .23);
          hit(1240, 1130, .024, .158);
          rub(1630, 360, .256, .256);
          rub(610, 2040, .178, .413, .045, .081);
          break;
        case "miss":
          rub(570, 160, .196, .282);
          hit(265, 87, .084, .315, .016);
          break;
        case "stone":
        case "rare":
        case "success": {
          // Glass clinks have short, unevenly spaced resonant modes.
          const rare = name === "rare", win = name === "success";
          const f = random(835, 927) * (rare ? 1.18 : win ? .8 : 1);
          const tail = rare ? 1.32 : win ? 1.05 : .54;
          rub(3400, 1400, .103, .061);
          hit(f, f, .085, tail);
          hit(f * 2.48, f * 2.48, .034, tail * .59);
          hit(f * 4.27, f * 4.27, .019, tail * .33);
          if (rare || win) {
            rub(520, 2650, .109, 1.16, 0, .18);
            hit(136, 56, .123, .72, 0, .021);
            hit(f * 1.008, f, .026, tail, .113, .018);
          }
          break;
        }
        case "alert":
          if (t - this.lastAlert < .48) return;
          this.lastAlert = t;
          hit(160, 62, .138, .249);
          hit(146, 50, .1, .264, .163);
          rub(1040, 220, .115, .421);
          break;
        case "page":
          rub(1270, 4100, .104, .235, 0, .045);
          rub(3200, 640, .097, .24, .093, .032);
          break;
        case "fill":
          rub(1870, 280, .18, .47, 0, .079);
          rub(980, 290, .215, .44, .191, .047);
          hit(137, 65, .072, .186, .223);
          break;
        case "dash":
          rub(310, 1850, .16, .362, 0, .084);
          rub(1300, 350, .116, .391, .083, .047);
          break;
      }
    }
  }
  window.ExpeditionAudio = ExpeditionAudio;
})();
