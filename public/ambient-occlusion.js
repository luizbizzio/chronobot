export const occlusionFragment = `
  uniform sampler2D depthMap;
  uniform mat4 projectionInverse;
  uniform mat4 projection;
  uniform vec2 pixel;
  varying vec2 uvScreen;

  vec3 viewPosition(vec2 uv, float depth) {
    vec4 p = projectionInverse * vec4(uv * 2. - 1., depth * 2. - 1., 1.);
    return p.xyz / p.w;
  }

  vec3 nearby(vec2 uv, vec3 origin) {
    // Depth has no mipmaps. Explicit LOD avoids implicit derivatives inside the sampling loop.
    return viewPosition(uv,textureLod(depthMap,uv,0.).r) - origin;
  }

  void main() {
    float depth = texture2D(depthMap,uvScreen).r;
    vec3 center = viewPosition(uvScreen,depth);
    if (depth >= .99999 || -center.z > 83.) { gl_FragColor = vec4(1.); return; }
    vec3 east = nearby(uvScreen+vec2(pixel.x,0.),center);
    vec3 west = nearby(uvScreen-vec2(pixel.x,0.),center);
    vec3 north = nearby(uvScreen+vec2(0.,pixel.y),center);
    vec3 south = nearby(uvScreen-vec2(0.,pixel.y),center);
    vec3 dx = abs(east.z) < abs(west.z) ? east : -west;
    vec3 dy = abs(north.z) < abs(south.z) ? north : -south;
    vec3 normal = normalize(cross(dx,dy)+vec3(0.,0.,1e-9));
    float angle = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    const float radius = 1.04;
    vec2 projected = radius * .5 * vec2(projection[0][0],projection[1][1]) / -center.z;
    vec2 inset = pixel * .5;
    float occlusion = 0.;
    for (int i=0; i<12; i++) {
      float ring = .18 + .82 * sqrt((float(i)+.5)/12.);
      float rotation = angle + float(i)*2.399963;
      vec2 uv = clamp(uvScreen + vec2(cos(rotation),sin(rotation))*projected*ring,inset,1.-inset);
      vec3 sampleVector = nearby(uv,center);
      float d = length(sampleVector);
      float horizon = dot(normal,sampleVector);
      float weight = (1.-smoothstep(radius*.4,radius*1.32,d))*smoothstep(.024,.13,d);
      occlusion += max(0.,(horizon-.022)/max(.001,d))*weight;
    }
    float visibility = 1. - min(.62,occlusion*.33);
    gl_FragColor = vec4(visibility,visibility,visibility,1.);
  }
`;

export const bilateralFragment = `
  uniform sampler2D source;
  uniform sampler2D depthMap;
  uniform vec2 delta;
  uniform vec2 cameraRange;
  varying vec2 uvScreen;

  float linearDepth(vec2 uv) {
    float d=texture2D(depthMap,uv).r;
    return cameraRange.x*cameraRange.y / (cameraRange.y-d*(cameraRange.y-cameraRange.x));
  }

  void main() {
    float depth=linearDepth(uvScreen);
    float total=0., value=0.;
    for (int i=-3;i<=3;i++) {
      float offset=float(i);
      vec2 uv=uvScreen+delta*offset;
      float weight=exp(-offset*offset*.19-abs(depth-linearDepth(uv))*14.);
      total+=weight;
      value+=texture2D(source,uv).r*weight;
    }
    gl_FragColor=vec4(vec3(value/max(total,.001)),1.);
  }
`;
