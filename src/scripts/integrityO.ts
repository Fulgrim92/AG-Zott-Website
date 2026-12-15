/**
 * The integrity "O" in glass: the eight ring segments become transmission-glass arcs over a
 * live shader core whose aurora is coloured by the segments around it. The SVG stays on top
 * for the labels, links and accessibility; this canvas only replaces its painted ring.
 */
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const motionOK = () =>
  document.documentElement.dataset.motion !== 'off' && !matchMedia('(prefers-reduced-motion: reduce)').matches;

// SVG geometry (see IntegrityO.astro): viewBox -20..620, centre 300, ring radius 238 → world units /100
const R = 2.38, VIEW = 6.4;

export function initIntegrityO(wrap: HTMLElement) {
  const canvas = wrap.querySelector<HTMLCanvasElement>('canvas')!;
  const segEls = [...wrap.querySelectorAll<SVGAElement>('[data-pg-seg]')];
  const accents = segEls.map((s) => s.style.getPropertyValue('--c').trim() || '#5fd3c6');
  const n = accents.length, gapDeg = 3;
  try { const c = document.createElement('canvas'); if (!(c.getContext('webgl2') || c.getContext('webgl'))) return; } catch { return; }
  if ((navigator as any).connection?.saveData) return;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
  camera.position.set(0, 0, VIEW / 2 / Math.tan(THREE.MathUtils.degToRad(15)));
  scene.add(new THREE.AmbientLight('#9fc6d1', 0.5));
  const key = new THREE.DirectionalLight('#ffffff', 2.4); key.position.set(-3, 4, 6); scene.add(key);

  /* ---- shader core: an aurora that takes its colour from the segment at each angle ---- */
  const palette = accents.map((c) => new THREE.Color(c));
  const coreMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uActive: { value: 0 }, uHover: { value: -1 }, uBoost: { value: 0 },
      uCols: { value: palette.map((c) => new THREE.Vector3(c.r, c.g, c.b)) },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
    fragmentShader: `
      uniform float uTime; uniform float uActive; uniform float uHover; uniform float uBoost; uniform vec3 uCols[${n}];
      varying vec2 vUv;
      const float PI = 3.14159265;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for (int i = 0; i < 5; i++){ v += a*noise(p); p *= 2.03; a *= .5; } return v; }
      vec3 segCol(float a){ // a: 0..1 clockwise from top
        float x = a * ${n}.0; int i = int(floor(x)); float f = fract(x);
        vec3 c0 = uCols[0], c1 = uCols[0];
        for (int k = 0; k < ${n}; k++){ if (k == i) c0 = uCols[k]; if (k == int(mod(float(i + 1), ${n}.0))) c1 = uCols[k]; }
        return mix(c0, c1, smoothstep(.65, 1., f));
      }
      void main(){
        vec2 p = vUv * 2. - 1.; float r = length(p);
        if (r > 1.) discard;
        float ang = atan(p.x, p.y); float a = fract(ang / (2.*PI) + 1.);
        vec3 col = segCol(a);
        // flowing filaments that swirl slowly around the centre
        float sw = fbm(vec2(a * 6. + uTime*.05, r * 3. - uTime*.12)) ;
        float fil = fbm(vec2(cos(ang)*r*3. + uTime*.07, sin(ang)*r*3. - uTime*.09) + sw*1.6);
        float bands = smoothstep(.5, .78, fil) * smoothstep(.1, .95, r);
        // caustic threads: thin bright ridges in the noise field
        float th = 1. - abs(fract(fil * 5. + sw) - .5) * 2.; th = pow(th, 28.) * smoothstep(.3, .95, r);
        // the current / hovered segment glows brighter
        float da = abs(fract(a - (uActive + .5) / ${n}.0 + .5) - .5) * ${n}.0;
        float dh = uHover < 0. ? 9. : abs(fract(a - (uHover + .5) / ${n}.0 + .5) - .5) * ${n}.0;
        float focus = exp(-da*da*1.4) * .9 + exp(-dh*dh*1.6) * .7;
        vec3 base = vec3(.02,.07,.09) + col * .05;
        vec3 c = base + col * bands * (.28 + focus * .9) * smoothstep(1., .55, r) * (1. + uBoost);
        c += mix(col, vec3(1.), .3) * th * (.12 + focus * .35);
        c += col * pow(smoothstep(.55, 1., r), 3.) * (.18 + focus * .5);             // rim light
        c += vec3(.6,.9,.9) * pow(max(0., 1. - r), 6.) * .06;                         // faint centre bloom
        c *= mix(.35, 1., smoothstep(1., .9, r));
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const core = new THREE.Mesh(new THREE.CircleGeometry(R - 0.2, 128), coreMat);
  core.position.z = -0.35; scene.add(core);

  // a thin glass lens over the core so the aurora is refracted, not just drawn
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.24, R - 0.24, 0.12, 128, 1),
    new THREE.MeshPhysicalMaterial({ transmission: 1, thickness: 0.7, roughness: 0.02, ior: 1.45, clearcoat: 0.4, clearcoatRoughness: 0.05, iridescence: 0.5, iridescenceIOR: 1.25, envMapIntensity: 0.22, specularIntensity: 0.6 }));
  lens.rotation.x = Math.PI / 2; lens.position.z = -0.05; scene.add(lens);

  /* ---- the eight glass arcs ---- */
  const ring = new THREE.Group(); scene.add(ring);
  const segs = accents.map((c, i) => {
    const a0 = (i * 360) / n + gapDeg, a1 = ((i + 1) * 360) / n - gapDeg;
    const arc = THREE.MathUtils.degToRad(a1 - a0);
    const geo = new THREE.TorusGeometry(R, 0.17, 40, 96, arc);
    const tint = new THREE.Color(c).lerp(new THREE.Color('#ffffff'), 0.35);
    const mat = new THREE.MeshPhysicalMaterial({
      color: tint, transmission: 1, thickness: 1.1, roughness: 0.04, ior: 1.5, clearcoat: 1, clearcoatRoughness: 0.03,
      iridescence: 0.55, iridescenceIOR: 1.3, attenuationColor: new THREE.Color(c), attenuationDistance: 1.1,
      emissive: new THREE.Color(c), emissiveIntensity: 0.05, envMapIntensity: 1.4,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.z = THREE.MathUtils.degToRad(90 - a1); // SVG: 0° at top, clockwise
    const g = new THREE.Group(); g.add(m); ring.add(g);
    // a light core running inside each arc, visible through the glass
    const inner = new THREE.Mesh(new THREE.TorusGeometry(R, 0.035, 12, 96, arc), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4), toneMapped: false, transparent: true, opacity: 0.35 }));
    inner.rotation.z = m.rotation.z; g.add(inner);
    return { g, mat, inner, k: 0 };
  });

  // glints: a few bright particles orbiting just outside the ring
  const N = 60, gp = new Float32Array(N * 3), gs = Array.from({ length: N }, () => ({ a: Math.random() * Math.PI * 2, r: R + 0.28 + Math.random() * 0.35, s: 0.05 + Math.random() * 0.12, z: (Math.random() - 0.5) * 0.4 }));
  const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
  const glints = new THREE.Points(gg, new THREE.PointsMaterial({ color: '#e9fffb', size: 0.035, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(glints);

  /* ---- state ---- */
  let active = 0, hover = -1, t = 0;
  const readActive = () => { const i = segEls.findIndex((s) => s.classList.contains('is-on')); return i < 0 ? active : i; };
  segEls.forEach((s, i) => {
    s.addEventListener('pointerenter', () => { hover = i; kick(); });
    s.addEventListener('pointerleave', () => { if (hover === i) hover = -1; kick(); });
    s.addEventListener('focus', () => { hover = i; kick(); });
    s.addEventListener('blur', () => { hover = -1; kick(); });
  });
  new MutationObserver(() => { active = readActive(); kick(); }).observe(wrap, { subtree: true, attributes: true, attributeFilter: ['class'] });

  let px = 0, py = 0;
  wrap.addEventListener('pointermove', (e) => { const r = wrap.getBoundingClientRect(); px = (e.clientX - r.left) / r.width - 0.5; py = (e.clientY - r.top) / r.height - 0.5; });
  wrap.addEventListener('pointerleave', () => { px = 0; py = 0; });

  const step = (dt: number, instant = false) => {
    t += dt;
    const f = instant ? 1 : 1 - Math.pow(0.0015, dt);
    segs.forEach((s, i) => {
      const target = i === hover ? 1 : i === active ? 0.8 : 0;
      s.k += (target - s.k) * f;
      // lift toward the viewer, but scale back so the projected radius stays exactly on the circle
      const z = s.k * 0.3; s.g.position.set(0, 0, z); s.g.scale.setScalar((camera.position.z - z) / camera.position.z);
      s.mat.emissiveIntensity = 0.05 + s.k * 0.6;
      (s.inner.material as THREE.MeshBasicMaterial).opacity = 0.25 + s.k * 0.75;
    });
    // a whisper of tilt only: a stronger tilt would turn the O into an ellipse
    ring.rotation.y += (px * 0.12 - ring.rotation.y) * f * 0.6; ring.rotation.x += (py * 0.1 - ring.rotation.x) * f * 0.6;
    lens.rotation.z = ring.rotation.y * 0.5;
    coreMat.uniforms.uTime.value = t; coreMat.uniforms.uActive.value = active; coreMat.uniforms.uHover.value = hover;
    gs.forEach((g, i) => { g.a += dt * g.s; gp[i * 3] = Math.cos(g.a) * g.r; gp[i * 3 + 1] = Math.sin(g.a) * g.r; gp[i * 3 + 2] = g.z; });
    gg.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  };

  const resize = () => { const w = wrap.clientWidth, h = wrap.clientHeight; if (!w) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); step(0, true); };
  let raf = 0, last = 0, visible = false;
  const loop = (now: number) => { raf = requestAnimationFrame(loop); const dt = Math.min(0.05, (now - (last || now)) / 1000); last = now; step(dt); };
  const start = () => { if (!raf && visible && motionOK()) { last = 0; raf = requestAnimationFrame(loop); } };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  function kick() { if (!raf) { t = t || 4; step(0, true); } }

  new ResizeObserver(resize).observe(wrap);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : stop(); }).observe(wrap);
  new MutationObserver(() => { motionOK() ? start() : (stop(), kick()); }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
  active = readActive();
  wrap.classList.add('is-glass');
  resize();
}
