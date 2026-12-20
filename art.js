function randomStream(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}
export function terrain(T, mat) {
  const rand = randomStream(507);
  for (const [key, metres] of [
    ["grass", 18],
    ["road", 14],
    ["path", 5],
  ]) {
    const m = mat[key];
    if (key !== "path") {
      const c = document.createElement("canvas");
      c.width = c.height = 768;
      const q = c.getContext("2d"),
        grass = key === "grass";
      q.fillStyle = grass ? "#e4e3a4" : "#d5d0c8";
      q.fillRect(0, 0, 768, 768);
      // Wrap each patch at the texture boundary.
      for (let i = 0; i < 360; i++) {
        const x = rand() * 768,
          y = rand() * 768,
          r = 5 + rand() * 85;
        q.fillStyle = grass
          ? ["#6aaa4538", "#f0d56a55", "#d4894a40", "#f2b07a36"][i % 4]
          : ["#8a5a4818", "#ffe0b822"][i % 2];
        for (const dx of [-768, 0, 768])
          for (const dy of [-768, 0, 768]) {
            q.beginPath();
            q.ellipse(x + dx, y + dy, r, r * 0.56, 0.45, 0, Math.PI * 2);
            q.fill();
          }
      }
      for (let i = 0; i < 32000; i++) {
        q.fillStyle = i % 2 ? "#f9f3d755" : "#21273838";
        q.fillRect(rand() * 768, rand() * 768, 1 + rand() * 2, 1 + rand() * 2);
      }
      if (grass)
        for (let i = 0; i < 620; i++) {
          q.fillStyle = ["#ffc14e", "#e08a4a", "#d4e05a", "#fff1c4"][i % 4];
          q.beginPath();
          q.ellipse(
            rand() * 768,
            rand() * 768,
            1.5,
            4,
            rand() * 6,
            0,
            Math.PI * 2,
          );
          q.fill();
        }
      else
        for (let i = 0; i < 11; i++) {
          let x = rand() * 660 + 46,
            y = rand() * 610 + 42;
          q.beginPath();
          q.moveTo(x, y);
          for (let j = 0; j < 13; j++) {
            x += rand() * 15 - 7;
            y += rand() * 9;
            q.lineTo(x, y);
          }
          q.strokeStyle = "#41394879";
          q.lineWidth = 1.45;
          q.stroke();
        }
      m.map?.dispose?.();
      m.map = new T.CanvasTexture(c);
      m.map.wrapS = m.map.wrapT = T.RepeatWrapping;
      m.map.colorSpace = T.SRGBColorSpace;
      m.map.anisotropy = 4;
    }
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader.replace(
        "#include <worldpos_vertex>",
        `#include <worldpos_vertex>
 vec4 ground=vec4(transformed,1.);
 #ifdef USE_INSTANCING
 ground=instanceMatrix*ground;
 #endif
 vMapUv=(modelMatrix*ground).xz/${metres.toFixed(1)};`,
      );
    };
    m.customProgramCacheKey = () => key;
  }
}
export function grassClump(T) {
  const pos = [],
    colors = [],
    index = [],
    blades = 16;
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2 + (i % 3) * 0.17,
      lean = 0.22 + (i % 4) * 0.05,
      h = 0.42 + (i % 5) * 0.07,
      w = 0.07 + (i % 3) * 0.012,
      x = Math.cos(a),
      z = Math.sin(a),
      sx = -z * w,
      sz = x * w,
      root = 0.04 + (i % 3) * 0.02;
    const b = pos.length / 3;
    pos.push(
      x * root + sx,
      0,
      z * root + sz,
      x * root - sx,
      0,
      z * root - sz,
      x * (root + lean * 0.55) + sx * 0.55,
      h * 0.48,
      z * (root + lean * 0.55) + sz * 0.55,
      x * (root + lean * 0.55) - sx * 0.55,
      h * 0.48,
      z * (root + lean * 0.55) - sz * 0.55,
      x * (root + lean),
      h,
      z * (root + lean),
    );
    const tone = 0.7 + (i % 4) * 0.07;
    for (let k = 0; k < 5; k++)
      colors.push(tone * 0.94, tone * 1.12, tone * 0.46);
    index.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function foliage(T, mobile) {
  const rand = randomStream(837),
    pos = [],
    colors = [];
  function tri(a, b, c, t) {
    pos.push(...a, ...b, ...c);
    for (let i = 0; i < 3; i++) colors.push(t, t * 0.97, t * 0.86);
  }
  for (let j = 0; j < (mobile ? 64 : 118); j++) {
    const a = j * 2.39996,
      y = rand() * 1.65 - 0.76,
      r = Math.sqrt(1 - y * y) * (0.35 + rand() * 0.57),
      x = r * Math.cos(a),
      z = r * Math.sin(a);
    const w = 0.14 + rand() * 0.25,
      s = Math.sin(a) * w,
      c = Math.cos(a) * w;
    const base = [x - c, y + 0.04, z - s],
      tip = [x + c, y - 0.16, z + s],
      mid = [x, y + 0.19, z],
      l = [x - s, y, z + c],
      h = [x + s, y, z - c];
    const t = 0.65 + 0.43 * y + rand() * 0.42;
    tri(base, l, mid, t);
    tri(l, tip, mid, t * 0.88);
    tri(tip, h, mid, t * 0.75);
    tri(h, base, mid, t);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.computeVertexNormals();
  return g;
}
export function swift({ T, box, mesh, mat, g, label, M }) {
  const ink = M("#162537"),
    red = M("#b92129", { emissive: "#761e12" }),
    gold = M("#ffc627");
  function decal(txt, x, y, z, w, h, angle) {
    const o = mesh(
      new T.PlaneGeometry(w, h),
      label(txt, "", "#ffcf2e", "#132334"),
      x,
      y,
      z,
      g,
      false,
    );
    o.rotation.y = angle;
    return o;
  }
  for (const side of [-1, 1]) {
    box(0.06, 0.46, 0.085, ink, side * 0.55, 0.94, -0.21, g).rotation.z =
      side * 0.15;
    box(
      0.095,
      0.49,
      0.12,
      mat.silver,
      side * 0.56,
      0.95,
      -0.986,
      g,
    ).rotation.x = 0.49;
    box(0.09, 0.48, 0.12, red, side * 0.586, 0.74, -1.12, g).rotation.x = 0.31;
    box(0.045, 0.06, 1.43, ink, side * 0.636, 0.72, -0.19, g);
    box(0.05, 0.12, 1.39, gold, side * 0.678, 0.49, -0.06, g).rotation.x =
      -0.06;
    decal("SINE", side * 0.709, 0.515, 0.02, 0.93, 0.24, (side * Math.PI) / 2);
    box(0.05, 0.055, 0.16, mat.silver, side * 0.671, 0.68, 0.042, g);
    box(0.045, 0.048, 1.05, mat.silver, side * 0.52, 1.18, -0.26, g);
  }
  box(1.14, 0.065, 0.19, mat.silver, 0, 1.185, -0.9, g);
  box(0.53, 0.042, 0.06, red, 0, 1.15, -1.01, g);
  box(0.97, 0.042, 0.052, ink, 0, 0.758, -1.123, g);
  box(0.6, 0.024, 0.024, ink, 0, 0.81, -1.095, g).rotation.z = 0.15;
  decal("SINE", 0, 0.395, -1.357, 0.5, 0.14, Math.PI);
  decal("SINE", 0, 1.305, 0.197, 0.87, 0.215, 0);
  decal("SINE", 0, 1.417, -0.02, 0.84, 0.36, Math.PI).rotation.set(
    -Math.PI / 2,
    0,
    Math.PI,
  );
}

// Harakeke fans have folded blades, with tall spikes in the centre.
export function flax(T) {
  const p = [],
    c = [],
    rand = randomStream(145);
  for (let i = 0; i < 24; i++) {
    const a = i * 2.4,
      r = 0.13 + rand() * 0.67,
      x = Math.cos(a),
      z = Math.sin(a),
      h = 1.2 - r + rand() * 0.22;
    const b = [x * 0.05, 0, z * 0.05],
      l = [x * r * 0.46 - z * 0.13, h * 0.62, z * r * 0.46 + x * 0.13],
      m = [x * r * 0.4, h * 0.66, z * r * 0.4],
      d = [x * r * 0.46 + z * 0.13, h * 0.62, z * r * 0.46 - x * 0.13],
      tip = [x * r, h, z * r];
    p.push(
      ...b,
      ...l,
      ...m,
      ...m,
      ...l,
      ...tip,
      ...b,
      ...m,
      ...d,
      ...m,
      ...tip,
      ...d,
    );
    for (let j = 0; j < 12; j++) {
      const t = j < 6 ? 0.7 : 1;
      c.push(t * 0.28, t * 0.5, t * 0.18);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
  geo.computeVertexNormals();
  return geo;
}
export const pondVertex = `
varying vec2 p;uniform vec2 car;uniform float wet;uniform float push;
void main(){
 p=position.xy;
 vec3 q=position;
 float d=length(p-car);
 float bowl=exp(-d*d*0.28);
 float rim=exp(-pow(d-1.55,2.)*1.35);
 q.z+=wet*(-0.42*bowl+0.34*rim+0.09*sin(d*4.2-push)*exp(-d*0.42));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(q,1.);
}`;
export const pondShader = `
varying vec2 p;uniform float time;uniform vec2 car;uniform float wet;uniform float push;
void main(){
 vec2 uv=p/vec2(9.,13.);
 float a=atan(uv.y,uv.x);
 float edge=1.+.07*sin(3.*a)+.035*cos(7.*a);
 float r=length(uv)/edge;
 if(r>1.02) discard;
 vec2 k=mat2(.804,.595,-.595,.804)*p;
 k.y+=.16*sin(k.x*1.2+k.y*.6)+.12*sin(2.1*k.x-.4*k.y+time*.3);float w=sin(k.y*8.+sin(k.x*2.+time*.6)-time*1.25)+.65*sin(k.x*3.7+k.y*13.+time*1.3)+.34*cos(k.y*22.-k.x*1.7-time);
 float d=length(p-car);
 float wake=wet*(smoothstep(3.4,0.15,d)*0.7+exp(-abs(d-1.45)*1.8)*1.05+0.35*sin(d*5.5-push)*exp(-d*0.5));
 w+=wake*2.8;
 vec3 normal=normalize(vec3(.052*sin(3.*k.x+time)+wake,1.,w*.105));
 vec3 reflected=reflect(normalize(vec3(-17.,-21.5,23.)),normal);
 vec3 sky=mix(vec3(1.,.62,.34),vec3(.18,.62,.78),smoothstep(.0,.88,reflected.y));
 vec3 water=mix(vec3(.02,.16,.28),vec3(.08,.62,.64),smoothstep(.12,1.,r));
 vec3 c=mix(water,sky,.18+.28*pow(1.-reflected.y,2.));
 float flash=(.12+.88*exp(-.18*pow(abs(k.x+2.+sin(k.y*.7)),2.)))*pow(max(0.,dot(reflected,normalize(vec3(-.57,.54,.61)))),150.);
 c+=vec3(1.,.74,.4)*flash*smoothstep(-.4,.75,w);
 c+=vec3(.72,.95,.92)*wake;
 c=mix(c,vec3(.03,.22,.28),wet*smoothstep(2.4,0.2,d)*0.35);
 float shore=r+.009*w;
 c+=vec3(1.,.98,.93)*(smoothstep(.945,1.015,shore)*.9+.42*smoothstep(.87,.97,r)*smoothstep(.28,.92,sin(90.*shore-time*1.8)));
 float alpha=mix(0.94,0.42,wet*smoothstep(3.1,0.25,d));
 gl_FragColor=vec4(c,alpha);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
