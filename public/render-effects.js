import * as THREE from '/vendor/three.module.js';
import { RoomEnvironment } from '/vendor/RoomEnvironment.js';
import { occlusionFragment, bilateralFragment } from './ambient-occlusion.js';

const vertexShader = `
  uniform float verticalScale;
  varying vec2 uvScreen;
  void main() {
    uvScreen = vec2(uv.x,.5+(uv.y-.5)*verticalScale);
    gl_Position = vec4(position.xy,0.,1.);
  }
`;

const bloomFragment = `
  uniform sampler2D source;
  uniform vec2 delta;
  uniform bool extract;
  varying vec2 uvScreen;
  vec3 lightAt(float offset) {
    vec3 color=texture2D(source,uvScreen+delta*offset).rgb;
    return extract ? color*smoothstep(1.02,2.05,max(color.r,max(color.g,color.b))) : color;
  }
  void main() {
    vec3 sum=lightAt(0.)*.24;
    sum+=(lightAt(-1.4)+lightAt(1.4))*.27;
    sum+=(lightAt(-3.3)+lightAt(3.3))*.11;
    gl_FragColor=vec4(sum,1.);
  }
`;

const outputFragment = `
  uniform sampler2D source;
  uniform sampler2D ambient;
  uniform sampler2D bloom;
  uniform bool useAmbient;
  uniform float bloomStrength;
  uniform float exposure;
  varying vec2 uvScreen;
  vec3 filmic(vec3 color) {
    const mat3 inputMatrix=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);
    const mat3 outputMatrix=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);
    vec3 v=inputMatrix*(color*exposure/.6);
    vec3 a=v*(v+.0245786)-.000090537;
    vec3 b=v*(.983729*v+.432951)+.238081;
    return clamp(outputMatrix*(a/b),0.,1.);
  }
  void main() {
    vec3 color=texture2D(source,uvScreen).rgb;
    if (useAmbient) {
      float bright=max(color.r,max(color.g,color.b));
      color*=mix(texture2D(ambient,uvScreen).r,1.,smoothstep(.96,2.2,bright)*.82);
    }
    if (bloomStrength>0.) color+=texture2D(bloom,uvScreen).rgb*bloomStrength;
    gl_FragColor=vec4(sRGBTransferOETF(vec4(filmic(color),1.)).rgb,1.);
  }
`;

const antialiasFragment = `
  uniform sampler2D source;
  uniform vec2 pixel;
  varying vec2 uvScreen;
  float edgeLuma(vec3 color) { return dot(color,vec3(.299,.587,.114)); }
  void main() {
    vec3 color=texture2D(source,uvScreen).rgb;
    float center=edgeLuma(color);
    float nw=edgeLuma(texture2D(source,uvScreen+vec2(-1.,1.)*pixel).rgb);
    float ne=edgeLuma(texture2D(source,uvScreen+pixel).rgb);
    float sw=edgeLuma(texture2D(source,uvScreen-pixel).rgb);
    float se=edgeLuma(texture2D(source,uvScreen+vec2(1.,-1.)*pixel).rgb);
    float lowest=min(center,min(min(nw,ne),min(sw,se)));
    float highest=max(center,max(max(nw,ne),max(sw,se)));
    if (highest-lowest >= max(.035,highest*.14)) {
      vec2 dir=vec2(sw+se-nw-ne,nw+sw-ne-se);
      float reduce=max((nw+ne+sw+se)*.03125,.0078);
      dir=clamp(dir/(min(abs(dir.x),abs(dir.y))+reduce),-6.,6.)*pixel;
      vec3 a=(texture2D(source,uvScreen-dir/6.).rgb+texture2D(source,uvScreen+dir/6.).rgb)*.5;
      vec3 b=a*.5+(texture2D(source,uvScreen-dir*.5).rgb+texture2D(source,uvScreen+dir*.5).rgb)*.25;
      float luma=edgeLuma(b);
      color=luma<lowest || luma>highest ? a : b;
    }
    gl_FragColor=vec4(color,1.);
  }
`;

function material(fragmentShader, uniforms) {
  return new THREE.ShaderMaterial({vertexShader,fragmentShader,toneMapped:false,depthTest:false,depthWrite:false,
    uniforms:Object.fromEntries(Object.entries({verticalScale:1,...uniforms}).map(([name,value])=>[name,{value}]))});
}

export function createRenderEffects(renderer, scene, {multisample=false} = {}) {
  const hdr = renderer.extensions.has('EXT_color_buffer_float');
  // Match both attachments. Large targets use post-process AA to limit GPU memory.
  function supportedSamples() {
    const gl = renderer.getContext();
    const counts = format => gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES);
    const depth = counts(gl.DEPTH_COMPONENT24);
    return counts(hdr ? gl.RGBA16F : gl.RGBA8).find(n=>n>1 && n<=4 && depth.includes(n)) || 0;
  }
  const maxSamples = multisample ? supportedSamples() : 0;
  const colorType = hdr ? THREE.HalfFloatType : THREE.UnsignedByteType;
  const screen = new THREE.Scene(), screenCamera = new THREE.Camera();
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2,2));
  quad.material.dispose();
  quad.frustumCulled = false;
  screen.add(quad);
  const rectangle = new THREE.Vector4();
  const ao = material(occlusionFragment,{depthMap:null,projectionInverse:null,projection:null,pixel:new THREE.Vector2()});
  const bilateral = material(bilateralFragment,{source:null,depthMap:null,delta:new THREE.Vector2(),cameraRange:new THREE.Vector2()});
  const glow = material(bloomFragment,{source:null,delta:new THREE.Vector2(),extract:false});
  const output = material(outputFragment,{source:null,ambient:null,bloom:null,useAmbient:false,bloomStrength:0,
    exposure:renderer.toneMappingExposure});
  const aa = material(antialiasFragment,{source:null,pixel:new THREE.Vector2()});
  let studio, active = {};

  function buffers() {
    const frame=new THREE.WebGLRenderTarget(1,1,{type:colorType,depthTexture:new THREE.DepthTexture(1,1,THREE.UnsignedIntType)});
    const post=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
    const ambient=new THREE.WebGLRenderTarget(1,1,{depthBuffer:false});
    const bloom=new THREE.WebGLRenderTarget(1,1,{type:colorType,depthBuffer:false});
    return {frame,post,ambient,ambientTemp:ambient.clone(),bloom,bloomTemp:bloom.clone()};
  }
  let main, secondary;

  function viewport(target,x,y,w,h) {
    if (target) {
      renderer.setRenderTarget(target);
      return;
    }
    renderer.setRenderTarget(null);
    renderer.setViewport(rectangle.set(x,y,w,h));
    renderer.setScissor(rectangle);
    renderer.setScissorTest(true);
  }

  function pass(shader,target,x=0,y=0,w=1,h=1) {
    viewport(target,x,y,w,h);
    quad.material=shader;
    renderer.render(screen,screenCamera);
  }

  function computeOcclusion(camera,view,w,h) {
    const {frame,ambient,ambientTemp}=view;
    const scale=Math.min(.58,720/h);
    const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
    ambient.setSize(width,height);
    ambientTemp.setSize(width,height);
    ao.uniforms.depthMap.value=frame.depthTexture;
    ao.uniforms.projectionInverse.value=camera.projectionMatrixInverse;
    ao.uniforms.projection.value=camera.projectionMatrix;
    ao.uniforms.pixel.value.set(1/w,1/h);
    pass(ao,ambient);
    bilateral.uniforms.depthMap.value=frame.depthTexture;
    bilateral.uniforms.cameraRange.value.set(camera.near,camera.far);
    bilateral.uniforms.source.value=ambient.texture;
    bilateral.uniforms.delta.value.set(1/width,0);
    pass(bilateral,ambientTemp);
    bilateral.uniforms.source.value=ambientTemp.texture;
    bilateral.uniforms.delta.value.set(0,1/height);
    pass(bilateral,ambient);
  }

  function computeBloom(view,w,h) {
    const {frame,bloom,bloomTemp}=view;
    const scale=Math.min(.25,420/h);
    const width=Math.max(1,Math.round(w*scale)), height=Math.max(1,Math.round(h*scale));
    bloom.setSize(width,height);
    bloomTemp.setSize(width,height);
    glow.uniforms.source.value=frame.texture;
    glow.uniforms.delta.value.set(1.1/width,0);
    glow.uniforms.extract.value=true;
    pass(glow,bloomTemp);
    glow.uniforms.source.value=bloomTemp.texture;
    glow.uniforms.delta.value.set(0,1.1/height);
    glow.uniforms.extract.value=false;
    pass(glow,bloom);
  }

  function draw(camera,view,x,y,w,h,fullHeight,settings) {
    const samples = settings.antialias && w*fullHeight <= 2560*1440 ? maxSamples : 0;
    if (view.frame.samples !== samples) {
      view.frame.dispose();
      view.frame.samples = samples;
    }
    const postAA = settings.antialias && !samples;
    view.frame.setSize(w,fullHeight);
    viewport(view.frame);
    renderer.render(scene,camera);
    if (settings.ambientOcclusion) computeOcclusion(camera,view,w,fullHeight);
    if (settings.bloom) computeBloom(view,w,fullHeight);
    output.uniforms.source.value=view.frame.texture;
    output.uniforms.useAmbient.value=settings.ambientOcclusion;
    output.uniforms.ambient.value=view.ambient.texture;
    output.uniforms.bloom.value=view.bloom.texture;
    output.uniforms.bloomStrength.value=settings.bloom ? settings.lightEffects*.29 : 0;
    if (postAA) {
      view.post.setSize(w,fullHeight);
      output.uniforms.verticalScale.value=1;
      pass(output,view.post);
      aa.uniforms.source.value=view.post.texture;
      aa.uniforms.pixel.value.set(1/w,1/fullHeight);
    }
    const composite=postAA ? aa : output;
    composite.uniforms.verticalScale.value=h/fullHeight;
    pass(composite,null,x,y,w,h);
  }

  function drawDirect(camera,x,y,w,h,fullHeight) {
    viewport(null,x,y,w,h);
    if (fullHeight!==h) camera.setViewOffset(w,fullHeight,0,(fullHeight-h)/2,w,h);
    try { renderer.render(scene,camera); }
    finally { if (fullHeight!==h) camera.clearViewOffset(); }
  }

  function updateReflections(enabled) {
    if (enabled && !studio) {
      const room=new RoomEnvironment();
      const generator=new THREE.PMREMGenerator(renderer);
      studio=generator.fromScene(room,.06,.1,100,{size:128});
      room.dispose();
      generator.dispose();
    }
    scene.environment=enabled ? studio.texture : null;
    scene.environmentIntensity=.27;
  }

  return {
    get active() { return active; },
    render(w,h,camera,detail,top,graphics,detailHeight=top) {
      const next={antialias:graphics.antialias,ambientOcclusion:graphics.ambientOcclusion,
        bloom:hdr && graphics.bloom && graphics.lightEffects>0,reflections:hdr && graphics.reflections,
        lightEffects:graphics.lightEffects};
      if (next.reflections!==active.reflections) updateReflections(next.reflections);
      active=next;
      const bottom=h-top;
      const post=next.antialias || next.ambientOcclusion || next.bloom;
      try {
        if (detail) {
          if (post) draw(detail,secondary ??= buffers(),0,bottom,w,top,detailHeight,next);
          else drawDirect(detail,0,bottom,w,top,detailHeight);
        }
        if (post) draw(camera,main ??= buffers(),0,0,w,bottom,bottom,next);
        else drawDirect(camera,0,0,w,bottom,bottom);
      } finally {
        renderer.setRenderTarget(null);
        renderer.setViewport(0,0,w,h);
        renderer.setScissorTest(false);
      }
    }
  };
}
