/**
 * Integrity page: the eight principles as small glass scenes.
 * Cast: Pyra (a CA1 pyramidal neuron made of glass), Mo (a lab mouse) and
 * Dodgy Dot (a fabricated data point in sunglasses). One WebGL canvas, one scene
 * per principle, switched as the visitor scrolls. Illustrative only.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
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
// soft beam (alpha fades along the cone's height)
const beamMat = (c: string) => {
  const m = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(c) }, uTime: { value: 0 }, uK: { value: 1 } },
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 uColor; varying vec2 vUv; void main(){ float a = smoothstep(1.,0.,vUv.y)*.32; gl_FragColor=vec4(uColor, a); }`,
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
  });
  return m;
};

const mesh = (g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0) => {
  const o = new THREE.Mesh(g, m); o.position.set(x, y, z); return o;
};

/* ---------------- textures ---------------- */
function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d')!);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const microTex = () => canvasTex(256, 256, (c) => {
  c.fillStyle = '#04121a'; c.fillRect(0, 0, 256, 256);
  let s = 11; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {
    const x = r() * 256, y = r() * 256, rad = 6 + r() * 8;
    const g = c.createRadialGradient(x, y, 0, x, y, rad * 1.6);
    g.addColorStop(0, `rgba(77,255,154,${0.5 + r() * 0.5})`); g.addColorStop(1, 'rgba(77,255,154,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, rad * 1.6, 0, 7); c.fill();
  }
});
const rawTex = () => canvasTex(256, 256, (c) => {
  c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, 256, 256);
  c.strokeStyle = '#5fd3c6'; c.lineWidth = 3;
  for (let k = 0; k < 4; k++) {
    c.beginPath();
    for (let x = 0; x <= 256; x += 4) { const y = 150 + k * 22 + Math.sin(x * 0.09 + k) * 5 + (x % 60 < 6 ? -18 : 0); x ? c.lineTo(x, y) : c.moveTo(x, y); }
    c.stroke();
  }
  c.fillStyle = '#e9f1f3'; c.font = '700 64px ui-monospace, monospace'; c.textAlign = 'center'; c.fillText('RAW', 128, 96);
});

/* ---------------- characters ---------------- */
function makePyra(tint = '#7fe7dc') {
  const g = new THREE.Group();
  const prof = [[0, -0.55], [0.3, -0.53], [0.5, -0.42], [0.56, -0.25], [0.5, -0.02], [0.36, 0.2], [0.2, 0.42], [0.08, 0.6], [0, 0.66]]
    .map(([x, y]) => new THREE.Vector2(x, y));
  const mat = glass(tint);
  g.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 48), mat));
  const apical = new THREE.CatmullRomCurve3([new THREE.Vector3(0, 0.6, 0), new THREE.Vector3(0.06, 0.9, 0), new THREE.Vector3(-0.06, 1.12, 0.02), new THREE.Vector3(0.07, 1.32, 0)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(apical, 32, 0.035, 10), mat));
  const bulb = mesh(new THREE.SphereGeometry(0.075, 20, 16), glow('#9dfff0', 1.2), 0.07, 1.34, 0);
  g.add(bulb);
  for (const s of [-1, 1]) {
    const leg = new THREE.CatmullRomCurve3([new THREE.Vector3(0.22 * s, -0.48, 0), new THREE.Vector3(0.34 * s, -0.7, 0.05), new THREE.Vector3(0.42 * s, -0.86, 0.1)]);
    g.add(new THREE.Mesh(new THREE.TubeGeometry(leg, 12, 0.04, 8), mat));
    g.add(mesh(new THREE.SphereGeometry(0.07, 16, 12), mat, 0.42 * s, -0.88, 0.1));
  }
  const eyes = new THREE.Group(); eyes.position.set(0, 0.06, 0.47); g.add(eyes);
  const white = solid('#ffffff', { roughness: 0.15 }), black = solid('#0b1418', { roughness: 0.2 });
  const pupils: THREE.Mesh[] = [];
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.1, 20, 16), white, 0.16 * s, 0, 0);
    const p = mesh(new THREE.SphereGeometry(0.052, 16, 12), black, 0, 0, 0.07);
    e.add(p); pupils.push(p); eyes.add(e);
  }
  const mouth = mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 20, Math.PI), black, 0, -0.13, 0.5);
  mouth.rotation.z = Math.PI; g.add(mouth);
  const api = {
    group: g, bulb, mouth,
    look(x: number, y: number) { for (const p of pupils) { p.position.x = THREE.MathUtils.clamp(x, -1, 1) * 0.04; p.position.y = THREE.MathUtils.clamp(y, -1, 1) * 0.04; } },
    blink(t: number, off = 0) { const ph = (t + off) % 3.7; eyes.scale.y = ph < 0.12 ? 0.1 : 1; },
  };
  return api;
}

function makeDodgy() {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 40, 28), new THREE.MeshPhysicalMaterial({ color: '#e0442c', roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, sheen: 0.4 })));
  const black = solid('#0a0a0a', { roughness: 0.1, metalness: 0.4 });
  for (const s of [-1, 1]) g.add(mesh(new THREE.BoxGeometry(0.18, 0.1, 0.04), black, 0.105 * s, 0.08, 0.31));
  g.add(mesh(new THREE.BoxGeometry(0.06, 0.025, 0.03), black, 0, 0.1, 0.33));
  for (const s of [-1, 1]) {
    const m = mesh(new THREE.TorusGeometry(0.065, 0.024, 8, 16, Math.PI * 0.9), solid('#1a0e08'), 0.062 * s, -0.08, 0.31);
    m.rotation.z = s > 0 ? 0 : 0.3; g.add(m);
  }
  return { group: g };
}

function makeMouse() {
  const g = new THREE.Group();
  const pink = glass('#ffc2d4', { attenuationDistance: 1.2 });
  const body = mesh(new THREE.SphereGeometry(0.45, 40, 28), pink); body.scale.set(1.35, 0.85, 1); g.add(body);
  g.add(mesh(new THREE.SphereGeometry(0.3, 32, 24), pink, 0.58, 0.12, 0));
  const ear = solid('#ff9fbd', { roughness: 0.5 });
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(0.16, 24, 16), ear, 0.5, 0.44, 0.17 * s); e.scale.set(1, 1, 0.35); e.rotation.y = 0.5 * s; g.add(e); }
  g.add(mesh(new THREE.SphereGeometry(0.055, 16, 12), solid('#ff5f86'), 0.88, 0.1, 0));
  for (const s of [-1, 1]) g.add(mesh(new THREE.SphereGeometry(0.045, 16, 12), solid('#0b1418', { roughness: 0.1 }), 0.74, 0.22, 0.14 * s));
  const tail = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.58, -0.1, 0), new THREE.Vector3(-0.95, 0.05, 0.1), new THREE.Vector3(-1.15, -0.15, 0.2), new THREE.Vector3(-1.4, 0.05, 0.25)]);
  g.add(new THREE.Mesh(new THREE.TubeGeometry(tail, 30, 0.03, 8), ear));
  return { group: g };
}

/* ---------------- scenes ---------------- */
const bob = (o: THREE.Object3D, base: number, t: number, amp = 0.05, sp = 2, ph = 0) => { o.position.y = base + Math.sin(t * sp + ph) * amp; };

function sceneSacred(): Scene {
  const g = new THREE.Group();
  g.add(mesh(new THREE.CylinderGeometry(0.62, 0.72, 0.28, 48), solid('#173845', { metalness: 0.6, roughness: 0.3 }), 0, -0.95, 0));
  const cube = mesh(new THREE.BoxGeometry(0.85, 0.85, 0.85), glass('#9be8ff', { thickness: 1.2 }), 0, -0.3, 0);
  const plate = mesh(new THREE.PlaneGeometry(0.7, 0.7), new THREE.MeshBasicMaterial({ map: rawTex(), transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  cube.add(plate); g.add(cube);
  const halo = mesh(new THREE.TorusGeometry(0.42, 0.03, 16, 80), glow('#ffd27a', 1.3), 0, 0.42, 0); halo.rotation.x = Math.PI / 2.3; g.add(halo);
  const pyra = makePyra(); pyra.group.position.set(-1.55, -0.2, 0.2); pyra.group.rotation.y = 0.35; g.add(pyra.group);
  const dodgy = makeDodgy(); dodgy.group.position.set(1.6, -0.6, 0.3); g.add(dodgy.group);
  const brush = mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.4, 8), solid('#c89b5a'), -0.35, 0.05, 0.1); brush.rotation.z = 1.1; dodgy.group.add(brush);
  brush.add(mesh(new THREE.ConeGeometry(0.05, 0.12, 10), solid('#ff7ad9'), 0, 0.24, 0));
  return {
    group: g, accent: '#ffd27a',
    update(t) {
      cube.rotation.y = t * 0.35; bob(cube, -0.3, t, 0.04, 1.4); halo.rotation.z = t * 0.8; bob(halo, 0.45, t, 0.05, 1.4);
      // Dodgy tiptoes towards the cube, gets a stare, scurries back
      const ph = (t % 6) / 6, near = ph < 0.75 ? ph / 0.75 : 1 - (ph - 0.75) / 0.25;
      dodgy.group.position.x = 1.65 - near * 0.55; bob(dodgy.group, -0.6, t, 0.04, 9);
      dodgy.group.rotation.z = ph < 0.75 ? Math.sin(t * 9) * 0.08 : 0.3;
      pyra.look(1, -0.2); pyra.blink(t); bob(pyra.group, -0.2, t, 0.04);
      pyra.group.scale.setScalar(1 + (near > 0.85 ? 0.08 : 0));
    },
  };
}

function sceneHonesty(): Scene {
  const g = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: '#ffcf5a', metalness: 1, roughness: 0.12, clearcoat: 1 });
  const fake = new THREE.Group(); fake.position.set(-1.05, -0.1, 0); g.add(fake);
  for (let i = 0; i < 6; i++) fake.add(mesh(new THREE.SphereGeometry(0.08, 20, 14), gold, -0.5 + i * 0.2, -0.45 + i * 0.18, 0));
  const sparkle = mesh(new THREE.OctahedronGeometry(0.07), glow('#fff3c4', 1.5), 0.55, 0.6, 0.1); fake.add(sparkle);
  const real = new THREE.Group(); real.position.set(0.95, -0.1, 0); g.add(real);
  const pts = [[-0.5, -0.5, 0.18], [-0.3, -0.15, 0.25], [-0.1, -0.35, 0.22], [0.1, 0.05, 0.3], [0.3, -0.1, 0.2], [0.5, 0.3, 0.28]];
  const gm = glass('#8ff0c5'), bar = solid('#bfe9df', { roughness: 0.4 });
  for (const [x, y, e] of pts) {
    real.add(mesh(new THREE.SphereGeometry(0.085, 24, 16), gm, x, y, 0));
    real.add(mesh(new THREE.CylinderGeometry(0.008, 0.008, e * 2, 6), bar, x, y, 0));
    for (const s of [-1, 1]) real.add(mesh(new THREE.BoxGeometry(0.08, 0.012, 0.012), bar, x, y + e * s, 0));
  }
  const dodgy = makeDodgy(); dodgy.group.position.set(-2.05, -0.55, 0.2); dodgy.group.scale.setScalar(0.85); g.add(dodgy.group);
  const pyra = makePyra(); pyra.group.position.set(2.0, -0.35, 0.1); pyra.group.scale.setScalar(0.8); pyra.group.rotation.y = -0.45; g.add(pyra.group);
  return {
    group: g, accent: '#8ff0c5',
    update(t) {
      fake.rotation.y = Math.sin(t * 0.8) * 0.25; sparkle.rotation.y = t * 3; sparkle.scale.setScalar(0.7 + Math.abs(Math.sin(t * 4)) * 0.6);
      real.rotation.y = Math.sin(t * 0.6 + 1) * 0.2;
      bob(dodgy.group, -0.55, t, 0.12, 4); dodgy.group.rotation.y = Math.sin(t * 2) * 0.4; // showing off
      bob(pyra.group, -0.35, t, 0.03, 1.6); pyra.group.rotation.z = 0.12 + Math.sin(t * 1.6) * 0.04; // leaning in, proud
      pyra.look(-1, 0); pyra.blink(t, 1);
    },
  };
}

function sceneWhole(): Scene {
  const g = new THREE.Group();
  const tints = ['#7fe7dc', '#9be8ff', '#8ff0c5', '#c9b6ff', '#7fe7dc', '#ffc2d4', '#9be8ff', '#8ff0c5', '#c9b6ff'];
  const cells = tints.map((c, i) => { const m = mesh(new THREE.SphereGeometry(0.19, 28, 20), glass(c), -2 + i * 0.5, -0.75, 0); g.add(m); return m; });
  const star = 6;
  const crown = mesh(new THREE.OctahedronGeometry(0.06), glow('#fff3c4', 1.6), cells[star].position.x, -0.42, 0.1); g.add(crown);
  const beam = mesh(new THREE.ConeGeometry(0.32, 2.2, 48, 1, true), beamMat('#fff1c7'), cells[star].position.x, 0.25, 0); g.add(beam);
  beam.geometry.translate(0, 0, 0);
  const pyra = makePyra(); pyra.group.position.set(-1.9, 0.55, -0.3); pyra.group.scale.setScalar(0.62); g.add(pyra.group);
  return {
    group: g, accent: '#c9b6ff',
    update(t) {
      // spotlight on one pretty cell, then it widens to the whole population
      const ph = (t % 7) / 7, w = ph < 0.45 ? 1 : ph < 0.6 ? 1 + ((ph - 0.45) / 0.15) * 10 : ph < 0.9 ? 11 : 11 - ((ph - 0.9) / 0.1) * 10;
      beam.scale.set(w, 1, 1.4); beam.position.x = cells[star].position.x * (1 - (w - 1) / 10);
      cells.forEach((c, i) => bob(c, -0.75, t, 0.035, 2, i * 0.7));
      crown.rotation.y = t * 2; bob(crown, -0.42, t, 0.03, 3);
      pyra.look(ph < 0.5 ? 1 : 0.2, -1); pyra.blink(t, 2); bob(pyra.group, 0.55, t, 0.04);
    },
  };
}

function sceneTrace(): Scene {
  const g = new THREE.Group();
  const cube = mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), glass('#9be8ff'), -2.0, -0.35, 0);
  const plate = mesh(new THREE.PlaneGeometry(0.46, 0.46), new THREE.MeshBasicMaterial({ map: rawTex(), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  cube.add(plate); g.add(cube);
  const links: THREE.Mesh[] = [];
  const lm = glass('#c9e8ff', { thickness: 0.3 });
  for (let i = 0; i < 7; i++) {
    const l = mesh(new THREE.TorusGeometry(0.17, 0.045, 14, 40), lm, -1.5 + i * 0.42, -0.35, 0);
    l.scale.set(1.35, 1, 1); l.rotation.x = i % 2 ? Math.PI / 2 : 0; g.add(l); links.push(l);
  }
  const panel = mesh(new THREE.BoxGeometry(0.9, 0.7, 0.05), glass('#e9f1f3', { thickness: 0.2 }), 1.95, -0.3, 0); g.add(panel);
  [0.25, 0.45, 0.32].forEach((h, i) => panel.add(mesh(new THREE.BoxGeometry(0.16, h, 0.04), glow('#5fd3c6', 1.1), -0.22 + i * 0.22, -0.3 + h / 2 + 0.03, 0.04)));
  const pulse = mesh(new THREE.SphereGeometry(0.09, 20, 14), glow('#9dfff0', 1.8), -2, -0.35, 0.05); g.add(pulse);
  const pyra = makePyra(); pyra.group.position.set(0, 0.75, -0.2); pyra.group.scale.setScalar(0.6); g.add(pyra.group);
  return {
    group: g, accent: '#9be8ff',
    update(t) {
      const ph = (t % 3.2) / 3.2; pulse.position.x = -2 + ph * 3.95; pulse.scale.setScalar(0.8 + Math.sin(t * 12) * 0.15);
      links.forEach((l, i) => { l.position.y = -0.35 + Math.max(0, 0.08 - Math.abs(l.position.x - pulse.position.x) * 0.2); });
      cube.rotation.y = t * 0.4; pyra.look((pulse.position.x) / 2, -1); pyra.blink(t, 0.5); bob(pyra.group, 0.75, t, 0.04);
    },
  };
}

function sceneDoubt(): Scene {
  const g = new THREE.Group();
  const pyra = makePyra(); pyra.group.position.set(-1.25, -0.2, 0.2); pyra.group.rotation.y = 0.5; g.add(pyra.group);
  const twin = makePyra('#ffb59a'); twin.group.position.set(1.65, -0.2, -0.5); twin.group.rotation.y = -0.5; g.add(twin.group);
  const lens = new THREE.Group(); lens.position.set(0.25, 0.05, 0); g.add(lens);
  const disc = mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 64), glass('#ffffff', { ior: 1.75, thickness: 1.6, iridescence: 0.1 })); disc.rotation.x = Math.PI / 2; lens.add(disc);
  const rim = mesh(new THREE.TorusGeometry(0.64, 0.05, 16, 80), solid('#2c4a55', { metalness: 0.9, roughness: 0.25 })); lens.add(rim);
  const handle = mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.8, 16), solid('#7a4a2a', { roughness: 0.6 }), 0.55, -0.9, 0); handle.rotation.z = 0.6; lens.add(handle);
  const q = new THREE.Group(); q.position.set(-1.25, 1.65, 0.2); g.add(q);
  const qa = mesh(new THREE.TorusGeometry(0.13, 0.035, 10, 30, Math.PI * 1.4), glow('#ffd27a', 1.3)); qa.rotation.z = -0.7; q.add(qa);
  q.add(mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.1, 10), glow('#ffd27a', 1.3), 0, -0.18, 0));
  q.add(mesh(new THREE.SphereGeometry(0.045, 12, 10), glow('#ffd27a', 1.3), 0, -0.32, 0));
  return {
    group: g, accent: '#ffb59a',
    update(t) {
      lens.rotation.z = Math.sin(t * 0.9) * 0.08; lens.rotation.y = Math.sin(t * 0.6) * 0.2;
      pyra.look(1, 0); twin.look(-1, 0); pyra.blink(t); twin.blink(t); // they blink together, suspiciously
      bob(pyra.group, -0.2, t, 0.04, 2); bob(twin.group, -0.2, t, 0.04, 2);
      q.rotation.y = t * 1.5; bob(q, 1.65, t, 0.06, 2.5);
    },
  };
}

function sceneAnimals(): Scene {
  const g = new THREE.Group();
  const cushion = mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.22, 48), solid('#5b2b6e', { roughness: 0.9 }), 0.15, -0.85, 0); cushion.scale.z = 0.7; g.add(cushion);
  const mo = makeMouse(); mo.group.position.set(0.25, -0.35, 0); mo.group.rotation.y = Math.PI - 0.55; g.add(mo.group);
  const pyra = makePyra(); pyra.group.position.set(-1.75, -0.15, 0.3); pyra.group.rotation.y = 0.6; pyra.group.scale.setScalar(0.85); g.add(pyra.group);
  const cheese = mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.16, 3, 1), solid('#ffd24a', { roughness: 0.5 }), -1.15, -0.25, 0.45);
  cheese.rotation.set(0.2, 0.3, 0.1); g.add(cheese);
  const shape = new THREE.Shape(); shape.moveTo(0, -0.3); shape.bezierCurveTo(-0.45, 0, -0.25, 0.35, 0, 0.15); shape.bezierCurveTo(0.25, 0.35, 0.45, 0, 0, -0.3);
  const heart = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 4 }), glass('#ff7a9c', { thickness: 0.5 }), 0.55, 0.75, 0);
  g.add(heart);
  return {
    group: g, accent: '#ff7a9c',
    update(t) {
      mo.group.rotation.z = Math.sin(t * 6) * 0.02; mo.group.position.y = -0.35 + Math.abs(Math.sin(t * 6)) * 0.015; // sniff sniff
      heart.rotation.y = t * 1.2; const b = 1 + Math.max(0, Math.sin(t * 5)) * 0.12; heart.scale.setScalar(b);
      pyra.look(1, -0.4); pyra.blink(t, 1.3); bob(pyra.group, -0.15, t, 0.03);
      cheese.position.x = -1.15 + Math.sin(t * 1.5) * 0.05;
    },
  };
}

function sceneCredit(): Scene {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(3.3, 0.3, 0.9), solid('#173845', { metalness: 0.5, roughness: 0.35 }), 0, -1.05, 0));
  const team = ['#7fe7dc', '#c9b6ff', '#ffc98a', '#ffc2d4'].map((c, i) => {
    const p = makePyra(c); p.group.position.set(-1.2 + i * 0.8, -0.03, 0); p.group.scale.setScalar(0.72); g.add(p.group); return p;
  });
  const N = 90;
  const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.035), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: false }), N);
  const cols = ['#ffd27a', '#5fd3c6', '#ff7a9c', '#c9b6ff', '#9be8ff'].map((c) => new THREE.Color(c));
  const seeds = Array.from({ length: N }, (_, i) => ({ x: (Math.random() - 0.5) * 3.6, s: 0.3 + Math.random() * 0.5, o: Math.random() * 10, r: Math.random() * 6 }));
  seeds.forEach((_, i) => conf.setColorAt(i, cols[i % cols.length]));
  g.add(conf);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
  return {
    group: g, accent: '#ffc98a',
    update(t) {
      team.forEach((p, i) => { bob(p.group, -0.03, t, 0.08, 5, i * 1.6); p.look(Math.sin(t + i) * 0.8, 0); p.blink(t, i * 0.9); });
      seeds.forEach((s, i) => {
        const y = 1.8 - ((t * s.s + s.o) % 3.2);
        v.set(s.x + Math.sin(t * 2 + s.r) * 0.1, y, Math.sin(s.r) * 0.4); e.set(t * 3 + s.r, t * 2 + s.r, 0); q.setFromEuler(e);
        conf.setMatrixAt(i, m4.compose(v, q, one));
      });
      conf.instanceMatrix.needsUpdate = true;
    },
  };
}

function sceneSpeak(): Scene {
  const g = new THREE.Group();
  const pyra = makePyra(); pyra.group.position.set(-1.7, -0.25, 0.1); pyra.group.rotation.y = 0.45; g.add(pyra.group);
  const horn = mesh(new THREE.ConeGeometry(0.28, 0.6, 40, 1, true), glass('#ffd27a', { side: THREE.DoubleSide, thickness: 0.2 }), -0.95, 0.05, 0.25);
  horn.rotation.z = Math.PI / 2; g.add(horn);
  const waves = [0, 1, 2].map((i) => { const w = mesh(new THREE.TorusGeometry(0.3, 0.02, 8, 40, Math.PI * 0.7), glow('#ffd27a', 1.2), -0.55, 0.05, 0.25); w.rotation.z = -Math.PI * 0.35; g.add(w); return w; });
  const dodgy = makeDodgy(); dodgy.group.position.set(1.4, -0.25, 0); g.add(dodgy.group);
  const tex = microTex();
  const tiles = [-1, 1].map((s) => {
    const tl = mesh(new THREE.PlaneGeometry(0.55, 0.55), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), 1.4 + s * 0.42, 0.55, 0.35);
    tl.rotation.z = s * 0.12; g.add(tl); return tl;
  });
  const eq = mesh(new THREE.BoxGeometry(0.14, 0.03, 0.02), glow('#ff6b4a', 1.6), 1.4, 0.6, 0.4); g.add(eq);
  eq.add(mesh(new THREE.BoxGeometry(0.14, 0.03, 0.02), glow('#ff6b4a', 1.6), 0, -0.07, 0));
  const drop = mesh(new THREE.SphereGeometry(0.05, 14, 10), glass('#9be8ff'), 1.68, 0.05, 0.3); drop.scale.y = 1.4; g.add(drop);
  return {
    group: g, accent: '#ff6b4a',
    update(t) {
      waves.forEach((w, i) => { const p = ((t * 0.9 + i / 3) % 1); w.position.x = -0.6 + p * 1.2; w.scale.setScalar(0.6 + p * 1.4); (w.material as THREE.ShaderMaterial).uniforms.uK.value = 1.3 * (1 - p); });
      dodgy.group.position.x = 1.4 + Math.sin(t * 20) * 0.015; // nervous jitter
      tiles.forEach((tl, i) => { tl.position.y = 0.55 + Math.sin(t * 2 + i) * 0.03; });
      drop.position.y = 0.05 - ((t * 0.5) % 1) * 0.5;
      pyra.look(1, 0.3); pyra.blink(t); bob(pyra.group, -0.25, t, 0.04, 2.5);
      horn.position.y = pyra.group.position.y + 0.3;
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
  let active = -1;

  const setText = (i: number) => {
    const s = steps[i];
    const swap = () => { who.textContent = s.dataset.who ?? ''; line.textContent = s.dataset.line ?? ''; };
    if (motionOK()) gsap.timeline().to(bubble, { opacity: 0, y: 6, duration: 0.15, onComplete: swap }).to(bubble, { opacity: 1, y: 0, duration: 0.35, ease: 'back.out(2)' });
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
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 50);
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
      camera.position.set(0, 0.25, Math.max(fitH, fitW) + 0.6); camera.lookAt(0, 0.1, 0);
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
        if (prev) gsap.to(prev.group.scale, { x: 0.001, y: 0.001, z: 0.001, duration: 0.35, ease: 'back.in(1.6)', onComplete: () => { prev.group.visible = false; } });
        if (prev) gsap.to(prev.group.rotation, { y: '+=0.8', duration: 0.35 });
        next.group.visible = true; next.group.rotation.y = -0.8;
        gsap.fromTo(next.group.scale, { x: 0.001, y: 0.001, z: 0.001 }, { x: 1, y: 1, z: 1, duration: 0.8, delay: prev ? 0.25 : 0, ease: 'back.out(1.5)' });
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
  dots.forEach((d, k) => d.addEventListener('click', () => steps[k].scrollIntoView({ behavior: motionOK() ? 'smooth' : 'auto', block: matchMedia('(max-width: 899px)').matches ? 'end' : 'center' })));
  activate(0);
}
