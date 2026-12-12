(() => {
  'use strict';
  const { clamp, mix, smooth } = window.Morgan;

  function gradient(paint, stops) {
    for (const [at, colour] of stops) paint.addColorStop(at, colour);
    return paint;
  }

  function ellipse(ctx, x, y, rx, ry, colour) {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // The original iris is cut off at the lash line. Continue it underneath the
  // lid and clip the extracted pigment to its oval so stray lashes never travel.
  function iris(ctx, part, side, f) {
    const cx = 2.65 + side * f.gazeX * 6.4;
    const cy = 0.12 + f.gazeY * 3.8 - f.stern * 0.4;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(side, 1);
    const pigment = gradient(ctx.createLinearGradient(0, -15, 0, 14), [
      [0, '#172441'], [0.4, '#45638c'], [0.68, '#92c3e4'], [1, '#def8ff']
    ]);
    ellipse(ctx, 0, 0, 12.72, 14.88, '#354663');
    ellipse(ctx, 0, 0, 11.87, 14.05, pigment);
    ctx.clip();
    ctx.drawImage(part.image, part.x - (side === 1 ? 388.65 : 475.1), part.y - 296.25);
    const frost = gradient(ctx.createRadialGradient(0, 10, 0, 0, 10, 11.5), [
      [0, 'rgba(197,249,255,.58)'], [1, 'rgba(125,222,255,0)']
    ]);
    ellipse(ctx, 0, 9.5, 11.8, 8.8, frost);
    ellipse(ctx, 0, 0, 2.75, 3.85, 'rgba(15,39,75,.65)');
    ellipse(ctx, -0.38, 0.85, 1.1, 1.52, 'rgba(98,167,208,.51)');
    ellipse(ctx, -7.7 - f.gazeX, -4.5 - f.gazeY, 2.05, 1.68, 'rgba(255,255,255,.92)');
    ellipse(ctx, 6.3, 5.9, 0.94, 0.84, '#fff');
    ctx.restore();
  }

  // Each eye shares a single upper contour between the aperture and the lash.
  // At zero openness the two contours meet exactly, including the outer corner.
  function eye(ctx, side, part, f) {
    const left = side === 1;
    const open = smooth(0.005, 0.1, f.eyes) * clamp(f.eyes);
    const stern = f.stern;
    const closed = 5.4 - f.smile * 3;
    const outer = mix(1.25, -7.5 - 2.6 * stern, open);
    const inner = mix(3.1, 0.4 + 3.3 * stern, open);
    const topA = mix(closed + 3.8, -12.6 - stern * 2, open);
    const topB = mix(closed + 3.3, -13.2 + stern * 8.4, open);
    const botA = mix(closed + 3.8, 20.4 - f.smile * 2, open);
    const botB = mix(closed + 3.3, 17 - f.smile * 1.5, open);
    const lashThickness = 3.15 + open * 2.55 + 0.5 * stern;
    ctx.save();
    ctx.translate(left ? 386 : 478, 296);
    ctx.scale(side, 1);

    ctx.save();
    ctx.scale(1, 0.78);
    const wash = gradient(ctx.createRadialGradient(0, 0, 5, 0, 0, 28), [
      [0, 'rgba(198,125,131,.164)'], [1, 'rgba(208,141,143,0)']
    ]);
    ellipse(ctx, 0, 0, 28, 28, wash);
    ctx.restore();
    function lid() {
      ctx.moveTo(-22, outer);
      ctx.bezierCurveTo(-10.8, topA, 13.2, topB, 23, inner);
    }
    if (open > 0.005) {
      ctx.save();
      ctx.beginPath();
      lid();
      ctx.bezierCurveTo(13.2, botB, -10.8, botA, -22, outer);
      ctx.closePath();
      ctx.fillStyle = gradient(ctx.createLinearGradient(0, -10, 0, 12), [
        [0, '#bbc2d6'], [0.45, '#f8fafc'], [1, '#fffefa']
      ]);
      ctx.fill();
      ctx.clip();
      iris(ctx, part, side, f);
      ctx.beginPath();
      lid();
      ctx.strokeStyle = 'rgba(61,43,68,.18)';
      ctx.lineWidth = 7 + 3 * stern;
      ctx.stroke();
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = open;
      ctx.fillStyle = '#946769';
      const y = (outer + inner + 3 * (botA + botB)) / 8;
      ctx.beginPath();
      ctx.moveTo(-10, y - 1.2);
      ctx.quadraticCurveTo(0, y + 0.95, 11.5, y - 0.95);
      ctx.quadraticCurveTo(2, y + 2.25, -10, y - 1.2);
      ctx.fill();
      ellipse(ctx, -12.2, y - 1.65, 0.75, 0.5, '#86555c');
      ctx.restore();
    }

    // One tapered sweep, with two fine, attached lash tips.
    const ink = gradient(ctx.createLinearGradient(-26, 0, 23, 0), [
      [0, '#815457'], [0.26, '#372d3c'], [0.64, '#201e2c'], [1, '#986661']
    ]);
    ctx.fillStyle = ink;
    ctx.beginPath();
    lid();
    ctx.bezierCurveTo(15.7, topB - lashThickness * 1.18, -8, topA - lashThickness, -22, outer - 2.6);
    ctx.quadraticCurveTo(-25, outer - 2.35, -28.5, outer - 5.9);
    ctx.quadraticCurveTo(-27.6, outer - 2.4, -25.2, outer - 0.8);
    ctx.lineTo(-29, outer - 1.6);
    ctx.quadraticCurveTo(-24.6, outer + 1, -20, outer + 5.6 * open + 1);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(-16.5, outer - 6.2);
    ctx.bezierCurveTo(-5, topA - 10.6, 9.5, topB - 10.1, 19, inner - 7.5);
    ctx.bezierCurveTo(8, topB - 9.15, -5, topA - 9.3, -16.5, outer - 6.2);
    ctx.fillStyle = 'rgba(155,96,97,.53)';
    ctx.fill();

    // A single moving brow avoids carrying pixels from the bangs with the expression.
    const lift = -29 - f.smile * (left ? 2.5 : 0.5) - (1 - open) * 1.3 + 1.1 * f.mouth;
    const high = lift - 2.4 - stern * 3.5 + 2.3 * f.blush;
    const low = lift + 2.9 + stern * 7.6 - f.blush * 4.5;
    ctx.fillStyle = '#786976';
    ctx.beginPath();
    ctx.moveTo(-25, high + 1.1);
    ctx.bezierCurveTo(-10, high - 1.2, 10, high - 0.25, 25.2, low);
    ctx.bezierCurveTo(15, high + 1.68 + (low - high) * 0.14, -3, high + 0.28, -25, high + 1.1);
    ctx.fill();
    ctx.restore();
  }

  function mouth(ctx, f) {
    const open = f.mouth;
    const smile = f.smile;
    const width = 12.4 + smile * 4.9 - open * 2.4;
    const lift = 3.1 * smile - 0.9 * f.stern;
    const y = 0.56 + smile * 2.78;
    const top = y - open * 5.6;
    const bottom = y + open * 11.8;
    ctx.save();
    ctx.translate(432, 357.2);
    ctx.scale(width, 1);

    ctx.beginPath();
    ctx.moveTo(-1, -lift);
    ctx.bezierCurveTo(-0.58, top - open, 0.58, top - open, 1, -lift - smile);
    ctx.bezierCurveTo(0.5, bottom + 1.48, -0.5, bottom + 1.48, -1, -lift);
    ctx.closePath();
    ctx.fillStyle = gradient(ctx.createLinearGradient(-1, 0, 1, 0), [
      [0, '#aa7773'], [0.33, '#8e5056'], [0.53, 'rgba(142,80,86,' + (0.18 + open * 0.82) + ')'],
      [0.74, '#8e5056'], [1, '#ac7873']
    ]);
    ctx.fill();
    if (open > 0.01) {
      ctx.clip();
      ctx.fillStyle = gradient(ctx.createLinearGradient(0, top, 0, bottom), [
        [0, '#522838'], [0.47, '#8b414f'], [1, '#da8288']
      ]);
      ctx.fillRect(-1, -9, 2, 27);
      ellipse(ctx, 0, y + 9.8 * open, 0.76, 4.8 * open, '#ed9595');
      ctx.globalAlpha = smooth(0.2, 0.6, open);
      ellipse(ctx, 0, top + 0.25, 0.78, 2.55 * open, '#fff0e9');
    }
    ctx.restore();
    ellipse(ctx, 432, 361.5 + bottom * 0.62, 4.1, 0.61, 'rgba(223,148,143,.24)');
  }

  // Only this small, supersampled texture needs to be uploaded each frame.
  function createFace(assets) {
    const x = 331, y = 239, w = 202, h = 146;
    const image = document.createElement('canvas');
    const scale = 2;
    image.width = w * scale;
    image.height = h * scale;
    const ctx = image.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, -x * scale, -y * scale);
    function paint(frame) {
      ctx.clearRect(x, y, w, h);
      if (frame.blush > 0.002) {
        const blush = assets.blush_royal;
        ctx.globalAlpha = frame.blush;
        ctx.drawImage(blush.image, blush.x, blush.y);
        ctx.globalAlpha = 1;
      }
      eye(ctx, 1, assets.iris_L, frame);
      eye(ctx, -1, assets.iris_R, frame);
      mouth(ctx, frame);
    }
    return { x, y, w, h, image, paint };
  }
  window.Morgan.createFace = createFace;
})();
