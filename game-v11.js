import { lighting } from "./light.js?v=18";
import { terrain, foliage, grassClump, swift, flax, pondShader, pondVertex } from "./art.js?v=18";
import { streets, spur, roadAt, phase, approach } from "./roads.js";
import { integrate } from "./physics.js?v=18";
import { createAudio } from "./audio.js?v=18";
// V11 keeps the opening drive and portfolio stops, and raises model, light and contact feedback.
export async function startDrive() {
  const T =
    await import("https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js");
  function mergeGeometries(parts) {
    const merged = new T.BufferGeometry();
    const positions = [],
      normals = [],
      indices = [];
    let offset = 0;
    for (const geo of parts) {
      const pos = geo.getAttribute("position");
      const nor = geo.getAttribute("normal");
      const idx = geo.getIndex();
      for (let i = 0; i < pos.count; i++) {
        positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
        normals.push(nor.getX(i), nor.getY(i), nor.getZ(i));
      }
      if (idx)
        for (let i = 0; i < idx.count; i++) indices.push(idx.getX(i) + offset);
      else for (let i = 0; i < pos.count; i++) indices.push(offset + i);
      offset += pos.count;
    }
    merged.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    merged.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
    merged.setIndex(indices);
    return merged;
  }
  const host = document.querySelector("#drive"),
    canvas = document.querySelector("#drive-world");
  const $ = (id) => document.getElementById(id),
    mobile = matchMedia("(max-width:760px)").matches,
    reduce = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const renderer = new T.WebGLRenderer({
    canvas,
    antialias: !mobile,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, mobile ? 1.35 : 1.8));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.2;
  const audio = createAudio();
  const scene = new T.Scene();
  scene.background = new T.Color("#f0a56e");
  scene.fog = new T.Fog("#f2b888", 78, 205);
  const camera = new T.OrthographicCamera(-15, 15, 10, -10, 0.1, 260);
  const post = lighting(T, renderer, camera, mobile);
  const hemi = new T.HemisphereLight("#ffd2b0", "#c46a52", 1.55);
  scene.add(hemi);
  const sun = new T.DirectionalLight("#ffb15a", 3.7);
  sun.position.set(-34, 20, -18);
  sun.castShadow = true;
  sun.shadow.mapSize.set(mobile ? 1024 : 2048, mobile ? 1024 : 2048);
  sun.shadow.camera.left = -20;
  sun.shadow.camera.right = 20;
  sun.shadow.camera.top = 20;
  sun.shadow.camera.bottom = -20;
  sun.shadow.camera.near = 0.4;
  sun.shadow.camera.far = 78;
  sun.shadow.normalBias = 0.018;
  sun.shadow.bias = -0.00025;
  sun.shadow.radius = 2.4;
  scene.add(sun, sun.target);
  const rim = new T.DirectionalLight("#7fe4ea", 1.05);
  rim.position.set(20, 12, 35);
  scene.add(rim);
  const bounce = new T.DirectionalLight("#ff9a62", 0.55);
  bounce.position.set(-8, 4, 18);
  scene.add(bounce);
  const M = (c, extra = {}) =>
    new T.MeshStandardMaterial({ color: c, roughness: 0.87, ...extra });
  const mat = {
    grass: M("#b7c86a"),
    road: M("#3c4452", { roughness: 0.7 }),
    curb: M("#f0b48a"),
    path: M("#e8b48c"),
    white: M("#fff0d3"),
    yellow: M("#edc95c"),
    dark: M("#263a40"),
    trunk: M("#8a5538"),
    glass: M("#1d3c52", { roughness: 0.12, metalness: 0.42 }),
    silver: M("#e4ecee", { metalness: 0.62, roughness: 0.22 }),
    rubber: M("#202826"),
    red: M("#bc4436"),
    green: M("#397957"),
    roof: M("#687d71"),
    cream: M("#f4dfb4"),
  };
  // Procedural surface grain in world coordinates; avoids stretched textures on long roads.
  function pavement() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const q = c.getContext("2d");
    q.fillStyle = "#d3d3d3";
    q.fillRect(0, 0, 256, 256);
    {
      q.strokeStyle = "#a2a2a2";
      q.lineWidth = 2;
      for (let y = 0; y < 256; y += 32) {
        q.beginPath();
        q.moveTo(0, y);
        q.lineTo(256, y);
        q.stroke();
        for (let x = y % 64 ? 16 : 0; x < 256; x += 32) {
          q.beginPath();
          q.moveTo(x, y);
          q.lineTo(x, y + 32);
          q.stroke();
        }
      }
    }
    const t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.colorSpace = T.SRGBColorSpace;
    t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    return t;
  }

  mat.path.map = pavement();
  terrain(T, mat);
  const geometry = new Map();
  function cubeGeo(w, h, d) {
    const k = [w, h, d].join(",");
    if (!geometry.has(k)) geometry.set(k, new T.BoxGeometry(w, h, d));
    return geometry.get(k);
  }
  function mesh(g, m, x = 0, y = 0, z = 0, parent = scene, shadow = true) {
    const o = new T.Mesh(g, m);
    o.position.set(x, y, z);
    o.castShadow = shadow;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  function box(w, h, d, m, x, y, z, parent = scene, shadow = true) {
    return mesh(cubeGeo(w, h, d), m, x, y, z, parent, shadow);
  }
  function cyl(r1, r2, h, m, x, y, z, parent = scene, n = 12) {
    return mesh(new T.CylinderGeometry(r1, r2, h, n), m, x, y, z, parent);
  }
  const V = (x, z) => new T.Vector3(x, 0, z);
  const points = [
    [0, -25],
    [0, -10],
    [0, 18],
    [0, 40],
    [0, 56],
    [0, 76],
    [2, 84],
    [6.5, 90.5],
    [8.5, 96],
    [6.5, 102],
    [2, 108],
    [0, 116],
    [0, 140],
    [0, 153],
    [0, 163],
  ].map((p) => V(...p));
  const route = new T.CatmullRomCurve3(points, false, "centripetal");
  route.arcLengthDivisions = 1500;
  const length = route.getLength();
  const at = (d) => route.getPointAt(T.MathUtils.clamp(d / length, 0, 1)),
    tangent = (d) =>
      route.getTangentAt(T.MathUtils.clamp(d / length, 0, 1)).normalize();
  const left = (d) => {
    const t = tangent(d);
    return new T.Vector3(t.z, 0, -t.x);
  };
  const pos = (d, l = 0) => at(d).addScaledVector(left(d), l);
  function nearest(x, z) {
    let best = Infinity,
      bd = 0;
    for (let d = 0; d <= length; d += 0.8) {
      let p = at(d),
        a = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (a < best) {
        best = a;
        bd = d;
      }
    }
    return bd;
  }
  function strip(l1, l2, y, material, start = 0, finish = length) {
    const vertices = [],
      indices = [];
    let n = Math.max(2, Math.ceil((finish - start) / 0.65));
    for (let i = 0; i <= n; i++) {
      const d = start + ((finish - start) * i) / n,
        a = pos(d, l1),
        b = pos(d, l2);
      vertices.push(a.x, y, a.z, b.x, y, b.z);
      if (i < n) {
        let k = i * 2;
        indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(indices);
    const uv = [];
    for (let i = 0; i < vertices.length; i += 3)
      uv.push(vertices[i] / 3, vertices[i + 2] / 3);
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.computeVertexNormals();
    const o = mesh(g, material, 0, 0, 0, scene, false);
    o.material.side = T.DoubleSide;
    return o;
  }
  // Road geometry is independent of the guided route. Junction arms are actual connected roads.
  const islandX = 0,
    islandZ = 96,
    outer = 12.8,
    inner = 5.4,
    half = 3.5;
  box(270, 0.3, 270, mat.grass, 0, -0.2, 67, scene, false);
  function flat(w, d, m, x, z, y = 0.04) {
    return box(w, 0.045, d, m, x, y, z, scene, false);
  }
  function rectRoad(x1, x2, z1, z2, axis, marks = true) {
    const x = (x1 + x2) / 2,
      z = (z1 + z2) / 2,
      w = x2 - x1,
      d = z2 - z1;
    flat(
      w + (axis === "z" ? 2.7 : 0),
      d + (axis === "x" ? 2.7 : 0),
      mat.path,
      x,
      z,
      0.018,
    );
    flat(
      w + (axis === "z" ? 0.55 : 0),
      d + (axis === "x" ? 0.55 : 0),
      mat.curb,
      x,
      z,
      0.038,
    );
    flat(w, d, mat.road, x, z, 0.065);
    if (!marks) return;
    if (axis === "z") {
      for (const xx of [x1 + 0.17, x2 - 0.17]) {
        const cut =
          x1 === 44.5 && xx < 45 && z1 < 22
            ? 22
            : x1 === -3.5 && xx > 3 && z1 < 39 && z2 > 39
              ? 39
              : null;
        if (cut === null) flat(0.095, d, mat.white, xx, z, 0.101);
        else
          for (const [a, b] of [
            [z1, cut - 2],
            [cut + 2, z2],
          ])
            flat(0.095, b - a, mat.white, xx, (a + b) / 2, 0.101);
      }
      for (let p = z1 + 1.1; p < z2 - 1; p += 4.1)
        flat(0.11, Math.min(1.75, z2 - p), mat.white, x, p, 0.104);
    } else {
      for (const zz of [z1 + 0.17, z2 - 0.17])
        flat(w, 0.095, mat.white, x, zz, 0.101);
      for (let p = x1 + 1.1; p < x2 - 1; p += 4.1)
        flat(Math.min(1.75, x2 - p), 0.11, mat.white, p, z, 0.104);
    }
  }
  // No lane lines pass through the signal junction.
  for (const [a, b, c, d, axis] of streets) {
    if (axis) rectRoad(a, b, c, d, axis);
    else {
      const x = (a + b) / 2,
        z = (c + d) / 2;
      flat(b - a + 2.7, d - c + 2.7, mat.path, x, z, 0.018);
      flat(b - a + 0.55, d - c + 0.55, mat.curb, x, z, 0.038);
      flat(b - a, d - c, mat.road, x, z, 0.065);
    }
  }
  // Junction mouths keep a curb on the corners, clear of the crossing roads.
  for (const x of [-48, 0, 48])
    for (const z of [-26, 56, 96, 144]) {
      if (x === 0 && z === 96) continue;
      for (const sx of [-1, 1])
        for (const sz of [-1, 1]) {
          flat(1.15, 0.28, mat.curb, x + sx * 4.15, z + sz * 3.55, 0.05);
          flat(0.28, 1.15, mat.curb, x + sx * 3.55, z + sz * 4.15, 0.05);
        }
    }
  flat(7.4, 12.5, mat.curb, 0, 160.5, 0.05);
  flat(6.8, 12.5, mat.road, 0, 160.5, 0.068);
  // Close the open road ends with a curb and a short sidewalk.
  for (const x of [-48, 48]) {
    flat(8.2, 1.15, mat.path, x, 148.15, 0.02);
    flat(7.5, 0.42, mat.curb, x, 147.72, 0.05);
    flat(8.2, 1.15, mat.path, x, -30.15, 0.02);
    flat(7.5, 0.42, mat.curb, x, -29.72, 0.05);
  }
  for (const z of [-26, 56, 96, 144]) {
    for (const x of [-52.15, 52.15]) {
      flat(1.15, 8.2, mat.path, x, z, 0.02);
      flat(0.42, 7.5, mat.curb, x + (x > 0 ? -0.38 : 0.38), z, 0.05);
    }
  }
  flat(8.2, 1.15, mat.path, 0, -30.15, 0.02);
  flat(7.5, 0.42, mat.curb, 0, -29.72, 0.05);
  const cover = M("#3a414c", { roughness: 0.55, metalness: 0.35 });
  for (const [x, z] of [
    [1.15, 8],
    [-1.2, 28],
    [1.05, 44],
    [-1.1, 72],
    [1.2, 124],
  ]) {
    const lid = mesh(new T.CircleGeometry(0.28, 18), cover, x, 0.112, z, scene, false);
    lid.rotation.x = -Math.PI / 2;
    const ring = mesh(
      new T.RingGeometry(0.28, 0.34, 18),
      mat.dark,
      x,
      0.113,
      z,
      scene,
      false,
    );
    ring.rotation.x = -Math.PI / 2;
  }

  // circular annulus, raised central island, two marked circulating lanes
  function ringSurface(r1, r2, y, m) {
    const o = mesh(
      new T.RingGeometry(r1, r2, 96),
      m,
      0,
      y,
      islandZ,
      scene,
      false,
    );
    o.rotation.x = -Math.PI / 2;
    return o;
  }
  ringSurface(inner, outer + 1.2, 0.024, mat.path);
  ringSurface(inner, outer + 0.34, 0.043, mat.curb);
  ringSurface(inner - 0.15, outer, 0.087, mat.road);
  // Wide mouths join both circulating lanes to every approach.
  for (const [x, z, alongZ] of [
    [0, 96 - 18.5, true],
    [0, 96 + 18.5, true],
    [-18.5, 96, false],
    [18.5, 96, false],
  ]) {
    flat(alongZ ? 15.8 : 26, alongZ ? 26 : 15.8, mat.path, x, z, 0.021);
    flat(alongZ ? 14.6 : 24.6, alongZ ? 24.6 : 14.6, mat.curb, x, z, 0.041);
    flat(alongZ ? 13.6 : 24.2, alongZ ? 24.2 : 13.6, mat.road, x, z, 0.072);
  }
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    const cx = Math.sin(a) * 11.1,
      cz = islandZ + Math.cos(a) * 11.1;
    const alongZ = q % 2 === 0;
    flat(alongZ ? 9.2 : 8.4, alongZ ? 8.4 : 9.2, mat.path, cx, cz, 0.02);
    flat(alongZ ? 8.3 : 7.6, alongZ ? 7.6 : 8.3, mat.curb, cx, cz, 0.04);
    flat(alongZ ? 7.6 : 8.1, alongZ ? 8.1 : 7.6, mat.road, cx, cz, 0.085);
  }
  cyl(inner, inner + 0.18, 0.26, mat.curb, 0, 0.145, islandZ, scene, 64);
  cyl(
    inner - 0.29,
    inner - 0.29,
    0.18,
    M("#8fbf4e"),
    0,
    0.29,
    islandZ,
    scene,
    64,
  );
  function arcMark(radius, a, b, width, material) {
    const vertices = [],
      ids = [];
    let n = Math.ceil(((b - a) * radius) / 0.22);
    for (let j = 0; j <= n; j++) {
      const t = a + ((b - a) * j) / n;
      for (const r of [radius - width / 2, radius + width / 2])
        vertices.push(r * Math.cos(t), 0.123, islandZ + r * Math.sin(t));
      if (j < n) {
        let k = j * 2;
        ids.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    g.setIndex(ids);
    g.computeVertexNormals();
    material.side = T.DoubleSide;
    mesh(g, material, 0, 0, 0, scene, false);
  }
  for (let j = 0; j < 24; j++)
    arcMark(
      9.0,
      (j * Math.PI) / 12,
      (j * Math.PI) / 12 + 0.145,
      0.115,
      mat.white,
    );
  for (let q = 0; q < 4; q++)
    arcMark(
      12.48,
      (q * Math.PI) / 2 + 0.31,
      ((q + 1) * Math.PI) / 2 - 0.31,
      0.09,
      mat.white,
    );
  // Four approach markings and give-way triangles; no lines across the circulating lanes.
  function markingTriangle(x, z, angle) {
    const g = new T.BufferGeometry();
    g.setAttribute(
      "position",
      new T.Float32BufferAttribute(
        [-0.27, 0.129, 0.3, 0.27, 0.129, 0.3, 0, 0.129, -0.31],
        3,
      ),
    );
    g.computeVertexNormals();
    const o = mesh(g, mat.white, x, 0, z, scene, false);
    o.rotation.y = angle;
  }
  for (let q = 0; q < 4; q++) {
    const a = (q * Math.PI) / 2;
    for (let j = 0; j < 4; j++) {
      let x = 0.38 + j * 0.68,
        z = -13.3;
      markingTriangle(
        x * Math.cos(a) + z * Math.sin(a),
        islandZ - x * Math.sin(a) + z * Math.cos(a),
        a,
      );
    }
  }
  for (let j = 0; j < 12; j++) {
    const a = (j * Math.PI) / 6;
    const x = 3.65 * Math.cos(a),
      z = islandZ + 3.65 * Math.sin(a);
    cyl(
      0.35,
      0.52,
      0.4,
      j % 2 ? M("#e0b45a") : M("#5ea84a"),
      x,
      0.51,
      z,
      scene,
      7,
    );
  }
  // Zebra crossing and stop bars on all four approaches of the signal junction.
  for (let j = -5; j <= 5; j++) {
    flat(0.32, 1.65, mat.white, j * 0.57, 50.5, 0.106);
    flat(0.32, 1.65, mat.white, j * 0.57, 61.5, 0.106);
    flat(1.65, 0.32, mat.white, -5.5, 56 + j * 0.57, 0.106);
    flat(1.65, 0.32, mat.white, 5.5, 56 + j * 0.57, 0.106);
  }
  flat(3.2, 0.16, mat.white, 1.75, 48.8, 0.109);
  flat(3.2, 0.16, mat.white, -1.75, 63.2, 0.109);
  flat(0.16, 3.2, mat.white, -7.0, 54.25, 0.109);
  flat(0.16, 3.2, mat.white, 7.0, 57.75, 0.109);
  // A real drive-through merge from the west side.
  function straightPatch(x1, z1, x2, z2, w, material, y) {
    const dx = x2 - x1,
      dz = z2 - z1,
      len = Math.hypot(dx, dz),
      o = flat(w, len, material, (x1 + x2) / 2, (z1 + z2) / 2, y);
    o.rotation.y = Math.atan2(dx, dz);
    return o;
  }
  // Keep the side street clear at the merge entrance.
  for (const p of spur) {
    straightPatch(...p, 4.4, mat.path, 0.02);
    straightPatch(...p, 3.7, mat.curb, 0.042);
    straightPatch(...p, 3.2, mat.road, 0.069);
  }
  for (const x of [-48, 48])
    for (const z of [56, 96]) {
      for (let j = 0; j < 4; j++)
        markingTriangle(
          x - Math.sign(x) * 4,
          z - Math.sign(x) * (0.45 + j * 0.74),
          (Math.sign(x) * Math.PI) / 2,
        );
    }
  for (let i = 0; i < 5; i++) {
    const t = i / 5;
    straightPatch(
      19 - 16 * t,
      22 + 17 * t,
      19 - 16 * (t + 0.09),
      22 + 17 * (t + 0.09),
      0.09,
      mat.white,
      0.11,
    );
  }
  // Garage driveway and parking apron at the end of the road.
  flat(8.4, 12.5, mat.path, 0, 160.5, 0.038);
  flat(6.8, 12.5, mat.road, 0, 160.5, 0.065);
  flat(0.11, 8, mat.white, -2.9, 159.8, 0.108);
  flat(0.11, 8, mat.white, 2.9, 159.8, 0.108);
  function label(text, sub = "", bg = "#234a39", fg = "#fff2d4", width = 512) {
    const c = document.createElement("canvas");
    c.width = width;
    c.height = 256;
    c.width = Math.max(1024, width * 2);
    const q = c.getContext("2d");
    q.fillStyle = bg;
    q.fillRect(0, 0, c.width, c.height);
    q.strokeStyle = fg;
    q.lineWidth = 5;
    q.strokeRect(9, 9, c.width - 18, c.height - 18);
    q.fillStyle = fg;
    q.textAlign = "center";
    q.textBaseline = "middle";
    q.font = text === "SINE" ? "900 218px system-ui" : "bold 82px system-ui";
    q.fillText(text, c.width / 2, sub ? 88 : 128, c.width - 64);
    if (sub) {
      q.font = "600 47px system-ui";
      q.fillText(sub, c.width / 2, 185, c.width - 64);
    }
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    return new T.MeshBasicMaterial({ map: tex, side: T.DoubleSide });
  }
  const props = [];
  function knockable(g, radius, span = 0) {
    g.userData.knockable = true;
    g.updateMatrixWorld(true);
    const bounds = new T.Box3().setFromObject(g);
    const size = bounds.getSize(new T.Vector3());
    const inv = g.matrixWorld.clone().invert();
    const local = new T.Box3();
    g.traverse((o) => {
      if (!o.isMesh || !o.geometry) return;
      o.geometry.computeBoundingBox();
      const bb = o.geometry.boundingBox.clone();
      bb.applyMatrix4(o.matrixWorld);
      bb.applyMatrix4(inv);
      local.union(bb);
    });
    const corners = [];
    for (const x of [local.min.x, local.max.x])
      for (const y of [local.min.y, local.max.y])
        for (const z of [local.min.z, local.max.z])
          corners.push(new T.Vector3(x, y, z));
    props.push({
      corners,
      halfX: Math.max(0.12, size.x * 0.5),
      halfY: Math.max(0.12, size.y * 0.5),
      halfZ: Math.max(0.12, size.z * 0.5),
      midY: (bounds.min.y + bounds.max.y) * 0.5 - g.position.y,
      g,
      r: radius,
      span,
      hx: g.position.x,
      hy: g.position.y,
      hz: g.position.z,
      hrx: g.rotation.x,
      hry: g.rotation.y,
      hrz: g.rotation.z,
      x: g.position.x,
      z: g.position.z,
      y: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spinX: 0,
      spinZ: 0,
      cool: 0,
    });
  }
  function sign(d, l, title, sub) {
    const p = pos(d, l),
      g = new T.Group();
    g.position.copy(p);
    g.rotation.y = Math.atan2(17, -23);
    scene.add(g);
    for (const x of [-0.85, 0.85])
      box(0.12, 2.1, 0.12, mat.dark, x, 1.05, 0, g);
    box(2.3, 0.95, 0.14, mat.dark, 0, 2.08, 0, g);
    mesh(
      new T.PlaneGeometry(2.2, 0.83),
      label(title, sub),
      0,
      2.08,
      -0.078,
      g,
      false,
    ).rotation.y = Math.PI;
    mesh(
      new T.PlaneGeometry(2.2, 0.83),
      label(title, sub),
      0,
      2.08,
      0.078,
      g,
      false,
    );
    knockable(g, 1.35);
    return g;
  }
  const stops = [
    {
      z: 12,
      title: "Research",
      name: "A foundation in science",
      metric: "MSc Physics · 2023",
      copy: "Machine learning and computational materials research at Harbin Institute of Technology. A second-author SCI publication and a master’s thesis.",
      href: "#research",
    },
    {
      z: 38,
      title: "Experience",
      name: "From research to practical work",
      metric: "2023–2025",
      copy: "A-Level physics teaching in English and hands-on swimming pool and residential facilities maintenance in Auckland.",
      href: "#experience",
    },
    {
      z: 65,
      title: "CuS Academy",
      name: "CuS Academy",
      metric: "100+ students served",
      copy: "Digital question banks, automated test generation, virtual laboratories and notebooks. 704 social followers and 53 registered accounts.",
      href: "#cus-case",
    },
    {
      z: 86,
      title: "Sine Driving",
      name: "Sine Driving School",
      metric: "1,000+ learners served",
      copy: "Content-led driving education brand with 2,766 Xiaohongshu followers and approximately 17,000 likes and saves.",
      href: "#sine-case",
    },
    {
      z: 118,
      title: "SafeInNZ",
      name: "Digital products & search",
      metric: "343 registered accounts",
      copy: "Theory quizzes, test routes, digital logbooks and AI tutor. Recorded first-page Google visibility and inclusion in a five-school ChatGPT recommendation test.",
      href: "#safeinnz-case",
    },
    {
      z: 150,
      title: "Contact",
      name: "Let’s talk.",
      metric: "Auckland, New Zealand",
      copy: "Open to full-time opportunities in business operations, digital growth and applied AI. Explore the full portfolio or get in touch.",
      href: "#contact",
    },
  ].map((s, i) => ({
    ...s,
    d: nearest(i === 3 ? 8.5 : 0, i === 3 ? 96 : s.z),
  }));
  const beaconMat = M("#68f7db", {
    emissive: "#22bba8",
    emissiveIntensity: 1.4,
  });
  const beacons = [],
    signAnchors = [];
  stops.forEach(() => {});
  function groupAt(x, z) {
    const g = new T.Group();
    g.position.set(x, 0, z);
    scene.add(g);
    return g;
  }
  const letterFace = M("#fffdf8", {
    roughness: 0.38,
    emissive: "#ffe7c2",
    emissiveIntensity: 0.22,
  });
  const letterSide = M("#2c3d42", { roughness: 0.5 });
  function sampleLetter(ch, height) {
    const canvas = document.createElement("canvas");
    canvas.width = 72;
    canvas.height = 96;
    const q = canvas.getContext("2d");
    q.clearRect(0, 0, 72, 96);
    q.fillStyle = "#fff";
    q.font = "900 78px Arial, sans-serif";
    q.textAlign = "center";
    q.textBaseline = "middle";
    q.fillText(ch, 36, 50);
    const img = q.getImageData(0, 0, 72, 96).data;
    const cols = 8,
      rows = 12;
    const cell = height / rows;
    const depth = Math.max(0.46, height * 0.24);
    const faceParts = [],
      sideParts = [];
    let minX = 99,
      maxX = -99;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        let hits = 0,
          samples = 0;
        const x0 = Math.floor((col * 72) / cols),
          x1 = Math.floor(((col + 1) * 72) / cols),
          y0 = Math.floor((row * 96) / rows),
          y1 = Math.floor(((row + 1) * 96) / rows);
        for (let y = y0; y < y1; y++)
          for (let x = x0; x < x1; x++) {
            const i = (y * 72 + x) * 4;
            samples++;
            if (img[i + 3] > 80 && img[i] > 150) hits++;
          }
        if (hits < samples * 0.28) continue;
        const bx = (col + 0.5 - cols / 2) * cell * 0.78;
        const by = (rows - row - 0.5) * cell;
        minX = Math.min(minX, bx);
        maxX = Math.max(maxX, bx);
        const side = new T.BoxGeometry(cell * 0.86, cell * 0.86, depth);
        side.translate(bx, by, 0);
        sideParts.push(side);
        const face = new T.BoxGeometry(cell * 0.74, cell * 0.74, depth * 0.92);
        face.translate(bx, by, depth * 0.08);
        faceParts.push(face);
      }
    }
    const g = new T.Group();
    if (sideParts.length) {
      const sideGeo = mergeGeometries(sideParts);
      const faceGeo = mergeGeometries(faceParts);
      sideParts.forEach((geo) => geo.dispose());
      faceParts.forEach((geo) => geo.dispose());
      const sideMesh = new T.Mesh(sideGeo, letterSide);
      const faceMesh = new T.Mesh(faceGeo, letterFace);
      sideMesh.castShadow = faceMesh.castShadow = true;
      sideMesh.receiveShadow = faceMesh.receiveShadow = true;
      g.add(sideMesh, faceMesh);
    }
    const width = Math.max(height * 0.34, maxX - minX + cell);
    return { g, width };
  }
  function placeWord(text, x, z, yaw, height, stop = -1, span = 0) {
    const chars = [...text.toUpperCase()];
    const letters = chars.map((ch) =>
      ch === " " ? { g: null, width: height * 0.34 } : sampleLetter(ch, height),
    );
    const gap = height * 0.1;
    let total =
      letters.reduce((sum, letter) => sum + letter.width, 0) +
      gap * (letters.length - 1);
    const scale = span > 0 ? span / total : 1;
    total *= scale;
    const anchor = groupAt(x, z);
    if (stop >= 0) signAnchors.push(anchor);
    let cursor = -total / 2;
    letters.forEach((letter, i) => {
      const width = letter.width * scale;
      if (letter.g) {
        const along = cursor + width / 2;
        const g = groupAt(x + Math.cos(yaw) * along, z - Math.sin(yaw) * along);
        g.rotation.y = yaw;
        g.scale.setScalar(scale);
        g.add(letter.g);
        letter.g.position.set(0, 0, 0);
        knockable(g, Math.max(0.9, width * 0.55));
        props[props.length - 1].stop = stop;
      }
      cursor += width + gap * scale;
    });
    return anchor;
  }
  placeWord("HENRY LIU", 0, -20.2, Math.PI, 2.35);
  const stopWords = [
    "RESEARCH",
    "EXPERIENCE",
    "CUS ACADEMY",
    "SINE DRIVE",
    "SAFEINNZ",
    "CONTACT",
  ];
  stops.forEach((s, i) => {
    const p = at(s.d);
    const t = tangent(s.d);
    const yaw = Math.atan2(t.x, t.z) + Math.PI;
    const wide = i === 2 || i === 3;
    placeWord(
      stopWords[i],
      p.x,
      p.z,
      yaw,
      wide ? 2.15 : 1.55,
      i,
      wide ? (i === 3 ? 13.5 : 8.6) : 0,
    );
  });
  const houseColors = ["#f0c09a", "#f6ddb8", "#6eb8b4", "#e8a878"],
    houseM = houseColors.map((c) => M(c));
  const roofM = ["#c45b4a", "#e08958", "#3e8f96"].map((c) => M(c));
  function gable(g, w, d, h, rise, m) {
    const ww = w / 2 + 0.24,
      dd = d / 2 + 0.25,
      y = h + 0.04;
    const a = [-ww, y, -dd],
      b = [ww, y, -dd],
      c = [0, y + rise, -dd],
      D = [-ww, y, dd],
      E = [ww, y, dd],
      F = [0, y + rise, dd];
    const v = [...a, ...b, ...c, ...D, ...E, ...F];
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(v, 3));
    geo.setIndex([
      0, 2, 1, 3, 4, 5, 0, 3, 5, 0, 5, 2, 1, 2, 5, 1, 5, 4, 0, 1, 4, 0, 4, 3,
    ]);
    geo.computeVertexNormals();
    m.side = T.DoubleSide;
    mesh(geo, m, 0, 0, 0, g);
    box(0.1, 0.1, d + 0.56, mat.dark, 0, y + rise + 0.03, 0, g);
    for (const x of [-ww, ww])
      box(0.09, 0.11, d + 0.54, mat.cream, x, y - 0.025, 0, g);
    for (let j = 0; j < 5; j++) {
      const z = -dd + ((j + 0.5) * d) / 5;
      for (let side of [-1, 1]) {
        const o = box(
          Math.hypot(ww, rise),
          0.025,
          0.035,
          mat.dark,
          side * ww * 0.5,
          y + rise * 0.5 + 0.035,
          z,
          g,
          false,
        );
        o.rotation.z = side * -Math.atan2(rise, ww);
      }
    }
  }
  const buildingBounds = [];
  const windowLight = M("#ffe0a8", {
    emissive: "#ff9a3c",
    emissiveIntensity: 2.15,
  });
  const lampLight = M("#fff1c8", {
    emissive: "#ffb24a",
    emissiveIntensity: 4.1,
  });
  function building(x, z, n, large = false) {
    const g = groupAt(x, z);
    g.rotation.y = n % 2 ? 0.12 : -0.1;
    const w = large ? 6.7 : 4.8,
      d = large ? 5.2 : 3.7,
      h = large ? 3.3 : 2.5;
    buildingBounds.push({ x, z, w: w / 2 + 0.45, d: d / 2 + 0.45 });
    box(w + 0.28, 0.16, d + 0.28, mat.curb, 0, 0.08, 0, g, false);
    box(w, h, d, houseM[n % 4], 0, h / 2, 0, g);
    for (const sx of [-1, 1])
      for (const sz of [-1, 1])
        box(0.28, h, 0.28, houseM[n % 4], sx * (w * 0.5 - 0.02), h / 2, sz * (d * 0.5 - 0.02), g);
    box(w + 0.08, 0.08, d + 0.08, mat.cream, 0, h - 0.02, 0, g, false);
    box(w + 0.42, 0.12, d + 0.42, mat.cream, 0, h + 0.02, 0, g, false);
    gable(g, w, d, h, 1.45, roofM[n % 3]);
    box(0.16, 0.08, 0.16, lampLight, 0.5, 1.92, -d / 2 - 0.16, g, false);
    box(0.9, 1.8, 0.08, mat.dark, 0.5, 0.9, -d / 2 - 0.05, g);
    for (let side of [-1, 1]) {
      box(1.35, 0.99, 0.1, mat.cream, side * 1.45, 1.52, -d / 2 - 0.06, g);
      box(
        1.2,
        0.83,
        0.12,
        (n + side) % 3 ? windowLight : mat.glass,
        side * 1.45,
        1.52,
        -d / 2 - 0.12,
        g,
      );
      box(0.05, 0.88, 0.13, mat.cream, side * 1.45, 1.52, -d / 2 - 0.14, g);
      box(1.1, 0.9, 0.11, mat.glass, side * 1.4, 1.55, d / 2 + 0.06, g);
    }
    for (const side of [-1, 1]) {
      box(0.11, 1.18, 1.14, mat.cream, side * w * 0.5, 1.42, 0.28, g);
      box(
        0.12,
        1.01,
        0.98,
        n % 2 ? mat.glass : windowLight,
        side * (w * 0.5 + 0.03),
        1.42,
        0.28,
        g,
      );
      box(0.13, 0.055, 1, mat.cream, side * (w * 0.5 + 0.06), 1.53, 0.28, g);
      box(0.13, 1.05, 0.05, mat.cream, side * (w * 0.5 + 0.06), 1.4, 0.28, g);
      box(0.14, 1.96, 0.14, mat.cream, side * 1.31, 0.98, -d * 0.5 - 0.93, g);
    }
    box(3.05, 0.14, 1.13, roofM[n % 3], 0, 2.05, -d * 0.5 - 0.5, g).rotation.x =
      -0.1;
    box(0.43, 1.34, 0.48, mat.trunk, -1.28, h + 1.03, 0.95, g);
    box(0.55, 0.12, 0.59, mat.cream, -1.28, h + 1.74, 0.95, g);
    box(w * 0.6, 0.15, 1, mat.path, 0, 0.08, -d / 2 - 0.45, g);
    return g;
  }
  function fence(x, z, count, angle = 0) {
    const g = groupAt(x, z);
    g.rotation.y = angle;
    for (let j = 0; j < count; j++) {
      box(0.12, 0.85, 0.12, mat.cream, j * 0.65, 0.42, 0, g);
      if (j < count - 1) {
        box(0.66, 0.1, 0.1, mat.cream, j * 0.65 + 0.32, 0.27, 0, g);
        box(0.66, 0.1, 0.1, mat.cream, j * 0.65 + 0.32, 0.65, 0, g);
      }
    }
    knockable(g, 0.85, (count - 1) * 0.65);
  }
  const reserved = stops.map((s) => pos(s.d, -9));
  const nearCross = (p, m = 6) =>
    Math.abs(p.z - 56) < m || Math.abs(p.z - 96) < m;
  for (let d = 8; d < length - 10; d += 13) {
    for (let side of [-1, 1]) {
      if (side < 0 && stops.some((s) => Math.abs(s.d - d) < 6)) continue;
      const p = pos(d, side * (10 + (Math.floor(d) % 3)));
      if (
        p.z < -19 ||
        Math.hypot(p.x, p.z - 96) < 17 ||
        nearCross(p, 9) ||
        p.z > 136 ||
        roadAt(p.x, p.z) ||
        (p.x > 0 && p.z > 15 && p.z < 43)
      )
        continue;
      building(p.x, p.z, Math.floor(d) + (side > 0 ? 1 : 0));
      fence(p.x + 2, p.z - 2, 5);
    }
  }
  // Landmark districts are built separately below.
  // Start plaza with a dimensional gateway and painted start line.
  const start = at(17);
  const gate = groupAt(start.x, start.z);
  for (const x of [-4.7, 4.7]) {
    box(0.5, 3.6, 0.5, mat.dark, x, 1.8, 0, gate);
    box(0.9, 0.26, 0.9, mat.curb, x, 0.13, 0, gate);
  }
  box(10, 0.72, 0.46, mat.dark, 0, 3.8, 0, gate);
  mesh(
    new T.PlaneGeometry(6.7, 0.64),
    label("HENRY LIU", "THE PORTFOLIO DRIVE", "#31563f"),
    0,
    3.8,
    -0.24,
    gate,
    false,
  ).rotation.y = Math.PI;
  for (let a = 0; a < 12; a++)
    for (let b = 0; b < 2; b++)
      if ((a + b) % 2 === 0)
        flat(
          0.55,
          0.55,
          mat.white,
          start.x - 3.05 + a * 0.55,
          start.z + b * 0.55,
          0.095,
        );
  const flags = [];
  for (const side of [-1, 1]) {
    const p = pos(21, side * 5.3),
      g = groupAt(p.x, p.z);
    cyl(0.06, 0.08, 3.1, mat.dark, 0, 1.55, 0, g, 8);
    const banner = mesh(
      new T.PlaneGeometry(0.74, 1.85, 7, 12),
      label("SINE", "DRIVE / EXPLORE", "#365e46", "#f7e2a5", 256),
      side * 0.42,
      2.07,
      0,
      g,
    );
    banner.rotation.y = side * 0.1;
    flags.push(banner);
    knockable(g, 0.85);
  }
  const poleM = M("#63776e");
  const lampGroups = [];
  function lamp(p) {
    if (roadAt(p.x, p.z) || nearCross(p, 5) || Math.abs(p.z - 144) < 5) return;
    const g = groupAt(p.x, p.z);
    cyl(0.075, 0.1, 4, poleM, 0, 2, 0, g, 8);
    box(1.2, 0.1, 0.1, poleM, -0.55, 3.95, 0, g);
    box(0.45, 0.12, 0.25, lampLight, -1.1, 3.87, 0, g);
    lampGroups.push(g);
    knockable(g, 0.78);
  }
  for (let d = 20; d < length; d += 15) lamp(pos(d, 4.7));
  const coneM = M("#e36a32"),
    crateM = M("#c9844a"),
    binM = M("#3f6f78"),
    tireM = M("#2a3030"),
    hedgeM = M("#4f8a3c");
  function roadside(d, side, kind) {
    const p = pos(d, side * 5.6);
    if (
      roadAt(p.x, p.z) ||
      nearCross(p, 7) ||
      Math.hypot(p.x, p.z - 96) < 16 ||
      p.z < -16 ||
      p.z > 150
    )
      return;
    const g = groupAt(p.x, p.z);
    g.rotation.y = side > 0 ? 0.2 : -0.2;
    if (kind === 0) {
      cyl(0.16, 0.28, 0.72, coneM, 0, 0.4, 0, g, 8);
      box(0.42, 0.06, 0.42, mat.white, 0, 0.08, 0, g);
    } else if (kind === 1) {
      box(0.7, 0.55, 0.55, crateM, 0, 0.3, 0, g);
      box(0.74, 0.06, 0.58, mat.cream, 0, 0.58, 0, g);
    } else if (kind === 2) {
      box(0.48, 0.7, 0.42, binM, 0, 0.38, 0, g);
      box(0.52, 0.08, 0.46, mat.dark, 0, 0.76, 0, g);
    } else if (kind === 3) {
      for (let j = 0; j < 3; j++) {
        const tire = cyl(0.28, 0.28, 0.16, tireM, 0, 0.16 + j * 0.17, 0, g, 12);
        tire.rotation.x = Math.PI / 2;
      }
    } else if (kind === 4) {
      box(1.5, 0.7, 0.55, hedgeM, 0, 0.38, 0, g);
      box(1.6, 0.16, 0.62, M("#6aa24a"), 0, 0.78, 0, g);
    } else if (kind === 5) {
      box(1.3, 0.1, 0.42, mat.trunk, 0, 0.42, 0, g);
      box(0.1, 0.42, 0.42, mat.trunk, -0.52, 0.21, 0, g);
      box(0.1, 0.42, 0.42, mat.trunk, 0.52, 0.21, 0, g);
    } else {
      cyl(0.12, 0.14, 0.85, mat.cream, 0, 0.44, 0, g, 8);
      box(0.28, 0.08, 0.28, coneM, 0, 0.9, 0, g);
    }
    knockable(g, kind === 4 || kind === 5 ? 1.05 : 0.7);
  }
  for (let d = 10, n = 0; d < length - 8; d += 7.5, n++)
    roadside(d, n % 2 ? 1 : -1, n % 7);
  const signalD = nearest(0, 48.8);
  const signalLights = [];
  for (let q = 0; q < 4; q++) {
    const angle = (q * Math.PI) / 2,
      p = new T.Vector3(
        4.15 * Math.cos(angle) + 7.2 * Math.sin(angle),
        0,
        56 + 4.15 * Math.sin(angle) - 7.2 * Math.cos(angle),
      );
    let g = groupAt(p.x, p.z);
    g.rotation.y = -angle;
    cyl(0.09, 0.12, 3.1, poleM, 0, 1.55, 0, g);
    box(0.35, 1.05, 0.32, mat.dark, 0, 2.85, 0, g);
    knockable(g, 0.8);
    let lamps = [];
    for (let i = 0; i < 3; i++) {
      let m = M("#36443c", { emissive: "#000000", emissiveIntensity: 1.5 });
      let l = mesh(
        new T.SphereGeometry(0.105, 12, 8),
        m,
        0,
        3.18 - i * 0.32,
        -0.18,
        g,
      );
      lamps.push(m);
    }
    signalLights.push(lamps);
  }
  // Dense but batched landscape: individually shaded tree crowns, grasses and flowers.
  let seed = 20261220;
  function rnd() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const batches = new Map(),
    dummy = new T.Object3D();
  function inst(key, g, m, p, scale, rotation = 0) {
    if (!batches.has(key)) batches.set(key, { g, m, items: [] });
    dummy.position.copy(p);
    dummy.rotation.set(0, rotation, 0);
    dummy.scale.set(...scale);
    dummy.updateMatrix();
    batches.get(key).items.push(dummy.matrix.clone());
  }
  function lakeAmount(x, z) {
    const u = (x + 23) / 9,
      v = (127 - z) / 13,
      a = Math.atan2(v, u),
      edge = 1 + 0.07 * Math.sin(3 * a) + 0.035 * Math.cos(7 * a);
    return clampLake((edge - Math.hypot(u, v)) / 0.18);
  }
  function clampLake(t) {
    return Math.max(0, Math.min(1, t));
  }
  function nearLake(x, z, pad = 0) {
    const u = (x + 23) / 9,
      v = (127 - z) / 13,
      a = Math.atan2(v, u);
    return (
      Math.hypot(u, v) <
      1.06 + 0.07 * Math.sin(3 * a) + 0.035 * Math.cos(7 * a) + pad / 9
    );
  }
  const crownGeo = foliage(T, mobile),
    leafGeo = new T.IcosahedronGeometry(1, 1),
    trunkGeo = new T.CylinderGeometry(0.11, 0.24, 1, 9);
  const greens = ["#3f9a58", "#9ccc45", "#e0b23a", "#e06a42"].map((c) =>
    M(c, { vertexColors: true, side: T.DoubleSide }),
  );
  const grassM = ["#6aaa42", "#a4cc48", "#d0d45a", "#86b848"].map((c) => M(c));
  const floral = ["#ffc14e", "#ffd7a0", "#ff8d78"].map((c) => M(c));
  for (let d = 3; d < length; d += 2.3) {
    for (const side of [-1, 1]) {
      const l = side * (side > 0 ? 10 + rnd() * 15 : 7 + rnd() * 15),
        p = pos(d, l);
      if (
        nearCross(p, 6) ||
        Math.abs(p.z + 26) < 6 ||
        Math.hypot(p.x, p.z - 96) < 15 ||
        reserved.some((q) => q.distanceTo(p) < 5) ||
        p.z > 138 ||
        roadAt(p.x, p.z) ||
        (p.x > 0 && p.z > 15 && p.z < 43)
      )
        continue;
      let h = side > 0 ? 1.5 + rnd() * 1.7 : 2.1 + rnd() * 3.1,
        idx = Math.floor(rnd() * 4);
      if (nearLake(p.x, p.z, 1.5)) {
        // Consume the same seeded draws to keep the rest of the town unchanged.
        const count = rnd() < 0.62 ? 45 : 15;
        for (let i = 0; i < count; i++) rnd();
        continue;
      }
      if (rnd() < 0.62) {
        buildingBounds.push({ x: p.x, z: p.z, w: 0.24, d: 0.24 });
        inst("trunk", trunkGeo, mat.trunk, new T.Vector3(p.x, h * 0.35, p.z), [
          1,
          h * 0.7,
          1,
        ]);
        for (let j = 0; j < 5; j++)
          inst(
            "tree" + idx,
            crownGeo,
            greens[idx],
            new T.Vector3(
              p.x + Math.cos(j * 2.4) * h * 0.24,
              h * 0.73 + (j % 3) * h * 0.16,
              p.z + Math.sin(j * 2.4) * h * 0.24,
            ),
            [h * 0.38, h * 0.32, h * 0.38],
            rnd() * 6.28,
          );
        for (let j = 0; j < 10; j++) {
          const a = rnd() * 6.28,
            rr = h * (0.16 + rnd() * 0.28);
          inst(
            "leaves" + idx,
            leafGeo,
            floral[idx % 3],
            new T.Vector3(
              p.x + Math.cos(a) * rr,
              h * 0.68 + rnd() * h * 0.55,
              p.z + Math.sin(a) * rr,
            ),
            [h * 0.055, h * 0.045, h * 0.055],
            rnd() * 6.28,
          );
        }
      } else
        for (let j = 0; j < 5; j++) {
          let f = new T.Vector3(
            p.x + (rnd() - 0.5) * 1.7,
            0.24,
            p.z + (rnd() - 0.5) * 1.7,
          );
          inst(
            "bush" + idx,
            leafGeo,
            grassM[idx],
            f,
            [0.42, 0.42, 0.44],
            rnd() * 6.28,
          );
        }
    }
  }
  const grassGeo = grassClump(T);
  const grassMats = grassM.map((c) =>
    M(c.color, { vertexColors: true, side: T.DoubleSide }),
  );
  const pebbleM = M("#cbb89a");
  function clearOfRoad(x, z, pad = 2.45) {
    if (roadAt(x, z) || nearLake(x, z, 0.4)) return false;
    for (const [dx, dz] of [
      [pad, 0],
      [-pad, 0],
      [0, pad],
      [0, -pad],
      [pad * 0.72, pad * 0.72],
      [-pad * 0.72, pad * 0.72],
      [pad * 0.72, -pad * 0.72],
      [-pad * 0.72, -pad * 0.72],
    ])
      if (roadAt(x + dx, z + dz)) return false;
    return !buildingBounds.some(
      (o) => Math.abs(x - o.x) < o.w + 0.45 && Math.abs(z - o.z) < o.d + 0.45,
    );
  }
  const grassStep = mobile ? 0.92 : 0.64;
  for (let x = -57; x <= 57; x += grassStep) {
    for (let z = -32; z <= 154; z += grassStep) {
      const gx = x + (rnd() - 0.5) * grassStep * 0.7,
        gz = z + (rnd() - 0.5) * grassStep * 0.7;
      if (
        !clearOfRoad(gx, gz) ||
        Math.hypot(gx, gz - 96) < 14.6 ||
        gz > 152 ||
        (gx > 0 && gz > 15 && gz < 43)
      )
        continue;
      const idx = Math.floor(rnd() * 4),
        s = 1.05 + rnd() * 0.55;
      inst(
        "grass" + idx,
        grassGeo,
        grassMats[idx],
        new T.Vector3(gx, 0.01, gz),
        [s, 0.95 + rnd() * 0.45, s],
        rnd() * 6.28,
      );
      if (rnd() < 0.045)
        inst(
          "flower" + (idx % 3),
          leafGeo,
          floral[idx % 3],
          new T.Vector3(gx + (rnd() - 0.5) * 0.3, 0.38, gz + (rnd() - 0.5) * 0.3),
          [0.09, 0.08, 0.09],
        );
      if (rnd() < 0.08)
        inst(
          "pebble",
          leafGeo,
          pebbleM,
          new T.Vector3(gx, 0.08, gz),
          [0.18 + rnd() * 0.16, 0.09, 0.16 + rnd() * 0.12],
          rnd() * 6,
        );
      if (rnd() < 0.06)
        inst(
          "shrub",
          leafGeo,
          grassM[(idx + 1) % 4],
          new T.Vector3(gx, 0.32, gz),
          [0.48, 0.4, 0.46],
          rnd() * 6,
        );
    }
  }
  const dirtM = M("#c6a46a");
  for (let i = 0; i < 70; i++) {
    const x = (rnd() - 0.5) * 100,
      z = -20 + rnd() * 160;
    if (!clearOfRoad(x, z, 3.2) || Math.hypot(x, z - 96) < 16) continue;
    flat(2.4 + rnd() * 3.2, 1.6 + rnd() * 2.2, dirtM, x, z, 0.03);
    if (rnd() < 0.55)
      for (let k = 0; k < 4; k++)
        inst(
          "wildflower" + (k % 3),
          leafGeo,
          floral[k % 3],
          new T.Vector3(x + (rnd() - 0.5) * 1.2, 0.34, z + (rnd() - 0.5) * 1.1),
          [0.12, 0.1, 0.12],
        );
  }
  const fan = flax(T),
    fanMat = M("#ffffff", { vertexColors: true, side: T.DoubleSide });
  function plant(x, z, y, size, a) {
    inst("harakeke", fan, fanMat, V(x, z).setY(y), [size, size, size], a);
  }
  for (let j = 0; j < 66; j++) {
    const a = j * 2.4,
      r = 1.1 + 3.53 * Math.sqrt(j / 66);
    plant(
      Math.cos(a) * r,
      96 + Math.sin(a) * r,
      0.36,
      0.65 + 0.24 * Math.cos(a * 5),
      a,
    );
  }
  for (let j = 0; j < 70; j++) {
    const a = j * 2.4,
      r =
        1.13 +
        0.07 * Math.sin(3 * a) +
        0.035 * Math.cos(7 * a) +
        0.06 * Math.sin(j * 8);
    plant(
      -23 + Math.cos(a) * 9 * r,
      127 - Math.sin(a) * 13 * r,
      -0.04,
      0.82 + 0.32 * Math.sin(5 * a),
      a,
    );
  }
  for (let j = 0; j < 180; j++) {
    const x = (j % 2 ? 1 : -1) * (5.85 + 1.28 * (1 + Math.cos(j * 7))),
      z = j * 0.91 - 20;
    if (
      nearCross({ z }, 6) ||
      Math.abs(z - 144) < 6 ||
      Math.hypot(x, z - 96) < 15 ||
      !clearOfRoad(x, z, 2.1) ||
      (x > 0 && z > 19 && z < 43)
    )
      continue;
    plant(x, z, -0.03, 0.41 + 0.27 * Math.cos(j * 3.2), j);
  }
  for (const { g, m, items } of batches.values()) {
    const batch = new T.InstancedMesh(g, m, items.length);
    batch.userData.wind = items;
    batch.userData.windKind =
      g === grassGeo
        ? "grass"
        : g === trunkGeo
          ? "trunk"
          : g === crownGeo
            ? "crown"
            : "leaf";
    items.forEach((a, i) => batch.setMatrixAt(i, a));
    batch.castShadow = items.length < 500;
    batch.receiveShadow = true;
    scene.add(batch);
  }
  const windBatches = scene.children.filter(
    (o) => o.userData.wind && o.userData.windKind !== "trunk",
  );
  const ranges = [];
  const ridgeM = [M("#c98462"), M("#b56d52"), M("#d7a07a")];
  function ridge(x, z, s, tone) {
    const rock = mesh(
      new T.IcosahedronGeometry(1, 1),
      ridgeM[tone % 3],
      x,
      s * 0.28,
      z,
    );
    rock.scale.set(s * 1.15, s * 0.92, s * 1.05);
    rock.rotation.y = tone * 0.7;
    ranges.push({ x, z, r: s * 1.02 });
  }
  let ridgeTone = 0;
  for (let z = -52; z <= 176; z += 8.5) {
    ridge(-78, z, 6.4 + (ridgeTone % 3) * 0.45, ridgeTone++);
    ridge(78, z, 6.6 + (ridgeTone % 3) * 0.45, ridgeTone++);
  }
  for (let x = -70; x <= 70; x += 8.5) {
    ridge(x, -52, 6.3 + (ridgeTone % 3) * 0.4, ridgeTone++);
    if (Math.abs(x) > 10) ridge(x, 176, 6.2 + (ridgeTone % 3) * 0.4, ridgeTone++);
  }
  // Original stylised landmark districts, built to read as silhouettes from the fixed camera.
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const q = c.getContext("2d"),
      g = q.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,.85)");
    g.addColorStop(0.22, "rgba(255,255,255,.30)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    q.fillStyle = g;
    q.fillRect(0, 0, 128, 128);
    return new T.CanvasTexture(c);
  })();
  const glowMat = M("#58e7ce", {
      emissive: "#40e2cf",
      emissiveIntensity: 1.8,
      roughness: 0.45,
    }),
    warmLamp = M("#ffcf80", { emissive: "#ffb055", emissiveIntensity: 1.6 });
  const darkTrim = M("#2e3b49"),
    copper = M("#bf7760"),
    panelM = M("#29445a"),
    paving = M("#e2a078"),
    waterEdge = M("#f0c09a");
  function glow(x, y, z, color, size, parent = scene) {
    const a = new T.Sprite(
      new T.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity: 0.43,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    );
    a.position.set(x, y, z);
    a.scale.set(size, size, 1);
    parent.add(a);
    return a;
  }
  for (const g of lampGroups) glow(-1.1, 3.78, 0, "#ffc56a", 2.15, g);
  function lightBar(g, x, y, z, w = 0.9, h = 0.12) {
    box(w, h, 0.1, glowMat, x, y, z, g, false);
    glow(x, y, z - 0.08, "#49efc5", w * 2.0, g);
  }
  function landmark(d, i) {
    const p = pos(d, -9.7),
      g = groupAt(p.x, p.z);
    g.rotation.y = Math.PI * 0.13;
    box(8.2, 0.22, 7.3, paving, 0, 0.09, 0, g);
    box(7.6, 0.08, 6.9, mat.path, 0, 0.24, 0, g);
    const title = stops[i].title;
    if (i === 0) {
      // observatory: dome, rotating armillary and laboratory windows
      box(5.5, 2.65, 4.6, houseM[0], 0, 1.52, 0, g);
      box(5.7, 0.2, 4.8, darkTrim, 0, 2.9, 0, g);
      const dome = mesh(
        new T.SphereGeometry(1.65, 16, 9, 0, Math.PI * 2, 0, Math.PI / 2),
        mat.silver,
        0,
        3.0,
        0,
        g,
      );
      box(0.18, 1.6, 0.22, darkTrim, 0.1, 3.65, -1.2, g);
      for (let j = 0; j < 4; j++)
        lightBar(g, -1.75 + j * 1.15, 1.75, -2.35, 0.73, 0.78);
      cyl(0.45, 0.6, 1.2, darkTrim, 2.85, 0.75, -2.7, g, 8);
      const orbit = mesh(
        new T.TorusGeometry(0.63, 0.035, 6, 24),
        glowMat,
        2.85,
        1.76,
        -2.7,
        g,
        false,
      );
      orbit.rotation.y = 0.6;
      orbit.rotation.x = 0.55;
    } else if (i === 1) {
      // maintenance workshop
      box(5.9, 2.6, 4.8, houseM[1], 0, 1.52, 0, g);
      box(6.3, 0.28, 5.2, darkTrim, 0, 2.98, 0, g);
      for (let j = 0; j < 8; j++)
        box(3.6, 0.19, 0.11, roofM[0], 0, 0.5 + j * 0.23, -2.46, g);
      box(0.16, 2, 0.16, copper, -2.05, 1.4, -2.48, g);
      box(0.16, 2, 0.16, copper, 2.05, 1.4, -2.48, g);
      box(0.7, 0.72, 0.7, mat.yellow, 2.8, 0.54, -2.7, g);
      lightBar(g, 0, 2.6, -2.49, 3.5);
    } else if (i === 2) {
      // academy: two storeys with recessed luminous glazing
      box(6.6, 3.65, 4.6, houseM[1], 0, 2.02, 0, g);
      box(6.9, 0.25, 4.9, darkTrim, 0, 3.94, 0, g);
      for (let floor = 0; floor < 2; floor++)
        for (let j = 0; j < 5; j++) {
          box(
            0.88,
            1.0,
            0.16,
            darkTrim,
            -2.35 + j * 1.17,
            1.25 + floor * 1.65,
            -2.34,
            g,
          );
          lightBar(g, -2.35 + j * 1.17, 1.25 + floor * 1.65, -2.44, 0.67, 0.73);
        }
      box(2.5, 0.17, 1.3, copper, 0, 2.08, -2.9, g);
    } else if (i === 3) {
      // driving school training kiosk, cones and practice markings
      box(4.7, 2.15, 3.1, darkTrim, 0, 1.33, 0.25, g);
      box(5.1, 0.25, 3.5, mat.yellow, 0, 2.57, 0.25, g);
      for (let j = 0; j < 3; j++)
        lightBar(g, -1.4 + j * 1.4, 1.45, -1.35, 0.95, 0.69);
      for (let j = 0; j < 5; j++) {
        const x = -3 + j * 1.5,
          z = -2.55;
        cyl(0.04, 0.22, 0.55, copper, x, 0.52, z, g, 8);
        cyl(0.13, 0.16, 0.13, mat.white, x, 0.55, z, g, 8);
        box(0.48, 0.07, 0.48, darkTrim, x, 0.29, z, g);
      }
    } else if (i === 4) {
      // SafeInNZ digital studio, lit vertical fins and luminous circuit floor
      box(5.7, 3.6, 4.6, darkTrim, 0, 2.02, 0, g);
      box(6.0, 0.22, 4.9, panelM, 0, 3.94, 0, g);
      for (let j = 0; j < 7; j++) {
        box(0.08, 3.1, 0.2, glowMat, -2.6 + j * 0.86, 2.02, -2.41, g, false);
        box(0.42, 2.5, 0.11, mat.glass, -2.6 + j * 0.86 + 0.26, 2.0, -2.36, g);
      }
      lightBar(g, 0, 3.7, -2.48, 5.4, 0.16);
      for (let j = 0; j < 4; j++)
        box(0.7, 0.045, 0.045, glowMat, -1.25 + j * 0.85, 0.3, -3.1, g, false);
      glow(0, 2.2, -2.65, "#43edd3", 5, g);
    } else {
      // lookout pavilion and contact terminal
      for (const x of [-2.65, 2.65])
        for (const z of [-1.65, 1.65])
          box(0.24, 2.65, 0.24, darkTrim, x, 1.55, z, g);
      box(6.3, 0.35, 4.2, roofM[0], 0, 3.02, 0, g);
      box(3.7, 0.4, 0.65, copper, 0, 0.64, 0.9, g);
      box(3.7, 0.18, 0.65, mat.silver, 0, 0.94, 0.9, g);
      box(0.75, 1.7, 0.35, darkTrim, 0, 1.1, -1, g);
      lightBar(g, 0, 1.5, -1.2, 0.5, 0.55);
    }
    const y = i === 2 || i === 4 ? 4.3 : i === 0 ? 3.2 : 3.25;
    const plaque = mesh(
      new T.PlaneGeometry(3.6, 0.68),
      label(title, "0" + (i + 1) + "  /  DISCOVER", "#263a40", "#abffe5"),
      0,
      y,
      -2.78,
      g,
      false,
    );
    plaque.rotation.y = Math.PI;
    return g;
  }
  for (let i = 0; i < stops.length; i++) {
    if (i === 3) {
      const g = landmark(stops[i].d, i);
      g.position.set(-17, 0, 82);
      buildingBounds.push({ x: -17, z: 82, w: 3.3, d: 2.5 });
    } else if (i === 5) {
      /* final house replaces contact pavilion */
    } else {
      const g = landmark(stops[i].d, i);
      if (i === 2) g.position.set(-12, 0, 70);
      buildingBounds.push({ x: g.position.x, z: g.position.z, w: 3.8, d: 2.9 });
    }
  }
  const halos = [];
  for (const s of stops) {
    const p = pos(s.d, -4.7);
    const disk = mesh(
      new T.RingGeometry(0.77, 0.86, 36),
      glowMat,
      p.x,
      0.13,
      p.z,
      scene,
      false,
    );
    disk.rotation.x = -Math.PI / 2;
    halos.push(glow(p.x, 0.8, p.z, "#62fbe3", 2.7));
  }
  // Curved coastal pond with moving highlights. Stays outside the drivable ribbon.
  const waterX = -23,
    waterZ = 127,
    pond = new T.Shape();
  for (let j = 0; j <= 48; j++) {
    const a = (j / 48) * Math.PI * 2,
      r = 1 + 0.07 * Math.sin(a * 3) + 0.035 * Math.cos(a * 7);
    const x = Math.cos(a) * 9 * r,
      y = Math.sin(a) * 13 * r;
    j ? pond.lineTo(x, y) : pond.moveTo(x, y);
  }
  pond.closePath();
  const bank = mesh(
    new T.ShapeGeometry(pond, 72),
    waterEdge,
    waterX,
    0.022,
    waterZ,
    scene,
    false,
  );
  bank.rotation.x = -Math.PI / 2;
  bank.scale.set(1.06, 1.06, 1);
  const waterUniforms = {
    time: { value: 0 },
    car: { value: new T.Vector2(99, 99) },
    wet: { value: 0 },
    push: { value: 0 },
  };
  const waterMat = new T.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: pondVertex,
    fragmentShader: pondShader,
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const water = mesh(
    new T.PlaneGeometry(20, 28, mobile ? 28 : 46, mobile ? 36 : 58),
    waterMat,
    waterX,
    0.045,
    waterZ,
    scene,
    false,
  );
  water.rotation.x = -Math.PI / 2;
  water.receiveShadow = false;
  water.renderOrder = 3;
  // Dust / fireflies in the sunlit air, subtle rather than obscuring the road.
  const particleGeo = new T.BufferGeometry(),
    particleCount = mobile ? 48 : 110,
    particleArray = new Float32Array(particleCount * 3);
  for (let i = 0; i < particleCount; i++) {
    particleArray[i * 3] = (rnd() - 0.5) * 28;
    particleArray[i * 3 + 1] = 0.5 + rnd() * 4;
    particleArray[i * 3 + 2] = (rnd() - 0.5) * 33;
  }
  particleGeo.setAttribute("position", new T.BufferAttribute(particleArray, 3));
  const particles = new T.Points(
    particleGeo,
    new T.PointsMaterial({
      color: "#ffd0a0",
      size: 0.105,
      transparent: true,
      opacity: 0.5,
      depthWrite: false,
    }),
  );
  scene.add(particles);
  // Compact hatchback shell made from lofted cross sections, with independent wheel geometry.
  function makeCar(color, player = false) {
    const g = new T.Group();
    const body = player
      ? mat.silver
      : M(color, { metalness: 0.2, roughness: 0.4 });
    const verts = [],
      inds = [];
    const rings = [
      [-1.28, 0.24, 0.5, 0.6],
      [-1.08, 0.22, 0.64, 0.72],
      [-0.72, 0.21, 0.7, 0.78],
      [0.15, 0.22, 0.71, 0.76],
      [0.78, 0.23, 0.68, 0.7],
      [1.2, 0.26, 0.54, 0.56],
    ];
    for (const [z, b, w, top] of rings) {
      verts.push(
        -w,
        b,
        z,
        w,
        b,
        z,
        w * 0.92,
        top,
        z,
        -w * 0.92,
        top,
        z,
        -w * 0.78,
        top + 0.05,
        z,
        w * 0.78,
        top + 0.05,
        z,
      );
    }
    const stride = 6,
      last = (rings.length - 1) * stride;
    for (let k = 0; k < rings.length - 1; k++)
      for (let a = 0; a < stride; a++) {
        let b = (a + 1) % stride,
          i = k * stride;
        inds.push(i + a, i + b, i + stride + b, i + a, i + stride + b, i + stride + a);
      }
    inds.push(0, 5, 4, 0, 4, 1, 0, 1, 2, 0, 2, 3);
    inds.push(last, last + 1, last + 4, last, last + 4, last + 5);
    inds.push(last, last + 2, last + 1, last, last + 3, last + 2);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    geo.setIndex(inds);
    geo.computeVertexNormals();
    body.side = T.DoubleSide;
    mesh(geo, body, 0, 0, 0, g);
    function panel(points, m) {
      const a = new T.BufferGeometry();
      a.setAttribute(
        "position",
        new T.Float32BufferAttribute(points.flat(), 3),
      );
      a.setIndex([0, 1, 2, 0, 2, 3]);
      a.computeVertexNormals();
      m.side = T.DoubleSide;
      mesh(a, m, 0, 0, 0, g);
    }
    const A = [-0.6, 0.74, -1.11],
      B = [0.6, 0.74, -1.11],
      C = [0.53, 1.18, -0.87],
      D = [-0.53, 1.18, -0.87],
      E = [-0.47, 1.18, 0.36],
      F = [0.47, 1.18, 0.36],
      G = [0.55, 0.71, 0.83],
      H = [-0.55, 0.71, 0.83];
    panel([A, B, C, D], mat.glass);
    panel([E, F, G, H], mat.glass);
    panel([D, C, F, E], body);
    panel([A, D, E, H], mat.glass);
    panel([B, G, F, C], mat.glass);
    for (const x of [-0.57, 0.57]) {
      box(0.045, 0.38, 0.08, body, x, 0.93, -0.08, g);
      box(0.18, 0.11, 0.16, body, x * 1.25, 0.79, 0.54, g);
    }
    const wheels = [];
    for (const x of [-0.69, 0.69])
      for (const z of [-0.78, 0.78]) {
        const pivot = new T.Group();
        pivot.position.set(x, 0.31, z);
        g.add(pivot);
        const roll = new T.Group();
        pivot.add(roll);
        let w = cyl(0.31, 0.31, 0.24, mat.rubber, 0, 0, 0, roll, 22);
        w.rotation.z = Math.PI / 2;
        let sidewall = cyl(0.255, 0.255, 0.255, M("#2c3332"), 0, 0, 0, roll, 18);
        sidewall.rotation.z = Math.PI / 2;
        let hub = cyl(0.17, 0.17, 0.26, mat.silver, 0, 0, 0, roll, 16);
        hub.rotation.z = Math.PI / 2;
        const arch = mesh(
          new T.TorusGeometry(0.34, 0.045, 6, 14, Math.PI),
          body,
          0,
          0.02,
          0,
          g,
        );
        arch.rotation.y = Math.PI / 2;
        arch.position.set(x * 0.98, 0.33, z);
        for (let j = 0; j < 5; j++) {
          const a = (j * 2 * Math.PI) / 5;
          const spoke = box(
            0.035,
            0.16,
            0.035,
            darkTrim,
            Math.sign(x) * 0.13,
            Math.cos(a) * 0.075,
            Math.sin(a) * 0.075,
            roll,
            false,
          );
          spoke.rotation.x = a;
        }
        wheels.push({ pivot, roll, front: z > 0 });
      }
    box(1.16, 0.16, 0.18, mat.dark, 0, 0.32, -1.22, g);
    box(1.1, 0.14, 0.14, mat.dark, 0, 0.35, 1.18, g);
    const brakeMat = M("#b5322d", {
      emissive: "#d63e2d",
      emissiveIntensity: 0.25,
    });
    const headMat = M("#fff4d4", {
      emissive: "#ffe2a8",
      emissiveIntensity: player ? 1.7 : 0.7,
    });
    for (const x of [-0.44, 0.44]) {
      box(0.32, 0.13, 0.055, brakeMat, x, 0.55, -1.25, g);
      box(0.32, 0.13, 0.07, headMat, x, 0.52, 1.18, g);
      box(0.32, 0.075, 0.1, darkTrim, x, 0.37, 1.21, g);
    }
    box(1.22, 0.08, 1.7, body, 0, 0.2, 0.02, g);
    for (const x of [-0.72, 0.72])
      box(0.08, 0.16, 1.55, mat.dark, x, 0.28, 0.02, g);
    box(0.4, 0.12, 0.055, mat.white, 0, 0.4, -1.32, g);
    box(0.64, 0.16, 0.08, darkTrim, 0, 0.48, 1.22, g);
    for (let j = 0; j < 5; j++)
      box(0.58, 0.018, 0.085, mat.silver, 0, 0.42 + j * 0.025, 1.23, g, false);
    for (const x of [-0.68, 0.68]) {
      box(0.025, 0.085, 0.19, darkTrim, x, 0.74, 0.08, g);
      box(0.03, 0.055, 0.16, mat.yellow, x, 0.48, -0.2, g);
    }
    if (player) {
      box(0.91, 0.24, 0.42, mat.yellow, 0, 1.29, -0.02, g);
      mesh(
        new T.PlaneGeometry(0.89, 0.225),
        label("SINE", "", "#f0cc53", "#263e32"),
        0,
        1.29,
        -0.235,
        g,
        false,
      ).rotation.y = Math.PI;
    }
    if (player) swift({ T, box, mesh, mat, g, label, M });
    const blink = [1, -1].map((side) => {
      const m = M("#a15a27", { emissive: "#ffae25", emissiveIntensity: 0 });
      for (const end of [-1, 1])
        box(0.15, 0.09, 0.09, m, side * 0.56, 0.67, end * 1.22, g);
      return m;
    });
    const reverseLamp = M("#ded9cb", {
      emissive: "#fff7cd",
      emissiveIntensity: 0,
    });
    box(0.32, 0.07, 0.05, reverseLamp, 0, 0.57, -1.32, g);
    const pillar = M("#1b2428", { roughness: 0.45 });
    for (const side of [-1, 1]) {
      box(0.07, 0.42, 0.08, pillar, side * 0.5, 0.96, -0.72, g).rotation.x = 0.42;
      box(0.06, 0.4, 0.07, pillar, side * 0.52, 0.98, 0.02, g);
      box(0.06, 0.36, 0.08, pillar, side * 0.5, 0.94, 0.62, g).rotation.x = -0.28;
      const lamp = mesh(
        new T.SphereGeometry(0.11, 10, 8),
        headMat,
        side * 0.42,
        0.54,
        1.2,
        g,
      );
      lamp.scale.set(1.15, 0.72, 0.7);
      box(0.28, 0.16, 0.08, brakeMat, side * 0.46, 0.62, -1.24, g);
      box(0.16, 0.08, 0.18, body, side * 0.78, 0.78, 0.42, g);
    }
    box(0.72, 0.08, 0.16, pillar, 0, 0.46, 1.26, g);
    box(0.9, 0.05, 0.42, body, 0, 1.2, -0.78, g);
    scene.add(g);
    return { g, wheels, brakeMat, blink, reverseLamp };
  }
  // Instance repeated static building/fence parts with identical geometry/material.
  scene.updateMatrixWorld(true);
  function underKnockable(o) {
    for (let p = o; p; p = p.parent) if (p.userData?.knockable) return true;
    return false;
  }
  const staticGroups = new Map();
  scene.traverse((o) => {
    if (
      !o.isMesh ||
      o.isInstancedMesh ||
      !o.geometry ||
      !o.material ||
      o.material.map ||
      signalLights.flat().includes(o.material) ||
      beacons.includes(o) ||
      flags.includes(o) ||
      underKnockable(o)
    )
      return;
    const key = o.geometry.uuid + "|" + o.material.uuid + "|" + o.castShadow;
    if (!staticGroups.has(key)) staticGroups.set(key, []);
    staticGroups.get(key).push(o);
  });
  for (const objects of staticGroups.values()) {
    if (objects.length < 4) continue;
    const first = objects[0],
      batch = new T.InstancedMesh(
        first.geometry,
        first.material,
        objects.length,
      );
    batch.castShadow = first.castShadow;
    batch.receiveShadow = true;
    objects.forEach((o, i) => {
      batch.setMatrixAt(i, o.matrixWorld);
      o.removeFromParent();
    });
    scene.add(batch);
  }

  // Free steering and a separate, walkable interior.
  const player = makeCar("#bccac8", true);
  player.g.scale.setScalar(1.1);
  const under = new T.Mesh(
    new T.PlaneGeometry(2.9, 4.45),
    new T.MeshBasicMaterial({
      map: glowTex,
      color: "#090814",
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    }),
  );
  under.rotation.x = -Math.PI / 2;
  scene.add(under);
  const sparkCount = mobile ? 18 : 36;
  const sparkGeo = new T.BufferGeometry();
  const sparkPos = new Float32Array(sparkCount * 3);
  const sparkVel = new Float32Array(sparkCount * 3);
  sparkGeo.setAttribute("position", new T.BufferAttribute(sparkPos, 3));
  const sparks = new T.Points(
    sparkGeo,
    new T.PointsMaterial({
      color: "#ffe2b0",
      size: mobile ? 8 : 11,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: T.AdditiveBlending,
    }),
  );
  scene.add(sparks);
  const hitFlash = glow(0, 0.7, 0, "#ffd7a2", 2.8);
  hitFlash.visible = false;
  let sparkLife = 0;
  function burstSparks() {
    sparkLife = 0.72;
    sparks.material.opacity = 0.95;
    hitFlash.visible = true;
    hitFlash.position.set(px, 0.85, pz);
    hitFlash.scale.setScalar(4.6);
    hitFlash.material.opacity = 0.85;
    for (let i = 0; i < sparkCount; i++) {
      sparkPos[i * 3] = px + (Math.random() - 0.5) * 0.8;
      sparkPos[i * 3 + 1] = 0.35 + Math.random() * 0.4;
      sparkPos[i * 3 + 2] = pz + (Math.random() - 0.5) * 0.8;
      sparkVel[i * 3] = (Math.random() - 0.5) * 4.2;
      sparkVel[i * 3 + 1] = 1.4 + Math.random() * 2.6;
      sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 4.2;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }
  function stepSparks(dt) {
    if (sparkLife <= 0) {
      sparks.material.opacity = 0;
      hitFlash.visible = false;
      return;
    }
    hitFlash.position.set(px, 0.9, pz);
    hitFlash.material.opacity = Math.min(0.9, sparkLife * 1.8);
    hitFlash.scale.setScalar(3.1 + sparkLife * 2.8);
    sparkLife = Math.max(0, sparkLife - dt);
    sparks.material.opacity = Math.min(1, sparkLife * 2.1);
    for (let i = 0; i < sparkCount; i++) {
      sparkVel[i * 3 + 1] -= 9 * dt;
      sparkPos[i * 3] += sparkVel[i * 3] * dt;
      sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
      sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    }
    sparkGeo.attributes.position.needsUpdate = true;
  }
  const obstacles = [
    ...buildingBounds,
    ...[-4.7, 4.7].map((x) => ({ x, z: -8, w: 0.25, d: 0.25 })),
  ];
  function garageHouse() {
    const g = groupAt(0, 166.1);
    const wall = M("#e3c5aa"),
      trim = M("#415b61");
    box(8, 0.18, 8, mat.path, 0, 0.08, 0, g);
    box(0.26, 2.65, 7.9, wall, -3.82, 1.4, 0, g);
    box(0.26, 2.65, 7.9, wall, 3.82, 1.4, 0, g);
    box(7.9, 2.65, 0.25, wall, 0, 1.4, 3.9, g);
    box(7.9, 0.52, 0.25, wall, 0, 2.63, -3.9, g);
    box(0.85, 2.4, 0.25, wall, -3.4, 1.29, -3.9, g);
    box(0.85, 2.4, 0.25, wall, 3.4, 1.29, -3.9, g);
    gable(g, 8, 8, 2.87, 1.7, roofM[0]);
    for (const x of [-2.9, 2.9]) box(0.14, 2.4, 0.19, trim, x, 1.3, -3.95, g);
    box(6, 0.2, 0.28, trim, 0, 2.45, -3.97, g);
    for (let j = 0; j < 8; j++)
      box(5.5, 0.03, 0.1, mat.white, 0, 0.21, -3.1 + j * 0.33, g, false);
    box(2.0, 0.03, 4.2, mat.dark, 0, 0.21, 0.2, g, false);
    for (let x of [-1.3, 1.3])
      box(0.08, 0.035, 4.4, glowMat, x, 0.25, 0.2, g, false);
    let t = mesh(
      new T.PlaneGeometry(5.1, 0.65),
      label("HENRY LIU", "HOME / PARK HERE", "#263a40", "#b6ffe3"),
      0,
      2.94,
      -4.03,
      g,
      false,
    );
    t.rotation.y = Math.PI;
    const h = building(-8.1, 167.4, 2, true);
    h.rotation.y = 0;
    for (let j = 0; j < 4; j++)
      box(0.55, 0.045, 0.8, mat.path, -4.8 - j * 0.5, 0.12, 162.3);
    for (let j = 0; j < 4; j++) {
      let z = 162.5 + j * 1.55;
      box(0.27, 0.48, 0.27, mat.dark, 4.7, 0.25, z);
      box(0.28, 0.17, 0.28, warmLamp, 4.7, 0.55, z);
      glow(4.7, 0.56, z, "#ffd19b", 1.4);
    }
    obstacles.push({ x: -8.1, z: 167.4, w: 3.5, d: 2.9 });
  }
  garageHouse();
  // Traffic chooses a real roundabout entrance and exit. Positive circulation is clockwise in world coordinates.
  const trafficColors = [
    "#e07a4a",
    "#3aa0b8",
    "#f0c15a",
    "#d45d78",
    "#5f86d6",
    "#e08958",
    "#49b39a",
    "#f08a62",
    "#7d6ad4",
    "#efc56a",
    "#d96b4e",
    "#3f9ec4",
    "#c984d0",
    "#6fbf62",
    "#ef9a4a",
    "#4f78c8",
    "#e06a88",
    "#d4b15a",
  ];
  function trafficRoute(entry, exit, laneRadius) {
    if (exit === 3) laneRadius = 7.35;
    const a = -Math.PI / 2 + (entry * Math.PI) / 2,
      b = a + (exit * Math.PI) / 2;
    const pts = [];
    const radial = (angle, r, l = 0) =>
      V(
        Math.cos(angle) * r - Math.sin(angle) * l,
        96 + Math.sin(angle) * r + Math.cos(angle) * l,
      );
    pts.push(
      radial(a, 35, 1.75),
      radial(a, 21, 1.75),
      radial(a, 14.2, 1.75),
      radial(a + 0.19, laneRadius),
    );
    for (let q = a + 0.27; q < b - 0.26; q += 0.13)
      pts.push(radial(q, laneRadius));
    pts.push(
      radial(b - 0.19, laneRadius),
      radial(b, 14.2, -1.75),
      radial(b, 21, -1.75),
      radial(b, 35, -1.75),
    );
    const c = new T.CatmullRomCurve3(pts, false, "centripetal");
    c.arcLengthDivisions = 300;
    return c;
  }
  const trafficStarts = [
    { x: 1.7, z: 10, yaw: 0 },
    { x: 1.7, z: 44, yaw: 0 },
    { x: -1.7, z: 6, yaw: Math.PI },
    { x: -1.7, z: 128, yaw: Math.PI },
    { x: 1.7, z: 114, yaw: 0 },
    { x: -1.7, z: 78, yaw: Math.PI },
    { x: -46.3, z: 10, yaw: 0 },
    { x: -46.3, z: 40, yaw: 0 },
    { x: -49.7, z: 72, yaw: Math.PI },
    { x: -49.7, z: 120, yaw: Math.PI },
    { x: 49.7, z: 14, yaw: 0 },
    { x: 49.7, z: 74, yaw: 0 },
    { x: 46.3, z: 42, yaw: Math.PI },
    { x: 46.3, z: 122, yaw: Math.PI },
    { x: -26, z: 57.7, yaw: Math.PI / 2 },
    { x: 24, z: 54.3, yaw: -Math.PI / 2 },
    { x: -22, z: 145.7, yaw: Math.PI / 2 },
    { x: 26, z: 142.3, yaw: -Math.PI / 2 },
  ];
  const traffic = trafficColors.map((c, i) => ({
    ...makeCar(c),
    ...trafficStarts[i],
    s: 4.6 + (i % 3) * 0.35,
    speed: 4.6,
    ring: false,
    ang: 0,
    ringR: 8.1,
    exit: 0,
    cool: 0,
    knockT: 0,
    kx: 0,
    kz: 0,
    spin: 0,
  }));

  function indicators(car, side) {
    car.blink.forEach(
      (m, i) =>
        (m.emissiveIntensity =
          side === (i ? -1 : 1) && elapsed % 0.8 < 0.4 ? 3 : 0),
    );
  }
  function place(v) {
    v.g.position.set(v.x, 0.14, v.z);
    v.g.rotation.y = v.yaw;
  }
  traffic.forEach(place);
  const roadCols = [-48, 0, 48],
    roadRows = [-26, 56, 96, 144];
  function laneGoal(v) {
    const fx = Math.sin(v.yaw),
      fz = Math.cos(v.yaw);
    if (Math.abs(fz) >= Math.abs(fx)) {
      const col = roadCols.reduce((best, x) =>
        Math.abs(x - v.x) < Math.abs(best - v.x) ? x : best,
      );
      return { x: col + (fz >= 0 ? 1.7 : -1.7), z: null };
    }
    const row = roadRows.reduce((best, z) =>
      Math.abs(z - v.z) < Math.abs(best - v.z) ? z : best,
    );
    return { x: null, z: row + (fx >= 0 ? 1.7 : -1.7) };
  }
  function recoverTraffic(v) {
    v.ring = false;
    v.knockT = 0;
    v.cool = 0.4;
  }
  function stayOnRoad(v) {
    if (roadAt(v.x, v.z) || Math.hypot(v.x, v.z - 96) < 13.2) return;
    const goal = laneGoal(v);
    if (goal.x != null) v.x += (goal.x - v.x) * 0.18;
    if (goal.z != null) v.z += (goal.z - v.z) * 0.18;
    if (!roadAt(v.x, v.z)) {
      v.x -= Math.sin(v.yaw) * 0.35;
      v.z -= Math.cos(v.yaw) * 0.35;
    }
  }
  function knockTraffic(v, nx, nz) {
    const push = Math.max(14, Math.abs(vel) * 1.8);
    v.knockT = 1.7;
    v.kx = nx * push + Math.sin(yaw) * vel * 0.25;
    v.kz = nz * push + Math.cos(yaw) * vel * 0.25;
    v.spin = (nx * Math.cos(yaw) - nz * Math.sin(yaw)) * 1.6;
    v.ring = false;
  }
  const radius = (p) => Math.hypot(p.x, p.z - 96);
  function advanceTraffic(v, dt) {
    if (v.knockT > 0) {
      v.knockT -= dt;
      v.x += v.kx * dt;
      v.z += v.kz * dt;
      v.kx *= Math.exp(-2.4 * dt);
      v.kz *= Math.exp(-2.4 * dt);
      v.yaw += v.spin * dt;
      v.speed = Math.hypot(v.kx, v.kz);
      v.brakeMat.emissiveIntensity = 2.4;
      if (v.knockT <= 0) recoverTraffic(v);
      stayOnRoad(v);
      place(v);
      return;
    }
    v.cool = Math.max(0, v.cool - dt);
    const ahead = traffic.some(
      (o) =>
        o !== v &&
        o.knockT <= 0 &&
        Math.hypot(o.x - v.x, o.z - v.z) < 5.2 &&
        (o.x - v.x) * Math.sin(v.yaw) + (o.z - v.z) * Math.cos(v.yaw) > 0,
    );
    v.speed = ahead ? v.s * 0.35 : v.s;
    v.brakeMat.emissiveIntensity = ahead ? 1.6 : 0.2;
    const r = Math.hypot(v.x, v.z - 96);
    if (!v.ring && v.cool <= 0 && r < 13.4 && r > 6.2) {
      v.ring = true;
      v.ang = Math.atan2(v.z - 96, v.x);
      v.ringR = Math.max(7.2, r);
      v.exit = v.ang + Math.PI / 2 + Math.floor(Math.random() * 3) * (Math.PI / 2);
    }
    if (v.ring) {
      v.ang += (v.speed / v.ringR) * dt;
      const lane = v.ringR < 8.8 ? 7.45 : 10.6;
      v.ringR += (lane - v.ringR) * Math.min(1, dt * 2.2);
      v.x = Math.cos(v.ang) * v.ringR;
      v.z = 96 + Math.sin(v.ang) * v.ringR;
      v.yaw = Math.atan2(-Math.sin(v.ang), Math.cos(v.ang));
      const passed = Math.atan2(Math.sin(v.ang - v.exit), Math.cos(v.ang - v.exit));
      if (passed > -0.08 && passed < 0.28) {
        v.ring = false;
        v.yaw = Math.atan2(Math.cos(v.exit), Math.sin(v.exit));
        v.x += Math.sin(v.yaw) * 4.4;
        v.z += Math.cos(v.yaw) * 4.4;
        v.cool = 2.6;
      }
      place(v);
      return;
    }
    v.x += Math.sin(v.yaw) * v.speed * dt;
    v.z += Math.cos(v.yaw) * v.speed * dt;
    const goal = laneGoal(v);
    if (goal.x != null) v.x += (goal.x - v.x) * Math.min(1, dt * 4.4);
    if (goal.z != null) v.z += (goal.z - v.z) * Math.min(1, dt * 4.4);
    if (v.cool <= 0) {
      for (const cx of roadCols)
        for (const rz of roadRows) {
          if (cx === 0 && rz === 96) continue;
          if (Math.hypot(v.x - cx, v.z - rz) < 2.4) {
            const choices = [-Math.PI / 2, 0, Math.PI / 2].filter((turn) => {
              const yaw = v.yaw + turn;
              return roadAt(
                v.x + Math.sin(yaw) * 4.2,
                v.z + Math.cos(yaw) * 4.2,
              );
            });
            const turn = choices.length
              ? choices[Math.floor(Math.random() * choices.length)]
              : Math.PI;
            v.yaw += turn;
            v.cool = 1.4;
          }
        }
    }
    const nextX = v.x + Math.sin(v.yaw) * 2.2,
      nextZ = v.z + Math.cos(v.yaw) * 2.2;
    if (
      (!roadAt(nextX, nextZ) && Math.hypot(nextX, nextZ - 96) > 13.2) ||
      Math.abs(v.x) > 50.5 ||
      v.z < -28.5 ||
      (v.z > 146 && Math.abs(v.x) > 4)
    ) {
      v.yaw += Math.PI;
      v.cool = 1.1;
    }
    stayOnRoad(v);
    place(v);
  }
  const tour = trafficRoute(0, 2, 10.7).getSpacedPoints(240);
  function guide(x, z) {
    if (z < 68 || z > 120) return V(z > 149 ? 0 : 1.68, Math.min(165, z + 5));
    let best = Infinity,
      j = 0;
    tour.forEach((p, i) => {
      const d = (x - p.x) ** 2 + (z - p.z) ** 2;
      if (d < best) {
        best = d;
        j = i;
      }
    });
    return tour[Math.min(240, j + 12)];
  }

  // Indoor scene (cutaway house): visitor can walk through four distinct portfolio stations.
  const room = new T.Scene();
  room.background = new T.Color("#334652");
  room.add(new T.HemisphereLight("#fff0d4", "#718e91", 2.05));
  const roomSun = new T.DirectionalLight("#ffc28b", 2.6);
  roomSun.position.set(-10, 17, -12);
  roomSun.castShadow = true;
  roomSun.shadow.mapSize.set(mobile ? 512 : 1024, mobile ? 512 : 1024);
  Object.assign(roomSun.shadow.camera, {
    left: -10,
    right: 10,
    top: 10,
    bottom: -10,
    near: 0.5,
    far: 45,
  });
  room.add(roomSun, roomSun.target);
  const roomFloor = M("#ccab86"),
    roomWall = M("#e6cfb2"),
    roomTrim = M("#3c5960"),
    rug = M("#567e79");
  const rb = (w, h, d, m, x, y, z) => box(w, h, d, m, x, y, z, room);
  rb(14, 0.24, 12, roomFloor, 0, -0.1, 0);
  for (let z = -5.7; z < 6; z += 0.58)
    rb(13.9, 0.012, 0.018, mat.trunk, 0, 0.028, z);
  rb(14, 3.1, 0.18, roomWall, 0, 1.55, 6);
  rb(0.18, 3.1, 12, roomWall, -7, 1.55, 0);
  rb(14, 0.18, 0.19, roomTrim, 0, 3.12, 6);
  rb(0.18, 0.18, 12, roomTrim, -7, 3.12, 0);
  rb(0.18, 3.1, 12, roomWall, 7, 1.55, 0);
  rb(14, 3.1, 0.18, roomWall, 0, 1.55, -6);
  rb(1.8, 1.15, 0.08, mat.glass, -3.4, 1.75, 5.9);
  rb(1.8, 1.15, 0.08, mat.glass, 3.4, 1.75, 5.9);
  rb(1.5, 1.05, 0.08, mat.glass, -6.9, 1.7, 2.2);
  rb(1.5, 1.05, 0.08, mat.glass, 6.9, 1.7, -2.1);
  rb(6.3, 0.04, 4.1, rug, -3.3, 0.06, 2.6);
  rb(6.3, 0.04, 4.1, M("#9e776b"), 3.25, 0.06, 2.6);
  rb(6.3, 0.04, 4.1, M("#a4a875"), -3.3, 0.06, -3.0);
  rb(6.3, 0.04, 4.1, M("#728b9b"), 3.25, 0.06, -3.0);
  const roomStops = [
    {
      x: -3.4,
      z: 3.7,
      title: "Research desk",
      name: "Education & research",
      metric: "MSc Physics · 2023",
      copy: "Machine learning, computational materials science, SCI publication and master’s thesis.",
      href: "#research",
    },
    {
      x: 3.6,
      z: 3.5,
      title: "Project studio",
      name: "Digital products & business",
      metric: "396 registered accounts",
      copy: "Explore the SafeInNZ and CuS Academy learning platforms and the Tangent Centre business system.",
      href: "#work",
    },
    {
      x: -3.5,
      z: -2.8,
      title: "Career archive",
      name: "Professional experience",
      metric: "Auckland · New Zealand",
      copy: "Digital growth, education, technical services and commercial operations.",
      href: "#experience",
    },
    {
      x: 3.5,
      z: -2.8,
      title: "Contact lounge",
      name: "Let’s talk.",
      metric: "Open to full-time roles",
      copy: "Contact Henry to discuss business operations, digital growth and applied AI.",
      href: "#contact",
    },
  ];
  const roomSolids = [];
  function wallSeg(w, d, x, z) {
    rb(w, 2.45, d, roomWall, x, 1.22, z);
    roomSolids.push({ x, z, w: w / 2 + 0.18, d: d / 2 + 0.18 });
  }
  wallSeg(0.16, 3.3, 0, 4.15);
  wallSeg(3.5, 0.16, -5.05, 0.15);
  wallSeg(3.5, 0.16, 5.05, 0.15);
  function board(title, sub, x, y, z, rot) {
    const panel = mesh(
      new T.PlaneGeometry(2.5, 1.15),
      label(title, sub, "#1f4338", "#fff6e4"),
      x,
      y,
      z,
      room,
      false,
    );
    panel.rotation.y = rot;
  }
  board("HENRY LIU", "Auckland · Applied AI", 0, 1.85, 5.86, Math.PI);
  board("Research", "MSc Physics · 2023", -6.86, 1.8, -1.4, Math.PI / 2);
  board("Experience", "Operations · Auckland", 6.86, 1.8, 1.6, -Math.PI / 2);
  board("Contact", "Open to full-time roles", 0, 1.75, -5.86, 0);
  function furniture(x, z, w, d, h, c) {
    rb(w, h, d, c, x, h / 2, z);
    roomSolids.push({ x, z, w: w / 2 + 0.23, d: d / 2 + 0.23 });
  }
  furniture(-4.3, 4.8, 3.1, 1.0, 0.83, mat.trunk);
  rb(1.2, 0.65, 0.12, roomTrim, -4.5, 1.22, 4.92);
  rb(1.02, 0.49, 0.04, glowMat, -4.5, 1.25, 4.84);
  rb(0.19, 0.27, 0.22, mat.silver, -4.5, 0.95, 4.92);
  for (let j = 0; j < 6; j++)
    rb(0.14, 0.34, 0.3, j % 2 ? mat.cream : copper, -5.65 + j * 0.15, 1.0, 4.6);
  furniture(4.5, 4.8, 3.2, 1.0, 0.83, mat.trunk);
  for (const x of [3.6, 5.0]) {
    rb(1.15, 0.7, 0.12, roomTrim, x, 1.28, 4.89);
    rb(0.99, 0.52, 0.04, glowMat, x, 1.28, 4.81);
  }
  furniture(-5.5, -3.1, 1.15, 3.1, 2.2, mat.trunk);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 7; i++)
      rb(
        0.35,
        0.35,
        0.17,
        i % 3 === 0 ? mat.cream : i % 3 === 1 ? copper : mat.green,
        -4.91,
        0.47 + j * 0.65,
        -4.35 + i * 0.36,
      );
  furniture(5.4, -3.0, 1.2, 2.9, 0.67, rug);
  rb(0.22, 0.68, 2.9, roomTrim, 5.93, 0.93, -3.0);
  furniture(3.9, -3.0, 0.9, 1.25, 0.43, mat.trunk);
  for (const x of [-5.9, 0, 5.8]) {
    rb(0.35, 0.36, 0.35, mat.cream, x, 0.2, 5.2);
    mesh(new T.IcosahedronGeometry(0.56, 1), mat.green, x, 0.84, 5.2, room);
  }
  for (const r of roomStops) {
    const o = mesh(
      new T.RingGeometry(0.55, 0.68, 32),
      glowMat,
      r.x,
      0.09,
      r.z,
      room,
      false,
    );
    o.rotation.x = -Math.PI / 2;
    glow(r.x, 0.28, r.z, "#67f7dc", 2.0, room);
  }
  const avatar = new T.Group();
  room.add(avatar);
  const shirt = M("#307974"),
    skin = M("#e1b392"),
    pants = M("#344654");
  box(0.34, 0.58, 0.24, shirt, 0, 0.93, 0, avatar);
  mesh(new T.SphereGeometry(0.19, 12, 9), skin, 0, 1.37, 0, avatar);
  mesh(
    new T.SphereGeometry(0.195, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.48),
    mat.dark,
    0,
    1.43,
    0,
    avatar,
  );
  const legs = [],
    arms = [];
  for (const x of [-0.115, 0.115]) {
    let g = new T.Group();
    g.position.set(x, 0.65, 0);
    avatar.add(g);
    box(0.15, 0.5, 0.15, pants, 0, -0.25, 0, g);
    box(0.18, 0.12, 0.26, mat.dark, 0, -0.5, 0.045, g);
    legs.push(g);
    let a = new T.Group();
    a.position.set(x * 2.2, 1.13, 0);
    avatar.add(a);
    box(0.13, 0.43, 0.13, shirt, 0, -0.2, 0, a);
    arms.push(a);
  }
  let braking = false,
    pitch = 0,
    rollBody = 0;
  let wheelAngle = 0,
    signal = 0,
    stalled = 0,
    roundEntry = false,
    merging = false,
    clock = 0;
  let px = 1.68,
    pz = -13,
    yaw = 0,
    dist = 12,
    vel = 0,
    steer = 0,
    auto = false,
    paused = false,
    inside = false,
    garageReady = false,
    roomX = 0,
    roomZ = -4.9,
    roomYaw = 0,
    roomTarget = -1,
    roomSeen = new Set(),
    visited = new Set(),
    awards = new Set(),
    contacts = 0,
    impact = 0,
    cooldown = 0,
    elapsed = 0,
    feedback = 0,
    keys = new Set(),
    held = new Set(),
    opened = -1,
    visible = true,
    raf = 0,
    last = 0,
    cardTime = 0,
    green = false,
    wait = 0;
  const clamp = T.MathUtils.clamp,
    lerp = T.MathUtils.lerp,
    card = $("drive-card"),
    autoBtn = $("drive-auto"),
    hostRect = () => host.getBoundingClientRect();
  const challenges = [
    { id: "merge", z: 39, limit: 35, label: "MERGE / KEEP LEFT" },
    { id: "signal", z: 56, limit: 25, label: "SIGNALS / WAIT FOR GREEN" },
    {
      id: "roundabout",
      z: 96,
      limit: 30,
      label: "ROUNDABOUT / CHOOSE AN EXIT",
    },
  ];
  const labelLayer = document.createElement("div");
  labelLayer.className = "world-labels";
  host.append(labelLayer);
  function uiLabel(t) {
    const el = document.createElement("button");
    el.className = "world-label";
    el.type = "button";
    el.textContent = t;
    labelLayer.append(el);
    return el;
  }
  const labels = stops.map((o, i) => {
    const el = uiLabel("0" + (i + 1) + "  " + o.title);
    el.onclick = () => show(i, true);
    return el;
  });
  const roomLabels = roomStops.map((o, i) => {
    const el = uiLabel(o.title);
    el.onclick = () => showRoom(i, true);
    return el;
  });
  const garageLabel = uiLabel("HOME / GARAGE");
  garageLabel.onclick = () => {
    if (garageReady) enterHouse();
    else msg("Drive into the garage and stop to enter.");
  };
  const enterBtn = document.createElement("button");
  enterBtn.id = "drive-enter";
  enterBtn.type = "button";
  enterBtn.textContent = "Enter house ↗";
  enterBtn.hidden = true;
  host.querySelector(".toplinks").append(enterBtn);
  enterBtn.onclick = () => (inside ? leaveHouse() : enterHouse());
  function msg() {}
  function award(id) {
    if (!awards.has(id)) {
      awards.add(id);
      msg("✓ Safe " + id + " · challenge complete");
    }
  }
  function autoSet(v) {
    if (v && !inside) {
      const p = guide(px, pz);
      if (
        Math.abs(px - p.x) > 5 ||
        pz < -21 ||
        pz > 164 ||
        Math.abs(angleDelta(Math.atan2(p.x - px, p.z - pz), yaw)) > 1.3
      ) {
        px = 1.68;
        pz = -13;
        yaw = vel = steer = 0;
        cameraInit = false;
        garageReady = false;
        enterBtn.hidden = true;
        msg("Tour starts at the gate · discoveries kept");
      }
    }
    if (!v && auto) signal = 0;
    auto = v;
    autoBtn.textContent = v ? "Pause tour" : inside ? "Walk tour" : "Auto tour";
    autoBtn.setAttribute("aria-pressed", String(v));
    if (v) paused = false;
  }
  function fill(o, tag, manual) {
    $("drive-tag").textContent = tag;
    $("drive-title").textContent = o.name;
    $("drive-metric").textContent = o.metric;
    $("drive-copy").textContent = o.copy;
    $("drive-link").href = o.href;
    card.hidden = false;
    $("drive-next").textContent = manual
      ? "Continue exploring →"
      : "Keep exploring →";
    cardTime = manual ? Infinity : 12;
    if (manual) {
      paused = true;
      autoSet(false);
      vel = 0;
    }
  }
  function show(i, manual = false) {
    opened = i;
    visited.add(i);
    fill(stops[i], "0" + (i + 1) + " / DISCOVERED", manual);
    document
      .querySelectorAll("#drive-stops button")
      [i]?.classList.add("visited");
  }
  function showRoom(i, manual = false) {
    opened = i;
    roomSeen.add(i);
    fill(roomStops[i], "HOME / " + roomStops[i].title.toUpperCase(), manual);
    document
      .querySelectorAll("#drive-stops button")
      [i]?.classList.add("visited");
  }
  function dismiss() {
    opened = -1;
    paused = false;
    card.hidden = true;
  }
  function renderStops() {
    const el = $("drive-stops");
    if (!el) return;
    el.replaceChildren();
    (inside ? roomStops : stops).forEach((o, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = i + 1 + " " + o.title;
      if ((inside ? roomSeen : visited).has(i)) b.classList.add("visited");
      b.onclick = () => (inside ? showRoom(i, true) : show(i, true));
      el.append(b);
    });
  }
  function enterHouse() {
    if (!garageReady || inside) return;
    inside = true;
    autoSet(false);
    vel = 0;
    roomX = 0;
    roomZ = -4.9;
    roomTarget = -1;
    dismiss();
    renderStops();
    enterBtn.textContent = "Exit house ↗";
    enterBtn.hidden = false;
    host.classList.add("inside-house");
    $("drive-go").textContent = "↑";
    $("drive-brake").textContent = "↓";
    msg("Welcome home · walk to the four illuminated exhibits");
  }
  function leaveHouse() {
    inside = false;
    px = 0;
    pz = 157.2;
    yaw = 0;
    vel = 0;
    garageReady = false;
    autoSet(false);
    dismiss();
    renderStops();
    enterBtn.textContent = "Enter house ↗";
    enterBtn.hidden = true;
    host.classList.remove("inside-house");
    $("drive-go").textContent = "GO ↑";
    $("drive-brake").textContent = "Brake / R";
  }
  function reset() {
    cameraInit = false;
    if (inside) leaveHouse();
    px = 1.68;
    pz = -13;
    yaw = 0;
    vel = steer = contacts = impact = cooldown = wait = feedback = 0;
    pitch = rollBody = clock = signal = stalled = wheelAngle = 0;
    roundEntry = merging = green = garageReady = false;
    enterBtn.hidden = true;
    traffic.forEach((v, i) => {
      Object.assign(v, trafficStarts[i], {
        ring: false,
        cool: 0,
        knockT: 0,
        kx: 0,
        kz: 0,
      });
      place(v);
    });
    for (const p of props) {
      p.x = p.hx;
      p.z = p.hz;
      p.y = 0;
      p.vx = p.vy = p.vz = p.spinX = p.spinZ = p.cool = 0;
      p.g.position.set(p.hx, p.hy, p.hz);
      p.g.rotation.set(p.hrx, p.hry, p.hrz);
    }
    visited.clear();
    roomSeen.clear();
    awards.clear();
    keys.clear();
    held.clear();
    autoSet(false);
    dismiss();
    renderStops();
  }
  renderStops();
  $("drive-next").onclick = dismiss;
  $("drive-close").onclick = dismiss;
  $("drive-reset").onclick = reset;
  autoBtn.onclick = () => {
    if (paused) dismiss();
    autoSet(!auto);
  };
  $("drive-link").addEventListener("click", () => {
    document.querySelector('[data-filter="all"]')?.click();
    document
      .getElementById($("drive-link").hash.slice(1))
      ?.classList.add("shown");
  });
  const cm = {
    "drive-left": "left",
    "drive-right": "right",
    "drive-go": "go",
    "drive-brake": "reverse",
  };
  Object.entries(cm).forEach(([id, k]) => {
    const el = $(id);
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      el.setPointerCapture(e.pointerId);
      held.add(k);
      if (paused) dismiss();
      autoSet(false);
    });
    for (const n of ["pointerup", "pointercancel", "lostpointercapture"])
      el.addEventListener(n, () => held.delete(k));
    el.addEventListener("click", (e) => {
      if (e.detail !== 0) return;
      if (k === "go") autoSet(!auto);
      else if (k === "reverse") {
        vel = 0;
        autoSet(false);
      }
    });
  });
  const km = {
    ArrowUp: "go",
    ArrowDown: "reverse",
    ArrowLeft: "left",
    ArrowRight: "right",
    w: "go",
    s: "reverse",
    a: "left",
    d: "right",
    " ": "brake",
  };
  function active() {
    const r = hostRect();
    return r.top < innerHeight - 100 && r.bottom > 100;
  }
  addEventListener("keydown", (e) => {
    if (
      !active() ||
      e.altKey ||
      e.ctrlKey ||
      e.metaKey ||
      /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) ||
      (e.key === " " && /BUTTON|A/.test(e.target.tagName))
    )
      return;
    if (e.key === "Escape") {
      dismiss();
      return;
    }
    if (e.key.toLowerCase() === "e") {
      if (inside) leaveHouse();
      else enterHouse();
      return;
    }
    if (e.key.toLowerCase() === "r") {
      reset();
      return;
    }
    if (!e.repeat && e.key.toLowerCase() === "q") {
      signal = signal === 1 ? 0 : 1;
      return;
    }
    if (!e.repeat && e.key.toLowerCase() === "f") {
      signal = signal === -1 ? 0 : -1;
      return;
    }
    const k = km[e.key] || km[e.key.toLowerCase()];
    if (k) {
      audio.start();
      e.preventDefault();
      keys.add(k);
      if (paused) dismiss();
      autoSet(false);
    }
  });
  addEventListener("keyup", (e) =>
    keys.delete(km[e.key] || km[e.key.toLowerCase()]),
  );
  addEventListener("blur", () => {
    keys.clear();
    held.clear();
    vel = 0;
    autoSet(false);
  });
  host.addEventListener("pointerdown", () => audio.start());
  const down = (k) => keys.has(k) || held.has(k);
  let shiftHold = 0;
  function hit(t) {
    if (cooldown) return;
    contacts++;
    cooldown = 0.9;
    impact = Math.min(0.62, 0.28 + Math.abs(vel) * 0.035);
    vel *= 0.1;
    burstSparks();
    msg(t);
    if (navigator.vibrate && !reduce) navigator.vibrate(30);
  }
  function angleDelta(a, b) {
    return Math.atan2(Math.sin(a - b), Math.cos(a - b));
  }
  function locate(x, z) {
    let best = Infinity,
      d = 0;
    for (let i = 0; i <= length; i += 1) {
      const p = at(i),
        q = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (q < best) {
        best = q;
        d = i;
      }
    }
    return d;
  }
  function propCenter(p) {
    const mid = p.span * 0.5;
    return [
      p.x + Math.cos(p.g.rotation.y) * mid,
      p.z - Math.sin(p.g.rotation.y) * mid,
    ];
  }
  function hitProps() {
    if (Math.abs(vel) < 0.45) return;
    for (const p of props) {
      if (p.cool > 0) continue;
      const [cx, cz] = propCenter(p);
      const dx = cx - px,
        dz = cz - pz,
        dist = Math.hypot(dx, dz);
      if (dist > p.r + p.span * 0.5 + 1.05) continue;
      const nx = dist > 0.05 ? dx / dist : Math.sin(yaw),
        nz = dist > 0.05 ? dz / dist : Math.cos(yaw);
      const push = Math.max(8, Math.abs(vel) * 1.55);
      p.vx = nx * push + Math.sin(yaw) * vel * 0.35;
      p.vz = nz * push + Math.cos(yaw) * vel * 0.35;
      p.vy = 3.4 + Math.min(3.2, Math.abs(vel) * 0.16);
      p.spinX = (Math.random() - 0.5) * 9;
      p.spinZ = (Math.random() - 0.5) * 9;
      p.cool = 0.55;
      impact = Math.min(0.55, 0.22 + Math.abs(vel) * 0.02);
      burstSparks();
      audio.knock();
      if (p.stop >= 0 && !visited.has(p.stop)) {
        show(p.stop);
        audio.chime();
      }
    }
  }
  const restEuler = new T.Euler();
  const restPoint = new T.Vector3();
  function restProp(p) {
    restEuler.set(p.g.rotation.x, p.g.rotation.y, p.g.rotation.z);
    let minY = Infinity;
    for (const corner of p.corners) {
      restPoint.copy(corner).applyEuler(restEuler);
      minY = Math.min(minY, restPoint.y);
    }
    if (p.y + minY < 0.04) p.y += 0.04 - (p.y + minY);
  }
  function stepProps(dt) {
    for (const p of props) {
      p.cool = Math.max(0, p.cool - dt);
      const moving =
        p.y > 0.02 ||
        Math.hypot(p.vx, p.vz) >= 0.04 ||
        Math.abs(p.vy) >= 0.04 ||
        Math.abs(p.spinX) >= 0.04 ||
        Math.abs(p.spinZ) >= 0.04;
      if (!moving) continue;
      p.x += p.vx * dt;
      p.z += p.vz * dt;
      p.y += p.vy * dt;
      p.vy -= 18 * dt;
      p.vx *= Math.exp(-1.15 * dt);
      p.vz *= Math.exp(-1.15 * dt);
      p.g.rotation.x += p.spinX * dt;
      p.g.rotation.z += p.spinZ * dt;
      p.spinX *= Math.exp(-1.4 * dt);
      p.spinZ *= Math.exp(-1.4 * dt);
      restProp(p);
      if (p.y + p.midY - p.halfY < 0.08 && p.vy < 0) {
        p.vy = p.vy < -1.4 ? -p.vy * 0.28 : 0;
        p.vx *= 0.52;
        p.vz *= 0.52;
        p.spinX *= 0.45;
        p.spinZ *= 0.45;
      }
      p.g.position.set(p.x, p.y, p.z);
    }
  }
  let locTimer = 0;
  function drive(dt) {
    locTimer -= dt;
    if (locTimer <= 0) {
      dist = locate(px, pz);
      locTimer = 0.15;
    }
    const near = challenges.find(
        (c) => Math.abs(pz - c.z) < 12 && Math.abs(px) < 15,
      ),
      limit = near ? near.limit / 3.6 : 12;
    let gas = down("go"),
      reverse = down("reverse"),
      brake = down("brake"),
      input = (down("left") ? 1 : 0) - (down("right") ? 1 : 0);

    clock += dt;
    green = phase(clock) === 2;
    const [gap, horizontal] = approach(px, pz);
    const light = phase(clock, horizontal);
    const stop = light === 0 || (light === 1 && gap > (vel * vel) / 18);
    let waiting = false;
    if (auto) {
      const target = guide(px, pz),
        delta = angleDelta(Math.atan2(target.x - px, target.z - pz), yaw);
      input = clamp(
        Math.atan2(
          4.6 * Math.sin(delta),
          Math.hypot(target.x - px, target.z - pz),
        ) / 0.52,
        -1,
        1,
      );
      let cap = Math.min(limit, pz > 149 ? 3 : pz > 68 && pz < 119 ? 4.5 : 10);
      const conflict =
        pz > 71 &&
        pz < 82 &&
        traffic.some(
          (v) =>
            (radius(v.g.position) < 14.3 && v.g.position.z < 105) ||
            (v.z > pz && v.z < 96 && Math.abs(v.x) < 4),
        );
      if (conflict || (stop && gap >= -0.1 && gap < 25)) {
        const distance = conflict ? 81 - pz : gap;
        cap = Math.min(cap, Math.sqrt(15 * Math.max(0, distance - 0.25)));
        waiting = true;
      }
      if (pz > 160) cap = Math.min(cap, Math.sqrt(12 * Math.max(0, 164 - pz)));
      gas = vel < cap - 0.04;
      brake = vel > cap + 0.04 || cap === 0;
      signal = pz > 96 && pz < 110 ? 1 : 0;
    }
    if ((reverse && vel > 0.35) || (gas && vel < -0.35)) {
      shiftHold += dt;
      if (shiftHold < 0.2) {
        gas = false;
        reverse = false;
        brake = true;
      } else {
        vel = vel > 0 ? -1.5 : 1.5;
        shiftHold = 0;
      }
    } else shiftHold = 0;
    const motion = integrate(
      vel,
      steer,
      input,
      gas,
      reverse,
      brake,
      roadAt(px, pz),
      dt,
    );
    braking = brake || (reverse && vel > 0) || (gas && vel < 0);
    const acc = (motion.speed - vel) / Math.max(0.0001, dt);
    pitch += (-clamp(acc, -10, 6) * 0.004 - pitch) * (1 - Math.exp(-9 * dt));
    rollBody +=
      (clamp((vel * motion.turn) / Math.max(0.0001, dt), -9, 9) * 0.006 -
        rollBody) *
      (1 - Math.exp(-8 * dt));
    vel = motion.speed;
    steer = motion.steer;
    wheelAngle = motion.angle;
    const heading = yaw + motion.turn,
      nx = px + Math.sin(heading) * vel * dt,
      nz = pz + Math.cos(heading) * vel * dt,
      r = Math.hypot(nx, nz - 96);
    for (const v of traffic) {
      const dx = v.x - px,
        dz = v.z - pz,
        dist = Math.hypot(dx, dz);
      if (dist < 2.15) {
        const nx = dist > 0.05 ? dx / dist : Math.sin(yaw),
          nz = dist > 0.05 ? dz / dist : Math.cos(yaw);
        knockTraffic(v, nx, nz);
        v.x += nx * 0.35;
        v.z += nz * 0.35;
        place(v);
      }
    }
    const solid = (x, z) =>
      [-0.72, 0, 0.72].some((offset) => {
        const sx = x + Math.sin(heading) * offset,
          sz = z + Math.cos(heading) * offset;
        return (
          Math.abs(sx) > 84 ||
          sz < -58 ||
          sz > 182 ||
          ranges.some((h) => Math.hypot(sx - h.x, sz - h.z) < h.r) ||
          (sz > 161.2 && Math.abs(sx) > 2.1 && Math.abs(sx) < 4.7) ||
          obstacles.some(
            (o) =>
              Math.abs(sx - o.x) < o.w + 0.74 && Math.abs(sz - o.z) < o.d + 0.74,
          )
        );
      });
    if (!solid(nx, nz)) {
      px = nx;
      pz = nz;
      yaw = heading;
    } else if (!solid(nx, pz)) px = nx;
    else if (!solid(px, nz)) pz = nz;
    yaw = heading;
    if (solid(px, pz)) {
      const hit = ranges.find(
        (h) => Math.hypot(px - h.x, pz - h.z) < h.r + 0.2,
      );
      if (hit) {
        const dx = px - hit.x,
          dz = pz - hit.z,
          dist = Math.hypot(dx, dz) || 1;
        px = hit.x + (dx / dist) * (hit.r + 0.35);
        pz = hit.z + (dz / dist) * (hit.r + 0.35);
      } else {
        px = Math.max(-82, Math.min(82, px));
        pz = Math.max(-56, Math.min(180, pz));
      }
      vel *= 0.2;
    }
    hitProps();
    if (auto && !waiting && Math.abs(vel) < 0.15 && !garageReady) {
      stalled += dt;
      if (stalled > 3) {
        autoSet(false);
        msg("Tour blocked · R to restart");
      }
    } else stalled = 0;
    if (gap >= 0 && gap < 2 && stop && Math.abs(vel) < 0.3) wait += dt;
    if (gap > 4) wait = 0;
    if (wait > 0.1 && light === 2 && gap < 1 && nextGap < 0) {
      award("signal");
      wait = 0;
    }
    if (px > 12 && px < 35 && pz > 20 && pz < 31 && roadAt(px, pz))
      merging = true;
    if (px < 0 || pz > 44 || pz < 20 || !roadAt(px, pz)) merging = false;
    if (
      merging &&
      pz > 39 &&
      pz < 43 &&
      px > 0 &&
      px < 3.5 &&
      vel > 0 &&
      vel < 10
    )
      award("merge");
    if (pz > 79 && pz < 82 && px > 0 && px < 3.5 && vel > 0) roundEntry = true;
    if (roundEntry && (px < 0 || pz < 78 || pz > 112)) roundEntry = false;
    if (
      roundEntry &&
      pz > 83 &&
      pz < 109 &&
      (r > 13.6 || r < 8.95 || vel > 8.9 || vel < 0)
    )
      roundEntry = false;
    if (roundEntry && pz >= 109 && pz < 112 && px > 0 && px < 3.5 && vel > 0)
      award("roundabout");

    for (let i = 0; i < stops.length; i++) {
      const p = at(stops[i].d);
      if (!visited.has(i) && Math.hypot(p.x - px, p.z - pz) < 5.8) {
        show(i);
        msg("DISCOVERED / " + stops[i].title);
      }
    }
    garageReady = pz > 162.2 && pz < 168 && Math.abs(px) < 2.8;
    enterBtn.hidden = true;
    if (garageReady && !inside) {
      if (!visited.has(5)) show(5);
      enterHouse();
      audio.chime();
    }
  }
  function walk(dt) {
    let x = (down("left") ? 1 : 0) - (down("right") ? 1 : 0),
      z = (down("go") ? 1 : 0) - (down("reverse") ? 1 : 0);
    if (auto) {
      if (roomTarget < 0 || roomSeen.has(roomTarget))
        roomTarget = roomStops.findIndex((_, i) => !roomSeen.has(i));
      if (roomTarget < 0) {
        autoSet(false);
        return;
      }
      const r = roomStops[roomTarget];
      x = r.x - roomX;
      z = r.z - roomZ;
      if (Math.hypot(x, z) < 1) {
        showRoom(roomTarget);
        roomTarget = -1;
        return;
      }
    }
    const n = Math.hypot(x, z);
    if (n > 0.05) {
      x /= n;
      z /= n;
      roomYaw = Math.atan2(x, z);
      const a = clamp(roomX + x * dt * 3.8, -6.45, 6.45),
        b = clamp(roomZ + z * dt * 3.8, -5.45, 5.45);
      if (
        !roomSolids.some(
          (o) => Math.abs(a - o.x) < o.w && Math.abs(roomZ - o.z) < o.d,
        )
      )
        roomX = a;
      if (
        !roomSolids.some(
          (o) => Math.abs(roomX - o.x) < o.w && Math.abs(b - o.z) < o.d,
        )
      )
        roomZ = b;
      legs.forEach(
        (g, i) => (g.rotation.x = Math.sin(elapsed * 11 + i * Math.PI) * 0.48),
      );
      arms.forEach(
        (g, i) => (g.rotation.x = -Math.sin(elapsed * 11 + i * Math.PI) * 0.35),
      );
    } else {
      legs.forEach((g) => (g.rotation.x = 0));
      arms.forEach((g) => (g.rotation.x = 0));
    }
    for (let i = 0; i < roomStops.length; i++) {
      const r = roomStops[i];
      if (!roomSeen.has(i) && Math.hypot(r.x - roomX, r.z - roomZ) < 1.2) {
        showRoom(i);
        renderStops();
      }
    }
  }
  function update(dt) {
    elapsed += dt;
    cooldown = Math.max(0, cooldown - dt);
    impact = Math.max(0, impact - dt);
    feedback = Math.max(0, feedback - dt);
    if (!feedback && $("drive-feedback")) $("drive-feedback").hidden = true;
    if (opened >= 0 && Number.isFinite(cardTime)) {
      cardTime -= dt;
      if (cardTime <= 0) dismiss();
    }
    if (paused) return;
    if (inside) walk(dt);
    else {
      traffic.forEach((v) => advanceTraffic(v, dt));
      drive(dt);
      stepProps(dt);
    }
    audio.update(dt, vel, inside ? 0 : lakeAmount(px, pz), inside);
  }
  const focus = new T.Vector3(),
    desired = new T.Vector3(),
    proj = new T.Vector3(),
    tempMat = new T.Matrix4(),
    windP = new T.Vector3(),
    windQ = new T.Quaternion(),
    windS = new T.Vector3(),
    windRot = new T.Quaternion(),
    windAxis = new T.Vector3(0, 0, 1);
  let frameCount = 0,
    wasInside = false,
    cameraInit = false;
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    renderer.setSize(w, h, false);
    post.resize();
    const a = w / h,
      v = inside
        ? w < 760
          ? Math.max(8.7, 9.5 / a)
          : 8.4
        : w < 760
          ? Math.max(9, 6.6 / a)
          : 9.35;
    camera.left = -v * a;
    camera.right = v * a;
    camera.top = v;
    camera.bottom = -v;
    camera.updateProjectionMatrix();
  }
  function projectLabel(el, x, y, z, show) {
    if (!show) {
      el.hidden = true;
      return;
    }
    proj.set(x, y, z).project(camera);
    const w = host.clientWidth,
      h = host.clientHeight;
    const xx = (proj.x * 0.5 + 0.5) * w,
      yy = (0.5 - proj.y * 0.5) * h;
    el.hidden =
      proj.z > 1 || xx < 40 || xx > w - 40 || yy < 100 || yy > h - 100;
    if (!el.hidden) {
      el.style.left = xx + "px";
      el.style.top = yy + "px";
    }
  }
  function wind() {
    if (reduce) return;
    for (const batch of windBatches) {
      const base = batch.userData.wind,
        kind = batch.userData.windKind;
      for (let i = 0; i < base.length; i++) {
        base[i].decompose(windP, windQ, windS);
        if (Math.abs(windP.x - px) > 26 || Math.abs(windP.z - pz) > 30)
          continue;
        const sway = Math.sin(elapsed * 2.2 + windP.x * 0.21 + windP.z * 0.13);
        if (kind === "grass") {
          windRot.setFromAxisAngle(windAxis, sway * 0.2);
          windQ.multiply(windRot);
          windP.x += sway * 0.025;
        } else {
          windP.x += sway * (kind === "crown" ? 0.11 : 0.13);
          windP.z += Math.cos(elapsed * 1.7 + windP.z * 0.13) * 0.045;
          windRot.setFromAxisAngle(windAxis, sway * 0.04);
          windQ.multiply(windRot);
        }
        tempMat.compose(windP, windQ, windS);
        batch.setMatrixAt(i, tempMat);
      }
      batch.instanceMatrix.needsUpdate = true;
    }
  }
  function draw(dt) {
    if (wasInside !== inside) {
      cameraInit = false;
      wasInside = inside;
      resize();
    }
    if (inside) {
      avatar.position.set(roomX, 0.08, roomZ);
      avatar.rotation.y = roomYaw;
      camera.position.set(roomX + 9.2, 11.6, roomZ - 12.2);
      camera.lookAt(roomX, 0.9, roomZ);
      camera.updateMatrixWorld();
      post.render(room);
      labels.forEach((el) => (el.hidden = true));
      garageLabel.hidden = true;
      roomLabels.forEach((el, i) =>
        projectLabel(el, roomStops[i].x, 1.1, roomStops[i].z, true),
      );
      return;
    }
    const jolt = reduce ? 0 : impact;
    const wet = lakeAmount(px, pz);
    player.g.position.set(
      px + Math.sin(elapsed * 62) * jolt * 0.05,
      0.14 - wet * 1.42 - jolt * 0.03,
      pz + Math.cos(elapsed * 54) * jolt * 0.04,
    );
    host.classList.toggle("in-water", wet > 0.2);
    player.g.scale.set(1.1 + jolt * 0.05, 1.1 - jolt * 0.07, 1.1 + jolt * 0.03);
    under.position.set(px, 0.139, pz);
    under.rotation.set(-Math.PI / 2, yaw, 0, "YXZ");
    under.material.opacity = 0.92 - jolt * 0.2;
    player.g.rotation.set(
      pitch + jolt * 0.05,
      yaw,
      rollBody + Math.sin(elapsed * 48) * jolt * 0.1,
      "YXZ",
    );
    stepSparks(dt);
    desired.set(px, 0, pz);
    if (!cameraInit) {
      focus.copy(desired);
      cameraInit = true;
    }
    focus.lerp(desired, 1 - Math.exp(-6 * dt));
    camera.position.set(
      focus.x + 17 + Math.sin(elapsed * 51) * jolt * 0.42,
      21.8 + Math.cos(elapsed * 43) * jolt * 0.16,
      focus.z - 23 + Math.sin(elapsed * 37) * jolt * 0.28,
    );
    camera.lookAt(focus.x, 0.3, focus.z);
    camera.updateMatrixWorld();
    sun.position.set(px - 31, 27, pz - 16);
    sun.target.position.set(px, 0, pz);
    sun.target.updateMatrixWorld();
    if (++frameCount % 3 === 0) wind();
    for (const flag of flags) {
      const a = flag.geometry.attributes.position;
      for (let j = 0; j < a.count; j++) {
        const x = a.getX(j);
        a.setZ(
          j,
          reduce ? 0 : Math.sin(elapsed * 2 + x * 5) * 0.09 * (x + 0.37),
        );
      }
      a.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
    waterUniforms.time.value = reduce ? 0 : elapsed;
    waterUniforms.wet.value = lakeAmount(px, pz);
    waterUniforms.push.value = reduce ? 0 : elapsed * Math.max(0.4, Math.abs(vel));
    waterUniforms.car.value.set(px + 23, 127 - pz);
    particles.position.set(px, 0, pz);
    player.brakeMat.emissiveIntensity = braking ? 2.7 : 0.25;
    player.reverseLamp.emissiveIntensity = vel < -0.05 ? 2 : 0;
    indicators(player, signal);
    for (const car of [player, ...traffic])
      for (const wheel of car.wheels) {
        wheel.roll.rotation.x +=
          ((car === player ? vel : car.speed || 0) * dt) / 0.3;
        if (wheel.front)
          wheel.pivot.rotation.y = car === player ? wheelAngle : 0;
      }
    beacons.forEach((b, i) => {
      b.position.y = 1.1 + (reduce ? 0 : Math.sin(elapsed * 2 + i) * 0.15);
      b.visible = !visited.has(i);
      halos[i].material.opacity = visited.has(i)
        ? 0.1
        : 0.34 + 0.1 * Math.sin(elapsed * 2 + i);
    });
    signalLights.forEach((lamps, q) =>
      lamps.forEach((m, i) => {
        const on = phase(clock, q % 2 === 1);
        m.color.set(
          i === on
            ? on === 2
              ? "#62d980"
              : on === 1
                ? "#ffc03c"
                : "#e95238"
            : "#39473e",
        );
        m.emissive.set(
          i === on
            ? on === 2
              ? "#36ab57"
              : on === 1
                ? "#ff9600"
                : "#df301e"
            : "#000000",
        );
      }),
    );
    post.render(scene);
    roomLabels.forEach((el) => (el.hidden = true));
    signAnchors.forEach((g, i) =>
      projectLabel(
        labels[i],
        g.position.x,
        2.95,
        g.position.z,
        Math.hypot(g.position.x - px, g.position.z - pz) < 22,
      ),
    );
    projectLabel(garageLabel, 0, 4.6, 163, Math.hypot(px, pz - 163) < 26);
  }
  function updateHUD() {
    const dot = $("route-dot");
    if (dot) {
      dot.setAttribute("cx", clamp(60 + px * 0.51, 8, 112));
      dot.setAttribute("cy", clamp(112 - (pz + 26) * 0.52, 8, 119));
    }
    $("drive-speed").textContent = inside
      ? "ON FOOT"
      : (vel < -0.2 ? "R · " : "") + Math.round(Math.abs(vel) * 3.6) + " km/h";
    const count = $("drive-count"),
      progress = $("drive-progress");
    if (count)
      count.textContent = inside
        ? roomSeen.size + " / 4 exhibits"
        : visited.size + " / 6 stops";
    if (progress)
      progress.style.width =
        (inside ? roomSeen.size / 4 : visited.size / 6) * 100 + "%";
  }
  // Ignore startup hitches. Reduce resolution only after sustained slow frames.
  let samples = 0,
    slow = 0,
    qualityStep = 0;
  function tick(t) {
    raf = 0;
    if (!visible || document.hidden) return;
    const dt = last ? Math.min(0.045, (t - last) / 1000) : 0;
    if (last && !inside && qualityStep < 2 && frameCount > 24) {
      if (t - last > 42) slow++;
      if (++samples === 90) {
        if (slow > 60) {
          qualityStep++;
          renderer.setPixelRatio(
            Math.max(0.75, renderer.getPixelRatio() * 0.76),
          );
          if (qualityStep === 2) post.simplify?.();
          resize();
        }
        slow = samples = 0;
      }
    }
    last = t;
    for (let left = dt; left > 0; left -= 1 / 60)
      update(Math.min(left, 1 / 60));
    draw(dt);
    if (frameCount % 3 === 0 || inside) updateHUD();
    raf = requestAnimationFrame(tick);
  }
  function resume() {
    last = 0;
    if (!raf && visible && !document.hidden) raf = requestAnimationFrame(tick);
  }
  addEventListener("resize", resize);
  if ("IntersectionObserver" in window)
    new IntersectionObserver((e) => {
      visible = e[0].isIntersecting;
      if (!visible) {
        keys.clear();
        held.clear();
        cancelAnimationFrame(raf);
        raf = 0;
        vel = 0;
        autoSet(false);
      } else resume();
    }).observe(host);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      cancelAnimationFrame(raf);
      raf = 0;
      vel = 0;
      keys.clear();
      held.clear();
      autoSet(false);
    } else resume();
  });
  resize();
  draw(0);
  updateHUD();
  resume();
  host.dataset.engine = "webgl";
}
