// Shared-vertex texture grids. Adjacent triangles agree on every edge, including
// the inside of a bent elbow. Model coordinates are in the original 864 x 1152 space.
(() => {
  'use strict';

  function createGrid(part, step) {
    const nx = Math.ceil(part.w / step);
    const ny = Math.ceil(part.h / step);
    const data = new Float32Array((nx + 1) * (ny + 1) * 4);
    const indices = new Uint16Array(nx * ny * 6);
    let i = 0, j = 0;
    for (let row = 0; row <= ny; row++) {
      for (let col = 0; col <= nx; col++) {
        const k = i / 4;
        data[i + 2] = col / nx;
        data[i + 3] = row / ny;
        if (row < ny && col < nx) {
          indices[j++] = k;
          indices[j++] = k + 1;
          indices[j++] = k + nx + 1;
          indices[j++] = k + nx + 1;
          indices[j++] = k + 1;
          indices[j++] = k + nx + 2;
        }
        i += 4;
      }
    }
    return { ...part, data, indices, nx, ny };
  }

  function bindProgram(gl) {
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, `
      attribute vec4 vertex;
      uniform vec4 view;
      varying vec2 uv;
      void main() {
        gl_Position = vec4(vertex.xy * view.xy + view.zw, 0., 1.);
        uv = vertex.zw;
      }`);
    attach(gl.FRAGMENT_SHADER, `
      precision mediump float;
      varying vec2 uv;
      uniform sampler2D atlas;
      void main() { gl_FragColor = texture2D(atlas, uv); }`);
    gl.bindAttribLocation(program, 0, 'vertex');
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.enableVertexAttribArray(0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    return gl.getUniformLocation(program, 'view');
  }

  class Renderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.grids = [];
      const opts = { alpha: true, antialias: false, depth: false, preserveDrawingBuffer: true };
      this.gl = canvas.getContext('webgl2', opts) || canvas.getContext('webgl', opts);
      if (this.gl) {
        this.initialize();
        canvas.addEventListener('webglcontextlost', ev => ev.preventDefault());
        canvas.addEventListener('webglcontextrestored', () => {
          this.initialize();
          this.redraw?.();
        });
      } else {
        this.ctx = canvas.getContext('2d');
      }
    }

    initialize() {
      this.view = bindProgram(this.gl);
      for (const grid of this.grids) this.upload(grid);
    }

    upload(grid) {
      const gl = this.gl;
      grid.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, grid.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, grid.image);
      if (!grid.paint && gl.generateMipmap && gl.texStorage2D) {
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      }
      grid.vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, grid.vbo);
      gl.bufferData(gl.ARRAY_BUFFER, grid.data.byteLength, gl.DYNAMIC_DRAW);
      grid.ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, grid.indices, gl.STATIC_DRAW);
    }

    add(part, step = 18) {
      const grid = createGrid(part, this.gl ? step : Math.max(42, step * 6));
      this.grids.push(grid);
      if (this.gl) this.upload(grid);
      return grid;
    }

    begin(scale, dx, dy) {
      const { gl, canvas, ctx } = this;
      const w = canvas.width, h = canvas.height;
      if (!gl) {
        ctx.resetTransform();
        ctx.clearRect(0, 0, w, h);
        ctx.setTransform(scale, 0, 0, scale, dx, dy);
        return;
      }
      gl.viewport(0, 0, w, h);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4f(this.view, 2 * scale / w, -2 * scale / h, 2 * dx / w - 1, 1 - 2 * dy / h);
    }

    draw(grid, deform) {
      const { data, x, y, w, h } = grid;
      const point = { x: 0, y: 0 };
      for (let i = 0; i < data.length; i += 4) {
        deform(x + w * data[i + 2], y + h * data[i + 3], point);
        data[i] = point.x;
        data[i + 1] = point.y;
      }
      const gl = this.gl;
      if (!gl) return this.canvasGrid(grid);
      gl.bindTexture(gl.TEXTURE_2D, grid.texture);
      if (grid.paint) {
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, grid.image);
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, grid.vbo);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, data);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 16, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, grid.ibo);
      gl.drawElements(gl.TRIANGLES, grid.indices.length, gl.UNSIGNED_SHORT, 0);
    }

    // Canvas2D fallback for browsers with GPU acceleration disabled. The grid
    // uses right triangles in texture space, so the two basis vectors suffice.
    canvasGrid(grid) {
      const { image, data, indices, nx, ny } = grid;
      const ctx = this.ctx;
      const dx = image.width / nx, dy = image.height / ny;
      for (let k = 0; k < indices.length; k += 3) {
        const rev = k % 6 !== 0;
        const a = indices[k + (rev ? 2 : 0)] * 4;
        const b = indices[k + (rev ? 0 : 1)] * 4;
        const c = indices[k + (rev ? 1 : 2)] * 4;
        const sign = rev ? -1 : 1;
        const u = data[a + 2] * image.width, v = data[a + 3] * image.height;
        const x = data[a], y = data[a + 1];
        const pad = 0.8;
        const left = Math.max(0, u - (rev ? dx : 0) - pad);
        const top = Math.max(0, v - (rev ? dy : 0) - pad);
        const w = Math.min(image.width - left, dx + pad * 2);
        const h = Math.min(image.height - top, dy + pad * 2);
        ctx.save();
        ctx.transform((data[b] - x) / dx * sign, (data[b + 1] - y) / dx * sign,
          (data[c] - x) / dy * sign, (data[c + 1] - y) / dy * sign, x, y);
        ctx.beginPath();
        ctx.moveTo(-pad * sign, -pad * sign);
        ctx.lineTo((dx + 2 * pad) * sign, -pad * sign);
        ctx.lineTo(-pad * sign, (dy + 2 * pad) * sign);
        ctx.closePath();
        ctx.clip();
        ctx.drawImage(image, left, top, w, h, left - u, top - v, w, h);
        ctx.restore();
      }
    }
  }
  window.Morgan.Renderer = Renderer;
})();
