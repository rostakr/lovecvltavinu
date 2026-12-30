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
    [340, .022, 2000, .006]  // main menu
  ];

  class ExpeditionAudio {
    constructor() {
      this.enabled = true;
      this.paused = false;
      this.level = -1;
      this.foot = 1;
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
      if (level === this.level || !Number.isInteger(level) || level < -1 || level > 4) return;
      this.level = level;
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
      const scene = fields[this.level] || fields[5];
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
      if (!this.active || !this.field || this.level < 0 || (!diesel && type !== "car")) {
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
      if (level === 0 || level === 4) {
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

    step(run = false) {
      if (!this.active || this.level < 0) return;
      const t = this.ctx.currentTime;
      if (t - this.lastStep < .105) return;
      this.lastStep = t;
      this.foot *= -1;
      const bus = this.pan(.17 * this.foot);
      const hard = this.level === 4, strength = random(.8, 1) * (run ? 1.34 : 1);
      const f = random(124, 160) * (hard ? 1.53 : 1);
      this.sound(bus, t, f, f * .44, .054 * strength, .144, .008);
      this.sound(bus, t, hard ? 1700 : 680, 230, .144 * strength, .193, .009, true);
      if (!hard) {
        const grit = [1350, 3050, 2400, 1950][this.level];
        this.sound(bus, t + .032, grit, 800, .072 * strength, .208, .031, true);
        this.sound(bus, t + random(.038, .084), grit * 1.45, grit, .055 * strength, .049, .002, true);
      }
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
