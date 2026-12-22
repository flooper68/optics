import * as THREE from 'three';

/** GPU emission/opacity ray marching through scalar |E|². This is a display
 * transfer function, not physical absorption or radiative transport. */
export function createVolumeMaterial() {
  return new THREE.ShaderMaterial({
    glslVersion: THREE.GLSL3, side: THREE.BackSide, transparent: true, depthWrite: false,
    uniforms: { intensity: { value: null }, intensityPeak: { value: 1 }, threshold: { value: .35 }, density: { value: 4 }, opacity: { value: .9 }, signedQuantity: { value: 0 }, extent: { value: new THREE.Vector3(1, 1, 1) } },
    vertexShader: `out vec3 rayOrigin; out vec3 rayDirection;
      void main(){
        rayOrigin=(inverse(modelMatrix)*vec4(cameraPosition,1.0)).xyz;
        rayDirection=position-rayOrigin;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }`,
    fragmentShader: `precision highp float; precision highp sampler3D;
      uniform sampler3D intensity;
      uniform float intensityPeak; uniform float threshold; uniform float density; uniform float opacity; uniform int signedQuantity;
      uniform vec3 extent; in vec3 rayOrigin; in vec3 rayDirection; out vec4 volumeColor;
      #define gl_FragColor volumeColor
      void main(){
        vec3 direction=normalize(rayDirection);
        vec3 safeDirection=mix(vec3(1e-6),direction,greaterThan(abs(direction),vec3(1e-6)));
        vec3 first=(-vec3(.5)-rayOrigin)/safeDirection, second=(vec3(.5)-rayOrigin)/safeDirection;
        vec3 lower=min(first,second), upper=max(first,second);
        float entry=max(0.0,max(lower.x,max(lower.y,lower.z)));
        float exitPoint=min(upper.x,min(upper.y,upper.z));
        if(exitPoint<=entry) discard;
        const int STEPS=96;
        float dt=(exitPoint-entry)/float(STEPS);
        float physicalStep=length(direction*extent)*dt/max(extent.x,max(extent.y,extent.z));
        vec4 accumulated=vec4(0.0);
        for(int i=0;i<STEPS;i++){
          vec3 p=rayOrigin+direction*(entry+(float(i)+.5)*dt);
          float raw=texture(intensity,p+.5).r/max(intensityPeak,1e-12);
          float value=signedQuantity==1?abs(raw):max(0.0,raw);
          if(value>threshold){
            float strength=(value-threshold)/max(1.0-threshold,.001);
            float alpha=1.0-exp(-density*strength*physicalStep*5.0);
            vec3 cyan=vec3(.055,.40,.36), gold=vec3(.95,.66,.15);
            vec3 colour=mix(cyan,gold,smoothstep(threshold,1.0,value));
            if(signedQuantity==1&&raw<0.0) colour=mix(vec3(.25,.13,.45),vec3(.72,.44,.94),clamp(value,0.0,1.0));
            accumulated.rgb+=(1.0-accumulated.a)*alpha*colour;
            accumulated.a+=(1.0-accumulated.a)*alpha;
            if(accumulated.a>.985) break;
          }
        }
        if(accumulated.a<.002) discard;
        volumeColor=vec4(accumulated.rgb/accumulated.a,accumulated.a*opacity);
        #include <colorspace_fragment>
      }`,
  });
}
