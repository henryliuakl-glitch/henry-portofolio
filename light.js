// Linear HDR scene -> quarter-size bright pass -> separable bloom -> AO, contact shadow, colour.
export function lighting(T, renderer, camera, mobile) {
  const direct = (scene) => renderer.render(scene, camera);
  if (!renderer.extensions.has("EXT_color_buffer_float"))
    return { render: direct, resize() {} };
  const main = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    depthTexture: new T.DepthTexture(1, 1, T.UnsignedIntType),
  });
  const blur = () =>
    new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      depthBuffer: false,
    });
  const a = blur(),
    b = blur();
  const plane = new T.Mesh(new T.PlaneGeometry(2, 2), null);
  plane.frustumCulled = false;
  const ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const size = new T.Vector2(),
    step = new T.Vector2(),
    span = new T.Vector2(),
    depthRange = new T.Vector2(),
    sunDir = new T.Vector2(-0.72, 0.48);
  function shader(fragmentShader, values, toneMapped = false) {
    return new T.ShaderMaterial({
      depthWrite: false,
      depthTest: false,
      toneMapped,
      uniforms: Object.fromEntries(
        Object.entries(values).map(([key, value]) => [key, { value }]),
      ),
      vertexShader:
        "varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: "varying vec2 v;\n" + fragmentShader,
    });
  }
  const extract = shader(
    `
 uniform sampler2D src;uniform vec2 pixel;
 void main(){
 vec3 c=vec3(0.);
 for(int j=0;j<4;j++){
 vec2 o=vec2(j%2,j/2)*2.-1.;
 vec3 s=texture2D(src,v+o*pixel).rgb;
 c+=min(s,vec3(6.))*smoothstep(.46,1.22,max(s.r,max(s.g,s.b)));
 }
 gl_FragColor=vec4(.25*c,1.);
 }`,
    { src: main.texture, pixel: size },
  );
  const soften = shader(
    `
 uniform sampler2D src;uniform vec2 axis;
 void main(){
 vec3 s=texture2D(src,v).rgb*.227027;
 s+=(texture2D(src,v+axis*1.384615).rgb+texture2D(src,v-axis*1.384615).rgb)*.316216;
 s+=(texture2D(src,v+axis*3.230769).rgb+texture2D(src,v-axis*3.230769).rgb)*.070270;
 gl_FragColor=vec4(s,1.);
 }`,
    { src: a.texture, axis: step },
  );
  const finish = shader(
    `
 uniform sampler2D src,depthMap,glow;uniform vec2 span,depthRange,sunDir;
 float viewZ(vec2 p){return mix(depthRange.x,depthRange.y,texture2D(depthMap,p).r);}
 vec3 point(vec2 p){return vec3((p-.5)*span,-viewZ(p));}
 void main(){
 vec3 p=point(v);
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 float ao=0.;
 vec2 dir=vec2(.8,.6);
 const int count=${mobile ? 8 : 16};
 for(int i=0;i<count;i++){
 float radius=.06+.92*pow((float(i)+.5)/float(count),1.45);
 vec3 d=point(v+dir*radius/span)-p;
 float l=max(.001,length(d));
 ao+=max(0.,dot(n,d)/l-.08)*(1.-smoothstep(.12,1.35,l));
 dir=mat2(-.737,.676,-.676,-.737)*dir;
 }
 float contact=0.;
 float z0=viewZ(v);
 for(int i=1;i<=${mobile ? 4 : 7};i++){
 vec2 sp=v+sunDir*(.0032*float(i));
 float z1=viewZ(sp);
 float closer=z0-z1;
 contact+=smoothstep(.015,.09,closer)*(1.-smoothstep(.18,1.1,closer))*(1.-float(i)/8.);
 }
 vec3 c=texture2D(src,v).rgb;
 c*=1.-min(.52,ao*2.05/float(count));
 c*=1.-min(.28,contact*.11);
 float luma=dot(c,vec3(.21,.72,.07));
 c=mix(vec3(luma),c,1.24);
 c+=vec3(.0,.028,.036)*(1.-smoothstep(.02,.4,luma));
 c+=texture2D(glow,v).rgb*.64;
 c=mix(c,c*vec3(1.14,1.02,.86),smoothstep(.16,.84,luma));
 c*=1.-.18*smoothstep(.18,.8,length(v-.5));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    {
      src: main.texture,
      depthMap: main.depthTexture,
      glow: a.texture,
      span,
      depthRange,
      sunDir,
    },
    true,
  );
  function pass(mat, out) {
    plane.material = mat;
    renderer.setRenderTarget(out);
    renderer.render(plane, ortho);
  }
  let cheap = false,
    checked = false;
  return {
    simplify() {
      cheap = true;
      main.dispose();
      a.dispose();
      b.dispose();
    },
    resize() {
      if (cheap) return;
      renderer.getDrawingBufferSize(size);
      const ratio = Math.min(
        1,
        Math.sqrt((mobile ? 900000 : 2300000) / (size.x * size.y)),
      );
      const w = Math.max(1, Math.round(size.x * ratio)),
        h = Math.max(1, Math.round(size.y * ratio));
      checked = false;
      main.setSize(w, h);
      a.setSize(Math.ceil(w / 4), Math.ceil(h / 4));
      b.setSize(a.width, a.height);
      size.set(1 / w, 1 / h);
    },
    render(scene) {
      if (cheap) return direct(scene);
      span.set(camera.right - camera.left, camera.top - camera.bottom);
      depthRange.set(camera.near, camera.far);
      renderer.setRenderTarget(main);
      const gl = renderer.getContext();
      if (
        !checked &&
        gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE
      ) {
        cheap = true;
        renderer.setRenderTarget(null);
        return direct(scene);
      }
      checked = true;
      renderer.render(scene, camera);
      pass(extract, a);
      for (let i = 0; i < (mobile ? 1 : 2); i++) {
        soften.uniforms.src.value = a.texture;
        step.set((1.15 + i) / a.width, 0);
        pass(soften, b);
        soften.uniforms.src.value = b.texture;
        step.set(0, (1.15 + i) / a.height);
        pass(soften, a);
      }
      pass(finish, null);
    },
  };
}
