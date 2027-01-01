var j=Object.defineProperty;var H=(n,e,s)=>e in n?j(n,e,{enumerable:!0,configurable:!0,writable:!0,value:s}):n[e]=s;var t=(n,e,s)=>H(n,typeof e!="symbol"?e+"":e,s);import{O as q,g as S,M as u,S as y,L as J,B as K,k as Q,q as X,R as L,d as F,D as P,y as Z,z as k,j as h,P as $,r as ee,C as g,v as te,G as ae,E as se,l as E,o as ie,e as re}from"./core-C2F0RImD.js";const m=(n,e,s)=>({deep:new g(n),mid:new g(e),light:new g(s),glow:new g(e)}),C=[{name:"Mercury",orbit:.95,size:.085,speed:.55,phase:2.4,palette:m("#8A7A68","#C9BBA9","#F0E7D8")},{name:"Venus",orbit:1.3,size:.145,speed:.4,phase:4.1,palette:m("#DE9A7C","#F2C4AC","#FFF0E6")},{name:"Earth",orbit:1.68,size:.16,speed:.32,phase:.65,palette:m("#5E7E8C","#9DB8A4","#E8F0E9")},{name:"Mars",orbit:2.08,size:.115,speed:.26,phase:5.3,palette:m("#C2502A","#E8843C","#FBE3BC")},{name:"Jupiter",orbit:2.72,size:.34,speed:.14,phase:1.7,palette:m("#C99A5B","#EBD3A8","#FBF0D8")},{name:"Saturn",orbit:3.48,size:.29,speed:.105,phase:3.6,palette:m("#B8A284","#E4D6BC","#FAF2E0"),ring:!0},{name:"Uranus",orbit:4.08,size:.2,speed:.075,phase:.2,palette:m("#7FA3A0","#BFD8D2","#EAF4F0")},{name:"Neptune",orbit:4.58,size:.19,speed:.06,phase:2.9,palette:m("#6E86A0","#A9BFD2","#E4EDF4")}],oe=.52,M=.48,B=`
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vLocal = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`,ne=`
  uniform float uMorph; uniform float uOpacity; uniform float uTime; uniform float uDark;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                   mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                   mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p){
    float v = 0.0; float a = 0.55;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.15; a *= 0.5; }
    return v;
  }
  void main() {
    vec3 N = normalize(vNormal); vec3 V = normalize(vView);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);
    // muted blue oceans, sage continents, soft polar caps
    float land = smoothstep(0.52, 0.565, fbm(vLocal * 3.4 + vec3(7.3)));
    float detail = fbm(vLocal * 9.0 + vec3(2.1));
    vec3 ocean = mix(vec3(0.32,0.47,0.55), vec3(0.45,0.60,0.66), detail);
    vec3 continent = mix(vec3(0.52,0.62,0.48), vec3(0.72,0.74,0.58), detail);
    vec3 earth = mix(ocean, continent, land);
    earth = mix(earth, vec3(0.94,0.95,0.93), smoothstep(0.82, 0.95, abs(vLocal.y)));
    // sunlight + atmosphere rim
    vec3 L = normalize(vec3(-0.55, 0.8, 0.75));
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 70.0);
    earth += vec3(1.0,0.98,0.94) * spec * 0.5;
    earth = mix(earth, vec3(0.72,0.82,0.88), fresnel * 0.55);
    earth *= mix(1.0, 0.82, uDark);
    earth += vec3(1.0,0.85,0.65) * fresnel * 0.18 * uDark;
    // morph into warm amber glass (continents dissolve)
    float g = clamp(N.y * 0.5 + 0.62, 0.0, 1.0);
    vec3 amber = mix(vec3(0.73,0.31,0.07), vec3(0.91,0.52,0.24), smoothstep(0.05,0.72,g));
    amber = mix(amber, vec3(0.97,0.85,0.68), smoothstep(0.72,1.05,g) * 0.85);
    amber += vec3(0.96,0.76,0.47) * pow(ndv, 2.0) * 0.22;
    amber += vec3(1.0,0.98,0.94) * spec * 0.85;
    amber = mix(amber, vec3(1.0,0.97,0.92), fresnel * 0.4);
    vec3 col = mix(earth, amber, smoothstep(0.12, 0.85, uMorph));
    gl_FragColor = vec4(col, uOpacity * (0.94 + 0.06 * fresnel));
  }`,he=`
  uniform float uOpacity;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                   mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                   mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    float n = noise(vLocal * 5.2 + vec3(11.0)) * 0.65
            + noise(vLocal * 11.0 + vec3(4.0)) * 0.35;
    float a = smoothstep(0.58, 0.78, n) * 0.5 * uOpacity;
    float fresnel = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.0);
    gl_FragColor = vec4(vec3(1.0, 0.995, 0.98), a * (1.0 - fresnel * 0.6));
  }`,ce=n=>{const e=re(n,0,1);return e*e*(3-2*e)},f=(n,e,s)=>ce((n-e)/(s-e));class le extends q{constructor(s,i){var w;super(s,!0,38);t(this,"system",new ae);t(this,"planets",[]);t(this,"orbitLines",[]);t(this,"sun");t(this,"sunMat");t(this,"earth");t(this,"earthMat");t(this,"clouds");t(this,"cloudMat");t(this,"marker",null);t(this,"ripple",null);t(this,"ribbed");t(this,"cameraCurve");t(this,"earthStart");t(this,"start",performance.now());t(this,"duration");t(this,"done",!1);t(this,"earthYawTarget",0);t(this,"lookTarget",new h);this.opts=i,this.duration=i.mode==="full"?4:1.7,this.system.scale.setScalar(M),this.scene.add(this.system),this.sunMat=S(m("#C45F16","#F0A04E","#FBE3BC"),.97),this.sun=new u(new y(.62,56,42),this.sunMat);const x=new u(new y(.44,40,30),S(m("#E8843C","#F6C177","#FDEBD2"),.5));this.system.add(this.sun,x);for(const r of C){const d=[];for(let l=0;l<=160;l++)d.push(this.orbitPos(r.orbit,l/160*Math.PI*2));const v=new J(new K().setFromPoints(d),new Q({color:X()?5921368:12100228,transparent:!0,opacity:.34}));if(this.orbitLines.push(v),this.system.add(v),r.name==="Earth")continue;const a=S(r.palette,.96),c=new u(new y(r.size,44,32),a);if(r.ring){const l=new u(new L(r.size*1.45,r.size*2.15,72),new F({color:14271651,transparent:!0,opacity:.55,side:P,depthWrite:!1}));l.rotation.x=Math.PI/2.35,c.add(l)}this.planets.push({def:r,mesh:c,mat:a}),this.system.add(c)}if(this.earthMat=Z(new k({vertexShader:B,fragmentShader:ne,transparent:!0,uniforms:{uMorph:{value:0},uOpacity:{value:1},uTime:{value:0},uDark:{value:1}}})),this.earth=new u(new y(.16,64,48),this.earthMat),this.cloudMat=new k({vertexShader:B,fragmentShader:he,transparent:!0,depthWrite:!1,uniforms:{uOpacity:{value:1}}}),this.clouds=new u(new y(.166,56,42),this.cloudMat),this.earth.add(this.clouds),this.system.add(this.earth),i.birth){const{lat:r,lon:d}=i.birth,v=(90-r)*Math.PI/180,a=(d+180)*Math.PI/180,c=new h(-Math.sin(v)*Math.cos(a),Math.cos(v),Math.sin(v)*Math.sin(a));this.marker=new u(new y(.008,20,14),new F({color:13389323,transparent:!0,opacity:0})),this.marker.position.copy(c).multiplyScalar(.163),this.ripple=new u(new L(.013,.017,48),new F({color:13389323,transparent:!0,opacity:0,side:P,depthWrite:!1})),this.ripple.position.copy(c).multiplyScalar(.165),this.ripple.lookAt(c.clone().multiplyScalar(2)),this.earth.add(this.marker,this.ripple),this.earthYawTarget=-d*Math.PI/180-Math.PI/2}this.ribbed=new u(new $(2.7,1.5),ee(new g("#F8D9AE"))),this.ribbed.position.set(0,-2.6,1.1),this.ribbed.visible=!1,this.scene.add(this.ribbed);const o=C.find(r=>r.name==="Earth");this.earthStart=this.orbitPos(o.orbit,o.phase).multiplyScalar(M),this.cameraCurve=new te([new h(0,1.5,15.5),new h(2.6,1.4,10.5),this.earthStart.clone().add(new h(1.5,.75,3.6)),this.earthStart.clone().add(new h(.12,.22,2.65))]),this.camera.position.copy(this.cameraCurve.getPoint(0)),(w=i.onReady)==null||w.call(i)}orbitPos(s,i){return new h(Math.cos(i)*s,0,Math.sin(i)*s).applyEuler(new se(oe,0,0))}finish(){this.done||(this.done=!0,this.opts.onDone())}update(s,i){const x=(performance.now()-this.start)/1e3;let o=this.opts.mode==="full"?x:2.3+x/this.duration*1.7;const w=new URLSearchParams(location.search).get("splashFreeze");if(w!==null&&(o=Number(w)),x>=this.duration&&w===null){this.finish();return}const r=f(o,0,.9),d=f(o,1.2,2.5),v=f(o,2.45,3.05),a=f(o,3.3,3.92),c=1-f(o,1.7,2.9);for(const{def:p,mesh:b,mat:U}of this.planets){const Y=p.phase+i*p.speed*.35;b.position.copy(this.orbitPos(p.orbit,Y)),b.rotation.y=i*.25,U.uniforms.uOpacity.value=.96*r*(.03+.97*c)*(1-a),b.visible=a<.98}for(const p of this.orbitLines)p.material.opacity=.34*r*c*(1-a);this.sunMat.uniforms.uOpacity.value=.97*r*(.04+.96*c)*(1-a),this.sun.visible=a<.98,this.motion&&(this.sun.rotation.y=i*.05),this.system.rotation.z=-.06+d*.06;const l=C.find(p=>p.name==="Earth"),T=l.phase+Math.min(o,2.5)*l.speed*.35,V=this.orbitPos(l.orbit,T),A=this.opts.target==="today"?new h(-.05,.45,0):new h(0,.3,0),O=A.clone().divideScalar(M);this.earth.position.lerpVectors(V,O,a);const R=E(E(.16,.34,v),.5,a)/(.16*M);this.earth.scale.setScalar(R);const N=this.opts.birth?this.earthYawTarget-1.35:i*.18;if(this.earth.rotation.y=E(N,this.earthYawTarget,v)+a*.4,this.clouds.rotation.y=i*.05,this.earthMat.uniforms.uMorph.value=a,this.cloudMat.uniforms.uOpacity.value=(1-a)*f(o,1.6,2.5),this.marker&&this.ripple){const p=f(o,2.65,3.05)*(1-a);this.marker.material.opacity=p;const b=(o-2.7)%.9/.9;this.ripple.scale.setScalar(1+Math.max(0,b)*1.6),this.ripple.material.opacity=p*(1-Math.max(0,b))*.55}const z=f(o,3.3,3.72);this.ribbed.visible=z>.01,this.ribbed.position.y=E(-2.6,-.55,z),this.ribbed.position.x=A.x,this.ribbed.material.transparent=!0;const G=this.opts.mode==="full"?d:1,I=this.cameraCurve.getPoint(ie(G)),W=new h(0,0,6.4);this.camera.position.lerpVectors(I,W,a);const _=this.earth.position.clone().multiplyScalar(M),D=new h().lerpVectors(new h(0,0,0),_,f(o,.9,2.2));D.lerp(new h(0,0,0),a),this.lookTarget.lerp(D,1-Math.pow(1e-4,s)),this.camera.lookAt(this.lookTarget)}}function ue(n,e){const s=new le(n,e);return{dispose:()=>s.dispose(),finish:()=>s.finish()}}export{ue as createSplash};
