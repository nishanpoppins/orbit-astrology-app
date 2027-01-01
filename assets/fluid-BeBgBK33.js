import{W as b,S as E,O as R,a as A,V as C,M as k,P as S}from"./three.module-DrY2wP6h.js";const F=`
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`,M=`
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAmp;      // smoothed audio amplitude 0..1
  uniform float uEnergy;   // state energy 0..1
  uniform float uDark;
  uniform float uCollapse; // ending collapse 0..1
  uniform vec2 uRes;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; }
    return v;
  }

  void main(){
    vec2 uv = vUv;
    float t = uTime;
    // wave surface height: layered flowing noise, lifted by audio
    float flow = fbm(vec2(uv.x*2.6 + t*0.07, t*0.11));
    float flow2 = fbm(vec2(uv.x*5.2 - t*0.13, 3.7 + t*0.09));
    float lift = 0.10 + uEnergy*0.30 + uAmp*0.34;
    float surface = lift * (0.55 + flow*0.75) + flow2*0.05*uEnergy;
    surface *= (1.0 - uCollapse);
    float d = surface - uv.y;               // >0 inside the light
    float body = smoothstep(-0.22, 0.05, d);
    float crest = smoothstep(0.10, 0.0, abs(d)) * (0.55 + uAmp*0.9);
    float inner = fbm(vec2(uv.x*3.4 - t*0.16, uv.y*2.2 + t*0.12));

    vec3 copper = vec3(0.651,0.310,0.176);
    vec3 amber  = vec3(0.965,0.604,0.329);
    vec3 gold   = vec3(0.914,0.741,0.475);
    vec3 peach  = vec3(1.000,0.745,0.600);
    vec3 ivory  = vec3(1.000,0.941,0.847);
    vec3 col = mix(copper, amber, smoothstep(0.0,0.45,inner + uv.y));
    col = mix(col, gold, smoothstep(0.45,0.8,inner));
    col = mix(col, peach, crest*0.7);
    col = mix(col, ivory, pow(crest,2.2)*0.85);

    float alpha = body * (0.34 + uEnergy*0.5 + inner*0.28);
    alpha += crest * 0.55;
    // soft diffusion glow above the surface
    alpha += smoothstep(0.35,0.0,uv.y-surface) * step(surface, uv.y) * 0.10 * (0.4+uEnergy);
    if(uDark < 0.5){ col = mix(col, peach, 0.35); alpha *= 0.72; }
    gl_FragColor = vec4(col, clamp(alpha,0.0,1.0) * (1.0-uCollapse*0.6));
  }
`;function P(o){const a=new b({canvas:o,alpha:!0,antialias:!0});a.setClearColor(0,0);const c=new E,h=new R(-1,1,1,-1,0,1),t={uTime:{value:0},uAmp:{value:0},uEnergy:{value:.15},uDark:{value:1},uCollapse:{value:0},uRes:{value:new C(1,1)}},g=new A({vertexShader:F,fragmentShader:M,uniforms:t,transparent:!0,depthWrite:!1});c.add(new k(new S(2,2),g));let i="idle",r=0,n=0,l=.15,s=0,u=0,v=!1;const y=performance.now(),f=()=>{const e=o.clientWidth||393,d=o.clientHeight||340,x=Math.min(window.devicePixelRatio||1,2);a.setSize(e,d,!1),a.setPixelRatio(x),t.uRes.value.set(e,d)};f();const p=new ResizeObserver(f);p.observe(o);const w={idle:.16,connecting:.3,listening:.45,thinking:.62,calculating:.72,speaking:.85,interrupted:.4,muted:.08,onHold:.12,reconnecting:.3,ended:.05,error:.1},m=()=>{if(v)return;u=requestAnimationFrame(m);const e=(performance.now()-y)/1e3;n+=(r-n)*.18,r*=.94,l+=(w[i]-l)*.045,s+=((i==="ended"?1:0)-s)*.06,t.uTime.value=e,t.uAmp.value=n,t.uEnergy.value=l,t.uCollapse.value=s,a.render(c,h)};return m(),{dispose:()=>{v=!0,cancelAnimationFrame(u),p.disconnect(),a.dispose()},setState:e=>{i=e},setAmplitude:e=>{r=Math.max(r,Math.min(1,e))},setDark:e=>{t.uDark.value=e?1:0}}}export{P as createFluidField};
