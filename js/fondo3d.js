/* =========================================================
   Órbita · Fondo 3D en movimiento (Three.js r185, archivos propios)
   - Una "gota" de helado líquida que se deforma suavemente.
   - Dos lunas que giran a su alrededor (la "órbita" de la marca).
   - Partículas como chispas de azúcar.
   - Al bajar por la página, la gota se mueve y cambia de color.
   Si el navegador no puede dibujar 3D, queda el degradado del CSS.
   ========================================================= */
import * as THREE from "../lib/three/three.module.min.js";

const canvas = document.getElementById("fondo3d");
const capa = canvas && canvas.parentElement;
const pocoMovimiento = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

if (canvas) {
  try { iniciar(); } catch (e) { /* Sin 3D: se ve el degradado de respaldo */ }
}

function iniciar() {
  const esCelular = () => window.innerWidth < 760;

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !esCelular(), alpha: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, esCelular() ? 1.5 : 1.75));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const escena = new THREE.Scene();
  const camara = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
  camara.position.set(0, 0, 7);

  /* ---------- Sombreador de la gota (ruido que la deforma + color tornasol) ---------- */
  const ruido3D = /* glsl */`
    vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
    vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
    vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
    float snoise(vec3 v){
      const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
      vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
      vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
      vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
      i=mod289(i);
      vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
      float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
      vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
      vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
      vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
      vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
      vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
      vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
      vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
      p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
      vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
      return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
    }`;

  const vertice = /* glsl */`
    uniform float uTiempo; uniform float uAmp; uniform float uFrec;
    varying vec3 vNormal; varying vec3 vVista; varying float vRuido;
    ${ruido3D}
    float forma(vec3 p){ return snoise(p*uFrec + vec3(uTiempo*0.18, uTiempo*0.12, uTiempo*0.1)); }
    void main(){
      vec3 p = position;
      float n = forma(p);
      vec3 desplazada = p + normal * n * uAmp;
      // Normal aproximada a partir de dos puntos vecinos (para que la luz siga la deformación)
      vec3 t = normalize(cross(normal, vec3(0.0,1.0,0.0) + 0.001));
      vec3 b = normalize(cross(normal, t));
      float e = 0.02;
      vec3 pt = p + t*e; vec3 pb = p + b*e;
      vec3 dt = pt + normalize(pt) * forma(pt) * uAmp;
      vec3 db = pb + normalize(pb) * forma(pb) * uAmp;
      vec3 nn = normalize(cross(dt - desplazada, db - desplazada));
      if (dot(nn, normal) < 0.0) nn = -nn;
      vRuido = n;
      vec4 mv = modelViewMatrix * vec4(desplazada, 1.0);
      vNormal = normalize(normalMatrix * nn);
      vVista = normalize(-mv.xyz);
      gl_Position = projectionMatrix * mv;
    }`;

  const fragmento = /* glsl */`
    uniform float uTono; uniform float uBrillo;
    varying vec3 vNormal; varying vec3 vVista; varying float vRuido;
    void main(){
      vec3 n = normalize(vNormal);
      float borde = pow(1.0 - max(dot(n, vVista), 0.0), 2.2);
      // Color tornasol: recorre rosa, lila y celeste según el ángulo
      vec3 tornasol = 0.5 + 0.5*cos(6.28318*(vec3(0.0,0.18,0.36) + borde*0.9 + vRuido*0.35 + uTono));
      tornasol = mix(tornasol, vec3(0.78,0.62,1.0), 0.35);
      vec3 luz = normalize(vec3(-0.5, 0.8, 0.6));
      float difusa = max(dot(n, luz), 0.0);
      float especular = pow(max(dot(reflect(-luz, n), vVista), 0.0), 40.0);
      vec3 base = vec3(0.10,0.07,0.28);
      vec3 color = mix(base, tornasol, 0.35 + difusa*0.55);
      color += borde * vec3(0.55,0.85,1.0) * 0.9 * uBrillo;
      color += especular * 0.8;
      gl_FragColor = vec4(color, 1.0);
      #include <colorspace_fragment>
    }`;

  function material(amp, frec, tono) {
    return new THREE.ShaderMaterial({
      vertexShader: vertice,
      fragmentShader: fragmento,
      uniforms: { uTiempo: { value: 0 }, uAmp: { value: amp }, uFrec: { value: frec }, uTono: { value: tono }, uBrillo: { value: 1 } }
    });
  }

  const detalle = esCelular() ? 40 : 72;
  const gota = new THREE.Mesh(new THREE.IcosahedronGeometry(1.35, detalle), material(0.24, 0.75, 0));
  escena.add(gota);

  // Lunas en órbita + anillo
  const orbita = new THREE.Group();
  orbita.rotation.set(1.15, 0, -0.42);
  escena.add(orbita);
  const luna1 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.26, 16), material(0.12, 2.2, 0.35));
  const luna2 = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 12), material(0.1, 2.6, 0.6));
  orbita.add(luna1, luna2);
  const anillo = new THREE.Mesh(
    new THREE.TorusGeometry(2.25, 0.006, 8, 180),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.28 })
  );
  orbita.add(anillo);

  // Chispas de azúcar (partículas)
  const cantidad = esCelular() ? 260 : 600;
  const pos = new Float32Array(cantidad * 3);
  for (let i = 0; i < cantidad; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 18;
    pos[i * 3 + 1] = (Math.random() - 0.5) * 22;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 8 - 2;
  }
  const geoChispas = new THREE.BufferGeometry();
  geoChispas.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const chispas = new THREE.Points(geoChispas, new THREE.PointsMaterial({
    color: 0xe9e2ff, size: esCelular() ? 0.035 : 0.03, transparent: true, opacity: 0.75, sizeAttenuation: true, depthWrite: false
  }));
  escena.add(chispas);

  /* ---------- Tamaño de pantalla ---------- */
  function ajustar() {
    const w = window.innerWidth, h = window.innerHeight;
    renderer.setSize(w, h, false);
    camara.aspect = w / h;
    camara.position.z = esCelular() ? 9.2 : 7;
    camara.updateProjectionMatrix();
  }
  ajustar();
  window.addEventListener("resize", ajustar, { passive: true });

  /* ---------- Scroll y mouse ---------- */
  let avance = 0;          // 0 arriba, 1 abajo
  let suave = 0;           // avance suavizado
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  function leerScroll() {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    avance = max > 0 ? window.scrollY / max : 0;
  }
  leerScroll();
  window.addEventListener("scroll", leerScroll, { passive: true });
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    mouse.x = e.clientX / window.innerWidth - 0.5;
    mouse.y = e.clientY / window.innerHeight - 0.5;
  }, { passive: true });

  /* ---------- Animación (un solo ciclo para todo) ---------- */
  let antes = performance.now();
  let tiempo = 0;
  let corriendo = true;

  function cuadro() {
    const ahora = performance.now();
    const dt = Math.min((ahora - antes) / 1000, 0.05);
    antes = ahora;
    if (!pocoMovimiento) tiempo += dt;
    suave += (avance - suave) * Math.min(1, dt * 3.5);
    mouse.sx += (mouse.x - mouse.sx) * Math.min(1, dt * 2.5);
    mouse.sy += (mouse.y - mouse.sy) * Math.min(1, dt * 2.5);

    const cel = esCelular();
    const p = suave;
    // Recorrido de la gota: a la derecha en la portada y luego de un borde al otro
    // (se queda más tiempo en los bordes para no tapar los textos)
    const lado = Math.tanh(3 * Math.cos(p * Math.PI * 3.2));
    const enPortada = Math.max(0, 1 - p * 14);          // 1 arriba del todo, 0 al bajar
    let x, y, escala;
    if (cel) {
      x = 1.15 * enPortada + 2.0 * lado * (1 - enPortada);
      y = 2.15 * enPortada + (0.6 + Math.sin(p * Math.PI * 5) * 1.4) * (1 - enPortada);
      escala = 0.62 + 0.08 * enPortada;
    } else {
      x = 2.35 + 0.45 * lado;   // en computador los textos van a la izquierda: la gota queda a la derecha
      y = 0.15 + Math.sin(p * Math.PI * 2) * 0.35;
      escala = 0.92 + Math.sin(p * Math.PI) * 0.12;
    }
    y += Math.sin(tiempo * 0.6) * 0.08;
    gota.position.set(x, y, 0);
    gota.scale.setScalar(escala);
    gota.rotation.y = tiempo * 0.12 + p * 4 + mouse.sx * 0.6;
    gota.rotation.x = p * 2 + mouse.sy * 0.4;

    const mg = gota.material.uniforms;
    mg.uTiempo.value = tiempo;
    mg.uTono.value = p * 0.9;
    mg.uAmp.value = 0.24 + Math.sin(p * Math.PI * 2) * 0.07;

    orbita.position.copy(gota.position);
    orbita.scale.setScalar(escala);
    orbita.rotation.z = -0.42 + p * 1.2;
    const a = tiempo * 0.55 + p * 6;
    luna1.position.set(Math.cos(a) * 2.25, Math.sin(a) * 2.25, 0);
    luna2.position.set(Math.cos(a + 2.6) * 2.25, Math.sin(a + 2.6) * 2.25, 0);
    luna1.material.uniforms.uTiempo.value = tiempo;
    luna2.material.uniforms.uTiempo.value = tiempo;
    luna1.material.uniforms.uTono.value = 0.35 + p;
    luna2.material.uniforms.uTono.value = 0.6 + p;

    chispas.rotation.y = tiempo * 0.02 + mouse.sx * 0.1;
    chispas.position.y = p * 6;

    camara.position.x = mouse.sx * 0.4;
    camara.position.y = -mouse.sy * 0.3;
    camara.lookAt(0, 0, 0);

    renderer.render(escena, camara);
    if (corriendo) requestAnimationFrame(cuadro);
  }

  // Pausar cuando la pestaña no se ve (ahorra batería)
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { corriendo = false; }
    else if (!corriendo) { corriendo = true; antes = performance.now(); requestAnimationFrame(cuadro); }
  });

  cuadro();
  capa.classList.add("is-ready");

  // Para capturas de pantalla: window.__orbita.quieto() detiene el ciclo
  window.__orbita = { quieto() { corriendo = false; }, dibujar(t) { tiempo = t; leerScroll(); suave = avance; antes = performance.now(); const c = corriendo; corriendo = false; cuadro(); corriendo = c; } };
}
