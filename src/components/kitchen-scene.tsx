import { useEffect, useRef } from "react";

/**
 * Decorative 3D hero: a plate of spaghetti al pomodoro slowly spinning, with
 * an entrance animation, rising steam, drifting embers and a sweeping light.
 * Moving the mouse adds spin; clicking the plate makes it hop and twirl.
 *
 * Runs only in the browser (three.js is loaded on mount), pauses when
 * off-screen, and renders a single still frame for reduced-motion users.
 * The canvas is transparent, so the CSS background behind it shows through
 * (and remains as the fallback if WebGL is unavailable).
 */
export function KitchenScene({ className }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let cleanup = () => {};

    Promise.all([
      import("three"),
      import("three/addons/environments/RoomEnvironment.js"),
      import("three/addons/utils/BufferGeometryUtils.js"),
    ])
      .then(([THREE, roomMod, utilsMod]) => {
        if (disposed) return;
        cleanup = mountScene(container, {
          THREE,
          RoomEnvironment: roomMod.RoomEnvironment,
          mergeGeometries: utilsMod.mergeGeometries,
        });
      })
      .catch(() => {
        // Leave the CSS background as the fallback.
      });

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={containerRef} aria-hidden="true" className={className} />;
}

type Three = typeof import("three");
type Object3D = InstanceType<Three["Object3D"]>;
type Libs = {
  THREE: Three;
  RoomEnvironment: typeof import("three/addons/environments/RoomEnvironment.js").RoomEnvironment;
  mergeGeometries: typeof import("three/addons/utils/BufferGeometryUtils.js").mergeGeometries;
};
type Track = <T extends { dispose: () => void }>(item: T) => T;

const COLORS = {
  plate: 0xf4efe7,
  plateRing: 0xb5532a,
  pasta: 0xe9c07a,
  sauce: 0xc8471f,
  saucePool: 0x8e2412,
  tomato: 0xd0321d,
  basil: 0x3c7a2a,
  parmesan: 0xf3e6c4,
};

/** Resting spin speed of the plate, in radians per second. */
const SPIN_SPEED = 0.3;

// Easing helpers for the entrance animation.
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
const easeOutBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};

function mountScene(container: HTMLDivElement, libs: Libs) {
  const { THREE } = libs;

  let renderer: InstanceType<Three["WebGLRenderer"]>;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  } catch {
    return () => {};
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixelRatio = Math.min(window.devicePixelRatio, 2);

  renderer.setPixelRatio(pixelRatio);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
  container.appendChild(renderer.domElement);

  // Everything created here, so it can be disposed on unmount.
  const disposables: { dispose: () => void }[] = [];
  const track: Track = (item) => {
    disposables.push(item);
    return item;
  };

  const scene = new THREE.Scene();

  // Soft studio reflections on the glaze, sauce and tomato skins.
  const pmrem = track(new THREE.PMREMGenerator(renderer));
  const room = new libs.RoomEnvironment();
  scene.environment = track(pmrem.fromScene(room, 0.04).texture);
  scene.environmentIntensity = 0.6;
  (room as unknown as { dispose?: () => void }).dispose?.();

  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 100);
  camera.position.set(0, 4.4, 6.4);
  camera.lookAt(0, 0.2, 0);

  // ── Lights ────────────────────────────────────────────────
  scene.add(new THREE.HemisphereLight(0xfff0e0, 0x1a1412, 0.7));

  const key = new THREE.DirectionalLight(0xffe2c4, 2.2);
  key.position.set(3, 9, 4);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 20 });
  key.shadow.radius = 6;
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  scene.add(key);

  // Warm back light for a soft edge highlight on the rim.
  const rim = new THREE.DirectionalLight(0xff9a5a, 1.3);
  rim.position.set(-4, 3, -6);
  scene.add(rim);

  // A light that circles the plate so highlights sweep across the glaze.
  const sweep = new THREE.DirectionalLight(0xfff4e8, 1.1);
  scene.add(sweep);

  const rig = new THREE.Group();
  scene.add(rig);

  // ── Halo behind the plate ─────────────────────────────────
  const haloMat = track(
    new THREE.SpriteMaterial({
      map: track(radialTexture(THREE, "rgba(232,120,60,0.55)", "rgba(232,120,60,0)")),
      transparent: true,
      depthWrite: false,
    }),
  );
  const halo = new THREE.Sprite(haloMat);
  halo.position.set(0, 0.6, -2.2);
  rig.add(halo);

  // ── Ground: shadows only, so the dark background shows through ──
  const ground = new THREE.Mesh(
    track(new THREE.PlaneGeometry(12, 12)),
    track(new THREE.ShadowMaterial({ opacity: 0.45 })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.04;
  ground.receiveShadow = true;
  rig.add(ground);

  // Soft contact shadow right under the plate.
  const contactMat = track(
    new THREE.MeshBasicMaterial({
      map: track(radialTexture(THREE, "rgba(0,0,0,0.7)", "rgba(0,0,0,0)")),
      transparent: true,
      depthWrite: false,
    }),
  );
  const contact = new THREE.Mesh(track(new THREE.PlaneGeometry(4.6, 4.6)), contactMat);
  contact.rotation.x = -Math.PI / 2;
  contact.position.y = -0.035;
  rig.add(contact);

  // ── Plate of spaghetti ────────────────────────────────────
  const dish = new THREE.Group();
  const pasta = createPasta(libs, track);
  dish.add(createPlate(THREE, track));
  dish.add(pasta.group);
  rig.add(dish);

  // ── Steam ─────────────────────────────────────────────────
  const steamTex = track(radialTexture(THREE, "rgba(255,246,236,0.85)", "rgba(255,246,236,0)"));
  type Puff = {
    sprite: InstanceType<Three["Sprite"]>;
    material: InstanceType<Three["SpriteMaterial"]>;
    life: number;
    speed: number;
    drift: number;
    x: number;
    z: number;
  };
  const puffs: Puff[] = [];
  for (let i = 0; i < 16; i++) {
    const material = track(
      new THREE.SpriteMaterial({ map: steamTex, transparent: true, depthWrite: false, opacity: 0 }),
    );
    const sprite = new THREE.Sprite(material);
    rig.add(sprite);
    puffs.push({
      sprite,
      material,
      life: i / 16,
      speed: 0.12 + Math.random() * 0.08,
      drift: Math.random() * Math.PI * 2,
      x: (Math.random() - 0.5) * 1.0,
      z: (Math.random() - 0.5) * 1.0,
    });
  }

  // ── Embers: warm glowing dots drifting upward ─────────────
  const EMBERS = 80;
  const emberPositions = new Float32Array(EMBERS * 3);
  const emberSeeds = new Float32Array(EMBERS);
  const emberSizes = new Float32Array(EMBERS);
  for (let i = 0; i < EMBERS; i++) {
    emberPositions[i * 3] = (Math.random() - 0.5) * 12;
    emberPositions[i * 3 + 1] = Math.random() * 5;
    emberPositions[i * 3 + 2] = -5 + Math.random() * 5.5;
    emberSeeds[i] = Math.random();
    emberSizes[i] = 3 + Math.random() * 9;
  }
  const emberGeo = track(new THREE.BufferGeometry());
  emberGeo.setAttribute("position", new THREE.BufferAttribute(emberPositions, 3));
  emberGeo.setAttribute("aSeed", new THREE.BufferAttribute(emberSeeds, 1));
  emberGeo.setAttribute("aSize", new THREE.BufferAttribute(emberSizes, 1));
  const emberMat = track(
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: pixelRatio },
        uColor: { value: new THREE.Color(1.0, 0.7, 0.42) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aSeed;
        attribute float aSize;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float speed = 0.12 + aSeed * 0.22;
          p.y = mod(p.y + uTime * speed, 5.0) - 1.0;
          p.x += sin(uTime * 0.4 + aSeed * 20.0) * 0.35;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = aSize * uPixelRatio * (8.0 / -mv.z);
          float life = (p.y + 1.0) / 5.0;
          float twinkle = 0.55 + 0.45 * sin(uTime * 2.2 + aSeed * 40.0);
          vAlpha = sin(life * 3.14159) * twinkle;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d);
          gl_FragColor = vec4(uColor, a * a * vAlpha * 0.75);
        }
      `,
    }),
  );
  const embers = new THREE.Points(emberGeo, emberMat);
  rig.add(embers);

  // ── Layout & resize ───────────────────────────────────────
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    const aspect = w / h;

    renderer.setSize(w, h, false);
    camera.aspect = aspect;

    if (aspect > 1.3) {
      // Wide hero: plate on the right, leaving room for the headline.
      camera.fov = 25;
      camera.setViewOffset(w, h, -w * 0.2, h * 0.02, w, h);
    } else {
      // Tall (mobile) hero: plate centred and lifted above the text.
      camera.fov = 40;
      camera.setViewOffset(w, h, 0, h * 0.17, w, h);
    }
    camera.updateProjectionMatrix();
    if (!running) render(0);
  };

  // ── Interaction ───────────────────────────────────────────
  const pointer = new THREE.Vector2();
  const tilt = new THREE.Vector2();
  let lastPointerX: number | null = null;
  // Spin follows the mouse: moving right turns the plate one way, left the
  // other. spinDir is the resting direction (set by the last clear swipe);
  // spinBoost is extra signed spin from mouse movement / clicks that decays.
  let spinDir = 1;
  let spinBoost = 0;
  let baseSpin = SPIN_SPEED;
  let hopStart = -Infinity;

  // Mouse effects only respond inside the hero: positions are measured
  // relative to the container, and leaving it lets the tilt settle back.
  const onPointerMove = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      ((event.clientY - rect.top) / rect.height) * 2 - 1,
    );
    if (lastPointerX !== null) {
      const dx = (event.clientX - lastPointerX) / rect.width;
      spinBoost = Math.max(-4, Math.min(4, spinBoost + dx * 6));
      if (Math.abs(dx) > 0.003) spinDir = Math.sign(dx);
    }
    lastPointerX = event.clientX;
  };
  const onPointerLeave = () => {
    pointer.set(0, 0);
    lastPointerX = null;
  };
  const onClick = () => {
    spinBoost = 9 * spinDir;
    hopStart = clock;
  };
  if (!reduceMotion) {
    // Horizontal swipes on touch screens spin the plate; vertical still scrolls.
    container.style.touchAction = "pan-y";
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave);
    container.addEventListener("pointercancel", onPointerLeave);
    container.addEventListener("click", onClick);
  }

  // ── Animation ─────────────────────────────────────────────
  let frameId = 0;
  let running = false;
  let clock = reduceMotion ? 10 : 0; // reduced motion: skip straight past the intro
  let angle = 1.2;
  let prevNow = performance.now();

  const INTRO = { drop: 1.1, popStart: 0.75, popStagger: 0.09, popDur: 0.45, sprinkle: 1.15 };

  const updateIntro = (t: number) => {
    // Plate drops in with a twirl.
    const d = easeOutCubic(clamp01(t / INTRO.drop));
    dish.position.y = (1 - d) * 1.8;
    dish.scale.setScalar(0.6 + 0.4 * easeOutBack(clamp01(t / INTRO.drop)));
    contact.scale.setScalar(0.5 + 0.5 * d);
    contactMat.opacity = d;

    // Tomatoes and basil pop on one by one.
    pasta.pops.forEach((obj, i) => {
      const p = clamp01((t - INTRO.popStart - i * INTRO.popStagger) / INTRO.popDur);
      obj.scale.setScalar(Math.max(0.0001, easeOutBack(p)));
    });

    // Parmesan shavings flutter down one after another.
    pasta.sprinkles.forEach((obj, i) => {
      const p = clamp01((t - INTRO.sprinkle - i * 0.06) / 0.6);
      const fall = 1 - easeOutCubic(p);
      obj.visible = p > 0;
      obj.position.y = fall * 1.1;
      obj.rotation.set(fall * 2.2, fall * 4, fall * 1.4);
    });

    return d;
  };

  const updatePuffs = (dt: number, t: number, strength: number) => {
    for (const p of puffs) {
      p.life += dt * p.speed;
      if (p.life > 1) {
        p.life -= 1;
        p.x = (Math.random() - 0.5) * 1.0;
        p.z = (Math.random() - 0.5) * 1.0;
      }
      p.sprite.position.set(
        p.x + Math.sin(t * 0.8 + p.drift) * 0.35 * p.life,
        0.7 + dish.position.y + p.life * 2.4,
        p.z + Math.cos(t * 0.6 + p.drift) * 0.2 * p.life,
      );
      const size = 0.45 + p.life * 1.3;
      p.sprite.scale.set(size, size, 1);
      p.material.opacity = Math.sin(Math.PI * p.life) * 0.16 * strength;
    }
  };

  const render = (dt: number) => {
    const t = clock;
    const landed = updateIntro(t);

    // Gentle tilt toward the pointer.
    tilt.lerp(pointer, 0.05);
    rig.rotation.y = tilt.x * 0.1;
    rig.rotation.x = tilt.y * 0.04;

    // Spin: resting speed (eases toward the mouse's direction) + decaying
    // boost, plus a twirl during the drop-in.
    baseSpin += (SPIN_SPEED * spinDir - baseSpin) * (1 - Math.exp(-dt * 2));
    spinBoost *= Math.exp(-dt * 1.6);
    angle += (baseSpin + spinBoost) * dt;
    dish.rotation.y = angle - (1 - landed) * 2.5;

    // Click hop.
    const hop = clamp01((t - hopStart) / 0.6);
    if (hop < 1) dish.position.y += Math.sin(Math.PI * hop) * 0.3;

    // Sweeping light and pulsing halo.
    sweep.position.set(Math.cos(t * 0.45) * 6, 4, Math.sin(t * 0.45) * 6);
    const pulse = 1 + Math.sin(t * 1.1) * 0.06;
    halo.scale.set(7.5 * pulse, 7.5 * pulse, 1);
    haloMat.opacity = 0.75 * landed;

    emberMat.uniforms.uTime.value = t;
    updatePuffs(dt, t, landed);

    renderer.render(scene, camera);
  };

  const tick = (now: number) => {
    const dt = Math.min((now - prevNow) / 1000, 0.05);
    prevNow = now;
    clock += dt;
    render(dt);
    frameId = requestAnimationFrame(tick);
  };

  const start = () => {
    if (running || reduceMotion) return;
    running = true;
    prevNow = performance.now();
    frameId = requestAnimationFrame(tick);
  };
  const stop = () => {
    running = false;
    cancelAnimationFrame(frameId);
  };

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(container);
  resize();

  // Only animate while the hero is on screen.
  const visibility = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) start();
    else stop();
  });
  visibility.observe(container);

  return () => {
    stop();
    visibility.disconnect();
    resizeObserver.disconnect();
    container.removeEventListener("pointermove", onPointerMove);
    container.removeEventListener("pointerleave", onPointerLeave);
    container.removeEventListener("pointercancel", onPointerLeave);
    container.removeEventListener("click", onClick);
    for (const d of disposables) d.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}

/** Glazed ceramic plate with a terracotta rim line. */
function createPlate(THREE: Three, track: Track) {
  const group = new THREE.Group();
  const profile = [
    [0, 0.02],
    [1.0, 0.02],
    [1.12, 0.035],
    [1.32, 0.1],
    [1.6, 0.17],
    [1.78, 0.2],
    [1.82, 0.18],
    [1.62, 0.12],
    [1.3, 0.03],
    [1.05, -0.01],
    [0.95, -0.035],
    [0, -0.035],
  ].map(([x, y]) => new THREE.Vector2(x, y));

  const plate = new THREE.Mesh(
    track(new THREE.LatheGeometry(profile, 96)),
    track(
      new THREE.MeshPhysicalMaterial({
        color: COLORS.plate,
        roughness: 0.25,
        clearcoat: 1,
        clearcoatRoughness: 0.06,
        side: THREE.DoubleSide,
      }),
    ),
  );
  plate.castShadow = true;
  plate.receiveShadow = true;
  group.add(plate);

  const ring = new THREE.Mesh(
    track(new THREE.TorusGeometry(1.62, 0.012, 8, 128)),
    track(new THREE.MeshStandardMaterial({ color: COLORS.plateRing, roughness: 0.4 })),
  );
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.172;
  group.add(ring);

  return group;
}

/** Height of the spaghetti nest at distance r from the centre. */
function nestSurface(r: number) {
  const n = Math.min(r / 0.98, 1);
  return 0.06 + 0.52 * (1 - n * n);
}

/**
 * Spaghetti nest in tomato sauce with toppings.
 * Returns the toppings separately so the entrance animation can pop them in.
 */
function createPasta(libs: Libs, track: Track) {
  const { THREE } = libs;
  const group = new THREE.Group();
  const pops: Object3D[] = [];
  const sprinkles: Object3D[] = [];
  const rand = seeded(7);

  // Glossy sauce pool under the nest, with an irregular edge.
  const poolGeo = track(new THREE.CircleGeometry(1.08, 64));
  const poolPos = poolGeo.attributes.position;
  for (let i = 1; i < poolPos.count; i++) {
    const x = poolPos.getX(i);
    const y = poolPos.getY(i);
    const a = Math.atan2(y, x);
    const k = 1 + Math.sin(a * 5) * 0.04 + Math.sin(a * 11 + 1) * 0.025;
    poolPos.setXY(i, x * k, y * k);
  }
  const pool = new THREE.Mesh(
    poolGeo,
    track(
      new THREE.MeshPhysicalMaterial({
        color: COLORS.saucePool,
        roughness: 0.18,
        clearcoat: 1,
        clearcoatRoughness: 0.05,
      }),
    ),
  );
  pool.rotation.x = -Math.PI / 2;
  pool.position.y = 0.024;
  pool.receiveShadow = true;
  group.add(pool);

  // Noodles: many tubes swirling around the centre, merged into one mesh.
  const pastaColor = new THREE.Color(COLORS.pasta);
  const sauceColor = new THREE.Color(COLORS.sauce);
  const noodleGeos: InstanceType<Three["TubeGeometry"]>[] = [];
  for (let i = 0; i < 70; i++) {
    const layer = 0.25 + rand() * 0.75;
    const turns = 1 + rand() * 1.4;
    const phase = rand() * Math.PI * 2;
    const r0 = 0.15 + rand() * 0.7;
    const wobble = 0.12 + rand() * 0.15;
    const points: InstanceType<Three["Vector3"]>[] = [];
    for (let k = 0; k <= 48; k++) {
      const t = k / 48;
      const theta = phase + t * turns * Math.PI * 2;
      const r = Math.min(0.95, Math.max(0.06, r0 + Math.sin(t * Math.PI * 2 + i) * wobble));
      const y = 0.035 + (nestSurface(r) - 0.035) * layer + (rand() - 0.5) * 0.025;
      points.push(new THREE.Vector3(Math.cos(theta) * r, y, Math.sin(theta) * r));
    }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 80, 0.03, 6, false);
    const color = pastaColor.clone().lerp(sauceColor, 0.15 + rand() * 0.55 * (1 - layer * 0.4));
    const colors = new Float32Array(geo.attributes.position.count * 3);
    for (let c = 0; c < colors.length; c += 3) {
      colors[c] = color.r;
      colors[c + 1] = color.g;
      colors[c + 2] = color.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    noodleGeos.push(geo);
  }
  const merged = libs.mergeGeometries(noodleGeos);
  noodleGeos.forEach((g) => g.dispose());
  if (merged) {
    const noodles = new THREE.Mesh(
      track(merged),
      track(
        new THREE.MeshPhysicalMaterial({
          vertexColors: true,
          roughness: 0.42,
          clearcoat: 0.6,
          clearcoatRoughness: 0.25,
        }),
      ),
    );
    noodles.castShadow = true;
    noodles.receiveShadow = true;
    group.add(noodles);
  }

  // Cherry tomato halves, cut side up.
  const domeGeo = track(
    new THREE.SphereGeometry(0.15, 24, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
  );
  const faceGeo = track(new THREE.CircleGeometry(0.15, 32));
  const skinMat = track(
    new THREE.MeshPhysicalMaterial({
      color: COLORS.tomato,
      roughness: 0.2,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
    }),
  );
  const faceMat = track(
    new THREE.MeshPhysicalMaterial({
      map: track(tomatoTexture(THREE)),
      roughness: 0.35,
      clearcoat: 0.8,
    }),
  );
  const tomatoSpots = [
    [0.15, 0.4],
    [0.45, 2.1],
    [0.55, 4.0],
    [0.3, 5.3],
    [0.72, 3.1],
  ];
  for (const [r, a] of tomatoSpots) {
    // Outer group is positioned; inner group is scaled by the pop animation.
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * r, nestSurface(r) + 0.04, Math.sin(a) * r);
    holder.rotation.set((rand() - 0.5) * 0.6, rand() * Math.PI, (rand() - 0.5) * 0.6);
    const half = new THREE.Group();
    const dome = new THREE.Mesh(domeGeo, skinMat);
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.rotation.x = -Math.PI / 2;
    dome.castShadow = true;
    half.add(dome, face);
    holder.add(half);
    group.add(holder);
    pops.push(half);
  }

  // Basil leaves, gently curled.
  const leafShape = new THREE.Shape();
  leafShape.moveTo(0, -0.26);
  leafShape.bezierCurveTo(0.17, -0.12, 0.16, 0.14, 0, 0.26);
  leafShape.bezierCurveTo(-0.16, 0.14, -0.17, -0.12, 0, -0.26);
  const leafGeo = track(new THREE.ShapeGeometry(leafShape, 12));
  const leafPos = leafGeo.attributes.position;
  for (let i = 0; i < leafPos.count; i++) {
    const x = leafPos.getX(i);
    const y = leafPos.getY(i);
    leafPos.setZ(i, x * x * 1.6 + y * y * 0.5);
  }
  leafGeo.computeVertexNormals();
  const leafMat = track(
    new THREE.MeshPhysicalMaterial({
      color: COLORS.basil,
      roughness: 0.35,
      clearcoat: 0.5,
      side: THREE.DoubleSide,
    }),
  );
  for (const [r, a, spin] of [
    [0.05, 0, 0.3],
    [0.12, 2.3, 2.4],
    [0.1, 4.4, 4.2],
  ]) {
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * r, nestSurface(r) + 0.05, Math.sin(a) * r);
    holder.rotation.set(-Math.PI / 2 + 0.25, 0, spin);
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.castShadow = true;
    holder.add(leaf);
    group.add(holder);
    pops.push(leaf);
  }

  // Parmesan shavings. Each one sits in a holder at its resting spot; the
  // inner mesh is what the entrance animation drops and tumbles.
  const shavingGeo = track(new THREE.BoxGeometry(0.2, 0.012, 0.09));
  const shavingMat = track(
    new THREE.MeshStandardMaterial({ color: COLORS.parmesan, roughness: 0.65 }),
  );
  for (let i = 0; i < 14; i++) {
    const r = rand() * 0.75;
    const a = rand() * Math.PI * 2;
    const holder = new THREE.Group();
    holder.position.set(Math.cos(a) * r, nestSurface(r) + 0.025, Math.sin(a) * r);
    holder.rotation.set((rand() - 0.5) * 0.8, rand() * Math.PI, (rand() - 0.5) * 0.8);
    holder.scale.set(0.6 + rand() * 0.8, 1, 0.6 + rand() * 0.6);
    const shaving = new THREE.Mesh(shavingGeo, shavingMat);
    shaving.castShadow = true;
    holder.add(shaving);
    group.add(holder);
    sprinkles.push(shaving);
  }

  return { group, pops, sprinkles };
}

// ── Textures ────────────────────────────────────────────────

function canvas2d(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  return { canvas, ctx };
}

/** Cut face of a cherry tomato: red rim, pale flesh, seed pockets. */
function tomatoTexture(THREE: Three) {
  const size = 256;
  const { canvas, ctx } = canvas2d(size);
  const c = size / 2;
  const disc = (x: number, y: number, rx: number, ry: number, rot: number, color: string) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  };
  disc(c, c, c, c, 0, "#c62a17");
  disc(c, c, c * 0.86, c * 0.86, 0, "#e8563a");
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    const x = c + Math.cos(a) * c * 0.42;
    const y = c + Math.sin(a) * c * 0.42;
    disc(x, y, c * 0.3, c * 0.22, a, "#f6a36a");
    for (let k = 0; k < 6; k++) {
      disc(
        x + (Math.random() - 0.5) * c * 0.3,
        y + (Math.random() - 0.5) * c * 0.2,
        5,
        3,
        a,
        "#f7e2a0",
      );
    }
  }
  disc(c, c, c * 0.14, c * 0.14, 0, "#f08a5d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Soft radial falloff, used for steam, the halo and the contact shadow. */
function radialTexture(THREE: Three, inner: string, outer: string) {
  const size = 128;
  const { canvas, ctx } = canvas2d(size);
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, inner);
  gradient.addColorStop(1, outer);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** Small deterministic random generator so the dish looks the same every load. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}
