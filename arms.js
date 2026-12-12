// Joint coordinates use an outward-facing local x axis on either side. The
// source upper arm, forearm, wrist accessories and two sleeve panels retain
// their own pivots. One set of finger curves serves both hands.
(() => {
  'use strict';
  const { clamp, mix, smooth, rad } = window.Morgan;
  const sin = Math.sin(28.15 * rad), cos = Math.cos(28.15 * rad);
  const wrist = 246;

  function createHand(side) {
    const image = document.createElement('canvas');
    const w = 160, h = 174;
    image.width = w * 2;
    image.height = h * 2;
    const ctx = image.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 160, 64);
    const skin = ctx.createLinearGradient(-30, 31, 29, -6);
    skin.addColorStop(0, '#f7d8d1');
    skin.addColorStop(0.36, '#fff2eb');
    skin.addColorStop(0.81, '#fff7f1');
    skin.addColorStop(1, '#fceae5');
    const fingers = [
      // base x, base y, length, half-width, angle closed / open
      [-18.5, 51, 64, 7.3, -4, -17],
      [-4.4, 54, 69, 7.4, -2, -5],
      [9.1, 51, 62, 6.95, 0, 9],
      [21, 46, 48, 5.65, 5, 26]
    ];

    function finger(x, y, length, radius, angle, bend, palm, shade) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(-angle * rad);
      const r = radius, l = length;
      // Two phalangeal bends and an oval fingertip, tapered toward the nail.
      const tip = bend * 0.35 * length;
      ctx.beginPath();
      ctx.moveTo(-r, -4);
      ctx.bezierCurveTo(-r, l * 0.4, tip * 0.64 - r * 0.9, l * 0.79, tip - r * 0.72, l * 0.91);
      ctx.quadraticCurveTo(tip - r * 0.54, l, tip - 0.4, l);
      ctx.quadraticCurveTo(tip + r * 0.49, l, tip + r * 0.66, l * 0.91);
      ctx.bezierCurveTo(tip * 0.64 + r * 0.9, l * 0.79, r, l * 0.42, r, -4);
      const tone = ctx.createLinearGradient(-r, 0, r, 0);
      tone.addColorStop(0, '#edc6c4');
      tone.addColorStop(0.34, '#fbe5df');
      tone.addColorStop(0.75, '#fff4ed');
      tone.addColorStop(1, '#fff1ec');
      ctx.fillStyle = tone;
      ctx.fill();
      if (shade) {
        ctx.fillStyle = 'rgba(166,87,90,' + shade + ')';
        ctx.fill();
      }
      ctx.strokeStyle = '#795257';
      ctx.lineWidth = 1.04;
      ctx.stroke();
      ctx.save();
      ctx.clip();
      ctx.globalAlpha = (1 - palm) * 0.69 * (1 - shade);
      ctx.fillStyle = '#fff9f5';
      ctx.strokeStyle = '#e5b3ae';
      ctx.lineWidth = 0.75;
      ctx.beginPath();
      ctx.ellipse(tip * 0.89, 0.89 * l, r * 0.43, Math.min(5, l * 0.15), -bend * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(177,102,99,.24)';
      ctx.lineWidth = 0.82;
      ctx.beginPath();
      ctx.moveTo(tip * 0.42 - r * 0.75, l * 0.52);
      ctx.quadraticCurveTo(tip * 0.48 - 2, l * 0.5, tip * 0.5 + 1.5, l * 0.525);
      ctx.stroke();
      ctx.restore();
    }

    function paint(f) {
      ctx.clearRect(-80, -32, w, h);
      const palm = f['palm' + side], fan = f['fan' + side], curl = f['curl' + side];
      const flex = f['flex' + side], profile = f['profile' + side];
      const thumbAngle = -16 - 34 * fan + 7 * curl;
      finger(-18, 21, 48 - 4 * curl, 8.8, thumbAngle, -0.34 + 0.65 * curl, palm, 0.075 * profile);
      for (let i = 3; i >= 0; i--) {
        const [x, y, length, width, rest, wide] = fingers[i];
        const curled = i === 0 ? 0 : curl * (0.48 + i * 0.068);
        const angle = mix(rest, wide, fan) + flex * (i - 1.4) + profile * (7 - i * 3.3);
        const hook = 0.08 - i * 0.04 - 0.6 * curled - profile * (0.13 + 0.1 * i);
        finger(x, y, length * (1 - curled), width + profile * 0.9, angle,
          hook, palm, (profile * 0.063 + curled * 0.06) * i);
      }

      ctx.beginPath();
      ctx.moveTo(-19.7, -25);
      ctx.bezierCurveTo(-19.6, -4, -17, 1, -23.9, 18);
      ctx.quadraticCurveTo(-27.7, 26, -26.3, 37);
      ctx.lineTo(-25.8, 50.4);
      ctx.quadraticCurveTo(-6, 61, 26.6, 46.9);
      ctx.bezierCurveTo(29.9, 23, 16.7, 19, 17.8, -25);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.strokeStyle = '#765058';
      ctx.lineWidth = 1.12;
      ctx.beginPath();
      ctx.moveTo(-19.7, -25);
      ctx.bezierCurveTo(-19.6, -4, -17, 1, -23.9, 18);
      ctx.quadraticCurveTo(-25.1, 21, -26.3, 24);
      ctx.moveTo(-26.3, 36);
      ctx.lineTo(-25.8, 51);
      ctx.moveTo(26.5, 47);
      ctx.bezierCurveTo(29.9, 23, 16.7, 19, 17.8, -25);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-24, 34);
      ctx.quadraticCurveTo(-11, 33, -5, 12);
      ctx.moveTo(-16, 41);
      ctx.quadraticCurveTo(-2, 37, 18, 41);
      ctx.strokeStyle = 'rgba(184,111,111,' + (0.025 + 0.24 * palm) + ')';
      ctx.stroke();
      // Feather the seam inside the forearm, below the wrist jewellery.
      ctx.globalCompositeOperation = 'destination-out';
      const fade = ctx.createLinearGradient(0, -26, 0, -8);
      fade.addColorStop(0, '#000');
      fade.addColorStop(1, 'transparent');
      ctx.fillStyle = fade;
      ctx.fillRect(-30, -28, 60, 21);
      ctx.globalCompositeOperation = 'source-over';
    }
    return { x: -80, y: -32, w, h, image, paint };
  }

  // Split the original unbroken bell at the elbow with an overlapping round
  // cap. The wrist is cut above the source fingers, preserving the forearm.
  function prepareArm(name, ctx, w, h, x, y) {
    const dir = name.endsWith('L') ? -1 : 1;
    const px = 432 + dir * 181;
    const type = name.slice(0, -1);
    if (!['wrap', 'bell', 'fore', 'fur'].includes(type)) return;
    const pixels = ctx.getImageData(0, 0, w, h);
    const data = pixels.data;
    for (let row = 0; row < h; row++) {
      for (let col = 0; col < w; col++) {
        const index = (row * w + col) * 4 + 3;
        if (!data[index] && type !== 'bell') continue;
        const u = dir * (col + x - px), v = row + y - 690;
        const t = u * sin + v * cos;
        if (type === 'fore') data[index] *= 1 - smooth(wrist - 9, wrist + 2, t);
        const k = u * cos - v * sin;
        if (type === 'wrap' && t > 0) data[index] *= 1 - smooth(34.7, 36.8, Math.hypot(u, v));
        if (type === 'bell') {
          // Ease the fabric over the elbow. Extend only the white lining, so
          // the blue armband stays attached to the upper arm during a bend.
          if (t < 0) data[index] = 0;
          const r = Math.hypot(k, Math.min(t, 0));
          if (r < 36 && t < 40) {
            const cover = (1 - smooth(34, 36, r)) * (1 - smooth(5, 40, t));
            const shade = 237 + 15 * Math.cos(0.083 * k + t * 0.048) - 10 * smooth(22, 36, r);
            for (let j = 1; j <= 3; j++) data[index - j] = mix(data[index - j], j === 1 ? shade + 9 : shade, cover);
            data[index] = Math.max(data[index], 255 * cover);
          }
        }
        // The accessory cutouts include fragments of the original wrist outline.
        if (type === 'fur') data[index] *= smooth(179, 185, t) * (1 - smooth(260 + Math.abs(k) * 0.36, 264 + Math.abs(k) * 0.36, t));
      }
    }
    ctx.putImageData(pixels, 0, 0);
  }

  function createArm(f, side, body, face) {
    const dir = side === 'L' ? -1 : 1;
    const sx = 432 + 118 * dir, ex = 432 + 181 * dir;
    const a = f['arm' + side] * rad;
    const b = clamp(28.15 + f['arm' + side] - f['elbow' + side], -164, 169) * rad;
    const length = f['length' + side], width = 1 + 0.06 * (1 - length);
    const wx = Math.sin(b), wy = Math.cos(b);
    const dx = sx + dir * (63 * Math.cos(a) + 210 * Math.sin(a));
    const dy = 480 + 210 * Math.cos(a) - 63 * Math.sin(a);
    const gravity = smooth(0.85, 2.95, Math.abs(b));
    const elbowBend = Math.abs(f['elbow' + side]);
    const wristBend = f['wrist' + side] * rad;
    let reachX = 0, reachY = 0;
    const toward = Math.sign(b);
    const slip = (1 - 0.29 * gravity) * (1 - 0.07 * smooth(32, 106, elbowBend));

    function upper(x, y, out, cloth = false) {
      const distance = (x - sx) * dir;
      const wrap = cloth ? smooth(-4, 40, distance + Math.max(0, y - 530)) : 1;
      const angle = a * smooth(-47, 74, y - 480 + distance * 0.42) * wrap;
      const ca = Math.cos(angle), sa = Math.sin(angle);
      body(sx + dir * (distance * ca + (y - 480) * sa),
        480 + (y - 480) * ca - distance * sa, out, true);
    }

    function followWrist(t, out) {
      const weight = smooth(8, wrist, t);
      out.x += reachX * weight;
      out.y += reachY * weight;
    }

    function project(u, t, out) {
      body(dx + dir * (t * wx + u * wy), dy + t * wy - u * wx, out, true);
    }

    function fore(x, y, out, covered = false) {
      const u = dir * (x - ex), v = y - 690;
      const t = u * sin + v * cos;
      const visible = covered ? mix(0.42, 1, smooth(45, 164, t)) : 1;
      project((u * cos - v * sin) * width * visible, t * length, out);
      followWrist(t, out);
    }

    function hand(x, y, out) {
      const theta = smooth(-23, 22, y) * wristBend;
      const scale = 0.92 + 0.08 * length;
      x *= 1 - f['profile' + side] * smooth(-3, 64, y) * 0.32;
      const u = (x * Math.cos(theta) + y * Math.sin(theta)) * scale;
      const v = (y * Math.cos(theta) - x * Math.sin(theta)) * scale;
      project(u - 2.3, wrist * length + v, out);
      followWrist(wrist, out);
    }

    function bell(x, y, out) {
      const u = dir * (x - ex), v = y - 690;
      const t = u * sin + v * cos;
      const k = u * cos - v * sin;
      const fraction = clamp(t / 269);
      // Wide fabric slides down a raised arm. The lower edge hangs further
      // than the edge pulled taut along the wrist.
      const axial = t < 0 ? t : t * length * slip;
      const across = k * (1 - gravity * 0.19 * smooth(0, 209, t));
      const xDrop = gravity * 39 * toward * fraction;
      const yDrop = gravity * (85 * fraction - k * toward * 0.58 * smooth(0, 243, t));
      const drift = f['cuff' + side] * smooth(18, 260, t);
      body(dx + dir * (axial * wx + across * wy + xDrop) + drift,
        dy + axial * wy - across * wx + yDrop, out, true);
      followWrist(t * slip, out);
    }
    if (side === 'R' && f.think > 0.55) {
      // Solve the contact in model space, after the jaw, breathing and roll.
      const chin = {}, tip = {};
      face(443, 385, chin);
      hand(-24, 113, tip);
      const weight = smooth(0.55, 1, f.think);
      reachX = weight * clamp(chin.x - tip.x, -42, 42);
      reachY = weight * clamp(chin.y - tip.y, -35, 35);
    }
    return { upper, wrap: (x, y, out) => upper(x, y, out, true),
      fore, covered: (x, y, out) => fore(x, y, out, true), hand, bell };
  }

  Object.assign(window.Morgan, { createArm, prepareArm, createHand });
})();
