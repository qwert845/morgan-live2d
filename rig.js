(() => {
  'use strict';
  const { smooth, mix, clamp, rad, Renderer, createFace } = window.Morgan;
  const sides = ['L', 'R'];
  const layers = {
    tails: ['back_hair_center', 'back_hair_L', 'back_hair_R'],
    bow: ['back_bow_cap'],
    torso: ['doll_torso'],
    dress: ['cloth_bodice', 'cloth_choker'],
    spikes: ['cloth_spikes_L', 'cloth_spikes_R'],
    skin: ['face_base'],
    hair: ['side_hair_L', 'side_hair_R', 'front_bangs'],
    crown: ['crown'],
    hat: ['santa_hat'],
    santa: ['santa_torso_under', 'santa_dress', 'santa_choker']
  };
  for (const side of sides) {
    layers['arm' + side] = ['doll_upper_' + side];
    layers['fore' + side] = ['doll_fore_' + side];
    // The old crops fade out exactly at the joint. Cut the uninterrupted
    // fabric with overlapping, rounded ends so it can also bend past 90°.
    layers['wrap' + side] = ['sleeve_full_front_' + side];
    layers['bell' + side] = ['sleeve_full_back_' + side, 'sleeve_full_front_' + side];
    layers['fur' + side] = ['santa_cuff_' + side];
  }

  async function loadArt() {
    const bundle = window.MORGAN_ASSETS;
    if (!bundle) throw new Error('model.js 파일이 필요합니다.');
    const keys = new Set([...Object.values(layers).flat(), 'iris_L', 'iris_R', 'blush_royal']);
    const assets = {};
    await Promise.all([...keys].map(async key => {
      const image = new Image();
      image.src = bundle[key].dataUrl;
      await image.decode();
      assets[key] = { ...bundle[key], image };
    }));
    const result = {};
    for (const [name, list] of Object.entries(layers)) {
      result[name] = pack(name, list.map(key => assets[key]));
    }
    result.features = createFace(assets);
    for (const side of sides) result['hand' + side] = window.Morgan.createHand(side);
    return result;
  }

  // Pack overlapping cuts in local space once. Padding keeps bilinear sampling
  // away from the cropped edges. The unaltered source bundle stays reusable.
  function pack(name, parts) {
    const pad = name === 'tails' ? 40 : 2;
    const x = Math.min(...parts.map(p => p.x)) - pad;
    const bell = name.startsWith('bell');
    const y = bell ? 643 : Math.min(...parts.map(p => p.y)) - 2;
    const w = Math.max(...parts.map(p => p.x + p.w)) - x + pad;
    const h = name.startsWith('wrap') ? 733 - y : Math.max(...parts.map(p => p.y + p.h)) - y + 2;
    const image = document.createElement('canvas');
    image.width = w;
    image.height = h;
    const ctx = image.getContext('2d', { willReadFrequently: true });
    for (const p of parts) {
      // Front bangs already contain 5% of each lock down to row 312.
      if (name === 'hair' && p !== parts[2]) {
        const split = 313 - p.y;
        ctx.globalAlpha = 0.95;
        ctx.drawImage(p.image, 0, 0, p.w, split, p.x - x, p.y - y, p.w, split);
        ctx.globalAlpha = 1;
        ctx.drawImage(p.image, 0, split, p.w, p.h - split, p.x - x, 313 - y, p.w, p.h - split);
      } else {
        if (name === 'hair') ctx.globalCompositeOperation = 'lighter';
        ctx.drawImage(p.image, p.x - x, p.y - y);
      }
    }
    // The fringe extraction includes a few disconnected crown pixels.
    if (name === 'hair') ctx.clearRect(0, 0, w, 126 - y);
    if (name === 'bow') ctx.clearRect(0, 0, w, 172 - y);
    if (name === 'tails') {
      ctx.translate(-x, -y);
      // Keep the two cropped wisps on separate contours from the long locks.
      ctx.clearRect(821, 1052, 48, 103);
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#d6e9eb';
      ctx.fill(new Path2D('M6 811 Q-10 836 -25 859 Q-6 845 6 832Z'));
      ctx.fillStyle = '#d4e2e6';
      ctx.fill(new Path2D('M856 698 Q869 719 890 770 Q870 757 856 736Z'));
    }
    window.Morgan.prepareArm(name, ctx, w, h, x, y);
    refineEdges(ctx, w, h, name, x, y);
    return { x, y, w, h, image };
  }

  // Suppress the light matte along dark outlines in the extracted artwork.
  // Only sample the outermost pixels, never interior highlights or eye details.
  function refineEdges(ctx, w, h, name, x, y) {
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    const stride = w * 4;
    const offsets = [-4, 4, -stride, stride];
    // Tiny enclosed pieces of the original white backdrop survive the source
    // flood fill between the fingers and between the silvery hair strands.
    if (name === 'tails') {
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3] || d[i + 1] < 210 || d[i + 2] < 207) continue;
        const px = (i / 4) % w + x, py = Math.floor(i / stride) + y;
        const seam = (px < 314 && px > 290 && py < 387) ||
          (px > 616 + (py - 485) * 0.44 && px < 621 + (py - 485) * 0.96 && py > 486 && py < 532) ||
          (px > 795 && py > 676 && py < 728) || (px < 52 && py > 777 && py < 821);
        if (seam && d[i] > 225 && Math.abs(d[i] - d[i + 2]) < 15) d[i + 3] = 0;
      }
    }
    for (let i = stride + 4; i < d.length - stride - 4; i += 4) {
      if (!d[i + 3] || d[i] < 115) continue;
      if (d[i - 1] > 140 && d[i + 7] > 140 && d[i + 3 - stride] > 140 && d[i + 3 + stride] > 140) continue;
      let src = i, weight = 0;
      for (const off of offsets) {
        const j = i + off;
        weight += d[j + 3];
        if (d[j + 3] > 190 && d[j] < d[src]) src = j;
      }
      const tint = smooth(18, 112, d[i] - d[src]);
      if (weight < 125 || (name === 'tails' && d[i] > 241 && d[i + 2] > 241)) d[i + 3] = 0;
      if (tint > 0) {
        d[i + 3] *= 1 - 0.41 * tint;
        for (let c = 0; c < 3; c++) d[i + c] = mix(d[i + c], d[src + c], tint * 0.87);
      }
    }
    if (['crown', 'spikes', 'bow', 'foreL', 'foreR'].includes(name)) {
      const alpha = d.slice();
      for (let i = stride + 7; i < d.length - stride - 4; i += 4) {
        const mean = (alpha[i + 4] + alpha[i - 4] + alpha[i + stride] + alpha[i - stride]) / 4;
        if (d[i] > 0 && mean < 246) d[i] = mix(d[i], mean, 0.48);
      }
    }
    ctx.putImageData(img, 0, 0);
  }

  // Continue the curvature of each long lock across the source image boundary.
  function finishLock(x, y, out) {
    const left = x < 432;
    const d = left ? x : 864 - x;
    if (d >= 62) return;
    const amount = (1 - clamp(d / 62)) ** 2;
    const v = left ? (y - 981) / 65 : (y - 897) / 95;
    out.x += (left ? -6.4 : 15.8) * amount * Math.max(0, 1 - v * v);
  }

  function deformers(f) {
    const lean = f.lean * rad;
    const c = Math.cos(lean), s = Math.sin(lean);
    function body(x, y, out, arm = false) {
      const neck = (1 - smooth(357, 413, y)) * (1 - smooth(33, 69, Math.abs(x - 432)));
      x += f.yaw * 10 * neck;
      y -= neck * 6;
      const rib = arm ? 1 : 1 - smooth(506, 873, y);
      const u = (x - 432) * (1 + f.breath * 0.0045 * rib);
      const v = y - 959 + (f.lift * 0.38 - 4.3 * f.breath) * rib;
      out.x = 432 + f.shift + u * c - v * s;
      out.y = 959 + u * s + v * c;
      if (!arm) out.y = mix(out.y, y, smooth(941, 1140, y));
    }

    function gown(x, y, out) {
      const edge = smooth(78, 385, Math.abs(x - 432)) * smooth(750, 1130, y);
      body(x + edge * f.hem, y, out);
    }

    const pivot = {};
    body(432 + f.yaw * 6.4, 396 + f.pitch * 3.25 + f.lift * 0.62, pivot);
    const roll = (f.roll + f.lean) * rad;
    const ca = Math.cos(roll), sa = Math.sin(roll);
    function head(x, y, out) {
      const u = x - 432, v = y - 396;
      out.x = pivot.x + u * ca - v * sa;
      out.y = pivot.y + u * sa + v * ca;
    }

    function face(x, y, out) {
      const u = (x - 432) / 95;
      const depth = clamp(1 - u * u);
      const jaw = smooth(339, 390, y);
      const relief = depth * (1 - 0.55 * jaw) * smooth(171, 274, y);
      const dx = f.yaw * (1.6 + 11.4 * relief) - 1.8 * u * f.yaw ** 2;
      const dy = f.pitch * (1.1 + 6.5 * relief) + u * f.yaw * 0.83 + jaw * f.mouth * 2.65;
      head(x + dx, y + dy, out);
    }

    function headdress(x, y, out) {
      const dome = 1 - clamp(((x - 432) / 164) ** 2);
      const dx = f.yaw * (2.3 + dome * 5.8);
      const dy = f.pitch * (1.3 + dome * 3);
      head(x + dx, y + dy, out);
    }

    function hair(x, y, out) {
      const root = smooth(185, 306, y);
      const long = smooth(281, 487, y);
      const blend = smooth(381, 483, x);
      const side = mix(f.lockL, f.lockR, blend);
      const depth = clamp(1 - ((x - 432) / 102) ** 2);
      const curl = (1 - 2 * blend) * smooth(388, 483, y) * 8;
      const dx = curl + (side - f.fringe) * long + root * (f.fringe * (0.84 + 0.22 * Math.sin(x * 0.095)) + f.yaw * depth * 6.25);
      headdress(x + dx, y + root * depth * f.pitch * 3.9 - Math.abs(side) * long * 0.1, out);
    }

    function bow(x, y, out) {
      head(x - f.yaw * 3.8, y - f.pitch * 2.1, out);
    }

    function tails(x, y, out) {
      const length = clamp((y - 326) / 800);
      const strandWeight = smooth(0, 1, length);
      const weight = smooth(310, 732, y);
      const spread = (x - 432) / 432;
      const drag = strandWeight * (f.tail + (f.tip - f.tail) * length * 1.36);
      const bend = weight * (1 - strandWeight) * f.tail * (0.52 + spread * 0.27);
      // Hair is bound to the bow at the root. Gravity gradually takes over the roll.
      bow(x, y, out);
      const rolledX = out.x, rolledY = out.y;
      bow(x, 325, out);
      const rootX = out.x, rootY = out.y - (x - 432) * sa * 0.64;
      out.x = mix(rolledX, rootX, weight * 0.92) + drag + bend;
      out.y = mix(rolledY, rootY + y - 325, weight) + f.tip * spread * strandWeight * 0.12;
      out.y = mix(out.y, y + 1, smooth(880, 1150, y));
      finishLock(x, y, out);
    }

    const left = window.Morgan.createArm(f, 'L', body, face);
    const right = window.Morgan.createArm(f, 'R', body, face);
    return { body, gown, face, headdress, hair, bow, tails, L: left, R: right };
  }

  class Rig {
    constructor(canvas, art) {
      this.renderer = new Renderer(canvas);
      this.parts = {};
      for (const [name, part] of Object.entries(art)) {
        const step = name.startsWith('hand') ? 6 : name === 'tails' ? 9 : /^(arm|fore|wrap|bell|skin|features|hair)/.test(name) ? 10 : 20;
        this.parts[name] = this.renderer.add(part, step);
      }
    }

    render(frame, costume, view, headwear = 'auto') {
      const d = deformers(frame);
      const p = this.parts, r = this.renderer;
      p.features.paint(frame);
      r.begin(view.scale, view.x, view.y);
      r.draw(p.tails, d.tails);
      r.draw(p.bow, d.bow);
      for (const side of sides) r.draw(p['arm' + side], d[side].upper);
      if (costume === 'royal') {
        r.draw(p.torso, d.body);
        r.draw(p.dress, d.gown);
      } else {
        r.draw(p[costume], d.gown);
      }
      if (costume === 'royal') {
        for (const side of sides) r.draw(p['wrap' + side], d[side].wrap);
        r.draw(p.spikes, d.body);
      }
      r.draw(p.skin, d.face);
      r.draw(p.features, d.face);
      r.draw(p.hair, d.hair);
      const item = headwear === 'auto' ? (costume === 'santa' ? 'hat' : 'crown') : headwear;
      if (item !== 'none') r.draw(p[item], d.headdress);
      for (const side of sides) {
        const arm = d[side], hand = p['hand' + side];
        hand.paint(frame);
        r.draw(p['fore' + side], costume === 'royal' ? arm.covered : arm.fore);
        r.draw(hand, arm.hand);
        if (costume === 'royal') r.draw(p['bell' + side], arm.bell);
        if (costume === 'santa') r.draw(p['fur' + side], arm.fore);
      }
    }
  }
  Object.assign(window.Morgan, { Rig, loadArt, deformers });
})();
