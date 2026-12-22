import { useEffect, useRef } from "react";

/**
 * Decorative 3D hero: an amber cocktail in a heavy rocks glass, with a clear
 * ice cube, a cherry and lemon peel on a cocktail pick across the rim, and condensation, on a glossy
 * dark bar top in front of drifting out-of-focus lights. The ice drops in with
 * a small splash on load; moving the mouse tilts the view and clicking the
 * glass makes the ice bob and splash again.
 *
 * Runs only in the browser (three.js is loaded on mount), pauses when
 * off-screen, and renders a single still frame for reduced-motion users. The
 * CSS background behind the canvas stays as the fallback if WebGL is unavailable.
 */
export function CocktailScene({ className }: { className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let disposed = false;
    let cleanup = () => {};

    Promise.all([
      import("three"),
      import("three/addons/geometries/RoundedBoxGeometry.js"),
      import("three/addons/objects/Reflector.js"),
      import("three/addons/postprocessing/EffectComposer.js"),
      import("three/addons/postprocessing/RenderPass.js"),
      import("three/addons/postprocessing/UnrealBloomPass.js"),
      import("three/addons/postprocessing/OutputPass.js"),
    ])
      .then(([THREE, box, reflector, composer, renderPass, bloom, output]) => {
        if (disposed) return;
        cleanup = mountScene(container, {
          THREE,
          RoundedBoxGeometry: box.RoundedBoxGeometry,
          Reflector: reflector.Reflector,
          EffectComposer: composer.EffectComposer,
          RenderPass: renderPass.RenderPass,
          UnrealBloomPass: bloom.UnrealBloomPass,
          OutputPass: output.OutputPass,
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
type Libs = {
  THREE: Three;
  RoundedBoxGeometry: typeof import("three/addons/geometries/RoundedBoxGeometry.js").RoundedBoxGeometry;
  Reflector: typeof import("three/addons/objects/Reflector.js").Reflector;
  EffectComposer: typeof import("three/addons/postprocessing/EffectComposer.js").EffectComposer;
  RenderPass: typeof import("three/addons/postprocessing/RenderPass.js").RenderPass;
  UnrealBloomPass: typeof import("three/addons/postprocessing/UnrealBloomPass.js").UnrealBloomPass;
  OutputPass: typeof import("three/addons/postprocessing/OutputPass.js").OutputPass;
};
type Track = <T extends { dispose: () => void }>(item: T) => T;

/** The glass: outer radius, height, wall and base thickness. */
const GLASS = { radius: 1, height: 1.6, wall: 0.06, base: 0.26 };
/** Height of the drink inside the glass. */
const LIQUID_TOP = 1.02;
/** Resting height of the ice cube's centre, floating in the drink. */
const ICE_REST = 1.0;
/** Resting turn speed of the glass, in radians per second. */
const SPIN_SPEED = 0.12;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);

function mountScene(container: HTMLDivElement, libs: Libs) {
  const { THREE } = libs;

  let renderer: InstanceType<Three["WebGLRenderer"]>;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  } catch {
    return () => {};
  }

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixelRatio = Math.min(window.devicePixelRatio, 1.75);

  renderer.setPixelRatio(pixelRatio);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  Object.assign(renderer.domElement.style, { display: "block", width: "100%", height: "100%" });
  container.appendChild(renderer.domElement);

  const disposables: { dispose: () => void }[] = [];
  const track: Track = (item) => {
    disposables.push(item);
    return item;
  };

  const scene = new THREE.Scene();

  // Product-shot lighting, used for reflections only: tall soft strips either
  // side give the glass its long, clean highlights.
  const pmrem = track(new THREE.PMREMGenerator(renderer));
  const studio = studioEnvironment(THREE);
  scene.environment = track(pmrem.fromScene(studio.scene, 0.015).texture);
  studio.dispose();

  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 80);
  const cameraHome = new THREE.Vector3(0, 1.3, 8.2);
  const target = new THREE.Vector3(0, 0.8, 0);

  const key = new THREE.DirectionalLight(0xfff1e0, 2.6);
  key.position.set(-3, 5, 4);
  scene.add(key);

  // ── Set: one curved sweep from the counter up into the wall, so there's no seam ──
  const sweepMat = track(sweepMaterial(THREE));
  scene.add(new THREE.Mesh(track(sweepGeometry(THREE)), sweepMat));

  // The polished counter's reflection. The mirror sits just under the sweep,
  // which blends its picture in near the glass.
  const mirror = new libs.Reflector(track(new THREE.PlaneGeometry(50, 12)), {
    textureWidth: 1024,
    textureHeight: 1024,
    clipBias: 0.003,
  });
  mirror.rotation.x = -Math.PI / 2;
  mirror.position.set(0, -0.01, 3.4);
  mirror.renderOrder = -1;
  mirror.updateMatrixWorld();
  scene.add(mirror);
  track(mirror.getRenderTarget());
  track(mirror.material as InstanceType<Three["Material"]>);

  const mirrorInverse = mirror.matrixWorld.clone().invert();
  const mirrorUniforms = (mirror.material as InstanceType<Three["ShaderMaterial"]>).uniforms;
  const blank = track(new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1));
  blank.needsUpdate = true;
  const renderReflection = mirror.onBeforeRender.bind(mirror);
  mirror.onBeforeRender = (...args) => {
    // The sweep can't read the picture while it's being drawn into.
    sweepMat.uniforms.tReflect.value = blank;
    renderReflection(...args);
    sweepMat.uniforms.tReflect.value = mirror.getRenderTarget().texture;
    sweepMat.uniforms.uReflectMatrix.value.multiplyMatrices(
      mirrorUniforms.textureMatrix.value,
      mirrorInverse,
    );
  };

  // ── The cocktail ──────────────────────────────────────────
  const rig = new THREE.Group();
  scene.add(rig);
  const drink = new THREE.Group();
  // A hair above the counter, so the base and the counter don't flicker against each other.
  drink.position.y = 0.006;
  rig.add(drink);

  const glassGeos = glassGeometries(THREE);
  Object.values(glassGeos).forEach(track);
  const glassGeo = glassGeos.whole;
  const liquidGeo = track(liquidGeometry(THREE));

  // Clear ice refracts the set behind it.
  const ice = new THREE.Group();
  const cubeGeo = track(new libs.RoundedBoxGeometry(0.98, 0.98, 0.98, 6, 0.13));
  // Slightly uneven, melted faces: the refraction ripples instead of looking like plastic.
  const melt = track(iceNormalTexture(THREE));
  const meltScale = new THREE.Vector2(0.45, 0.45);
  const cube = new THREE.Mesh(
    cubeGeo,
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.015,
        transmission: 1,
        thickness: 1.6,
        ior: 1.31,
        attenuationColor: new THREE.Color(0xeef7ff),
        attenuationDistance: 5,
        specularIntensity: 1,
        envMapIntensity: 2,
        normalMap: melt,
        normalScale: meltScale,
        depthWrite: false,
      }),
    ),
  );
  // Bright edges and glints, as clear ice catches the light.
  const iceShine = new THREE.Mesh(
    cubeGeo,
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x000000,
        roughness: 0.03,
        ior: 1.31,
        specularIntensity: 1,
        envMapIntensity: 5,
        normalMap: melt,
        normalScale: meltScale,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  iceShine.renderOrder = 6;
  ice.add(cube, iceShine, createIceBubbles(THREE, track));
  ice.rotation.set(0.14, 0.55, 0.08);
  const garnish = createGarnish(THREE, track);
  drink.add(ice, garnish);

  const splash = createSplash(THREE, track);
  drink.add(splash.group);

  // The drink filters whatever is behind it amber, ice included.
  const filter = new THREE.Mesh(
    liquidGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: 0xff8f2e,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: true,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  filter.renderOrder = 2;
  // A little light scattered inside it, so it never goes flat black.
  const scatter = new THREE.Mesh(
    liquidGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: 0x2a0d02,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  scatter.renderOrder = 3;
  drink.add(filter, scatter);

  // Glass and the drink's surface show only their reflections, like thin glass.
  const reflective = (
    envMapIntensity: number,
    side: InstanceType<Three["Material"]>["side"] = THREE.FrontSide,
  ) =>
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x000000,
        roughness: 0.02,
        ior: 1.5,
        specularIntensity: 1,
        envMapIntensity,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        side,
      }),
    );
  const surface = new THREE.Mesh(track(liquidSurfaceGeometry(THREE)), reflective(1.2));
  surface.renderOrder = 4;
  const tint = new THREE.Mesh(
    glassGeo,
    track(
      new THREE.MeshBasicMaterial({
        color: 0xd9e3e2,
        blending: THREE.MultiplyBlending,
        premultipliedAlpha: true,
        transparent: true,
        depthWrite: false,
      }),
    ),
  );
  tint.renderOrder = 5;
  // The far side of the glass, seen through the near side, reflects more faintly.
  const glassBack = new THREE.Mesh(glassGeos.walls, reflective(0.7, THREE.BackSide));
  glassBack.renderOrder = 6;
  const glass = new THREE.Mesh(glassGeos.walls, reflective(2.2));
  glass.renderOrder = 7;
  const baseFaces = reflective(0.2);
  // Seen at a low angle they would mirror the key light as a glaring disc.
  baseFaces.specularIntensity = 0.12;
  const underside = new THREE.Mesh(glassGeos.underside, baseFaces);
  const floor = new THREE.Mesh(glassGeos.floor, baseFaces);
  underside.renderOrder = floor.renderOrder = 7;
  drink.add(surface, tint, glassBack, glass, underside, floor);

  const droplets = createCondensation(THREE, track, reflective(3));
  droplets.renderOrder = 8;
  drink.add(droplets);

  // Fine dust drifting through the light behind the glass.
  const dustMat = track(dustMaterial(THREE, pixelRatio));
  const dust = new THREE.Points(track(dustGeometry(THREE)), dustMat);
  dust.renderOrder = 9;
  scene.add(dust);

  // ── Post-processing: a touch of bloom on the brightest glints ─
  const composerTarget = track(
    new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }),
  );
  const composer = track(new libs.EffectComposer(renderer, composerTarget));
  composer.addPass(new libs.RenderPass(scene, camera));
  const bloom = track(new libs.UnrealBloomPass(new THREE.Vector2(1, 1), 0.38, 0.5, 0.85));
  composer.addPass(bloom);
  composer.addPass(new libs.OutputPass());

  // ── Layout & resize ───────────────────────────────────────
  const resize = () => {
    const { clientWidth: w, clientHeight: h } = container;
    if (w === 0 || h === 0) return;
    const aspect = w / h;

    renderer.setSize(w, h, false);
    composer.setPixelRatio(pixelRatio);
    composer.setSize(w, h);
    camera.aspect = aspect;

    if (aspect > 1.3) {
      // Wide hero: glass on the right, leaving room for the headline.
      camera.fov = 24;
      camera.setViewOffset(w, h, -w * 0.2, h * 0.04, w, h);
    } else {
      // Tall (mobile) hero: glass centred and lifted above the text.
      camera.fov = 36;
      camera.setViewOffset(w, h, 0, h * 0.2, w, h);
    }
    camera.updateProjectionMatrix();
    if (!running) render(0);
  };

  // ── Interaction ───────────────────────────────────────────
  const pointer = new THREE.Vector2();
  const tilt = new THREE.Vector2();
  let nudgeAt = -Infinity;
  let landed = false;

  const onPointerMove = (event: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      ((event.clientY - rect.top) / rect.height) * 2 - 1,
    );
  };
  const onPointerLeave = () => pointer.set(0, 0);
  const onClick = () => {
    nudgeAt = clock;
    splash.start(0.45);
  };
  if (!reduceMotion) {
    container.addEventListener("pointermove", onPointerMove, { passive: true });
    container.addEventListener("pointerleave", onPointerLeave);
    container.addEventListener("pointercancel", onPointerLeave);
    container.addEventListener("click", onClick);
  }

  // ── Animation ─────────────────────────────────────────────
  let frameId = 0;
  let running = false;
  let clock = reduceMotion ? 10 : 0;
  let angle = 0.85; // starts with the garnish towards the front
  let prevNow = performance.now();

  /** A damped bob, `t` seconds after the ice was dropped or nudged. */
  const bob = (t: number, size: number) =>
    t < 0 || t > 4 ? 0 : Math.exp(-t * 2.8) * Math.sin(t * 8) * size;

  const render = (dt: number) => {
    const t = clock;

    // Fade up from dark while the camera eases in.
    const intro = easeOutCubic(clamp01(t / 1.8));
    renderer.toneMappingExposure = 0.1 + 0.9 * intro;

    tilt.lerp(pointer, 0.04);
    camera.position.set(
      cameraHome.x + tilt.x * 0.6,
      cameraHome.y - tilt.y * 0.25,
      cameraHome.z + (1 - intro) * 1.6,
    );
    camera.lookAt(target);

    angle += SPIN_SPEED * dt;
    drink.rotation.y = angle;

    // Ice falls in, then bobs; a click sets it bobbing again.
    const fall = clamp01((t - 0.4) / 0.5);
    if (fall >= 1 && !landed) {
      landed = true;
      if (!reduceMotion) splash.start(1);
    }
    let iceY = ICE_REST + (1 - fall * fall) * 2.8;
    if (fall >= 1) iceY = ICE_REST - bob(t - 0.9, 0.12);
    iceY -= bob(t - nudgeAt, 0.07);
    ice.position.set(0.04, iceY, -0.06); // clear of the pick as it drops
    ice.rotation.z = 0.08 + Math.sin(t * 0.7) * 0.03;
    ice.rotation.x = 0.14 + Math.cos(t * 0.55) * 0.025;

    splash.update(dt);
    sweepMat.uniforms.uTime.value = t;
    dustMat.uniforms.uTime.value = t;

    composer.render(dt);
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

/** A dark studio with tall light strips, used only for reflections. */
function studioEnvironment(THREE: Three) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020202);
  const items: { dispose: () => void }[] = [];

  const panel = (
    w: number,
    h: number,
    color: number,
    intensity: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const geometry = new THREE.PlaneGeometry(w, h);
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.lookAt(0, 1, 0);
    scene.add(mesh);
    items.push(geometry, material);
  };

  panel(1.1, 9, 0xffffff, 7, -5.5, 2, 1.5); // left strip
  panel(0.8, 9, 0xfff3e6, 5, 5.5, 2, -0.5); // right strip
  panel(5, 3, 0xffffff, 0.3, 0, 7, 1); // soft top light
  panel(6, 2.5, 0xff9a4a, 2.2, 0, 1.2, -7); // warm glow behind
  panel(3, 1.2, 0xbfd4ff, 0.8, 2, 0.6, 7); // faint cool fill in front

  return {
    scene,
    dispose: () => items.forEach((item) => item.dispose()),
  };
}

/**
 * A heavy rocks glass as one lathed profile: outer wall up, rounded rim, inner
 * wall down and a thick base. Running the profile this way round makes every
 * normal face out of the glass.
 */
function glassGeometries(THREE: Three) {
  const { radius: r, height: h, wall, base } = GLASS;
  const inner = r - wall;
  const p: [number, number][] = [
    [0, 0],
    [r - 0.08, 0],
    [r - 0.02, 0.012],
    [r, 0.06],
  ];
  // Very slight taper outwards towards the rim.
  for (let i = 1; i <= 8; i++) p.push([r + 0.012 * (i / 8), 0.06 + (h - 0.08) * (i / 8)]);
  // Rounded rim.
  const rimR = wall / 2 + 0.006;
  const rimX = r + 0.012 - rimR;
  for (let i = 0; i <= 8; i++) {
    const a = (Math.PI * i) / 8;
    p.push([rimX + Math.cos(a) * rimR, h - 0.02 + Math.sin(a) * rimR * 0.9]);
  }
  p.push([inner + 0.006, h - 0.05]);
  p.push([inner, base + 0.05]);
  p.push([inner - 0.03, base + 0.008]);
  p.push([inner - 0.08, base]);
  p.push([0, base - 0.012]);

  const lathe = (points: [number, number][]) =>
    new THREE.LatheGeometry(
      points.map(([x, y]) => new THREE.Vector2(x, y)),
      128,
    );
  return {
    whole: lathe(p),
    // Walls and rim, which carry the long highlights.
    walls: lathe(p.slice(2, -2)),
    // The flat faces of the thick base, which would otherwise glare.
    underside: lathe(p.slice(0, 3)),
    floor: lathe(p.slice(-3)),
  };
}

/** The drink: fills the glass to LIQUID_TOP, with a slight meniscus at the wall. */
function liquidGeometry(THREE: Three) {
  const r = GLASS.radius - GLASS.wall - 0.004;
  const b = GLASS.base + 0.002;
  const p: [number, number][] = [
    [0, b - 0.012],
    [r - 0.08, b],
    [r - 0.03, b + 0.008],
    [r, b + 0.05],
    [r, LIQUID_TOP + 0.02],
    [r - 0.012, LIQUID_TOP + 0.012],
    [r - 0.05, LIQUID_TOP + 0.002],
    [0, LIQUID_TOP],
  ];
  return new THREE.LatheGeometry(
    p.map(([x, y]) => new THREE.Vector2(x, y)),
    128,
  );
}

/** Just the top of the drink, for its reflections. */
function liquidSurfaceGeometry(THREE: Three) {
  const r = GLASS.radius - GLASS.wall - 0.004;
  const p: [number, number][] = [
    [r, LIQUID_TOP + 0.02],
    [r - 0.012, LIQUID_TOP + 0.012],
    [r - 0.05, LIQUID_TOP + 0.002],
    [0, LIQUID_TOP],
  ];
  return new THREE.LatheGeometry(
    p.map(([x, y]) => new THREE.Vector2(x, y)),
    128,
  );
}

/** Tiny trapped air bubbles that make the ice read as ice. */
function createIceBubbles(THREE: Three, track: Track) {
  const rand = seeded(7);
  const count = 26;
  const mesh = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(1, 8, 6)),
    track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.3 })),
    count,
  );
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    // Mostly clustered towards the centre, like real ice.
    const v = new THREE.Vector3(rand() - 0.5, rand() - 0.5, rand() - 0.5).multiplyScalar(
      0.8 * rand(),
    );
    const s = 0.006 + rand() * 0.012;
    m.makeScale(s, s, s).setPosition(v);
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/**
 * The garnish: a steel cocktail pick laid across the rim, skewering a cherry
 * and a strip of lemon peel folded back and forth along it.
 */
function createGarnish(THREE: Three, track: Track) {
  const garnish = new THREE.Group();
  const pickR = 0.011;
  const length = 1.8;
  const chord = 0.72; // how far from the centre of the glass the pick crosses the rim

  const steel = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xc9ccd0,
      metalness: 1,
      roughness: 0.18,
      envMapIntensity: 1.6,
    }),
  );
  // The shaft along x, a pointed tip at one end and a small knob at the other.
  const shaft = new THREE.Mesh(track(new THREE.CylinderGeometry(pickR, pickR, length, 12)), steel);
  shaft.rotation.z = Math.PI / 2;
  const tip = new THREE.Mesh(track(new THREE.ConeGeometry(pickR, 0.09, 12)), steel);
  tip.rotation.z = Math.PI / 2;
  tip.position.x = -length / 2 - 0.045;
  const knob = new THREE.Mesh(track(new THREE.SphereGeometry(pickR * 2.6, 16, 12)), steel);
  knob.position.x = length / 2;
  garnish.add(shaft, tip, knob);

  // The cherry, skewered through its middle, just inside the rim.
  const cherryGeo = track(new THREE.SphereGeometry(0.105, 40, 28));
  const pos = cherryGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    // A little squat, with a dimple where the stem was.
    const fromTop = Math.hypot(x, z) / 0.105;
    const dimple = y > 0 ? Math.exp(-fromTop * fromTop * 18) * 0.035 : 0;
    pos.setXYZ(i, x * 1.04, y * 0.9 - dimple, z * 1.04);
  }
  cherryGeo.computeVertexNormals();
  const cherry = new THREE.Mesh(
    cherryGeo,
    track(
      new THREE.MeshPhysicalMaterial({
        color: 0x5c0410,
        roughness: 0.16,
        clearcoat: 1,
        clearcoatRoughness: 0.04,
        sheen: 0.3,
        sheenColor: new THREE.Color(0xff3040),
        envMapIntensity: 1.5,
      }),
    ),
  );
  cherry.position.x = -0.36;
  cherry.rotation.set(0.5, 0, 1.2);
  garnish.add(cherry);

  // A lemon twist: a strip of peel wound into a loose corkscrew around the
  // pick, skin out and pith in, a little uneven like one twisted by hand.
  const turns = 2.6;
  const start = -0.22;
  const end = 0.36;
  const wobble = seeded(11);
  const kinks = Array.from({ length: 6 }, () => wobble() - 0.5);
  const curve = new THREE.CatmullRomCurve3(
    Array.from({ length: 64 }, (_, i) => {
      const u = i / 63;
      const phi = u * turns * Math.PI * 2 + 0.6;
      const kink = kinks[Math.floor(u * 5.99)] * 0.012;
      // Tight on the pick in the middle, springing open at the cut ends.
      const radius = 0.058 + kink + Math.pow(Math.abs(u - 0.5) * 2, 3) * 0.035;
      return new THREE.Vector3(
        start + (end - start) * u,
        Math.cos(phi) * radius,
        Math.sin(phi) * radius,
      );
    }),
  );
  const peel = new THREE.Mesh(
    track(
      ribbonGeometry(THREE, curve, {
        side: new THREE.Vector3(-1, 0, 0),
        width: 0.135,
        thickness: 0.028,
        skin: 0xf2c92a,
        pith: 0xf7efd4,
      }),
    ),
    track(
      new THREE.MeshPhysicalMaterial({
        vertexColors: true,
        roughness: 0.4,
        clearcoat: 0.7,
        clearcoatRoughness: 0.25,
        bumpMap: track(peelTexture(THREE)),
        bumpScale: 2,
        side: THREE.DoubleSide,
      }),
    ),
  );
  garnish.add(peel);

  // Resting on the rim where it crosses, angled across the glass.
  garnish.position.set(0, GLASS.height + 0.045 + pickR, chord);
  garnish.rotation.set(0, 0, -0.03);
  return garnish;
}

/**
 * A strip of peel along a curve: `side` is the direction its width lies in;
 * orange or yellow skin on one face, pale pith on the other.
 */
function ribbonGeometry(
  THREE: Three,
  curve: InstanceType<Three["CatmullRomCurve3"]>,
  options: {
    side: InstanceType<Three["Vector3"]>;
    width: number;
    thickness: number;
    skin: number;
    pith: number;
  },
) {
  const steps = 160;
  const ring = 12;
  const positions: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const skin = new THREE.Color(options.skin);
  const pith = new THREE.Color(options.pith);
  const point = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const side = new THREE.Vector3();
  const normal = new THREE.Vector3();

  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    curve.getPointAt(u, point);
    curve.getTangentAt(u, tangent);
    normal.crossVectors(options.side, tangent).normalize();
    side.crossVectors(tangent, normal).normalize();
    // Rounded, slightly uneven cut ends.
    const ends = Math.sqrt(Math.max(0, Math.sin(Math.PI * u))) * (1 + Math.sin(u * 29) * 0.04);
    const w = options.width * (0.45 + 0.55 * ends);
    for (let j = 0; j < ring; j++) {
      const t = (j / ring) * Math.PI * 2;
      const sx = Math.cos(t) * w * 0.5;
      const sy =
        Math.sign(Math.sin(t)) * Math.pow(Math.abs(Math.sin(t)), 0.35) * options.thickness * 0.5;
      positions.push(
        point.x + side.x * sx + normal.x * sy,
        point.y + side.y * sx + normal.y * sy,
        point.z + side.z * sx + normal.z * sy,
      );
      const c = sy >= 0 ? skin : pith;
      colors.push(c.r, c.g, c.b);
      uvs.push(u * 3, (j / ring) * 0.6);
    }
  }
  for (let i = 0; i < steps; i++) {
    for (let j = 0; j < ring; j++) {
      const p0 = i * ring + j;
      const p1 = i * ring + ((j + 1) % ring);
      indices.push(p0, p0 + ring, p1, p1, p0 + ring, p1 + ring);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/**
 * A small splash in the drink: amber droplets thrown up around the ice that
 * fall back in, and a ripple spreading over the surface.
 */
function createSplash(THREE: Three, track: Track) {
  const group = new THREE.Group();
  const count = 36;
  const drops = new THREE.InstancedMesh(
    track(new THREE.SphereGeometry(1, 10, 8)),
    track(
      new THREE.MeshPhysicalMaterial({
        // Backlit like the drink, so the drops glow rather than look like beads.
        color: 0xe8963f,
        roughness: 0.05,
        clearcoat: 1,
        emissive: 0x8a3a0c,
        envMapIntensity: 2,
      }),
    ),
    count,
  );
  drops.frustumCulled = false;
  group.add(drops);

  const ripple = new THREE.Mesh(
    track(new THREE.RingGeometry(0.92, 1, 64)),
    track(
      new THREE.MeshBasicMaterial({
        color: 0xffc890,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    ),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = LIQUID_TOP + 0.004;
  ripple.renderOrder = 4;
  group.add(ripple);
  const rippleMat = ripple.material as InstanceType<Three["MeshBasicMaterial"]>;

  const wallR = GLASS.radius - GLASS.wall - 0.05;
  const state = Array.from({ length: count }, () => ({
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    size: 0,
    alive: false,
  }));
  const m = new THREE.Matrix4();
  const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  let age = Infinity;
  let strength = 1;

  for (let i = 0; i < count; i++) drops.setMatrixAt(i, hidden);

  return {
    group,
    /** Starts a splash; `power` scales how many drops and how high they go. */
    start(power: number) {
      age = 0;
      strength = power;
      state.forEach((drop, i) => {
        drop.alive = i < count * power;
        if (!drop.alive) return;
        const a = Math.random() * Math.PI * 2;
        const r = 0.45 + Math.random() * 0.25; // just around the ice
        drop.pos.set(Math.cos(a) * r, LIQUID_TOP, Math.sin(a) * r);
        const out = 0.3 + Math.random() * 0.7;
        drop.vel.set(
          Math.cos(a) * out,
          (1.4 + Math.random() * 1.6) * Math.sqrt(power),
          Math.sin(a) * out,
        );
        drop.size = (0.007 + Math.random() * 0.014) * (0.7 + 0.3 * power);
      });
    },
    update(dt: number) {
      if (age > 2) return;
      age += dt;
      for (let i = 0; i < count; i++) {
        const drop = state[i];
        if (drop.alive) {
          drop.vel.y -= 9 * dt;
          drop.pos.addScaledVector(drop.vel, dt);
          // Bounce softly off the inside of the glass.
          const r = Math.hypot(drop.pos.x, drop.pos.z);
          if (r > wallR) {
            drop.pos.x *= wallR / r;
            drop.pos.z *= wallR / r;
            drop.vel.x *= -0.3;
            drop.vel.z *= -0.3;
          }
          // Back into the drink.
          if (drop.vel.y < 0 && drop.pos.y < LIQUID_TOP) drop.alive = false;
        }
        if (drop.alive) {
          // Stretched along its motion while moving fast.
          const s = drop.size;
          m.makeScale(s, s * (1 + Math.min(1.5, Math.abs(drop.vel.y) * 0.25)), s);
          m.setPosition(drop.pos);
          drops.setMatrixAt(i, m);
        } else {
          drops.setMatrixAt(i, hidden);
        }
      }
      drops.instanceMatrix.needsUpdate = true;

      // The ripple spreads from the ice to the wall and fades.
      const p = clamp01(age / 1.1);
      const radius = 0.5 + p * 0.4;
      ripple.scale.setScalar(radius);
      rippleMat.opacity = Math.sin(Math.PI * p) * 0.35 * strength;
    },
  };
}

/** Water droplets clinging to the cold outside of the glass, below the drink line. */
function createCondensation(THREE: Three, track: Track, material: InstanceType<Three["Material"]>) {
  const rand = seeded(21);
  const count = 260;
  const mesh = new THREE.InstancedMesh(track(new THREE.SphereGeometry(1, 12, 8)), material, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const forward = new THREE.Vector3(0, 0, 1);
  const n = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const y = 0.08 + Math.pow(rand(), 0.7) * (LIQUID_TOP - 0.06);
    const r = GLASS.radius + 0.012 * (y / GLASS.height);
    const s = 0.006 + Math.pow(rand(), 3) * 0.028;
    n.set(Math.cos(a), 0, Math.sin(a));
    q.setFromUnitVectors(forward, n);
    m.compose(
      new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r),
      q,
      new THREE.Vector3(s, s * (1 + rand() * 0.5), s * 0.5),
    );
    mesh.setMatrixAt(i, m);
  }
  return mesh;
}

/**
 * The set: a counter that curves up into a back wall, like a photo studio's
 * sweep. Built along its profile, from the front of the counter to the top.
 */
function sweepGeometry(THREE: Three) {
  const profile: [number, number][] = [];
  for (let z = 10; z > -2.5; z -= 0.5) profile.push([z, 0]);
  const bend = 3;
  for (let i = 0; i <= 16; i++) {
    const t = (i / 16) * (Math.PI / 2);
    profile.push([-2.5 - Math.sin(t) * bend, bend - Math.cos(t) * bend]);
  }
  for (let y = bend + 1; y <= 18; y += 1) profile.push([-2.5 - bend, y]);

  const positions: number[] = [];
  const indices: number[] = [];
  profile.forEach(([z, y], i) => {
    positions.push(-30, y, z, 30, y, z);
    if (i > 0) {
      const a = (i - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Colours the sweep: warm dark stone with the glass's reflection near it, a
 * contact shadow, amber light thrown through the drink, a glow on the wall
 * behind the glass, and drifting out-of-focus lights higher up.
 */
function sweepMaterial(THREE: Three) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      tReflect: { value: null },
      uReflectMatrix: { value: new THREE.Matrix4() },
    },
    vertexShader: /* glsl */ `
      uniform mat4 uReflectMatrix;
      varying vec3 vWorld;
      varying vec4 vReflect;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorld = world.xyz;
        vReflect = uReflectMatrix * world;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D tReflect;
      varying vec3 vWorld;
      varying vec4 vReflect;
      float hash(float n) { return fract(sin(n) * 43758.5453); }
      float hash2(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      void main() {
        // Fades over the start of the curve, so the counter and wall meet without a line.
        float onFloor = 1.0 - smoothstep(0.0, 1.2, vWorld.y);
        float reflects = smoothstep(-2.4, -0.8, vWorld.z) * (1.0 - smoothstep(0.0, 0.02, vWorld.y));
        vec3 col = vec3(0.010, 0.0075, 0.0065);

        // Warm light on the wall and curve behind the glass.
        vec2 g = vec2(vWorld.x / 2.4, (vWorld.y - 1.0) / 1.5);
        col += vec3(0.34, 0.14, 0.04) * exp(-dot(g, g)) * (1.0 - onFloor * 0.5);
        col += vec3(0.035, 0.016, 0.007) * exp(-pow(vWorld.x / 8.0, 2.0)) * smoothstep(-1.0, -5.0, vWorld.z);

        // Out-of-focus lights, high on the wall.
        if (vWorld.z < -4.0) {
          for (int i = 0; i < 18; i++) {
            float fi = float(i);
            vec2 c = vec2((hash(fi * 3.1) - 0.5) * 22.0, 2.2 + hash(fi * 7.7) * 6.0);
            c += vec2(sin(uTime * 0.05 + fi), cos(uTime * 0.04 + fi * 1.7) * 0.5) * 0.4;
            float r = 0.35 + hash(fi * 1.3) * 0.75;
            float d = distance(vWorld.xy, c);
            float disc = smoothstep(r, r * 0.86, d);
            float edge = smoothstep(r * 0.72, r * 0.97, d) * disc;
            float twinkle = 0.8 + 0.2 * sin(uTime * (0.3 + hash(fi) * 0.5) + fi * 4.0);
            vec3 tint = hash(fi * 9.1) > 0.8
              ? vec3(0.4, 0.6, 1.0)
              : mix(vec3(1.0, 0.5, 0.18), vec3(1.0, 0.75, 0.45), hash(fi * 5.3));
            col += tint * (disc * 0.06 + edge * 0.05) * twinkle * (0.4 + hash(fi * 2.9));
          }
        }

        // Counter: reflection, contact shadow and amber light through the drink.
        float r = length(vWorld.xz);
        vec3 reflection = texture2DProj(tReflect, vReflect).rgb;
        col += reflection * 0.24 * (1.0 - smoothstep(0.6, 5.0, r)) * reflects;
        col *= mix(1.0, mix(0.15, 1.0, smoothstep(0.9, 1.9, r)), reflects);
        vec2 q = (vWorld.xz - vec2(0.35, 1.5)) * vec2(1.0, 0.75);
        float pool = exp(-dot(q, q) * 2.2);
        float shimmer = 0.8 + 0.2 * sin(uTime * 1.2 + q.x * 13.0) * sin(uTime * 0.8 + q.y * 9.0);
        col += vec3(1.0, 0.45, 0.1) * pool * 0.16 * shimmer * reflects;

        // A touch of grain, so the dark gradients don't band.
        col += (hash2(gl_FragCoord.xy + fract(uTime) * 61.0) - 0.5) * 0.003;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

function dustGeometry(THREE: Three) {
  const rand = seeded(3);
  const count = 140;
  const positions = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    positions.set([(rand() - 0.5) * 8, rand() * 4, -3 + rand() * 5], i * 3);
    seeds[i] = rand();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  return geometry;
}

function dustMaterial(THREE: Three, pixelRatio: number) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: { value: 0 }, uScale: { value: pixelRatio } },
    vertexShader: /* glsl */ `
      uniform float uTime;
      uniform float uScale;
      attribute float aSeed;
      varying float vAlpha;
      void main() {
        vec3 p = position;
        p.y = mod(p.y + uTime * (0.03 + aSeed * 0.04), 4.0);
        p.x += sin(uTime * 0.2 + aSeed * 30.0) * 0.25;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = (2.0 + aSeed * 5.0) * uScale * (6.0 / -mv.z);
        // Brightest in the beam behind the glass.
        float beam = exp(-pow((p.x + 0.4 + p.y * 0.25) * 0.8, 2.0));
        vAlpha = beam * smoothstep(0.0, 0.6, p.y) * smoothstep(4.0, 3.0, p.y) * (0.35 + 0.65 * aSeed);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - 0.5);
        gl_FragColor = vec4(vec3(1.0, 0.78, 0.55) * smoothstep(0.5, 0.0, d) * vAlpha * 0.5, 1.0);
      }
    `,
  });
}

function canvas2d(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return { canvas, ctx: canvas.getContext("2d")! };
}

/** Dimpled citrus skin, as a bump map. */
function peelTexture(THREE: Three) {
  const { canvas, ctx } = canvas2d(256);
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 256, 256);
  const rand = seeded(11);
  for (let i = 0; i < 1400; i++) {
    const r = 1 + rand() * 2.2;
    ctx.fillStyle = `rgba(40,40,40,${0.25 + rand() * 0.3})`;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(2, 2);
  return texture;
}

/** Gentle, uneven bumps for the melted faces of the ice, as a normal map. */
function iceNormalTexture(THREE: Three) {
  const size = 128;
  const rand = seeded(5);
  // A height field of soft overlapping blobs, wrapping at the edges.
  const height = new Float32Array(size * size);
  for (let k = 0; k < 40; k++) {
    const cx = rand() * size;
    const cy = rand() * size;
    const radius = 8 + rand() * 30;
    const amount = (rand() - 0.4) * 1.2;
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const dx = Math.min(Math.abs(x - cx), size - Math.abs(x - cx));
        const dy = Math.min(Math.abs(y - cy), size - Math.abs(y - cy));
        height[y * size + x] += amount * Math.exp(-(dx * dx + dy * dy) / (radius * radius));
      }
    }
  }
  const data = new Uint8Array(size * size * 4);
  const at = (x: number, y: number) => height[((y + size) % size) * size + ((x + size) % size)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2;
      const ny = (at(x, y - 1) - at(x, y + 1)) * 2;
      const len = Math.hypot(nx, ny, 1);
      const i = (y * size + x) * 4;
      data[i] = ((nx / len) * 0.5 + 0.5) * 255;
      data[i + 1] = ((ny / len) * 0.5 + 0.5) * 255;
      data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Small deterministic random generator, so the scene looks the same every visit. */
function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
