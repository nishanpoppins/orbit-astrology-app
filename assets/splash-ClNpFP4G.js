var J=Object.defineProperty;var q=(n,t,i)=>t in n?J(n,t,{enumerable:!0,configurable:!0,writable:!0,value:i}):n[t]=i;var e=(n,t,i)=>q(n,typeof t!="symbol"?t+"":t,i);import{K as Q}from"./index-236MnT6J.js";import{OrbitScene as X,glassMaterial as L,isThreeDark as Z,registerDarkMaterial as $,ribbedGlassMaterial as ee,lerp as F,easeOut as te,clamp as ae}from"./core-CMkx0iwr.js";import{M as f,b as M,L as B,B as O,f as T,R as V,c as z,D as R,a as N,e as h,P as ie,C as E,i as se,G as re,E as oe}from"./three.module-DrY2wP6h.js";const u=(n,t,i)=>({deep:new E(n),mid:new E(t),light:new E(i),glow:new E(t)}),D=[{name:"Mercury",orbit:.95,size:.085,speed:.55,phase:2.4,palette:u("#8A7A68","#C9BBA9","#F0E7D8")},{name:"Venus",orbit:1.3,size:.145,speed:.4,phase:4.1,palette:u("#DE9A7C","#F2C4AC","#FFF0E6")},{name:"Earth",orbit:1.68,size:.16,speed:.32,phase:.65,palette:u("#5E7E8C","#9DB8A4","#E8F0E9")},{name:"Mars",orbit:2.08,size:.115,speed:.26,phase:5.3,palette:u("#C2502A","#E8843C","#FBE3BC")},{name:"Jupiter",orbit:2.72,size:.34,speed:.14,phase:1.7,palette:u("#C99A5B","#EBD3A8","#FBF0D8")},{name:"Saturn",orbit:3.48,size:.29,speed:.105,phase:3.6,palette:u("#B8A284","#E4D6BC","#FAF2E0"),ring:!0},{name:"Uranus",orbit:4.08,size:.2,speed:.075,phase:.2,palette:u("#7FA3A0","#BFD8D2","#EAF4F0")},{name:"Neptune",orbit:4.58,size:.19,speed:.06,phase:2.9,palette:u("#6E86A0","#A9BFD2","#E4EDF4")}],ne=.52,g=.48,I=`
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vLocal = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`,he=`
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
  }`,le=`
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
  }`,ce=n=>{const t=ae(n,0,1);return t*t*(3-2*t)},m=(n,t,i)=>ce((n-t)/(i-t));class pe extends X{constructor(i,o){var w;super(i,!0,38);e(this,"system",new re);e(this,"planets",[]);e(this,"orbitLines",[]);e(this,"sun");e(this,"sunMat");e(this,"earth");e(this,"earthMat");e(this,"clouds");e(this,"cloudMat");e(this,"marker",null);e(this,"ripple",null);e(this,"keralaOutline",null);e(this,"ribbed");e(this,"cameraCurve");e(this,"earthStart");e(this,"start",performance.now());e(this,"duration");e(this,"done",!1);e(this,"earthYawTarget",0);e(this,"lookTarget",new h);this.opts=o,this.duration=o.mode==="full"?4:1.7,this.system.scale.setScalar(g),this.scene.add(this.system),this.sunMat=L(u("#C45F16","#F0A04E","#FBE3BC"),.97),this.sun=new f(new M(.62,56,42),this.sunMat);const x=new f(new M(.44,40,30),L(u("#E8843C","#F6C177","#FDEBD2"),.5));this.system.add(this.sun,x);for(const r of D){const d=[];for(let l=0;l<=160;l++)d.push(this.orbitPos(r.orbit,l/160*Math.PI*2));const v=new B(new O().setFromPoints(d),new T({color:Z()?5921368:12100228,transparent:!0,opacity:.34}));if(this.orbitLines.push(v),this.system.add(v),r.name==="Earth")continue;const a=L(r.palette,.96),c=new f(new M(r.size,44,32),a);if(r.ring){const l=new f(new V(r.size*1.45,r.size*2.15,72),new z({color:14271651,transparent:!0,opacity:.55,side:R,depthWrite:!1}));l.rotation.x=Math.PI/2.35,c.add(l)}this.planets.push({def:r,mesh:c,mat:a}),this.system.add(c)}this.earthMat=$(new N({vertexShader:I,fragmentShader:he,transparent:!0,uniforms:{uMorph:{value:0},uOpacity:{value:1},uTime:{value:0},uDark:{value:1}}})),this.earth=new f(new M(.16,64,48),this.earthMat),this.cloudMat=new N({vertexShader:I,fragmentShader:le,transparent:!0,depthWrite:!1,uniforms:{uOpacity:{value:1}}}),this.clouds=new f(new M(.166,56,42),this.cloudMat),this.earth.add(this.clouds),this.system.add(this.earth);{const{lat:r,lon:d}=o.birth??{lat:10.85,lon:76.27},v=(90-r)*Math.PI/180,a=(d+180)*Math.PI/180,c=new h(-Math.sin(v)*Math.cos(a),Math.cos(v),Math.sin(v)*Math.sin(a));this.marker=new f(new M(.008,20,14),new z({color:13389323,transparent:!0,opacity:0})),this.marker.position.copy(c).multiplyScalar(.163),this.ripple=new f(new V(.013,.017,48),new z({color:13389323,transparent:!0,opacity:0,side:R,depthWrite:!1})),this.ripple.position.copy(c).multiplyScalar(.165),this.ripple.lookAt(c.clone().multiplyScalar(2)),this.earth.add(this.marker,this.ripple);const l=Q.map(([A,C])=>{const b=(90-A)*Math.PI/180,S=(C+180)*Math.PI/180;return new h(-Math.sin(b)*Math.cos(S),Math.cos(b),Math.sin(b)*Math.sin(S)).multiplyScalar(.164)});this.keralaOutline=new B(new O().setFromPoints(l),new T({color:15899480,transparent:!0,opacity:0})),this.earth.add(this.keralaOutline),this.earthYawTarget=-d*Math.PI/180-Math.PI/2}this.ribbed=new f(new ie(2.7,1.5),ee(new E("#F8D9AE"))),this.ribbed.position.set(0,-2.6,1.1),this.ribbed.visible=!1,this.scene.add(this.ribbed);const s=D.find(r=>r.name==="Earth");this.earthStart=this.orbitPos(s.orbit,s.phase).multiplyScalar(g),this.cameraCurve=new se([new h(0,1.5,15.5),new h(2.6,1.4,10.5),this.earthStart.clone().add(new h(1.5,.75,3.6)),this.earthStart.clone().add(new h(.12,.22,2.65))]),this.camera.position.copy(this.cameraCurve.getPoint(0)),(w=o.onReady)==null||w.call(o)}orbitPos(i,o){return new h(Math.cos(o)*i,0,Math.sin(o)*i).applyEuler(new oe(ne,0,0))}finish(){this.done||(this.done=!0,this.opts.onDone())}update(i,o){const x=(performance.now()-this.start)/1e3;let s=this.opts.mode==="full"?x:2.3+x/this.duration*1.7;const w=new URLSearchParams(location.search).get("splashFreeze");if(w!==null&&(s=Number(w)),x>=this.duration&&w===null){this.finish();return}const r=m(s,0,.9),d=m(s,1.2,2.5),v=m(s,2.45,3.05),a=m(s,3.3,3.92),c=1-m(s,1.7,2.9);for(const{def:p,mesh:y,mat:H}of this.planets){const K=p.phase+o*p.speed*.35;y.position.copy(this.orbitPos(p.orbit,K)),y.rotation.y=o*.25,H.uniforms.uOpacity.value=.96*r*(.03+.97*c)*(1-a),y.visible=a<.98}for(const p of this.orbitLines)p.material.opacity=.34*r*c*(1-a);this.sunMat.uniforms.uOpacity.value=.97*r*(.04+.96*c)*(1-a),this.sun.visible=a<.98,this.motion&&(this.sun.rotation.y=o*.05),this.system.rotation.z=-.06+d*.06;const l=D.find(p=>p.name==="Earth"),A=l.phase+Math.min(s,2.5)*l.speed*.35,C=this.orbitPos(l.orbit,A),b=this.opts.target==="today"?new h(-.05,.45,0):new h(0,.3,0),S=b.clone().divideScalar(g);this.earth.position.lerpVectors(C,S,a);const G=F(F(.16,.34,v),.5,a)/(.16*g);this.earth.scale.setScalar(G);const _=this.opts.birth?this.earthYawTarget-1.35:o*.18;if(this.earth.rotation.y=F(_,this.earthYawTarget,v)+a*.4,this.clouds.rotation.y=o*.05,this.earthMat.uniforms.uMorph.value=a,this.cloudMat.uniforms.uOpacity.value=(1-a)*m(s,1.6,2.5),this.marker&&this.ripple){const p=m(s,2.65,3.05)*(1-a);this.marker.material.opacity=p;const y=(s-2.7)%.9/.9;this.ripple.scale.setScalar(1+Math.max(0,y)*1.6),this.ripple.material.opacity=p*(1-Math.max(0,y))*.55,this.keralaOutline&&(this.keralaOutline.material.opacity=m(s,2.55,3)*(1-a)*.95)}const P=m(s,3.3,3.72);this.ribbed.visible=P>.01,this.ribbed.position.y=F(-2.6,-.55,P),this.ribbed.position.x=b.x,this.ribbed.material.transparent=!0;const W=this.opts.mode==="full"?d:1,U=this.cameraCurve.getPoint(te(W)),Y=new h(0,0,6.4);this.camera.position.lerpVectors(U,Y,a);const j=this.earth.position.clone().multiplyScalar(g),k=new h().lerpVectors(new h(0,0,0),j,m(s,.9,2.2));k.lerp(new h(0,0,0),a),this.lookTarget.lerp(k,1-Math.pow(1e-4,i)),this.camera.lookAt(this.lookTarget)}}function we(n,t){const i=new pe(n,t);return{dispose:()=>i.dispose(),finish:()=>i.finish()}}export{we as createSplash};
