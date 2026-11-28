const DEG = Math.PI / 180;
const VERTEX_SRC = `
attribute vec2 a_pos;
varying vec2 v_ndc;
void main() {
  v_ndc = a_pos;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAGMENT_SRC = `
precision highp float;
varying vec2 v_ndc;
uniform sampler2D u_tex_a;
uniform sampler2D u_tex_b;
uniform float u_mix;
uniform vec3 u_right;
uniform vec3 u_up;
uniform vec3 u_forward;
uniform float u_tan_half;
uniform float u_aspect;
const float PI = 3.141592653589793;

vec3 sample_pano(sampler2D tex) {
  vec3 dir = normalize(
    u_right * (v_ndc.x * u_tan_half * u_aspect) +
    u_up * (v_ndc.y * u_tan_half) +
    u_forward
  );
  float u = 0.5 + atan(dir.x, -dir.z) / (2.0 * PI);
  float v = 0.5 - asin(clamp(dir.y, -1.0, 1.0)) / PI;
  return texture2D(tex, vec2(fract(u), clamp(v, 0.0, 1.0))).rgb;
}

void main() {
  vec3 col = sample_pano(u_tex_a);
  if (u_mix > 0.001) {
    col = mix(col, sample_pano(u_tex_b), u_mix);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl, type, src) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, src);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error(`全景着色器编译失败: ${log}`);
  }
  return shader;
}

function loadImage(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`全景图加载失败：${url}`));
    img.src = url;
  });
}

/**
 * 极简 equirectangular 全景查看器。
 * - 鼠标 / 触摸拖拽环视，滚轮或双指缩放
 * - 支持两张纹理交叉淡入，用于机位切换
 * - 热点用 yaw/pitch（度）描述，可投影为屏幕坐标
 */
export class PanoramaViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = canvas.getContext('webgl', {
      antialias: true,
      alpha: false,
      depth: false,
      powerPreference: 'high-performance',
    });
    if (!this.gl) throw new Error('当前浏览器不支持 WebGL，无法显示全景。');

    this.yaw = 0;
    this.pitch = 0;
    this.fov = 75;
    this.minFov = 32;
    this.maxFov = 100;
    this.texA = null;
    this.texB = null;
    this.mix = 0;
    this._fadeStart = 0;
    this._fadeDur = 0;
    this._token = 0;
    this._cache = new Map();
    this._pointers = new Map();
    this._drag = null;
    this._pinch = null;
    this._tapStart = null;
    this.onFrame = null;
    this.onTap = null;

    this._initGL();
    this._bindEvents();
    this._observeResize();
    this._loop();
  }

  _initGL() {
    const gl = this.gl;
    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SRC);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      throw new Error(`全景着色器链接失败: ${gl.getProgramInfoLog(program)}`);
    }
    gl.useProgram(program);
    this.program = program;

    this.loc = {
      pos: gl.getAttribLocation(program, 'a_pos'),
      texA: gl.getUniformLocation(program, 'u_tex_a'),
      texB: gl.getUniformLocation(program, 'u_tex_b'),
      mix: gl.getUniformLocation(program, 'u_mix'),
      right: gl.getUniformLocation(program, 'u_right'),
      up: gl.getUniformLocation(program, 'u_up'),
      forward: gl.getUniformLocation(program, 'u_forward'),
      tanHalf: gl.getUniformLocation(program, 'u_tan_half'),
      aspect: gl.getUniformLocation(program, 'u_aspect'),
    };

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(this.loc.pos);
    gl.vertexAttribPointer(this.loc.pos, 2, gl.FLOAT, false, 0, 0);

    gl.clearColor(0.015, 0.03, 0.05, 1);
  }

  _makeTexture(img) {
    const gl = this.gl;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
    // 2 的幂尺寸纹理可开启 REPEAT，消除真实 360 照片在接缝处的采样痕迹
    const isPow2 = (n) => n > 0 && (n & (n - 1)) === 0;
    const wrapS = isPow2(img.naturalWidth) && isPow2(img.naturalHeight)
      ? gl.REPEAT
      : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrapS);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return tex;
  }

  _image(url) {
    if (!this._cache.has(url)) {
      this._cache.set(url, loadImage(url));
    }
    return this._cache.get(url);
  }

  async preload(url) {
    try {
      await this._image(url);
    } catch (err) {
      console.warn(err);
    }
  }

  /** 切换全景。crossfade > 0 时与旧画面交叉淡入。 */
  async load(url, { crossfade = 0 } = {}) {
    const token = ++this._token;
    const img = await this._image(url);
    if (token !== this._token) return false;
    const tex = this._makeTexture(img);

    if (!this.texA) {
      this.texA = tex;
      this.texB = null;
      this.mix = 0;
    } else {
      this._commitFade();
      this.texB = tex;
      this.mix = 0;
      this._fadeStart = performance.now();
      this._fadeDur = Math.max(0, crossfade);
      if (this._fadeDur === 0) this._commitFade();
    }
    return true;
  }

  _commitFade() {
    if (this.texB) {
      if (this.texA) this.gl.deleteTexture(this.texA);
      this.texA = this.texB;
      this.texB = null;
    }
    this.mix = 0;
    this._fadeDur = 0;
  }

  get isFading() {
    return this.mix > 0 && this.mix < 1;
  }

  resetView() {
    this.yaw = 0;
    this.pitch = 0;
    this.fov = 75;
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  _observeResize() {
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.canvas);
    this.resize();
  }

  _basis() {
    const cy = Math.cos(this.yaw * DEG);
    const sy = Math.sin(this.yaw * DEG);
    const cp = Math.cos(this.pitch * DEG);
    const sp = Math.sin(this.pitch * DEG);
    const forward = [sy * cp, sp, -cy * cp];
    const right = [cy, 0, sy];
    const up = [-sy * sp, cp, cy * sp];
    return { forward, right, up };
  }

  // 把世界方向（yaw/pitch 度）投影到画布 CSS 像素坐标
  project(yaw, pitch) {
    const b = this._basis();
    const cy = Math.cos(yaw * DEG);
    const sy = Math.sin(yaw * DEG);
    const cp = Math.cos(pitch * DEG);
    const sp = Math.sin(pitch * DEG);
    const dir = [sy * cp, sp, -cy * cp];

    const dot = (a, c) => a[0] * c[0] + a[1] * c[1] + a[2] * c[2];
    const zc = dot(dir, b.forward);
    if (zc <= 0.08) return { visible: false, x: 0, y: 0 };

    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    const aspect = w / Math.max(1, h);
    const tanHalf = Math.tan((this.fov * DEG) / 2);
    const ndcX = (dot(dir, b.right) / zc) / (tanHalf * aspect);
    const ndcY = (dot(dir, b.up) / zc) / tanHalf;
    if (Math.abs(ndcX) > 1 || Math.abs(ndcY) > 1) return { visible: false, x: 0, y: 0 };

    return {
      visible: true,
      x: (ndcX + 1) * 0.5 * w,
      y: (1 - ndcY) * 0.5 * h,
    };
  }

  _bindEvents() {
    const canvas = this.canvas;

    canvas.addEventListener('pointerdown', (e) => {
      canvas.setPointerCapture(e.pointerId);
      this._pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this._pointers.size === 1) {
        this._drag = { x: e.clientX, y: e.clientY, moved: 0 };
        this._tapStart = { x: e.clientX, y: e.clientY };
        canvas.classList.add('dragging');
      } else if (this._pointers.size === 2) {
        this._drag = null;
        this._tapStart = null;
        const [a, b] = [...this._pointers.values()];
        this._pinch = {
          dist: Math.hypot(a.x - b.x, a.y - b.y),
          fov: this.fov,
        };
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      const p = this._pointers.get(e.pointerId);
      if (!p) return;
      p.x = e.clientX;
      p.y = e.clientY;

      if (this._pinch && this._pointers.size >= 2) {
        const [a, b] = [...this._pointers.values()];
        const dist = Math.hypot(a.x - b.x, a.y - b.y);
        if (dist > 0 && this._pinch.dist > 0) {
          this.fov = this._clampFov(this._pinch.fov * (this._pinch.dist / dist));
        }
        return;
      }

      if (!this._drag) return;
      const dx = e.clientX - this._drag.x;
      const dy = e.clientY - this._drag.y;
      this._drag.x = e.clientX;
      this._drag.y = e.clientY;
      this._drag.moved += Math.abs(dx) + Math.abs(dy);

      const degPerPx = this.fov / Math.max(1, canvas.clientHeight);
      this.yaw -= dx * degPerPx;
      this.pitch = Math.max(-85, Math.min(85, this.pitch + dy * degPerPx));
      if (this.yaw > 180) this.yaw -= 360;
      if (this.yaw < -180) this.yaw += 360;
    });

    const endPointer = (e) => {
      this._pointers.delete(e.pointerId);
      if (this._pointers.size === 0) {
        if (this._tapStart) {
          const dx = (e.clientX ?? this._tapStart.x) - this._tapStart.x;
          const dy = (e.clientY ?? this._tapStart.y) - this._tapStart.y;
          if (Math.hypot(dx, dy) < 6 && this._drag && this._drag.moved < 8 && this.onTap) {
            this.onTap();
          }
        }
        this._drag = null;
        this._pinch = null;
        this._tapStart = null;
        canvas.classList.remove('dragging');
      } else if (this._pointers.size === 1) {
        this._pinch = null;
        const [only] = [...this._pointers.values()];
        this._drag = { x: only.x, y: only.y, moved: 999 };
      }
    };
    canvas.addEventListener('pointerup', endPointer);
    canvas.addEventListener('pointercancel', endPointer);
    canvas.addEventListener('pointerleave', (e) => {
      if (e.pointerType === 'mouse' && e.buttons === 0) endPointer(e);
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const factor = Math.exp(e.deltaY * 0.0012);
      this.fov = this._clampFov(this.fov * factor);
    }, { passive: false });

    canvas.addEventListener('dblclick', () => {
      this.yaw = 0;
      this.pitch = 0;
    });
  }

  _clampFov(v) {
    return Math.max(this.minFov, Math.min(this.maxFov, v));
  }

  _loop = () => {
    this._raf = requestAnimationFrame(this._loop);
    this._render();
    if (this.onFrame) this.onFrame();
  };

  _render() {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (!this.texA) return;

    if (this.texB) {
      const t = this._fadeDur > 0 ? (performance.now() - this._fadeStart) / this._fadeDur : 1;
      this.mix = Math.min(1, Math.max(0, t));
      if (this.mix >= 1) this._commitFade();
    }

    const { forward, right, up } = this._basis();
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texA);
    gl.uniform1i(this.loc.texA, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.texB || this.texA);
    gl.uniform1i(this.loc.texB, 1);
    gl.uniform1f(this.loc.mix, this.mix);
    gl.uniform3fv(this.loc.right, right);
    gl.uniform3fv(this.loc.up, up);
    gl.uniform3fv(this.loc.forward, forward);
    gl.uniform1f(this.loc.tanHalf, Math.tan((this.fov * DEG) / 2));
    gl.uniform1f(this.loc.aspect, this.canvas.width / Math.max(1, this.canvas.height));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
