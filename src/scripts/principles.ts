/**
 * Integrity page: each of the eight principles as a symbolic glass demo
 * (sealed raw data, honest error bars, the whole population, traceable pipeline,
 * self-scrutiny, the 3Rs, shared credit, speaking up). One WebGL canvas, one
 * scene per principle, switched as the visitor scrolls. Illustrative only.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { gsap } from 'gsap';

const motionOK = () =>
  document.documentElement.dataset.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

type Scene = { group: THREE.Group; update: (t: number) => void; accent: string };

/* ---------------- materials ---------------- */
const glass = (tint: string, o: Partial<THREE.MeshPhysicalMaterialParameters> = {}) =>
  new THREE.MeshPhysicalMaterial({
    color: tint, transmission: 1, thickness: 0.9, roughness: 0.05, ior: 1.5, metalness: 0,
    clearcoat: 1, clearcoatRoughness: 0.04, iridescence: 0.35, iridescenceIOR: 1.3,
    attenuationColor: new THREE.Color(tint), attenuationDistance: 1.6, envMapIntensity: 1.3, ...o,
  });
const solid = (c: string, o: Partial<THREE.MeshStandardMaterialParameters> = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: 0.35, metalness: 0, ...o });
const glowMats: THREE.ShaderMaterial[] = [];
const glow = (c: string, strength = 1) => {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(c) }, uTime: { value: 0 }, uK: { value: strength } },
    vertexShader: `varying vec3 vN; varying vec3 vV; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uColor; uniform float uTime; uniform float uK; varying vec3 vN; varying vec3 vV;
      void main(){ float f = pow(1. - abs(dot(normalize(vN), normalize(vV))), 1.6); float p = .75 + .25*sin(uTime*3.);
        gl_FragColor = vec4(uColor*(.6+1.4*f)*p*uK, .55+.45*f); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });
  glowMats.push(m);
  return m;
};
// opaque self-lit colour: stays visible through transmission glass (transparent objects are not refracted)
const lit = (c: string, k = 1.6) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o;
};

/* ---------------- symbolic scenes ---------------- */
const bob = (o: THREE.Object3D, base: number, t: number, amp = 0.05, sp = 2, ph = 0) => { o.position.y = base + Math.sin(t * sp + ph) * amp; };
const ease = (x: number) => x * x * (3 - 2 * x);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
let seedN = 3;
const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
const dummy = new THREE.Object3D();

// a calcium-like trace as a curve (spikes with exponential decay)
function traceCurve(w: number, h: number, z = 0) {
  const pts: THREE.Vector3[] = [];
  const spikes = [0.12, 0.31, 0.38, 0.62, 0.84];
  for (let i = 0; i <= 160; i++) {
    const u = i / 160; let y = 0;
    for (const s of spikes) if (u >= s) y += Math.exp(-(u - s) * 26) * (s === 0.38 ? 0.7 : 1);
    pts.push(new THREE.Vector3((u - 0.5) * w, (y * 0.55 - 0.25) * h, z));
  }
  return new THREE.CatmullRomCurve3(pts);
}

/** I — The raw recording sealed in glass; particles approach and are turned away. */
function sceneSacred(): Scene {
  const g = new THREE.Group();
  const vessel = mesh(new RoundedBoxGeometry(2.1, 1.3, 1.0, 6, 0.18), glass('#bfefff', { thickness: 1.4, iridescence: 0.5 }), 0, 0, 0);
  g.add(vessel);
  const trace = mesh(new THREE.TubeGeometry(traceCurve(1.7, 1.1), 260, 0.024, 8), lit('#5fd3c6'));
  vessel.add(trace);
  const N = 140;
  const dirs = Array.from({ length: N }, () => { const v = new THREE.Vector3(rnd() * 2 - 1, (rnd() * 2 - 1) * 0.7, rnd() * 2 - 1).normalize(); return { v, ph: rnd() * 10, sp: 0.4 + rnd() * 0.5 }; });
  const pos = new Float32Array(N * 3);
  const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const parts = new THREE.Points(pg, new THREE.PointsMaterial({ color: '#ffb36b', size: 0.065, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(parts);
  const shell = mesh(new THREE.SphereGeometry(1.42, 64, 40), glow('#5fd3c6', 0.18)); shell.scale.set(1.2, 0.85, 0.85); g.add(shell);
  return {
    group: g, accent: '#5fd3c6',
    update(t) {
      vessel.rotation.y = Math.sin(t * 0.3) * 0.5; vessel.rotation.x = Math.sin(t * 0.21) * 0.12;
      dirs.forEach((d, i) => {
        const r = 1.55 + Math.abs(Math.sin(t * d.sp + d.ph)) * 1.2; // they come close, never through
        pos[i * 3] = d.v.x * r * 1.25; pos[i * 3 + 1] = d.v.y * r; pos[i * 3 + 2] = d.v.z * r * 0.8;
      });
      pg.attributes.position.needsUpdate = true;
    },
  };
}

/** II — Honest scatter with error bars; red "tidy" copies slide onto a perfect line, then dissolve. */
function sceneHonesty(): Scene {
  const g = new THREE.Group();
  const n = 12, pts = Array.from({ length: n }, (_, i) => {
    const x = -1.9 + i * (3.8 / (n - 1)); const e = 0.12 + rnd() * 0.22;
    return { x, y: x * 0.28 + (rnd() - 0.5) * 0.75 - 0.1, e, line: x * 0.42 - 0.1 };
  });
  const gm = glass('#bff7e0'), bar = solid('#cfe9e3', { roughness: 0.5 });
  for (const p of pts) {
    g.add(mesh(new THREE.SphereGeometry(0.075, 24, 16), gm, p.x, p.y, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.007, 0.007, p.e * 2, 6), bar, p.x, p.y, 0));
    for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.07, 0.01, 0.01), bar, p.x, p.y + p.e * s, 0));
  }
  // honest fit with a wide confidence band
  const band = new THREE.Shape(); band.moveTo(-2.1, -2.1 * 0.28 - 0.1 - 0.42);
  band.lineTo(2.1, 2.1 * 0.28 - 0.1 - 0.42); band.lineTo(2.1, 2.1 * 0.28 - 0.1 + 0.42); band.lineTo(-2.1, -2.1 * 0.28 - 0.1 + 0.42);
  g.add(mesh(new THREE.ShapeGeometry(band), new THREE.MeshBasicMaterial({ color: '#5fd3c6', transparent: true, opacity: 0.09, depthWrite: false }), 0, 0, -0.05));
  const fit = mesh(new THREE.BoxGeometry(4.3, 0.012, 0.012), glow('#5fd3c6', 1.2), 0, -0.1, -0.02); fit.rotation.z = Math.atan(0.28); g.add(fit);
  // the tidy fiction
  const redMat = new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff3a1c', emissiveIntensity: 0.6, transparent: true, opacity: 0 });
  const ghosts = pts.map((p) => { const m = mesh(new THREE.SphereGeometry(0.07, 18, 12), redMat, p.x, p.y, 0.05); g.add(m); return m; });
  const ghostLine = mesh(new THREE.BoxGeometry(4.3, 0.014, 0.014), redMat, 0, -0.1, 0.05); ghostLine.rotation.z = Math.atan(0.42); g.add(ghostLine);
  return {
    group: g, accent: '#8ff0c5',
    update(t) {
      const ph = (t % 7) / 7;
      const k = ph < 0.25 ? 0 : ph < 0.45 ? ease((ph - 0.25) / 0.2) : ph < 0.7 ? 1 : 1;
      const fade = ph < 0.25 ? 0 : ph < 0.35 ? (ph - 0.25) / 0.1 : ph < 0.7 ? 1 : 1 - clamp01((ph - 0.7) / 0.15);
      redMat.opacity = fade * 0.9;
      ghosts.forEach((m, i) => { const p = pts[i]; m.position.y = p.y + (p.line - p.y) * k; m.scale.setScalar(1 - clamp01((ph - 0.7) / 0.15) * 0.6); });
      g.rotation.y = Math.sin(t * 0.25) * 0.15;
    },
  };
}

/** III — A crop frame around two convenient cells opens until the whole population is in view. */
function sceneWhole(): Scene {
  const g = new THREE.Group();
  const cols = 13, rows = 7, sx = 0.3, sy = 0.3, N = cols * rows;
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 20, 14), glass('#ffffff', { thickness: 0.4 }), N);
  const palette = ['#7fe7dc', '#9be8ff', '#8ff0c5', '#c9b6ff', '#ffc2d4'].map((c) => new THREE.Color(c));
  const cells = Array.from({ length: N }, (_, i) => {
    const c = i % cols, r = Math.floor(i / cols);
    const x = (c - (cols - 1) / 2) * sx + (rnd() - 0.5) * 0.08, y = (r - (rows - 1) / 2) * sy + (rnd() - 0.5) * 0.08 - 0.1;
    inst.setColorAt(i, palette[Math.floor(rnd() * palette.length)]);
    return { x, y, s: 0.7 + rnd() * 0.6, ph: rnd() * 6 };
  });
  g.add(inst);
  const fm = glow('#fff1c7', 1.4);
  const edges = [0, 1, 2, 3].map(() => { const m = mesh(new THREE.BoxGeometry(1, 0.02, 0.02), fm); g.add(m); return m; });
  const focus = { x: cells[3 * cols + 9].x + 0.15, y: cells[3 * cols + 9].y };
  return {
    group: g, accent: '#c9b6ff',
    update(t) {
      const ph = (t % 8) / 8;
      const k = ph < 0.3 ? 0 : ph < 0.55 ? ease((ph - 0.3) / 0.25) : ph < 0.9 ? 1 : 1 - ease((ph - 0.9) / 0.1);
      const w = 0.75 + (cols * sx + 0.2 - 0.75) * k, h = 0.45 + (rows * sy + 0.2 - 0.45) * k;
      const cx = focus.x * (1 - k), cy = focus.y * (1 - k) + -0.1 * k;
      const [top, bot, lef, rig] = edges;
      top.position.set(cx, cy + h / 2, 0.15); top.scale.x = w;
      bot.position.set(cx, cy - h / 2, 0.15); bot.scale.x = w;
      lef.position.set(cx - w / 2, cy, 0.15); lef.rotation.z = Math.PI / 2; lef.scale.x = h;
      rig.position.set(cx + w / 2, cy, 0.15); rig.rotation.z = Math.PI / 2; rig.scale.x = h;
      cells.forEach((c, i) => {
        const inside = Math.abs(c.x - cx) < w / 2 && Math.abs(c.y - cy) < h / 2;
        const sc = (inside ? 1 : 0.35) * c.s * (1 + Math.sin(t * 2 + c.ph) * 0.05);
        dummy.position.set(c.x, c.y, 0); dummy.scale.setScalar(sc); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
      });
      inst.instanceMatrix.needsUpdate = true;
      g.rotation.y = Math.sin(t * 0.2) * 0.12;
    },
  };
}

/** IV — Raw file → versioned steps → figure; pulses run forward to build and backward to verify. */
function sceneTrace(): Scene {
  const g = new THREE.Group();
  const raw = mesh(new RoundedBoxGeometry(0.6, 0.6, 0.6, 4, 0.08), glass('#9be8ff', { thickness: 1 }), -2.0, 0, 0); g.add(raw);
  raw.add(mesh(new THREE.TubeGeometry(traceCurve(0.45, 0.35), 80, 0.014, 6), lit('#5fd3c6')));
  const mids = [[-0.75, 0.6], [-0.75, -0.6], [0.5, 0.35], [0.5, -0.45]].map(([x, y]) => {
    const m = mesh(new THREE.OctahedronGeometry(0.2, 0), glass('#d6f5ff', { thickness: 0.6 }), x, y, 0); g.add(m); return m;
  });
  const fig = mesh(new RoundedBoxGeometry(0.85, 0.7, 0.06, 3, 0.03), glass('#e9f1f3', { thickness: 0.2 }), 1.95, 0, 0); g.add(fig);
  [0.22, 0.42, 0.3].forEach((h, i) => fig.add(mesh(new THREE.BoxGeometry(0.14, h, 0.03), lit('#5fd3c6'), -0.2 + i * 0.2, -0.27 + h / 2, 0.04)));
  const links: [THREE.Object3D, THREE.Object3D][] = [[raw, mids[0]], [raw, mids[1]], [mids[0], mids[2]], [mids[1], mids[3]], [mids[0], mids[3]], [mids[2], fig], [mids[3], fig]];
  const curves = links.map(([a, b]) => {
    const p0 = a.position.clone(), p1 = b.position.clone(), m = p0.clone().lerp(p1, 0.5); m.z = 0.25;
    const c = new THREE.QuadraticBezierCurve3(p0, m, p1);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 30, 0.012, 6), glow('#7fb9c9', 0.6)));
    return c;
  });
  const fw = curves.map(() => { const m = mesh(new THREE.SphereGeometry(0.05, 14, 10), glow('#9dfff0', 2)); g.add(m); return m; });
  const bw = curves.map(() => { const m = mesh(new THREE.SphereGeometry(0.04, 14, 10), glow('#ffd27a', 2)); g.add(m); return m; });
  return {
    group: g, accent: '#9be8ff',
    update(t) {
      curves.forEach((c, i) => {
        const u = (t * 0.45 + i * 0.13) % 1; fw[i].position.copy(c.getPoint(u));
        const v = 1 - ((t * 0.3 + i * 0.29 + 0.5) % 1); bw[i].position.copy(c.getPoint(v));
      });
      raw.rotation.y = t * 0.3; mids.forEach((m, i) => { m.rotation.y = t * 0.8 + i; });
      g.rotation.y = Math.sin(t * 0.25) * 0.18;
    },
  };
}

/** V — A lens sweeps our own results; the one wrong point is found and corrected. */
function sceneDoubt(): Scene {
  const g = new THREE.Group();
  const N = 70, pts = Array.from({ length: N }, () => ({ x: (rnd() - 0.5) * 4, y: (rnd() - 0.5) * 2.2 - 0.05 }));
  const bad = 41; const badTrue = { x: pts[bad].x, y: pts[bad].y }; const badWrong = { x: badTrue.x + 0.05, y: badTrue.y + 0.55 };
  const gm = lit('#7fe7dc', 1.2);
  const dots = pts.map((p, i) => { if (i === bad) return null; const m = mesh(new THREE.SphereGeometry(0.045, 12, 8), gm, p.x, p.y, 0); g.add(m); return m; });
  const errMat = new THREE.MeshStandardMaterial({ color: '#ff5a3c', emissive: '#ff3a1c', emissiveIntensity: 0.8 });
  const okMat = new THREE.MeshStandardMaterial({ color: '#7fe7dc', emissive: '#5fd3c6', emissiveIntensity: 0.8 });
  const badDot = mesh(new THREE.SphereGeometry(0.055, 16, 10), okMat, badWrong.x, badWrong.y, 0); g.add(badDot);
  const ring = mesh(new THREE.TorusGeometry(0.13, 0.012, 8, 40), glow('#ff6b4a', 1.6), badWrong.x, badWrong.y, 0.02); g.add(ring);
  const lens = new THREE.Group(); g.add(lens);
  const disc = mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 64), glass('#ffffff', { ior: 1.8, thickness: 1.8, iridescence: 0.15 })); disc.rotation.x = Math.PI / 2; lens.add(disc);
  lens.add(mesh(new THREE.TorusGeometry(0.57, 0.025, 12, 80), solid('#9fb8c2', { metalness: 1, roughness: 0.2 })));
  lens.position.z = 0.6;
  return {
    group: g, accent: '#ffb59a',
    update(t) {
      const ph = (t % 9) / 9;
      // lissajous sweep that arrives at the error around ph ≈ .45
      const sweep = Math.min(ph / 0.45, 1);
      const lx = sweep < 1 ? Math.sin(sweep * Math.PI * 2.2) * 1.6 * (1 - sweep) + badWrong.x * sweep : badWrong.x;
      const ly = sweep < 1 ? Math.cos(sweep * Math.PI * 3.1) * 0.8 * (1 - sweep) + badWrong.y * sweep : badWrong.y;
      lens.position.x = ph < 0.85 ? lx : badWrong.x + (ph - 0.85) / 0.15 * 2.5; lens.position.y = ly;
      const found = ph > 0.45 && ph < 0.92;
      const fix = clamp01((ph - 0.6) / 0.15);
      badDot.material = found && fix < 1 ? errMat : okMat;
      badDot.position.set(badWrong.x + (badTrue.x - badWrong.x) * ease(fix), badWrong.y + (badTrue.y - badWrong.y) * ease(fix), 0);
      ring.visible = found && fix < 1; ring.scale.setScalar(1 + Math.sin(t * 8) * 0.15);
      if (ph < 0.05) { badDot.position.set(badWrong.x, badWrong.y, 0); }
      dots.forEach((d, i) => d && (d.position.y = pts[i].y + Math.sin(t * 1.3 + i) * 0.01));
    },
  };
}

/** VI — The 3Rs (Replace, Reduce, Refine) as three interlocked rings around a single light. */
function sceneAnimals(): Scene {
  const g = new THREE.Group();
  const tints = ['#7fe7dc', '#9bb8ff', '#ff9fc0'];
  const rings = tints.map((c, i) => {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const r = mesh(new THREE.TorusGeometry(0.72, 0.075, 32, 120), glass(c, { thickness: 0.7, iridescence: 0.6 }), Math.cos(a) * 0.42, Math.sin(a) * 0.42 - 0.05, 0);
    r.rotation.set(0.35 * Math.cos(a), 0.35 * Math.sin(a), 0); g.add(r); return r;
  });
  const core = mesh(new THREE.SphereGeometry(0.13, 32, 20), glow('#fff1c7', 1.6), 0, -0.05, 0); g.add(core);
  const halo = mesh(new THREE.SphereGeometry(0.26, 32, 20), glow('#fff1c7', 0.35), 0, -0.05, 0); g.add(halo);
  return {
    group: g, accent: '#ff9fc0',
    update(t) {
      g.rotation.y = t * 0.25; g.rotation.x = Math.sin(t * 0.2) * 0.2;
      rings.forEach((r, i) => { r.rotation.z = t * 0.2 * (i % 2 ? -1 : 1); });
      const b = 1 + Math.sin(t * 1.6) * 0.08; core.scale.setScalar(b); halo.scale.setScalar(b * (1 + Math.sin(t * 1.6) * 0.1));
    },
  };
}

/** VII — Every contributor is an equal node wired to the result; a light reaches each in turn. */
function sceneCredit(): Scene {
  const g = new THREE.Group();
  const paper = mesh(new RoundedBoxGeometry(0.7, 0.9, 0.08, 3, 0.03), glass('#ffffff', { thickness: 0.3 }), 0, 0, 0); g.add(paper);
  for (let i = 0; i < 5; i++) paper.add(mesh(new THREE.BoxGeometry(i === 0 ? 0.45 : 0.5 - (i % 2) * 0.12, 0.025, 0.02), lit('#cfe9e3', 1), -0.03, 0.28 - i * 0.12, 0.05));
  const n = 9, R = 1.45;
  const nm = Array.from({ length: n }, () => glow('#ffc98a', 0.5));
  const nodes = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2; const p = new THREE.Vector3(Math.cos(a) * R * 1.25, Math.sin(a) * R * 0.72, Math.sin(a * 2) * 0.2);
    const s = mesh(new THREE.SphereGeometry(0.11, 24, 16), glass('#ffd9a8', { thickness: 0.5 }), p.x, p.y, p.z); g.add(s);
    const core = mesh(new THREE.SphereGeometry(0.05, 12, 8), nm[i]); s.add(core);
    const curve = new THREE.LineCurve3(p, new THREE.Vector3(0, 0, 0));
    g.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 2, 0.008, 6), glow('#ffc98a', 0.35)));
    return s;
  });
  return {
    group: g, accent: '#ffc98a',
    update(t) {
      const cur = (t * 1.2) % n;
      nodes.forEach((s, i) => { const d = Math.min(Math.abs(cur - i), n - Math.abs(cur - i)); const k = Math.max(0, 1 - d); s.scale.setScalar(1 + k * 0.35); nm[i].uniforms.uK.value = 0.5 + k * 2; });
      paper.rotation.y = Math.sin(t * 0.5) * 0.3; g.rotation.y = Math.sin(t * 0.2) * 0.2;
    },
  };
}

/** VIII — One source; a wave travels across the whole field and lifts every point it reaches. */
function sceneSpeak(): Scene {
  const g = new THREE.Group(); g.rotation.x = -0.75;
  const cols = 34, rows = 22, N = cols * rows, sp = 0.14;
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3, metalness: 0.2 }), N);
  const base = new THREE.Color('#2b5664'), hot = new THREE.Color('#ffd27a'), tmp = new THREE.Color();
  const src = { x: -1.6, y: 0.4 };
  const grid = Array.from({ length: N }, (_, i) => ({ x: ((i % cols) - (cols - 1) / 2) * sp, y: (Math.floor(i / cols) - (rows - 1) / 2) * sp }));
  g.add(inst);
  const source = mesh(new THREE.SphereGeometry(0.09, 24, 16), glow('#ffd27a', 2), src.x, src.y, 0.12); g.add(source);
  return {
    group: g, accent: '#ffd27a',
    update(t) {
      const front = ((t * 1.1) % 5.5);
      grid.forEach((p, i) => {
        const d = Math.hypot(p.x - src.x, p.y - src.y);
        const w = Math.exp(-Math.pow((d - front) * 2.6, 2)) * Math.exp(-d * 0.12);
        const lit = clamp01(1 - Math.abs(d - front) * 1.2) * 0.4 + w;
        dummy.position.set(p.x, p.y, w * 0.35); dummy.scale.setScalar(1 + w * 0.9); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
        tmp.copy(base).lerp(hot, clamp01(lit)); inst.setColorAt(i, tmp);
      });
      inst.instanceMatrix.needsUpdate = true; if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      source.scale.setScalar(1 + Math.max(0, 1 - front * 2) * 0.8);
    },
  };
}

/* ---------------- backdrop shader ---------------- */
function makeBackdrop() {
  const m = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uAccent: { value: new THREE.Color('#5fd3c6') } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform float uTime; uniform vec3 uAccent; varying vec2 vUv;
      float blob(vec2 c, float r){ return smoothstep(r, 0., distance(vUv, c)); }
      void main(){
        vec3 col = vec3(.024,.09,.12);
        col += uAccent * blob(vec2(.3+.08*sin(uTime*.21), .62+.06*cos(uTime*.17)), .42) * .55;
        col += vec3(.75,.2,.62) * blob(vec2(.75+.06*cos(uTime*.13), .35+.07*sin(uTime*.19)), .38) * .35;
        col += vec3(.95,.7,.3) * blob(vec2(.62+.05*sin(uTime*.11), .8), .25) * .22;
        vec2 gv = abs(fract(vUv*vec2(32.,20.)) - .5);
        col += vec3(.35,.8,.78) * (1. - smoothstep(0., .03, min(gv.x, gv.y))) * .05;
        float n = fract(sin(dot(vUv*800., vec2(12.9898,78.233)))*43758.5453);
        col += (n - .5) * .025;
        gl_FragColor = vec4(col, 1.);
      }`,
    depthWrite: false,
  });
  return m;
}

/* ---------------- main ---------------- */
export function initPrinciples(root: HTMLElement) {
  const stage = root.querySelector<HTMLElement>('[data-pg-stage]')!;
  const canvas = stage.querySelector<HTMLCanvasElement>('canvas')!;
  const steps = [...root.querySelectorAll<HTMLElement>('[data-pg-step]')];
  const bubble = stage.querySelector<HTMLElement>('[data-pg-bubble]')!;
  const who = bubble.querySelector<HTMLElement>('[data-pg-who]')!;
  const line = bubble.querySelector<HTMLElement>('[data-pg-line]')!;
  const dots = [...stage.querySelectorAll<HTMLElement>('[data-pg-dot]')];
  const segs = [...root.querySelectorAll<SVGElement>('[data-pg-seg]')];
  const head = stage.querySelector<HTMLElement>('[data-pg-head]');
  const kw = stage.querySelector<HTMLElement>('[data-pg-kw]'), ttl = stage.querySelector<HTMLElement>('[data-pg-title]');
  const mini = stage.querySelector<SVGTextElement>('[data-pg-mini]');
  let active = -1;

  const setText = (i: number) => {
    const s = steps[i];
    const swap = () => {
      who.textContent = s.dataset.symbol ?? ''; line.textContent = s.dataset.demo ?? '';
      if (kw) kw.textContent = s.dataset.kw ?? ''; if (ttl) ttl.textContent = s.dataset.title ?? ''; if (mini) mini.textContent = s.dataset.n ?? '';
    };
    const c = s.style.getPropertyValue('--c');
    head?.style.setProperty('--c', c); stage.style.setProperty('--c', c);
    segs.forEach((g) => g.classList.toggle('is-on', g.dataset.i === String(i)));
    if (motionOK()) gsap.timeline().to([bubble, head], { opacity: 0, duration: 0.2, onComplete: swap }).to([bubble, head], { opacity: 1, duration: 0.5, ease: 'power2.out' });
    else swap();
    dots.forEach((d, k) => d.classList.toggle('is-on', k === i));
    steps.forEach((st, k) => st.classList.toggle('is-active', k === i));
    stage.dataset.active = String(i);
  };

  let ok = true;
  try { const c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) ok = false; } catch { ok = false; }
  if ((navigator as any).connection?.saveData) ok = false;

  let switchScene = (_i: number) => {};
  if (ok) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
    const scene = new THREE.Scene();
    scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
    const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    const key = new THREE.DirectionalLight('#ffffff', 2.2); key.position.set(3, 4, 5); scene.add(key);
    const rimL = new THREE.PointLight('#5fd3c6', 8, 10); rimL.position.set(-3, 1, -1); scene.add(rimL);
    scene.add(new THREE.AmbientLight('#8fb7c4', 0.4));
    const bdMat = makeBackdrop();
    const bd = mesh(new THREE.PlaneGeometry(30, 18), bdMat, 0, 0, -4); scene.add(bd);
    const pivot = new THREE.Group(); scene.add(pivot);
    const scenes = [sceneSacred(), sceneHonesty(), sceneWhole(), sceneTrace(), sceneDoubt(), sceneAnimals(), sceneCredit(), sceneSpeak()];
    scenes.forEach((s) => { s.group.visible = false; s.group.scale.setScalar(0.001); pivot.add(s.group); s.update(0); });

    const resize = () => {
      const w = stage.clientWidth, h = stage.clientHeight; if (!w || !h) return;
      renderer.setSize(w, h, false); camera.aspect = w / h;
      // fit a 5.2 × 3.6 world box whatever the stage shape
      const fitH = 3.6 / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      const fitW = 5.2 / camera.aspect / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
      camera.position.set(0, 0.1, Math.max(fitH, fitW) + 0.8); camera.lookAt(0, 0.2, 0);
      camera.updateProjectionMatrix(); render();
    };
    let t = 0;
    const render = () => {
      for (const m of glowMats) m.uniforms.uTime.value = t;
      bdMat.uniforms.uTime.value = t;
      if (active >= 0) scenes[active].update(t);
      renderer.render(scene, camera);
    };

    let px = 0, py = 0;
    stage.addEventListener('pointermove', (e) => { const r = stage.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; });
    stage.addEventListener('pointerleave', () => { px = 0; py = 0; });

    let raf = 0, last = 0, visible = false;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; t += dt;
      pivot.rotation.y += (px * 0.35 - pivot.rotation.y) * 0.06; pivot.rotation.x += (py * 0.15 - pivot.rotation.x) * 0.06;
      render();
    };
    const start = () => { if (!raf && motionOK() && visible) { last = 0; raf = requestAnimationFrame(loop); } };
    const stop = () => { cancelAnimationFrame(raf); raf = 0; };

    switchScene = (i: number) => {
      const prev = active >= 0 ? scenes[active] : null; const next = scenes[i];
      const accent = new THREE.Color(next.accent);
      if (motionOK()) {
        if (prev) gsap.to(prev.group.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: 'power2.in', onComplete: () => { prev.group.visible = false; } });
        if (prev) gsap.to(prev.group.rotation, { y: '+=0.8', duration: 0.35 });
        next.group.visible = true; next.group.rotation.y = -0.8;
        gsap.fromTo(next.group.scale, { x: 0.001, y: 0.001, z: 0.001 }, { x: 1, y: 1, z: 1, duration: 0.8, delay: prev ? 0.25 : 0, ease: 'power3.out' });
        gsap.to(next.group.rotation, { y: 0, duration: 0.9, delay: prev ? 0.25 : 0, ease: 'power3.out' });
        gsap.to(bdMat.uniforms.uAccent.value, { r: accent.r, g: accent.g, b: accent.b, duration: 0.8 });
        rimL.color.copy(accent);
      } else {
        if (prev) { prev.group.visible = false; prev.group.scale.setScalar(0.001); }
        next.group.visible = true; next.group.scale.setScalar(1); next.group.rotation.y = 0;
        bdMat.uniforms.uAccent.value.copy(accent); rimL.color.copy(accent);
      }
      active = i;
      if (!raf) { t = 1.2; render(); }
    };

    new ResizeObserver(resize).observe(stage);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }, { rootMargin: '100px' }).observe(stage);
    new MutationObserver(() => { motionOK() ? start() : (stop(), render()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    stage.classList.add('is-3d');
    resize();
  }

  const activate = (i: number) => { if (i === active || i < 0) return; switchScene(i); if (!ok) active = i; setText(i); };
  const io = new IntersectionObserver((es) => {
    for (const e of es) if (e.isIntersecting) activate(steps.indexOf(e.target as HTMLElement));
  }, { rootMargin: matchMedia('(max-width: 899px)').matches ? '-70% 0px -22% 0px' : '-45% 0px -45% 0px' });
  steps.forEach((s) => io.observe(s));
  const jump = (k: number) => steps[k].scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: matchMedia('(max-width: 899px)').matches ? 'end' : 'center' });
  root.querySelectorAll<HTMLElement>('[data-pg-jump], [data-pg-seg]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); jump(+(a.dataset.pgJump ?? a.dataset.i ?? 0)); }));
  dots.forEach((d, k) => d.addEventListener('click', () => steps[k].scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: matchMedia('(max-width: 899px)').matches ? 'end' : 'center' })));
  activate(0);
}
