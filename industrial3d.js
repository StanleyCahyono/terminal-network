// Shared detail layer for the orbit viewers. Context outside the asset is illustrative.
// All geometry belongs to the view (or rebuilt hub world) and uses the asset's metre scale.
import * as THREE from './vendor/three.module.min.js';

const V = THREE.Vector3, TAU = Math.PI * 2;
const zinc = 0x99adba, safety = 0xf8b132, ink = 0x1c303c, ice = 0xd8e2e4, red = 0xc4553b;
const up = new V(0, 1, 0);

// Batch small repeat parts. Local transforms keep markings aligned on rotated shed plans.
import { district } from './site-context.js';
import { parts } from './model-parts.js';
import { rack, isoTank } from './hardware3d.js';
import { pavement } from './fluid3d.js';
function workshop(parent) {
  const parts = { box: [], steel: [], lamp: [] }, obj = new THREE.Object3D();
  function place(type, c, x, y, z, w, h, d, angle = 0) {
    obj.position.set(x, y, z); obj.scale.set(w, h, d);
    if (angle instanceof V) obj.quaternion.setFromUnitVectors(up, angle);
    else obj.rotation.set(0, angle, 0);
    obj.updateMatrix();
    const matrix = obj.matrix.clone();
    if (kit.frame) matrix.premultiply(kit.frame);
    parts[type].push([matrix, c]);
  }
  const kit = {
    frame: null,
    box: (...a) => place('box', ...a),
    lamp: (...a) => place('lamp', ...a),
    cyl: (c, x, y, z, r, h) => place('steel', c, x, y, z, r, h, r),
    bar(c, a, b, d = 0.1) {
      const dir = new V().subVectors(b, a), mid = new V().lerpVectors(a, b, 0.5);
      place('box', c, mid.x, mid.y, mid.z, d, dir.length(), d, dir.normalize());
    },
    finish() {
      for (const [type, rows] of Object.entries(parts)) {
        if (!rows.length) continue;
        const lamp = type === 'lamp';
        const mesh = new THREE.InstancedMesh(
          type === 'steel' ? new THREE.CylinderGeometry(1, 1, 1, 16) : new THREE.BoxGeometry(),
          lamp ? new THREE.MeshBasicMaterial({ toneMapped: false }) :
            new THREE.MeshStandardMaterial({ roughness: 0.59, metalness: 0.24 }), rows.length);
        rows.forEach(([matrix, color], i) => {
          mesh.setMatrixAt(i, matrix); mesh.setColorAt(i, new THREE.Color(color));
        });
        mesh.receiveShadow = !lamp;
        parent.add(mesh);
      }
    }
  };
  return kit;
}

function canvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

// Flat equipment plates are part of the model and remain visible in the clear view.
function plate(parent, text, width, x, y, z, angle = 0) {
  const map = canvas(512, 160, (p, w, h) => {
    p.fillStyle = '#102c3b'; p.fillRect(0, 0, w, h);
    p.fillStyle = '#ffb728'; p.fillRect(0, 0, 19, h);
    p.fillStyle = '#f5fbff'; p.font = 'bold 110px Arial'; p.textAlign = 'center';
    p.fillText(text, 266, 119, 440);
  });
  map.anisotropy = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(width, width * 160 / 512),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  sign.position.set(x, y, z); sign.rotation.y = angle; parent.add(sign);
}

export function truckDress(parent, front, length, tankCenter, tankLength) {
  const k = workshop(parent), { box, lamp } = k;
  // Contact under wheels and chassis stays attached to the vehicle on pull-through.
  const map = canvas(64, 64, (p, w, h) => {
    const g = p.createRadialGradient(32, 32, 8, 32, 32, 32);
    g.addColorStop(0, '#04090dcc'); g.addColorStop(0.65, '#04090d88'); g.addColorStop(1, '#04090d00');
    p.fillStyle = g; p.fillRect(0, 0, w, h);
  });
  const patch = new THREE.Mesh(new THREE.PlaneGeometry(5.4, length * 1.32),
    new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false }));
  patch.rotation.x = -Math.PI / 2; patch.position.y = 0.05;
  patch.raycast = () => {};
  parent.add(patch);
  for (let i = 0; i < 4; i++) box(zinc, 0, 1.34 + i * 0.14, front + 0.05, 1.43, 0.044, 0.025);
  box(0x107288, 0, 1.98, front + 0.025, 2.36, 0.18, 0.055);
  box(ink, 0, 2.7, front + 0.077, 0.042, 1, 0.046);
  for (const s of [-1, 1]) {
    box(0x107288, s * 1.26, 1.98, front - 1.2, 0.029, 0.18, 2.2);
    box(ink, s * 1.26, 2.14, front - 1.35, 0.05, 0.07, 0.28);
    box(zinc, s * 1.27, 2.75, front - 0.25, 0.45, 0.055, 0.06);
    box(zinc, s * 1.21, 1.36, tankCenter, 0.1, 0.25, tankLength - 0.1);
    lamp(0xffac37, s * 1.04, 3.39, front + 0.16, 0.19, 0.096, 0.14);
    for (let t = -tankLength / 2 + 0.36; t < tankLength / 2; t += 0.75) {
      box(ice, s * 1.27, 1.37, tankCenter + t, 0.03, 0.09, 0.39);
      box(red, s * 1.27, 1.37, tankCenter + t + 0.27, 0.03, 0.09, 0.15);
    }
  }
  k.finish();
}

function atmosphere(v, world, port, tank) {
  const { scene, cam, P } = v;
  const light = P.light;
  const horizon = light ? 0xc3d9e2 : 0x244359;
  // A continuous horizon behind the plant and a cool upper sky, even when orbiting.
  if (!v.sky) {
    const geo = new THREE.SphereGeometry(1, 32, 28);
    const colors = [], point = geo.attributes.position;
    const skyTop = new THREE.Color(light ? 0x4a9fd3 : 0x030e21);
    for (let i = 0; i < point.count; i++) {
      const t = 1 - Math.exp(-Math.max(0, point.getY(i)) * 5);
      colors.push(...new THREE.Color(horizon).lerp(skyTop, t).toArray());
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const dome = v.sky = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      vertexColors: true, fog: false, side: THREE.BackSide, depthWrite: false, toneMapped: false
    }));
    dome.frustumCulled = false; dome.renderOrder = -100;
    dome.onBeforeRender = () => {
      dome.position.copy(cam.position);
      dome.scale.setScalar(cam.far * 0.9);
      dome.updateMatrixWorld();
    };
    scene.add(dome);
    const [sun, rim] = scene.children.filter(o => o.isDirectionalLight);
    sun.color.set(light ? 0xffefd4 : 0xffe2c1);
    rim.color.set(light ? 0xb2dfff : 0x97d5ff);
    rim.intensity *= 1.45;
    const skyFill = scene.children.find(o => o.isHemisphereLight);
    if (skyFill) skyFill.intensity *= 1.3;
  }
  scene.background = new THREE.Color(horizon);
  const far = port ? 520 : tank ? Math.max(145, v.model.R * 7.6) : 220;
  const near = far * (tank ? 0.44 : 0.28);
  scene.fog = new THREE.Fog(horizon, near, far);
  // Keep the inspected object clear of fog when fitting it into a portrait view.
  scene.onBeforeRender = () => {
    const range = cam.position.distanceTo(v.ctl.target);
    scene.fog.near = Math.max(near, range * 1.05);
    scene.fog.far = scene.fog.near + far - near;
  };
  if (port) return;

  const floor = world.children.find(o => o.geometry?.type === 'PlaneGeometry' && o.geometry.parameters.width > 200);
  if (!floor) return;
  const map = canvas(512, 512, (p, w, h) => {
    const pixels = p.createImageData(w, h);
    let r = 239;
    for (let j = 0; j < pixels.data.length; j += 4) {
      r = Math.imul(16807, r) >>> 0;
      const d = 202 + (r >>> 26);
      pixels.data.set([d, d, d, 255], j);
    }
    p.putImageData(pixels, 0, 0);
    p.strokeStyle = '#0003'; p.lineWidth = 3; p.strokeRect(0, 0, w, h);
    p.fillStyle = '#89909a';
    for (let x = 222; x < 287; x += 8) p.fillRect(x, 11, 4, 14);
  });
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.setScalar(floor.geometry.parameters.width / 8);
  map.anisotropy = 4;
  floor.material.map = map;
  floor.material.color.set(light ? 0x98a6b0 : 0x435360);
  floor.material.needsUpdate = true;
}

// Simple distant silhouettes keep the selected facility visually distinct from its setting.
function skyline(k, z, width, port, light) {
  const { box, lamp, cyl, bar } = k;
  const side = Math.sign(z), wall = light ? 0xbac4c9 : 0x425868;
  if (port) {
    box(0x52636b, 0, 0.5, z + side * 94, width * 2, 5, 188);
    box(ink, 0, 2.9, z, width * 2, 0.5, 1.7);
  }
  const h = port ? 3 : 0;
  for (let x = -width; x < width; x += 16) {
    box(zinc, x, h + 3, z + side * 2, 0.2, 6, 0.2);
    lamp(0xffdc94, x, h + 6.1, z + side * 2, 1.1, 0.48, 0.7);
    box(ink, x, h + 2, z + side * 7, 0.4, 4, 2.4);
    for (let j = 0; j < 2; j++) box(j ? zinc : red, x + 8, h + 4, z + side * (6.4 + j), 16, 0.48, 0.6);
  }
  for (let i = -Math.floor(width / 34); i <= Math.floor(width / 34); i++) {
    const x = i * 34, t = z + side * (28 + Math.cos(i) * 4);
    if (Math.abs(i) % 5 === 3) {
      // Lattice utility towers and vent stacks beyond the storage yard.
      for (let j = 0; j < 3; j++) {
        const tx = x + j * 6 - 6, m = 24 + j * 4;
        cyl(wall, tx, h + m / 2, t, 1.8, m);
        for (let y = 4; y < m; y += 6) cyl(red, tx, h + y, t, 1.95, 1.6);
        lamp(0xff6947, tx, h + m, t, 0.8, 0.7, 0.8);
      }
      continue;
    }
    const height = 14 + (i * i % 7), r = 10 + (i * i % 4);
    cyl(wall, x, h + height / 2, t, r, height);
    cyl(ink, x, h + 0.7, t, r + 0.12, 1.4);
    cyl(zinc, x, h + height, t, r + 0.25, 0.5);
    cyl(ink, x, h + height + 0.5, t, r * 0.58, 0.65);
    box(zinc, x, h + height * 0.5, t - side * r, 0.9, height + 2, 0.4);
    lamp(0xffe2a2, x, h + height + 1, t - side * r, 0.7, 0.4, 0.55);
  }
  if (!port) return;
  for (const x of [-205, -145, 86, 143, 219]) {
    const t = z + side * 69;
    for (const a of [-1, 1]) {
      bar(wall, new V(x + a * 9, h, t), new V(x + a * 4, 28, t), 1.5);
      bar(wall, new V(x + a * 4, 28, t), new V(x, 46, t), 1.35);
      bar(zinc, new V(x + a * 21, 28, t), new V(x, 46, t), 0.42);
    }
    box(wall, x + 4, 28, t, 56, 1.7, 3.5);
    box(red, x - 9, 30, t, 8, 3, 4);
    box(ink, x + 24, 22, t, 0.36, 12, 0.36);
    lamp(0xff6551, x, 46, t, 0.8, 0.8, 0.8);
  }
}

function pier(v, k, world, hub) {
  const { box, lamp, bar, cyl } = k;
  const half = hub ? 22 : 28, x0 = hub ? -8 : -10, end = hub ? 175 : 185, outer = hub ? 50 : 62;
  if (!district(k, v.t?.id || v.detail?.term || 'MLB', 180)) skyline(k, -177, 310, true, v.P.light);
  skyline(k, end - 1, 310, true, v.P.light);
  for (let x = -half + 0.5; x < half; x++) {
    box((x + half - 0.5) % 2 === 0 ? ink : safety, x, 3.75, 15.41, 1, 0.58, 0.06);
    box(safety, x, 4.12, 2.3, 1, 0.025, 0.16);
    if (Math.abs(x - x0) < 5) continue;
    if (Math.floor(x) % 2 === 0) box(safety, x, 4.67, 15.1, 0.09, 1.15, 0.09);
    for (const y of [4.68, 5.22]) box(safety, x, y, 15.1, 1, 0.07, 0.07);
  }
  // Shoreside operations cabin, windows, roof fascia and its berth identifier.
  const c = half - 7;
  box(ice, c, 5.92, 11.8, 7.2, 3.6, 4.4);
  box(ink, c, 6.3, 11.8, 7.25, 1.36, 4.46);
  box(0x217994, c, 7.89, 11.8, 7.8, 0.4, 5);
  for (let dx = -3.55; dx <= 3.6; dx += 1.42) box(zinc, c + dx, 6.32, 11.8, 0.12, 1.5, 4.52);
  box(zinc, c - 2.5, 9.65, 12, 0.09, 3.3, 0.09);
  lamp(0xff835e, c - 2.5, 11.35, 12, 0.19, 0.24, 0.19);
  plate(world, hub ? v.sel : v.detail.berth, 4.2, c, 5.54, 14.1);
  const width = hub ? 8 : 9;
  for (const s of [-1, 1]) {
    const x = x0 + s * (width / 2 - 0.2);
    for (const y of [4.33, 4.88]) box(safety, x, y, (end + 15) / 2, 0.08, 0.09, end - 15);
    for (let z = 16; z < end; z += 3) box(zinc, x, 4.34, z, 0.09, 1.09, 0.09);
    const az = hub ? 8.4 : 8.9;
    const mid = (outer + half) / 2;
    if (hub) box(zinc, s * mid, 4.36, az, outer - half, 0.26, 1.54);
    for (const dz of [-0.65, 0.65]) {
      box(safety, s * mid, 5.48, az + dz, outer - half, 0.06, 0.06);
      for (let a = half; a < outer - 3; a += 2) box(zinc, s * a, 4.98, az + dz, 0.06, 1.06, 0.06);
    }
    box(ink, s * outer, 5.18, az + 1.8, 1.5, 0.76, 1.5);
    cyl(safety, s * outer, 6.55, az + 1.8, 0.24, 2.4);
    lamp(0xffcb65, s * outer, 7.9, az + 1.8, 0.44, 0.5, 0.44);
    for (let a = -3; a <= 3; a += 1.2) box(safety, s * outer + a, 4.81, az + 3, 0.66, 0.04, 0.48, 0.48);
    // Channel marks spaced beyond the hull.
    for (const t of [-112, -45, 64]) {
      cyl(red, s * 135, 0.35, t, 1.25, 0.9);
      cyl(ice, s * 135, 1.4, t, 0.5, 1.7);
      lamp(0xffcf67, s * 135, 2.5, t, 0.66, 0.6, 0.66);
    }
  }
  for (let z = 20; z < end; z += 12) {
    box(zinc, x0, 2.54, z, width + 0.5, 0.62, 1.7);
    for (const s of [-1, 1]) {
      cyl(ink, x0 + 3.1 * s, 0.6, z, 0.54, 3.6);
      bar(zinc, new V(x0 + 3 * s, 2.6, z), new V(x0 - 3 * s, 0, z), 0.16);
    }
    box(zinc, x0 + 3.43, 6.94, z, 0.13, 6.3, 0.13);
    bar(zinc, new V(x0 + 3.43, 10, z), new V(x0 + 1.8, 10.38, z), 0.14);
    lamp(0xffe1a7, x0 + 1.8, 10.33, z, 1.1, 0.26, 0.68);
    box(ice, x0, 3.82, z, 0.16, 0.024, 5);
  }
}

function laneMarkings(v, k, world, unload) {
  const steelwork=parts(world,false);
  const { n, W, depth } = v.layout, { box, cyl, bar, lamp } = k;
  for (let i = 0; i < n; i++) {
    const lane = unload ? i : i + 1, group = v.bayG?.[lane];
    const w = group?.userData.width || W, z = (group?.userData.depth || depth) / 2;
    const h = unload ? 6.32 : 7.32, offset = group ? 0 : v.bayX(lane);
    if (group) group.updateWorldMatrix(true, false);
    k.frame = group ? group.matrixWorld : new THREE.Matrix4().makeTranslation(offset, 0, 0);
    const pose=new THREE.Group();
    pose.applyMatrix4(k.frame);world.add(pose);
    const fittings=parts(pose,false);
    rack(fittings,-w/2+.21,h-.41,false);
    for(let x=-w/2+.16;x<w/2;x+=.315)fittings.box(x,h-.05,0,.062,.073,z*2-.43,'#86949a');
    fittings.finish();
    if(unload&&i===0)steelwork.local(offset-w/2-3.36,0,0,1,()=>isoTank(steelwork));
    const dx = Math.min(w / 2 - 0.7, 2.1);
    for (const s of [-1, 1]) {
      box(ice, s * dx, 0.023, 0, 0.11, 0.026, 2 * z - 0.6);
      // Raised islands protect the loading stand. Keep the vehicle path clear.
      const x = -w / 2;
      const t = s * (z - 1.4);
      cyl(ink, x, 0.82, t, 0.18, 1.56);
      for (const y of [0.46, 0.96, 1.45]) cyl(safety, x, y, t, 0.183, 0.24);
      box(ink, x, 3.62, t, 0.21, 7.04, 0.24);
      box(zinc, 0, h - 0.18, t, w, 0.24, 0.28);
      box(0x18788e, 0, h - 0.07, t + 0.18, w, 0.15, 0.11);
      lamp(0xffeac0, 0, h - 0.34, t, Math.min(2.6, w / 2), 0.08, 0.17);
      for (const d of [-1, 1]) bar(zinc, new V(d * (w / 2 - 0.04), h - 1.8, t),
        new V(d * (w / 2 - 1.36), h - 0.13, t), 0.13);
      // Bold direction chevrons, repeated before and after the stop line.
      for (const d of [-1, 1]) box(safety, d * 0.5, 0.041, s * (z - 0.93), 1.3, 0.026, 0.21, d * 0.63);
    }
    const id = unload ? 'U' + (v.detail.slots[i]?.bay ?? i + 1) : 'B ' + String(lane).padStart(2, '0');
    plate(group || world, id, Math.min(w * 0.44, 2.8), offset, h - 0.54, z - 1.16);
    for (let t = -z + 2; t <= z - 2; t += 0.9) {
      box(safety, -w / 2 + 0.52, 0.31, t, 0.31, 0.06, 0.52, 0.37);
    }
    if (unload) continue;
    for (const d of [-1, 1]) {
      box(d === 1 ? red : zinc, -w / 2 + d * 0.32, 6.37, 0, 0.19, 0.19, 2 * z - 2.6);
      for (let t = -z + 3; t < z - 2.9; t += 1.55) {
        box(safety, -w / 2 + d * 0.51, 4.52, t, 0.058, 1.07, 0.058);
      }
    }
    for (let t = -z + 2; t < z - 1.9; t += 4) {
      box(zinc, -w / 2, 2, t, 0.16, 3.95, 0.16);
      box(zinc, -w / 2, 6.17, t, 1.3, 0.13, 0.16);
    }
  }
  k.frame = null;
  steelwork.finish();
}

function bund(v, k) {
  const { R } = v.model, { box, cyl, lamp } = k;
  const b = R + 10;
  // Continuous containment wall around the modelled shell.
  for (const s of [-1, 1]) for (const d of [-1, 1]) {
    box(zinc, d * b / 2, 0.53, s * b, b, 1.06, 0.42);
    box(zinc, s * b, 0.53, d * b / 2, 0.42, 1.06, b);
    box(ink, d * b / 2, 1.1, s * b, b, 0.09, 0.46);
    box(ink, s * b, 1.1, d * b / 2, 0.46, 0.09, b);
    cyl(zinc, d * b, 3, s * b, 0.078, 6);
    lamp(0xffe3b4, d * b, 6, s * b, 0.72, 0.22, 0.55);
  }
  for (let i = 0; i < 80; i++) {
    const a = TAU * i / 80, r = R + 2.4;
    box(i % 5 ? zinc : safety, r * Math.sin(a), 0.036, r * Math.cos(a), r * 0.05, 0.032, 0.15, a);
  }
}

export function tankDress(v, parent, start, sweep) {
  const { R, H, roof } = v.model, k = workshop(parent), { box, bar } = k;
  const top = v.B + H, n = Math.ceil(sweep * R / 2.3);
  const polar = (a, y, r = R) => new V(r * Math.sin(a), y, r * Math.cos(a));
  const rail = v.mode === 'xray' ? zinc : safety;
  for (let i = 0; i <= n; i++) {
    const a = start + i * sweep / n, next = a + sweep / n;
    const p = polar(a, top, R - 0.16);
    box(rail, p.x, top + 0.55, p.z, 0.069, 1.12, 0.069, a);
    const foot = polar(a, 0.47, R + 0.17);
    box(ink, foot.x, v.B + 0.09, foot.z, 0.17, 0.22, 0.18, a);
    if (i < n) for (const y of [top + 0.55, top + 1.1]) {
      bar(rail, polar(a, y, R - 0.16), polar(next, y, R - 0.16), 0.063);
    }
    if (i % 3 === 0 && roof !== 'efr' && v.mode !== 'xray') {
      bar(zinc, polar(a, top + 0.02), polar(a, top + 0.16 * (R - 0.5) + 0.02, 0.5), 0.051);
    }
  }
  // Solid shell IDs are distinct from screen-space sensor labels.
  if (v.mode !== 'xray') {
    for (const a of [0.68, 1.91, 3.48, 5.98]) {
      if (a < start) continue;
      const p = polar(a, v.B + H * 0.62, R + 0.08);
      plate(parent, v.k.id, Math.min(7.4, R * 0.52, H * 0.7), p.x, p.y, p.z, a);
    }
  }
  k.finish();
}

function hall(v, k, world, kind) {
  const slab = world.children.find(o => o.geometry?.type === 'BoxGeometry' && o.geometry.parameters.width > 25);
  if (!slab) return;
  const { width, depth, height } = slab.geometry.parameters;
  const { x } = slab.position, { box, lamp, bar, cyl } = k;
  const z = depth / 2, h = kind === 'fill' ? 8 : 14;
  const start = x - width / 2 + 1.2, end = x + width / 2 - 1.2;
  for (const side of [-1, 1]) {
    box(safety, x, height + 0.03, side * (z - 0.44), width - 1.5, 0.035, 0.16);
    for (let a = start; a < end; a += 2.2) box(ice, a, height + 0.03, side * (z - 0.84), 1.4, 0.04, 0.08);
    for (const a of [start, end]) {
      cyl(ink, a, 0.82, side * (z - 0.84), 0.19, 1.4);
      for (const y of [0.58, 1.18]) cyl(safety, a, y, side * (z - 0.84), 0.2, 0.29);
    }
  }
  // Open cutaway of the rear service wall with clerestory glazing and trusses.
  const t = -z - 0.2;
  box(0x435668, x, h * 0.35, t, width, h * 0.7, 0.22);
  box(0x32728c, x, h * 0.85, t, width, h * 0.3, 0.18);
  box(zinc, x, h, t, width, 0.23, 0.42);
  box(ink, x, h * 0.7, t, width, 0.17, 0.48);
  for (let a = start; a <= end; a += 6) {
    box(zinc, a, h / 2, t, 0.24, h, 0.52);
    box(ink, a, h - 0.6, t + 1.25, 0.2, 0.22, 2.6);
    lamp(0xffe7c4, a, h - 0.8, t + 2.42, 2.2, 0.12, 0.46);
    bar(zinc, new V(a, h - 2, t), new V(a, h - 0.6, t + 2), 0.14);
  }
  plate(world, kind === 'wh' ? 'HBW' : v.sel, 4, x, h * 0.57, t + 0.31);
}

const tools = [
  ['home', 'Reset view', 'M3 10l9-7 9 7v11h-6v-7H9v7H3z'],
  ['plan', 'Top view', 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],
  ['section', 'Side view', 'M2 20h20 M5 16V8h5v8 M14 16V4h5v12'],
  ['clean', 'Hide telemetry', 'M2 12Q12-3 22 12Q12 27 2 12z M15 12a3 3 0 1 0-6 0a3 3 0 1 0 6 0']
];
function cameraTools(v) {
  if (v.q('.tn-cam')) return;
  const bar = document.createElement('nav');
  bar.className = 'tn-cam';
  bar.setAttribute('aria-label', 'Inspection cameras');
  bar.innerHTML = '<style>' + styles + '</style>';
  for (const [key, title, path] of tools) {
    const btn = document.createElement('button');
    btn.type = 'button'; btn.dataset.action = key; btn.title = title;
    btn.setAttribute('aria-label', title);
    if (key === 'clean') btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = '<svg width="17" height="17" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';
    bar.appendChild(btn);
    btn.onclick = () => {
      if (key === 'clean') {
        const hidden = v.root.classList.toggle('tn-clear');
        btn.title = hidden ? 'Show telemetry' : title;
        btn.setAttribute('aria-label', btn.title);
        btn.setAttribute('aria-pressed', String(hidden));
        v.hudBoxes = null;
        return;
      }
      const view = v.bayView && v.sel != null ? v.bayView(v.sel) : v.home;
      const { look, pos } = view;
      const delta = pos.clone().sub(look), d = delta.length();
      if (key === 'plan') delta.set(0, d, 0.0005 * d);
      if (key === 'section') {
        if (v.kind === 'jetty' || v.kind === 'marine') delta.set(0.08, 0.15, 1);
        else if (v.kind === 'gantry' || v.kind === 'unload') delta.set(0.13, 0.075, 1);
        else delta.y = Math.hypot(delta.x, delta.z) * 0.1;
        delta.setLength(d * 0.92);
      }
      v.fly({ pos: look.clone().add(delta), look: look.clone() }, 900);
    };
  }
  v.root.appendChild(bar);
}

const styles = [
  '.tn-cam{position:absolute;bottom:24px;right:26px;padding:5px;display:flex;gap:1px;border-radius:22px;box-shadow:0 0 0 1px var(--line);background:var(--panel);backdrop-filter:blur(12px)}',
  '.tn-cam button{border:0;padding:0;width:36px;height:36px;display:grid;place-items:center;background:none;color:var(--ink);border-radius:50%;cursor:pointer}',
  '.tn-cam button:hover,.tn-cam button[aria-pressed=true]{background:var(--line);color:var(--acc)}',
  '.tn-cam button:focus-visible{outline:2px solid var(--acc)}',
  '.tn-clear :is(.t3d-left,.t3d-right,.b3d-left,.b3d-right,.h3d-left,.h3d-right,.t3d-scrim,.b3d-scrim,.h3d-scrim,.b3d-labels,.t3d-labels,.h3d-labels,.t3d-hint,.b3d-hint,.h3d-hint){display:none!important}',
  '.t3d-modes button{white-space:nowrap}',
  '@media(max-width:900px){.tn-cam{flex-direction:column;right:12px;bottom:auto;top:calc(44% - 70px);padding:3px}.tn-cam button{width:32px;height:32px}}',
  '@media(max-width:430px){.t3d-modes button,.b3d-bays button{padding-inline:10px;font-size:12.5px}.t3d-modes{gap:1px}}',
  '@media(max-width:600px) and (min-height:660px){.tn-cam{flex-direction:row;top:218px}.tn-clear .tn-cam,.t3d .tn-cam{top:112px}}',
  '@media(max-height:530px) and (max-width:900px){.tn-cam{flex-direction:row;top:65px}}'
].join('');

export function enhanceScene(v, kind, world = v.scene) {
  const port = kind === 'jetty' || kind === 'marine', tank = kind === 'tank';
  const k = workshop(world);
  world.traverse(obj=>{
    const p=obj.geometry?.parameters;
    if(obj.geometry?.type==='PlaneGeometry'&&p.width>80&&p.height>80&&obj.material?.isMeshStandardMaterial&&!obj.material.map&&!port)
      pavement(obj.material);
  });
  atmosphere(v, world, port, tank);
  if (port) {
    pier(v, k, world, kind === 'marine');
    const shipLength = v.ship?.ship?.L || v.detail?.ship?.loa;
    if (shipLength) {
      const { pos, look } = v.home;
      const distance = Math.max(pos.distanceTo(look), shipLength * (kind === 'marine' ? 1.18 : 1.65),
        shipLength / (1.75 * v.cam.aspect * Math.tan(v.cam.fov * Math.PI / 360)));
      pos.sub(look).setLength(distance).add(look);
      v.ctl.maxDistance = Math.max(360, distance * 1.4);
      v.cam.far = Math.max(v.cam.far, v.ctl.maxDistance + 450);
      v.cam.updateProjectionMatrix();
    } else v.ctl.maxDistance = 360;
  } else {
    if (tank) bund(v, k);
    else if (kind === 'gantry' || kind === 'unload') laneMarkings(v, k, world, kind === 'unload');
    else hall(v, k, world, kind);
    const z = tank ? v.model.R + 24 : Math.max(65, (v.layout?.depth || 0) / 2 + 38);
    if (!district(k, v.t?.id || v.detail?.term || v.term?.id || 'MLB', z)) skyline(k, -z, 128, false, v.P.light);
  }
  k.finish();
  cameraTools(v);
}
