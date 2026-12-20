// Linear HDR scene -> quarter-size bright pass -> separable bloom -> AO + colour.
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
    scale = new T.Vector3();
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
 c+=min(s,vec3(5.))*smoothstep(.74,1.65,max(s.r,max(s.g,s.b)));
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
 uniform sampler2D src,depthMap,glow;uniform vec3 span;
 vec3 point(vec2 p){return vec3(p,-texture2D(depthMap,p).r)*span;}
 void main(){
 vec3 p=point(v);
 vec3 n=normalize(cross(dFdx(p),dFdy(p)));
 float ao=0.;
 vec2 dir=vec2(.8,.6);
 const int count=${mobile ? 6 : 12};
 for(int i=0;i<count;i++){
 float radius=.085+.78*pow((float(i)+.5)/float(count),1.5);
 vec3 d=point(v+dir*radius/span.xy)-p;
 float l=max(.001,length(d));
 ao+=max(0.,dot(n,d)/l-.1)*(1.-smoothstep(.18,1.25,l));
 dir=mat2(-.737,.676,-.676,-.737)*dir;
 }
 vec3 c=texture2D(src,v).rgb*(1.-min(.46,ao*1.85/float(count)));
 float luma=dot(c,vec3(.21,.72,.07));
 c+=vec3(.012,.009,.032)*(1.-smoothstep(.03,.42,luma));
 c+=texture2D(glow,v).rgb*.30;
 c*=1.-.14*smoothstep(.18,.74,length(v-.5));
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
    {
      src: main.texture,
      depthMap: main.depthTexture,
      glow: a.texture,
      span: scale,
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
        Math.sqrt((mobile ? 850000 : 2100000) / (size.x * size.y)),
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
      scale.set(
        camera.right - camera.left,
        camera.top - camera.bottom,
        camera.far - camera.near,
      );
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
        step.set((1 + i) / a.width, 0);
        pass(soften, b);
        soften.uniforms.src.value = b.texture;
        step.set(0, (1 + i) / a.height);
        pass(soften, a);
      }
      pass(finish, null);
    },
  };
}
