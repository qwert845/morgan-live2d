// Motion uses seconds, model pixels and degrees. It has no dependency on frame rate or DOM events.
(() => {
  'use strict';
  const clamp = (x, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x));
  const mix = (a, b, t) => a + (b - a) * t;
  function smooth(a, b, x) {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  }
  const follow = (x, target, rate, dt) => mix(x, target, -Math.expm1(-rate * dt));
  const rad = Math.PI / 180;

  const faces = {
    calm:    { eyes: 1,    smile: 0,    stern: 0, blush: 0,    tilt: 0,    nod: 0 },
    smile:   { eyes: 0.87, smile: 1,    stern: 0, blush: 0,    tilt: -2.8, nod: -0.08 },
    stern:   { eyes: 0.69, smile: 0,    stern: 1, blush: 0,    tilt: 0.5,  nod: -0.26 },
    blush:   { eyes: 0.9,  smile: 0.63, stern: 0, blush: 1,    tilt: 3.2,  nod: 0.26 },
    rest:    { eyes: 0,    smile: 0.12, stern: 0, blush: 0,    tilt: -1.4, nod: 0.42 },
    talk:    { eyes: 0.97, smile: 0.38, stern: 0, blush: 0,    tilt: 1.3,  nod: 0 }
  };

  // L and R refer to screen space. Length is the forearm's projected length.
  function arm(side, shoulder, elbow, wrist, length, fan, palm, curl, profile) {
    return { ['arm' + side]: shoulder, ['elbow' + side]: elbow, ['wrist' + side]: wrist,
      ['length' + side]: length, ['fan' + side]: fan, ['palm' + side]: palm,
      ['curl' + side]: curl, ['profile' + side]: profile };
  }
  const poses = {
    idle: { ...arm('L', 1, 11, -8, 1, 0.24, 0, 0.2, 0.9), ...arm('R', -5, 20, 5, 0.99, 0.21, 0, 0.27, 1),
      lean: -0.73, turn: 0.04, poseTilt: 0.7, wind: 0.48, think: 0 },
    poise: { ...arm('L', 0, 60, -26, 0.78, 0.04, 0, 0.09, 0.57), ...arm('R', -2, 58, -27, 0.83, 0.06, 0, 0.1, 0.3),
      lean: 1, turn: -0.13, poseTilt: -2.6, wind: 0.38, think: 0 },
    oath: { ...arm('L', 2, 166, 16, 0.92, 0.09, 0, 0.025, 0.14), ...arm('R', -3, 9, -7, 0.98, 0.1, 0, 0.24, 0.95),
      lean: 1.2, turn: 0.07, poseTilt: -1.3, wind: 0.57, think: 0 },
    thought: { ...arm('L', -3, 107, -15, 0.94, 0, 0, 0.2, 0.68), ...arm('R', -6, 162, -30, 0.99, 0.03, 0, 1, 0.24),
      lean: 1.9, turn: -0.15, poseTilt: -4.3, wind: 0.31, think: 1 }
  };

  // Separate closing, closed and recovery phases. A fast blink must actually close.
  function aperture(t) {
    return 1 - smooth(0, 0.078, t) + smooth(0.111, 0.258, t);
  }

  function spring(s, target, omega, damping, elapsed) {
    const steps = Math.ceil(elapsed * 120);
    for (let n = 0; n < steps; n++) {
      const dt = elapsed / steps;
      s.v += ((target - s.x) * omega * omega - 2 * damping * omega * s.v) * dt;
      s.x += s.v * dt;
    }
    return s.x;
  }

  // Short syllables, breaths and sentence breaks, in seconds. The microphone takes precedence.
  const syllables = [
    [0, 0.22, 0.48], [0.24, 0.19, 0.67], [0.44, 0.29, 0.39],
    [0.9, 0.28, 0.74], [1.14, 0.23, 0.54], [1.33, 0.38, 0.82],
    [1.72, 0.16, 0.25], [1.89, 0.24, 0.65], [2.1, 0.29, 0.38],
    [2.88, 0.31, 0.57], [3.16, 0.27, 0.83], [3.42, 0.2, 0.43],
    [3.63, 0.38, 0.62], [4.13, 0.22, 0.46], [4.33, 0.42, 0.73]
  ];
  function voice(t) {
    let result = 0;
    for (const [start, length, peak] of syllables) {
      const u = (t % 5.68 - start) / length;
      if (u > 0 && u < 1) result += peak * smooth(0, 0.32, u) * (1 - smooth(0.52, 1, u));
    }
    return result;
  }

  class Motion {
    constructor(random = Math.random) {
      this.random = random;
      this.time = this.voiceStart = 0;
      this.expression = 'calm';
      this.pose = 'idle';
      this.target = { ...poses.idle, ...faces.calm, mouth: 0, breath: 1 };
      this.body = { ...poses.idle };
      this.face = { ...faces.calm };
      this.tracking = this.autoBlink = this.physics = true;
      this.talking = false;
      this.mic = null;
      this.pointer = { x: 0, y: 0, until: -1 };
      this.glance = { x: 0, y: 0, until: 1.4 };
      this.lookWeight = 0;
      this.lastBlink = this.lastTap = this.bowStart = -10;
      this.nextBlink = 2.35;
      this.springs = {};
      this.frame = { yaw: 0, pitch: 0, roll: 0, gazeX: 0, gazeY: 0, mouth: 0, breath: 0 };
      this.advance(0);
    }

    selectFace(name) {
      if (!Object.hasOwn(faces, name)) return;
      this.expression = name;
      Object.assign(this.target, faces[name], { mouth: 0 });
      this.talking = name === 'talk';
      this.voiceStart = this.time;
      if (name === 'rest') this.lastBlink = -10;
    }

    selectPose(name) {
      if (!Object.hasOwn(poses, name)) return;
      this.pose = name;
      const from = { ...this.body };
      const delta = Math.max(...['L', 'R'].map(s => Math.abs(poses[name]['elbow' + s] - from['elbow' + s])));
      this.move = { from, duration: 0.48 + delta / 430 };
      Object.assign(this.target, poses[name]);
      this.poseStart = this.time;
      this.bowStart = name === 'oath' ? this.time : -10;
    }

    look(x, y) {
      this.pointer = { x: clamp(x, -1, 1), y: clamp(y, -1, 1), until: this.time + 3.5 };
    }

    release() { this.pointer.until = -1; }

    react() {
      this.lastTap = this.time;
      if (this.autoBlink) this.blink();
    }

    blink() {
      this.lastBlink = this.time;
      this.nextBlink = this.time + 2.8 + this.random() * 3;
    }

    lag(key, target, speed, damping, dt) {
      const s = this.springs[key] ??= { x: 0, v: 0 };
      if (!this.physics) s.x = s.v = 0;
      return this.physics ? spring(s, target, speed, damping, dt) : 0;
    }

    advance(seconds) {
      // A hidden tab must not accumulate seconds of elastic energy.
      const dt = clamp(seconds, 0, 0.08);
      const t = this.time += dt;
      const f = this.frame, a = this.face, b = this.body;
      const goal = this.target;
      for (const key in a) a[key] = follow(a[key], goal[key], key === 'eyes' ? 14 : 7.5, dt);
      if (this.move) {
        const { from, duration } = this.move;
        const phase = clamp((t - this.poseStart) / duration);
        for (const key in b) {
          // Lead with the shoulder and let the hand settle last. Shorten the
          // projected forearm when it swings forward across the viewer.
          const lag = key.startsWith('arm') ? 0 : key.startsWith('wrist') ? 0.13 : 0.06;
          const u = smooth(lag, 0.87 + lag, phase);
          b[key] = mix(from[key], goal[key], u);
          if (key.startsWith('length')) {
            const joint = 'elbow' + key.at(-1);
            const reach = smooth(54, 182, Math.abs(from[joint] - goal[joint]));
            b[key] = Math.max(0.58, b[key] - reach * 0.24 * Math.sin(Math.PI * u) ** 2);
          }
        }
        if (phase === 1) this.move = null;
      } else {
        for (const key in b) b[key] = follow(b[key], goal[key], 9, dt);
      }

      if (this.autoBlink && goal.eyes > 0.24 && t >= this.nextBlink) this.blink();
      const open = this.autoBlink ? aperture(t - this.lastBlink) : 1;
      const reaction = t - this.lastTap;
      const smilePulse = smooth(0.05, 0.38, reaction) * (1 - smooth(0.65, 1.65, reaction));
      const bow = t - this.bowStart;
      const nod = smooth(0, 0.5, bow) * (1 - smooth(0.6, 1.56, bow));
      f.smile = mix(a.smile, 1, smilePulse * 0.72 * (1 - a.stern));
      f.stern = a.stern;
      f.blush = a.blush;
      f.eyes = a.eyes * open;
      const speaking = this.mic ?? (this.talking ? voice(t - this.voiceStart) : goal.mouth);
      f.mouth = follow(f.mouth, speaking, speaking > f.mouth ? 27 : 21, dt);

      // The eyes acquire a target first. Idle glances resume after pointer inactivity.
      if (t > this.glance.until) {
        this.glance = {
          x: this.random() * 0.34 - 0.17,
          y: this.random() * 0.19 - 0.095,
          until: t + 1.65 + this.random() * 2.3
        };
      }
      const pointer = this.pointer;
      const live = this.tracking && pointer.until > t;
      this.lookWeight = follow(this.lookWeight, live ? 1 : 0, live ? 24 : 3, dt);
      const lookX = mix(this.glance.x, pointer.x, this.lookWeight);
      const lookY = mix(this.glance.y, pointer.y, this.lookWeight);
      f.gazeX = follow(f.gazeX, clamp(lookX + a.blush * 0.49, -1, 1), 29, dt);
      f.gazeY = follow(f.gazeY, clamp(lookY + a.blush * 0.2, -1, 1), 26, dt);

      const phase = t * 1.54 + 0.22 * Math.sin(t * 0.75);
      f.breath = (Math.sin(phase) + 0.1 * Math.sin(2 * phase)) * goal.breath;
      const oldYaw = f.yaw, oldRoll = f.roll;
      const idle = Math.sin(t * 0.86) * 0.11 + Math.sin(t * 0.37) * 0.09;
      const yaw = b.turn + idle + lookX * (0.83 - b.think * 0.56) + a.blush * 0.15;
      const pitch = a.nod + lookY * 0.69 + Math.sin(t * 0.93 + 0.2) * 0.086 + nod * 0.88
        + 0.24 * smilePulse + f.mouth * 0.085;
      f.yaw = follow(f.yaw, clamp(yaw, -1, 1), 7, dt);
      f.pitch = follow(f.pitch, clamp(pitch, -1, 1), 6.5, dt);
      f.roll = follow(f.roll, f.yaw * 4.1 + Math.sin(t * 0.69) * 1.05 + a.tilt + b.poseTilt + nod * 1.8, 5.8, dt);
      f.lean = follow(f.lean || 0, b.lean + f.yaw * 1.45 + Math.sin(t * 0.72) * 0.34, 5.6, dt);
      f.shift = f.lean * 2.15 + idle * 9;
      f.lift = nod * 12;
      const talk = this.talking || this.mic !== null ? 1 : 0;
      f.armL = b.armL + 0.78 * f.breath + Math.sin(t * 1.94) * talk * 0.95;
      f.armR = b.armR + 0.62 * f.breath + Math.sin(t * 1.94 + 1.6) * talk * 1.3;
      f.elbowL = b.elbowL + talk * Math.sin(t * 2.4) * 1.35;
      f.elbowR = b.elbowR + talk * Math.sin(t * 2.1 + 0.5) * 1.87;
      for (const side of ['L','R']) {
        for (const prop of ['wrist','length','palm','fan','curl','profile']) f[prop + side] = b[prop + side];
        f['flex' + side] = Math.sin(phase + (side === 'L' ? 0.9 : 0)) * 0.48;
      }
      f.think = b.think;

      const gust = (Math.sin(2.1 * t) * 0.66 + Math.sin(3.27 * t + 1.3) * 0.24 + Math.sin(0.92 * t) * 0.5) * b.wind;
      const inertia = dt ? (oldYaw - f.yaw) / dt * 2.4 + (oldRoll - f.roll) / dt * 0.28 : 0;
      f.fringe = this.lag('fringe', gust * 1.42 + inertia * 0.27 - f.roll * 0.12, 12, 0.51, dt);
      f.lockL = this.lag('lockL', 6 * gust + inertia * 0.84 + f.roll * 1.4, 8.9, 0.42, dt);
      f.lockR = this.lag('lockR', 5 * gust + inertia * 0.94 + f.roll * 1.4, 7.8, 0.46, dt);
      f.tail = this.lag('tail', gust * 17 + inertia * 1.9 - f.yaw * 9, 4.8, 0.49, dt);
      f.tip = this.lag('tip', f.tail * 0.75 + gust * 7, 3.8, 0.54, dt);
      f.hem = this.lag('hem', gust * 7 + f.lean * 0.55, 4.2, 0.62, dt);
      for (const side of ['L', 'R']) {
        const inertial = (goal['arm' + side] - b['arm' + side]) - (goal['elbow' + side] - b['elbow' + side]);
        f['cuff' + side] = this.lag('cuff' + side, gust * 5 + (side === 'L' ? 1 : -1) * clamp(inertial, -25, 25) * 0.76, 8, 0.48, dt);
      }
      return f;
    }
  }
  window.Morgan = { clamp, mix, smooth, rad, follow, faces, poses, Motion };
})();
