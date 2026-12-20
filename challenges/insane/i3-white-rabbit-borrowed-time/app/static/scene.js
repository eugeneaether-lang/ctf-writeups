/* ХРОНОТОПЪ — offline 3D inspection stand. All motion comes from server snapshots.
   Camera controls only change the view; they never actuate the device or award a win. */
import * as THREE from "./lib/three.module.min.js";
import { OrbitControls } from "./lib/OrbitControls.js";

const state = { earLeft: 0, earRight: 0, tick: 60, won: false };
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
let host, renderer, world, camera, controls, observer, ears, hands, lid, glow;
let frameId = 0, previousTime = 0, visible = !document.hidden, contextLost = false;
let needsRender = true;
let currentView = "home";
let onKey, onVisibility, onContextLost, onContextRestored;
const views = {
  home: { position: [5.6, 3.5, 9.8], target: [0, 2.25, 0] },
  front: { position: [0, 2.8, 11.2], target: [0, 2.25, 0] },
  watch: { position: [1.9, 2.3, 4.7], target: [0.1, 1.48, 0.85] },
};
const materials = {};
const resources = new Set();
const rings = new Map();
let sphere, cylinder, box;

function material(name, color, metalness = 0, roughness = 0.5) {
  materials[name] = new THREE.MeshStandardMaterial({ color, metalness, roughness });
  return materials[name];
}

function mesh(parent, geometry, surface, position = [0, 0, 0], scale = [1, 1, 1]) {
  resources.add(geometry);
  const object = new THREE.Mesh(geometry, surface);
  object.position.set(...position);
  object.scale.set(...scale);
  object.castShadow = true;
  object.receiveShadow = true;
  parent.add(object);
  return object;
}

function group(parent, name, position = [0, 0, 0]) {
  const object = new THREE.Group();
  object.name = name;
  object.position.set(...position);
  parent.add(object);
  return object;
}

function ball(parent, surface, position, scale) {
  return mesh(parent, sphere, surface, position, scale);
}

function disc(parent, surface, position, radius, depth) {
  const object = mesh(parent, cylinder, surface, position, [radius, depth, radius]);
  object.rotation.x = Math.PI / 2;
  return object;
}

function ring(parent, surface, position, radius, thickness) {
  const key = radius + ":" + thickness;
  if (!rings.has(key)) rings.set(key, new THREE.TorusGeometry(radius, thickness, 8, 48));
  const object = mesh(parent, rings.get(key), surface, position);
  // Subpixel jewellery otherwise produces oversized, stippled shadow-map marks.
  object.castShadow = thickness >= 0.012;
  return object;
}

function rod(parent, surface, a, b, radius) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const object = mesh(parent, cylinder, surface);
  object.position.copy(start).add(end).multiplyScalar(0.5);
  object.scale.set(radius, start.distanceTo(end), radius);
  object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize());
  return object;
}

function curve(parent, surface, points, radius, taper = false) {
  const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  const segments = 32, sides = radius > 0.025 ? 12 : 6;
  const geometry = new THREE.TubeGeometry(path, segments, radius, sides, false);
  if (taper) {
    const positions = geometry.attributes.position;
    const vertex = new THREE.Vector3();
    for (let i = 0; i <= segments; i++) {
      const center = path.getPointAt(i / segments);
      for (let j = 0; j <= sides; j++) {
        const index = i * (sides + 1) + j;
        vertex.fromBufferAttribute(positions, index).sub(center).multiplyScalar(1 - 0.87 * i / segments).add(center);
        positions.setXYZ(index, vertex.x, vertex.y, vertex.z);
      }
    }
    geometry.computeVertexNormals();
  }
  const object = mesh(parent, geometry, surface);
  object.castShadow = radius >= 0.015;
  return object;
}

function chain(parent, name, points, size = 1) {
  const path = new THREE.CatmullRomCurve3(points.map(point => new THREE.Vector3(...point)));
  const outline = Array.from({ length: 16 }, (_, i) => {
    const angle = i * Math.PI / 8;
    return new THREE.Vector3(Math.sin(angle) * 0.008, Math.cos(angle) * 0.019, 0).multiplyScalar(size);
  });
  const geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(outline, true), 32, 0.0035 * size, 8, true);
  const count = Math.max(2, Math.round(path.getLength() / (0.027 * size)) + 1);
  const links = new THREE.InstancedMesh(geometry, materials.brass, count);
  links.name = name;
  const matrix = new THREE.Matrix4(), basis = new THREE.Matrix4();
  const rotation = new THREE.Quaternion(), twist = new THREE.Quaternion();
  const x = new THREE.Vector3(), y = new THREE.Vector3(), z = new THREE.Vector3();
  const forward = new THREE.Vector3(0, 0, 1), localY = new THREE.Vector3(0, 1, 0);
  const scale = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    y.copy(path.getTangentAt(t)).normalize();
    z.copy(forward).addScaledVector(y, -forward.dot(y)).normalize();
    x.crossVectors(y, z).normalize();
    // Place links by arc length, then alternate their planes around the local tangent.
    // Their overlap threads each oval through its neighbours instead of leaving gaps.
    rotation.setFromRotationMatrix(basis.makeBasis(x, y, z));
    twist.setFromAxisAngle(localY, (i % 2 ? 0 : Math.PI / 2) + 0.12);
    matrix.compose(path.getPointAt(t), rotation.multiply(twist), scale);
    links.setMatrixAt(i, matrix);
  }
  links.instanceMatrix.needsUpdate = true;
  links.computeBoundingSphere();
  parent.add(links);
  resources.add(geometry); resources.add(links);
  return links;
}

function relief(parent, surface, shape, position, depth = 0.025, bevel = 0.015) {
  return mesh(parent, new THREE.ExtrudeGeometry(shape, {
    depth, steps: 1, bevelEnabled: true, bevelSegments: 3,
    bevelSize: bevel, bevelThickness: bevel, curveSegments: 20,
  }), surface, position);
}

function screw(parent, position, radius = 0.035) {
  disc(parent, materials.gold, position, radius, 0.018);
  mesh(parent, box, materials.iron, [position[0], position[1], position[2] + 0.011], [radius * 1.25, 0.009, 0.004]);
}

function porcelainLock(parent, position, scale, lean) {
  const profile = [[0, -0.08], [0.07, -0.06], [0.11, 0.015], [0.085, 0.1], [0.04, 0.19], [0, 0.25]];
  const outline = new THREE.SplineCurve(profile.map(point => new THREE.Vector2(...point))).getPoints(20);
  const geometry = new THREE.LatheGeometry(outline, 24);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const y = positions.getY(i);
    positions.setX(i, positions.getX(i) + lean * Math.max(0, y) ** 2 * 3);
  }
  geometry.computeVertexNormals();
  return mesh(parent, geometry, materials.porcelain, position, scale);
}

// The waistcoat and lapels follow the same turned profile as the coat shell.
const coatProfile = [[0.42, 0.63], [0.59, 0.76], [0.69, 1.08], [0.7, 1.37],
  [0.65, 1.68], [0.51, 1.96], [0.28, 2.16], [0.24, 2.2]];

function coatFront(x, y) {
  let radius = coatProfile[0][0];
  for (let i = 1; i < coatProfile.length; i++) {
    const [nextRadius, nextY] = coatProfile[i];
    if (y <= nextY) {
      const [previousRadius, previousY] = coatProfile[i - 1];
      radius = THREE.MathUtils.lerp(previousRadius, nextRadius, THREE.MathUtils.clamp((y - previousY) / (nextY - previousY), 0, 1));
      break;
    }
  }
  return Math.sqrt(Math.max(0, radius * radius - x * x)) * 0.79;
}

function tailoring(parent, surface, rows, offset = 0.022) {
  const positions = [], indices = [], columns = 12;
  rows.forEach(([y, left, right], row) => {
    for (let column = 0; column <= columns; column++) {
      const x = THREE.MathUtils.lerp(left, right, column / columns);
      positions.push(x, y, coatFront(x, y) + offset);
      if (row && column < columns) {
        const a = (row - 1) * (columns + 1) + column, b = row * (columns + 1) + column;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  return mesh(parent, geometry, surface);
}

function label(parent, text, position, width, height, color = "#c7a768", background = "#19201d") {
  const canvas = document.createElement("canvas");
  canvas.width = 768; canvas.height = 192;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = background; ctx.fillRect(0, 0, 768, 192);
  ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.strokeRect(12, 12, 744, 168);
  ctx.font = "500 48px Georgia, serif"; ctx.fillStyle = color;
  ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(text, 384, 100);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  resources.add(texture);
  const surface = new THREE.MeshBasicMaterial({ map: texture });
  resources.add(surface);
  return mesh(parent, new THREE.PlaneGeometry(width, height), surface, position);
}

function gear(parent, position, radius, teeth = 12) {
  const cog = group(parent, "gear", position);
  disc(cog, materials.brass, [0, 0, 0], radius, 0.09);
  disc(cog, materials.iron, [0, 0, 0.055], radius * 0.48, 0.03);
  disc(cog, materials.gold, [0, 0, 0.08], radius * 0.16, 0.06);
  for (let i = 0; i < teeth; i++) {
    const angle = i * Math.PI * 2 / teeth;
    const tooth = mesh(cog, box, materials.brass,
      [Math.sin(angle) * radius, Math.cos(angle) * radius, 0], [radius * 0.23, radius * 0.3, 0.09]);
    tooth.rotation.z = -angle;
  }
  return cog;
}

function buildStand() {
  const stand = group(world, "inspection-stand");
  mesh(stand, cylinder, materials.iron, [0, -0.1, 0], [1.8, 0.24, 1.46]);
  mesh(stand, cylinder, materials.jade, [0, 0.025, 0], [1.65, 0.06, 1.32]);
  const trim = ring(stand, materials.brass, [0, 0.065, 0], 1.59, 0.024);
  trim.rotation.x = Math.PI / 2;
  for (const side of [-1, 1]) {
    rod(stand, materials.iron, [side * 1.4, 0.07, -0.45], [side * 1.4, 3.25, -0.45], 0.055);
    ball(stand, materials.brass, [side * 1.4, 3.27, -0.45], [0.09, 0.09, 0.09]);
    rod(stand, materials.brass, [side * 1.4, 2.25, -0.45], [side * 0.73, 2.25, -0.22], 0.04);
    for (const y of [0.3, 2.25, 3.0]) {
      mesh(stand, cylinder, materials.brass, [side * 1.4, y, -0.45], [0.077, 0.06, 0.077]);
    }
    for (const z of [-0.72, 0.72]) {
      mesh(stand, cylinder, materials.brass, [side * 1.05, -0.26, z], [0.14, 0.14, 0.14]);
    }
  }
  rod(stand, materials.iron, [-1.4, 3.04, -0.45], [1.4, 3.04, -0.45], 0.045);
  const nameplate = group(stand, "stand-nameplate", [0, -0.09, 1.42]);
  mesh(nameplate, box, materials.brass, [0, 0, 0], [1.16, 0.25, 0.14]);
  label(nameplate, "Б. КРОЛИКЪ  /  Т–04", [0, 0, 0.074], 1.12, 0.23);

  const floor = mesh(world, new THREE.PlaneGeometry(200, 200), materials.floor, [0, -0.36, 0]);
  floor.rotation.x = -Math.PI / 2;
  floor.castShadow = false;
  const grid = new THREE.GridHelper(24, 48, 0x394036, 0x232a24);
  grid.position.y = -0.355;
  world.add(grid);
  resources.add(grid.geometry); resources.add(grid.material);
}

function buildEar(parent, side) {
  const pivot = group(parent, side < 0 ? "ear-left" : "ear-right", [side * 0.34, 3.25, -0.035]);
  disc(pivot, materials.iron, [0, 0, -0.015], 0.17, 0.22);
  ring(pivot, materials.brass, [0, 0, 0.105], 0.139, 0.022);
  disc(pivot, materials.brass, [0, 0, 0.13], 0.099, 0.035);
  screw(pivot, [0, 0, 0.157], 0.041);
  for (let i = 0; i < 3; i++) {
    const angle = i * Math.PI * 2 / 3;
    screw(pivot, [Math.sin(angle) * 0.122, Math.cos(angle) * 0.122, 0.13], 0.017);
  }
  const shell = new THREE.Shape();
  shell.moveTo(-0.105, 0.055);
  shell.bezierCurveTo(-0.24, 0.4, -0.26, 1.09, -0.105, 1.45);
  shell.bezierCurveTo(-0.065, 1.55, -0.015, 1.6, 0.025, 1.59);
  shell.bezierCurveTo(0.22, 1.43, 0.24, 0.69, 0.105, 0.055);
  shell.closePath();
  relief(pivot, materials.porcelain, shell, [0, 0, -0.09], 0.105, 0.052);
  const inset = new THREE.Shape();
  inset.moveTo(-0.047, 0.24);
  inset.bezierCurveTo(-0.13, 0.6, -0.145, 1.15, -0.03, 1.4);
  inset.bezierCurveTo(0.065, 1.45, 0.133, 0.83, 0.047, 0.24);
  inset.closePath();
  relief(pivot, materials.rose, inset, [0, 0, 0.045], 0.009, 0.022);
  curve(pivot, materials.roseLight, [[0, 0.26, 0.079], [-0.025, 0.68, 0.083], [-0.022, 1.1, 0.08], [0, 1.32, 0.073]], 0.011, true);
  curve(pivot, materials.brass, [[0, 0.16, -0.15], [-0.035, 0.62, -0.155], [0, 1.25, -0.145]], 0.02);
  for (const y of [0.28, 0.69, 1.1]) {
    ball(pivot, materials.gold, [0, y, -0.163], [0.035, 0.024, 0.016]);
  }
  return pivot;
}

function buildRabbit() {
  const rabbit = group(world, "white-rabbit");
  // A continuous pear-shaped coat, with fitted panels rather than stacked spheres.
  const coat = mesh(rabbit, new THREE.LatheGeometry(coatProfile.map(([radius, y]) => new THREE.Vector2(radius, y)), 64), materials.coat);
  coat.scale.z = 0.79;
  ball(rabbit, materials.porcelain, [0, 0.81, 0.025], [0.59, 0.57, 0.46]);
  for (const side of [-1, 1]) {
    ball(rabbit, materials.porcelain, [side * 0.46, 0.55, 0.02], [0.32, 0.41, 0.37]);
    const foot = group(rabbit, "hind-paw", [side * 0.43, 0.25, 0.28]);
    foot.rotation.y = side * 0.12;
    ball(foot, materials.porcelain, [0, 0, 0.045], [0.31, 0.19, 0.56]);
    for (const x of [-0.095, 0.095]) {
      curve(foot, materials.seam, [[x, 0.14, 0.28], [x, 0.112, 0.4], [x, 0.04, 0.54]], 0.007, true);
    }
  }
  const tail = group(rabbit, "cottontail", [0, 0.8, -0.52]);
  ball(tail, materials.porcelain, [0, 0, 0], [0.285, 0.3, 0.26]);
  for (const [x, y, z, size] of [[-0.16, 0.07, -0.13, 0.13], [0.12, 0.15, -0.1, 0.14], [0.02, -0.12, -0.17, 0.14]]) {
    ball(tail, materials.porcelain, [x, y, z], [size, size, size]);
  }
  mesh(rabbit, cylinder, materials.porcelain, [0, 2.19, 0], [0.255, 0.3, 0.24]);
  mesh(rabbit, cylinder, materials.brass, [0, 2.2, 0], [0.27, 0.045, 0.255]);
  tailoring(rabbit, materials.waistcoat, [[1.08, -0.04, 0.04], [1.22, -0.27, 0.27], [1.55, -0.34, 0.34], [1.84, -0.32, 0.32], [2.03, -0.23, 0.23]]);
  tailoring(rabbit, materials.shirt, [[1.75, 0, 0.01], [1.93, -0.15, 0.15], [2.13, -0.21, 0.21]], 0.038);
  for (const side of [-1, 1]) {
    const rows = [[1.48, 0.13, 0.16], [1.75, 0.16, 0.38], [1.91, 0.09, 0.31], [2.09, 0.19, 0.27]]
      .map(([y, a, b]) => [y, side < 0 ? -b : a, side < 0 ? -a : b]);
    tailoring(rabbit, materials.lapel, rows, 0.052);
    curve(rabbit, materials.piping, [[side * 0.25, 2.08, coatFront(0.25, 2.08) + 0.062],
      [side * 0.31, 1.92, coatFront(0.31, 1.92) + 0.062],
      [side * 0.19, 1.74, coatFront(0.19, 1.74) + 0.062],
      [side * 0.145, 1.49, coatFront(0.145, 1.49) + 0.062]], 0.009);
    // Raised shirt collar and folded silk bow.
    const collar = new THREE.Shape();
    collar.moveTo(0, 0); collar.lineTo(side * 0.16, 0.14);
    collar.quadraticCurveTo(side * 0.27, 0.11, side * 0.25, -0.04);
    collar.lineTo(side * 0.12, -0.1); collar.closePath();
    relief(rabbit, materials.shirt, collar, [0, 2.12, 0.27], 0.055, 0.012);
    const bow = new THREE.Shape();
    bow.moveTo(side * 0.015, 0);
    bow.bezierCurveTo(side * 0.09, 0.04, side * 0.2, 0.14, side * 0.23, 0.1);
    bow.quadraticCurveTo(side * 0.2, 0, side * 0.23, -0.095);
    bow.bezierCurveTo(side * 0.18, -0.12, side * 0.07, -0.025, side * 0.015, 0);
    relief(rabbit, materials.oxblood, bow, [0, 2.08, 0.43], 0.035, 0.013);
    curve(rabbit, materials.bowFold, [[side * 0.055, 2.08, 0.487], [side * 0.13, 2.1, 0.49], [side * 0.19, 2.13, 0.48]], 0.007, true);
  }
  ball(rabbit, materials.oxblood, [0, 2.08, 0.485], [0.065, 0.064, 0.045]);
  for (const y of [1.84, 1.64, 1.44]) {
    disc(rabbit, materials.brass, [0, y, coatFront(0, y) + 0.05], 0.029, 0.02);
    disc(rabbit, materials.iron, [0, y, coatFront(0, y) + 0.064], 0.009, 0.004);
  }
  curve(rabbit, materials.piping, [[0.36, 1.67, 0.46], [0.47, 1.68, 0.4], [0.55, 1.69, 0.33]], 0.012);
  label(rabbit, "ГИЛЬОТЬЕ · 1897", [-0.3, 1.81, 0.42], 0.27, 0.075).rotation.y = -0.34;

  // Bent sleeves lead into articulated cuffs and fingers that cradle the case.
  for (const side of [-1, 1]) {
    const shoulder = ball(rabbit, materials.coat, [side * 0.57, 1.88, 0.035], [0.25, 0.34, 0.27]);
    shoulder.rotation.z = side * 0.3;
    curve(rabbit, materials.coat, [[side * 0.66, 1.83, 0.09], [side * 0.79, 1.55, 0.24], [side * 0.7, 1.35, 0.49], [side * 0.59, 1.27, 0.67]], 0.19);
    const cuff = group(rabbit, "articulated-cuff", [side * 0.59, 1.27, 0.65]);
    cuff.rotation.y = side * 0.6;
    disc(cuff, materials.shirt, [0, 0, 0], 0.17, 0.14);
    ring(cuff, materials.brass, [0, 0, 0.075], 0.163, 0.016);
    screw(cuff, [side * 0.13, 0.025, 0.08], 0.025);
    ball(rabbit, materials.porcelain, [side * 0.53, 1.18, 0.82], [0.18, 0.14, 0.18]);
    for (let i = 0; i < 3; i++) {
      const y = 1.08 + i * 0.065;
      curve(rabbit, materials.porcelain, [[side * 0.59, y, 0.85], [side * 0.54, y - 0.018, 0.98], [side * 0.47, y, 1.015]], 0.045);
    }
    ball(rabbit, materials.porcelain, [side * 0.44, 1.35, 0.89], [0.07, 0.13, 0.09]).rotation.z = side * -0.45;
    rod(rabbit, materials.iron, [side * 0.76, 1.86, -0.025], [side * 0.96, 1.86, -0.025], 0.075);
    const joint = group(rabbit, side < 0 ? "shoulder-movement-left" : "shoulder-movement-right", [side * 0.96, 1.86, -0.025]);
    joint.rotation.y = side * Math.PI / 2;
    disc(joint, materials.iron, [0, 0, -0.025], 0.16, 0.055);
    gear(joint, [0, 0, 0], 0.135);
  }

  // The head is one sculpted shell: a narrower brow, full cheeks and a forward muzzle.
  const headGeometry = new THREE.SphereGeometry(1, 48, 32);
  const positions = headGeometry.attributes.position;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i), y = positions.getY(i), z = positions.getZ(i);
    positions.setXYZ(i, x * (0.61 - y * 0.07), y * 0.63, z * (0.5 - y * 0.035) + (1 - y) * 0.015);
  }
  headGeometry.computeVertexNormals();
  mesh(rabbit, headGeometry, materials.porcelain, [0, 2.83, 0.015]);
  for (const side of [-1, 1]) {
    const cheek = ball(rabbit, materials.porcelain, [side * 0.36, 2.58, 0.13], [0.26, 0.25, 0.31]);
    cheek.rotation.z = side * -0.25;
    ball(rabbit, materials.porcelain, [side * 0.18, 2.57, 0.49], [0.235, 0.16, 0.205]);
    const eye = group(rabbit, side < 0 ? "eye-left" : "eye-right", [side * 0.265, 2.91, 0.455]);
    eye.rotation.y = side * 0.27;
    ball(eye, materials.eyeWhite, [0, 0, 0], [0.149, 0.163, 0.083]);
    ball(eye, materials.iris, [side * -0.013, -0.008, 0.071], [0.099, 0.111, 0.037]);
    ring(eye, materials.irisRim, [side * -0.013, -0.008, 0.102], 0.077, 0.008).scale.y = 1.1;
    ball(eye, materials.black, [side * -0.013, -0.005, 0.107], [0.054, 0.073, 0.018]);
    ball(eye, materials.eyeWhite, [-0.033, 0.043, 0.124], [0.023, 0.026, 0.009]);
    ball(eye, materials.eyeWhite, [0.025, -0.042, 0.121], [0.009, 0.01, 0.005]);
    curve(eye, materials.porcelain, [[-0.15, -0.012, 0.012], [-0.13, 0.11, 0.026], [0, 0.165, 0.027], [0.13, 0.1, 0.02], [0.15, -0.015, 0.007]], 0.027);
    curve(eye, materials.seam, [[-0.128, -0.09, 0.02], [0, -0.153, 0.033], [0.126, -0.089, 0.018]], 0.009);
    curve(rabbit, materials.porcelain, [[side * 0.13, 3.12, 0.45], [side * 0.25, 3.18, 0.43], [side * 0.36, 3.15, 0.38]], 0.034, true);
    for (let i = 0; i < 3; i++) {
      const y = 2.59 - i * 0.045;
      ball(rabbit, materials.seam, [side * (0.28 + i * 0.018), y, 0.661 - i * 0.013], [0.012, 0.011, 0.006]);
      curve(rabbit, materials.whisker, [[side * 0.3, y, 0.65],
        [side * 0.57, y + 0.045 - i * 0.025, 0.7],
        [side * (0.88 - i * 0.025), 2.7 - i * 0.16, 0.59]], 0.009, true);
    }
    curve(rabbit, materials.seam, [[0, 2.57, 0.708], [side * 0.09, 2.47, 0.66], [side * 0.22, 2.48, 0.632]], 0.009, true);
    porcelainLock(rabbit, [side * 0.51, 2.67, 0.13], [0.8, 0.75, 0.75], side * 0.3).rotation.z = side * -1.0;
  }
  const nose = new THREE.Shape();
  nose.moveTo(-0.086, 0.025); nose.quadraticCurveTo(0, 0.07, 0.086, 0.025);
  nose.quadraticCurveTo(0.067, -0.025, 0, -0.068); nose.quadraticCurveTo(-0.067, -0.025, -0.086, 0.025);
  relief(rabbit, materials.nose, nose, [0, 2.66, 0.687], 0.036, 0.018);
  curve(rabbit, materials.seam, [[0, 2.6, 0.723], [0, 2.555, 0.717], [0, 2.52, 0.69]], 0.008);
  ball(rabbit, materials.seam, [0, 2.45, 0.592], [0.1, 0.045, 0.028]);
  for (const side of [-1, 1]) {
    const tooth = new THREE.Shape();
    tooth.moveTo(-0.036, 0.045); tooth.lineTo(0.036, 0.045); tooth.lineTo(0.033, -0.055);
    tooth.quadraticCurveTo(0, -0.072, -0.033, -0.055); tooth.closePath();
    relief(rabbit, materials.shirt, tooth, [side * 0.042, 2.43, 0.615], 0.035, 0.006);
  }
  porcelainLock(rabbit, [-0.105, 3.37, 0.14], [0.85, 0.85, 0.9], 0.8);
  porcelainLock(rabbit, [0.025, 3.38, 0.16], [0.9, 0.63, 0.85], 0.8);
  // A single jeweller's monocle gives the watchmaker a clear, asymmetric character.
  const monocle = group(rabbit, "monocle", [0.265, 2.91, 0.463]);
  monocle.rotation.y = 0.27;
  ring(monocle, materials.gold, [0, 0, 0.09], 0.174, 0.014);
  screw(monocle, [0.174, -0.018, 0.09], 0.022);
  rod(monocle, materials.brass, [0.168, -0.035, 0.09], [0.185, -0.045, 0.09], 0.009).castShadow = false;
  ring(monocle, materials.brass, [0.19, -0.046, 0.09], 0.017, 0.0045).name = "monocle-chain-eyelet";
  // Transform the actual mounting point, so moving the frame cannot detach its chain.
  const chainStart = monocle.localToWorld(new THREE.Vector3(0.19, -0.064, 0.09));
  rabbit.worldToLocal(chainStart);
  chain(rabbit, "monocle-chain", [chainStart.toArray(), [0.58, 2.56, 0.5],
    [0.56, 2.25, 0.45], [0.46, 2.02, 0.44], [0.29, 1.94, 0.42]], 0.6);
  disc(rabbit, materials.brass, [0.29, 1.94, 0.42], 0.018, 0.012);

  // A service hatch and winding key also make the rear worth inspecting.
  const hatch = group(rabbit, "service-hatch", [0, 1.5, 0]);
  hatch.rotation.y = Math.PI;
  // Both the closed shell and its edging follow the coat's surface, including at the rim.
  const hatchGeometry = new THREE.SphereGeometry(1, 48, 32);
  const hatchPositions = hatchGeometry.attributes.position;
  for (let i = 0; i < hatchPositions.count; i++) {
    const x = hatchPositions.getX(i) * 0.3, y = hatchPositions.getY(i) * 0.37;
    hatchPositions.setXYZ(i, x, y, coatFront(x, 1.5 + y) + 0.018 + hatchPositions.getZ(i) * 0.022);
  }
  hatchGeometry.computeVertexNormals();
  mesh(hatch, hatchGeometry, materials.iron).name = "service-hatch-cover";
  const edging = Array.from({ length: 64 }, (_, i) => {
    const angle = i * Math.PI / 32, x = Math.cos(angle) * 0.3, y = Math.sin(angle) * 0.37;
    return new THREE.Vector3(x, y, coatFront(x, 1.5 + y) + 0.024);
  });
  mesh(hatch, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(edging, true), 96, 0.012, 8, true), materials.brass);
  for (const y of [-0.22, 0.22]) screw(hatch, [0, y, coatFront(0, 1.5 + y) + 0.048], 0.026);
  const keyBase = coatFront(0, 1.5);
  disc(hatch, materials.brass, [0, 0, keyBase + 0.047], 0.078, 0.035);
  rod(hatch, materials.brass, [0, 0, keyBase + 0.04], [0, 0, keyBase + 0.35], 0.053);
  ring(hatch, materials.brass, [-0.12, 0, keyBase + 0.36], 0.135, 0.027);
  ring(hatch, materials.brass, [0.12, 0, keyBase + 0.36], 0.135, 0.027);
  curve(rabbit, materials.piping, [[0, 2.12, -0.23], [0, 1.96, -0.409], [0, 1.83, -0.451]], 0.01);
  for (const side of [-1, 1]) {
    curve(rabbit, materials.piping, [[side * 0.15, 0.68, -0.35], [side * 0.28, 0.92, -0.46], [side * 0.33, 1.26, -0.493]], 0.009);
  }
  ears = [buildEar(rabbit, -1), buildEar(rabbit, 1)];
}

function buildWatch() {
  const watch = group(world, "pocket-watch", [0, 1.24, 0.94]);
  disc(watch, materials.gold, [0, 0, 0], 0.53, 0.17);
  disc(watch, materials.dial, [0, 0, 0.101], 0.463, 0.025);
  ring(watch, materials.brass, [0, 0, 0.12], 0.49, 0.033);
  ring(watch, materials.brass, [0, 0, 0.121], 0.415, 0.005);
  for (let i = 0; i < 60; i++) {
    const a = i * Math.PI * 2 / 60;
    const tick = mesh(watch, box, materials.ink, [Math.sin(a) * 0.383, Math.cos(a) * 0.383, 0.124],
      [i % 5 ? 0.006 : 0.013, i % 5 ? 0.025 : 0.05, 0.006]);
    tick.rotation.z = -a;
  }
  // A local canvas texture makes the dial legible without model/font downloads.
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f1e5c9"; ctx.fillRect(0, 0, 512, 512);
  ctx.fillStyle = "#28291e"; ctx.font = "32px Georgia, serif";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  const numerals = ["XII", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X", "XI"];
  numerals.forEach((text, i) => {
    const a = i * Math.PI / 6;
    ctx.fillText(text, 256 + Math.sin(a) * 178, 256 - Math.cos(a) * 178);
  });
  ctx.font = "15px Georgia, serif";
  ctx.fillText("ХРОНОТОПЪ", 256, 170); ctx.fillText("ТОЧНАЯ МЕХАНИКА", 256, 330);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const face = new THREE.MeshStandardMaterial({ map: texture, roughness: 0.75 });
  resources.add(texture); resources.add(face);
  mesh(watch, new THREE.CircleGeometry(0.355, 64), face, [0, 0, 0.13]);
  hands = [];
  for (const [length, width, surface] of [[0.18, 0.025, materials.ink], [0.28, 0.016, materials.ink], [0.335, 0.008, materials.oxblood]]) {
    const hand = group(watch, ["hour-hand", "minute-hand", "second-hand"][hands.length], [0, 0, 0.15 + hands.length * 0.012]);
    mesh(hand, box, surface, [0, length * 0.4, 0], [width, length, 0.009]);
    hands.push(hand);
  }
  disc(watch, materials.brass, [0, 0, 0.197], 0.026, 0.018);
  mesh(watch, cylinder, materials.brass, [0, 0.55, 0], [0.075, 0.13, 0.075]);
  ring(watch, materials.brass, [0, 0.68, 0], 0.105, 0.025);
  chain(world, "watch-chain", [[0.113, 1.95, 0.94], [0.18, 1.84, 0.9],
    [0.26, 1.77, 0.81], [0.4, 1.61, 0.59], [0.48, 1.695, 0.413]]);
  // The fob is sewn into the pocket welt; the other end threads through the watch bow.
  const fob = group(world, "watch-chain-fob", [0.48, 1.695, 0.413]);
  fob.rotation.y = -0.6;
  ring(fob, materials.brass, [0, 0.007, 0.014], 0.021, 0.005);
  rod(fob, materials.brass, [-0.038, 0.013, 0], [0.038, 0.013, 0], 0.008).castShadow = false;
  // A half-hunter cover: a real hinged annulus with an open inspection window.
  lid = group(watch, "watch-lid", [-0.51, 0, 0.215]);
  const cover = materials.jade.clone(); cover.side = THREE.DoubleSide;
  resources.add(cover);
  mesh(lid, new THREE.RingGeometry(0.36, 0.5, 64), cover, [0.51, 0, 0]);
  ring(lid, materials.brass, [0.51, 0, 0], 0.49, 0.023);
  ring(lid, materials.gold, [0.51, 0, 0], 0.36, 0.015);
  label(lid, "Б. К.", [0.51, 0.425, 0.025], 0.23, 0.07, "#c7a768", "#263b33");
  glow = new THREE.PointLight(0xffcc72, 0, 3);
  glow.position.set(0, 0, 0.65);
  watch.add(glow);
}

function build() {
  sphere = new THREE.SphereGeometry(1, 32, 24);
  cylinder = new THREE.CylinderGeometry(1, 1, 1, 32);
  box = new THREE.BoxGeometry(1, 1, 1);
  material("porcelain", 0xe8e3d6, 0.03, 0.38);
  material("rose", 0xbc847b, 0, 0.68);
  material("roseLight", 0xd8a69a, 0, 0.65);
  material("nose", 0x995b53, 0.03, 0.38);
  material("seam", 0x776a55, 0, 0.8);
  material("whisker", 0xbcae86, 0.35, 0.52);
  material("coat", 0x17372d, 0.05, 0.82);
  material("lapel", 0x2c4b3c, 0.08, 0.44);
  material("waistcoat", 0x9c8151, 0.12, 0.78);
  material("piping", 0x7e8058, 0.3, 0.68);
  material("shirt", 0xf1e7d2, 0, 0.64);
  material("eyeWhite", 0xf7edda, 0, 0.18);
  material("iris", 0x8b551e, 0.15, 0.23);
  material("irisRim", 0x392718, 0, 0.3);
  material("bowFold", 0x9b5544, 0.05, 0.6);
  material("brass", 0xb9944d, 0.74, 0.3);
  material("gold", 0xd9b466, 0.7, 0.24);
  material("iron", 0x252e2a, 0.72, 0.38);
  material("jade", 0x263e34, 0.4, 0.32);
  material("black", 0x111813, 0.3, 0.16);
  material("oxblood", 0x783b32, 0.25, 0.4);
  material("dial", 0xeee1c2, 0, 0.7);
  material("ink", 0x26291f, 0.1, 0.5);
  material("floor", 0x151c17, 0.15, 0.85);
  buildStand(); buildRabbit(); buildWatch();
}

function setView(name = "home") {
  if (!camera || !controls) return;
  const view = views[name] || views.home;
  controls.target.set(...view.target);
  camera.position.set(...view.position);
  // Fit the entire rabbit in narrow portrait viewports as well as wide ones.
  if (name !== "watch" && camera.aspect < 0.8) {
    camera.position.sub(controls.target).multiplyScalar(0.8 / camera.aspect).add(controls.target);
  }
  controls.update();
  announceView(views[name] ? name : "home");
  draw();
}

function announceView(name) {
  currentView = name;
  window.dispatchEvent(new CustomEvent("wr:view-change", { detail: name }));
}

function adjustView(orbit = 0, zoom = 1) {
  if (!camera || !controls) return;
  const spherical = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
  spherical.theta += orbit * Math.PI / 12;
  spherical.radius = THREE.MathUtils.clamp(spherical.radius * zoom, controls.minDistance, controls.maxDistance);
  camera.position.setFromSpherical(spherical).add(controls.target);
  controls.update(); announceView(null); draw();
}

function draw() {
  if (renderer && !contextLost) renderer.render(world, camera);
}

function pose(dt = 1) {
  const blend = reducedMotion.matches ? 1 : 1 - Math.exp(-dt * 12);
  const angles = [state.earLeft + 9, -(state.earRight + 9)];
  let moving = Math.abs(lid.rotation.y - (state.won ? -2.1 : 0)) > 0.0001;
  ears.forEach((ear, i) => {
    const target = THREE.MathUtils.degToRad(angles[i]);
    moving ||= Math.abs(target - ear.rotation.z) > 0.0001;
    ear.rotation.z += (target - ear.rotation.z) * blend;
  });
  const periods = [43200, 3600, 60];
  hands.forEach((hand, i) => { hand.rotation.z = -(state.tick % periods[i]) / periods[i] * Math.PI * 2; });
  lid.rotation.y += ((state.won ? -2.1 : 0) - lid.rotation.y) * blend;
  glow.intensity += ((state.won ? 2.4 : 0) - glow.intensity) * blend;
  return moving;
}

function frame(time) {
  frameId = 0;
  if (!visible || contextLost || !renderer) return;
  const dt = previousTime ? Math.min((time - previousTime) / 1000, 0.05) : 0.016;
  previousTime = time;
  const moving = pose(dt);
  if (controls.update() || moving || needsRender) { draw(); needsRender = false; }
  frameId = requestAnimationFrame(frame);
}

function startLoop() {
  if (!frameId && visible && !contextLost) {
    previousTime = 0;
    frameId = requestAnimationFrame(frame);
  }
}

function destroy() {
  cancelAnimationFrame(frameId); frameId = 0;
  observer?.disconnect();
  if (renderer) {
    const canvas = renderer.domElement;
    canvas.removeEventListener("keydown", onKey);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    canvas.removeEventListener("webglcontextrestored", onContextRestored);
    controls?.dispose();
    world?.traverse(object => {
      if (object.geometry) resources.add(object.geometry);
      if (object.material) resources.add(object.material);
    });
    Object.values(materials).forEach(surface => resources.add(surface));
    resources.forEach(resource => resource.dispose()); resources.clear(); rings.clear();
    renderer.dispose(); canvas.remove();
    document.removeEventListener("visibilitychange", onVisibility);
  }
  renderer = controls = null;
}

function mount(element) {
  destroy();
  host = element;
  contextLost = false;
  needsRender = true;
  currentView = "home";
  visible = !document.hidden;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "low-power" });
  } catch (error) {
    host.dataset.renderer = "unavailable";
    host.textContent = "3D-видъ недоступенъ. Включите WebGL 2 въ браузерѣ. Показанія стенда и управленіе доступны на пультѣ.";
    document.querySelectorAll("[data-view],[data-orbit],[data-zoom]").forEach(button => { button.disabled = true; });
    return;
  }
  host.replaceChildren(renderer.domElement);
  host.dataset.renderer = "webgl";
  document.querySelectorAll("[data-view],[data-orbit],[data-zoom]").forEach(button => { button.disabled = false; });
  const canvas = renderer.domElement;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", "Трёхмѣрная модель Бѣлаго Кролика. Стрѣлки — поворотъ, плюсъ и минусъ — масштабъ, Home — исходный видъ.");
  canvas.setAttribute("aria-describedby", "scene-hint");
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.25;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  world = new THREE.Scene();
  world.background = new THREE.Color(0x111913);
  world.fog = new THREE.Fog(0x111913, 15, 38);
  world.add(new THREE.HemisphereLight(0xf5eddb, 0x414c36, 2.5));
  const key = new THREE.DirectionalLight(0xffe3b4, 4.5);
  key.position.set(-3, 7, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 6, bottom: -3, near: 0.5, far: 18 });
  key.shadow.bias = -0.0003;
  key.shadow.normalBias = 0.025;
  world.add(key);
  const rim = new THREE.DirectionalLight(0x99c9bd, 3);
  rim.position.set(4, 4, -3); world.add(rim);
  camera = new THREE.PerspectiveCamera(36, 1, 0.1, 80);
  controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.1;
  controls.enablePan = false;
  controls.minDistance = 3.2; controls.maxDistance = 19;
  controls.minPolarAngle = 0.4; controls.maxPolarAngle = Math.PI / 2 + 0.08;
  controls.rotateSpeed = 0.6;
  controls.addEventListener("start", () => announceView(null));
  build();
  pose();
  onKey = event => {
    const offset = camera.position.clone().sub(controls.target);
    const spherical = new THREE.Spherical().setFromVector3(offset);
    const step = Math.PI / 24;
    if (event.key === "Home") setView();
    else if (event.key === "ArrowLeft") spherical.theta -= step;
    else if (event.key === "ArrowRight") spherical.theta += step;
    else if (event.key === "ArrowUp") spherical.phi -= step;
    else if (event.key === "ArrowDown") spherical.phi += step;
    else if (event.key === "+" || event.key === "=") spherical.radius *= 0.9;
    else if (event.key === "-") spherical.radius /= 0.9;
    else return;
    if (event.key !== "Home") {
      spherical.radius = THREE.MathUtils.clamp(spherical.radius, controls.minDistance, controls.maxDistance);
      spherical.phi = THREE.MathUtils.clamp(spherical.phi, controls.minPolarAngle, controls.maxPolarAngle);
      camera.position.setFromSpherical(spherical).add(controls.target); controls.update();
      announceView(null);
    }
    event.preventDefault(); draw();
  };
  canvas.addEventListener("keydown", onKey);
  onVisibility = () => {
    visible = !document.hidden;
    if (visible) startLoop();
    else { cancelAnimationFrame(frameId); frameId = 0; }
  };
  document.addEventListener("visibilitychange", onVisibility);
  onContextLost = event => {
    event.preventDefault(); contextLost = true;
    cancelAnimationFrame(frameId); frameId = 0;
    host.dataset.renderer = "recovering";
  };
  onContextRestored = () => {
    contextLost = false; needsRender = true; host.dataset.renderer = "webgl"; startLoop();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);
  canvas.addEventListener("webglcontextrestored", onContextRestored);
  observer = new ResizeObserver(() => {
    const width = host.clientWidth, height = host.clientHeight;
    if (!width || !height) return;
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    if (currentView) setView(currentView);
    else draw();
  });
  observer.observe(host);
  startLoop();
}

function update(snapshot) {
  for (const [key, value] of [["earLeft", snapshot.earLeft], ["earRight", snapshot.earRight], ["tick", snapshot.clockTick]]) {
    if (Number.isFinite(value) && state[key] !== value) { state[key] = value; needsRender = true; }
  }
  if (typeof snapshot.won === "boolean" && state.won !== snapshot.won) {
    state.won = snapshot.won; needsRender = true;
  }
}

window.WRScene = { mount, update, win() { state.won = true; }, setView, adjustView, destroy };
