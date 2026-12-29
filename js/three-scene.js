(function (root) {
  'use strict';

  const P = root.LanderPhysics;

  let scene, camera, renderer, controls;
  let ambientLight, dirLight, rimLight;
  let skyDome, starField;
  let terrainGroup, groundMesh, gridHelper, padRing, slopeArrowGroup, scaleMarkersGroup;
  let dropRulerGroup, dropRulerLine, dropRulerTopTick, dropRulerBotTick, dropRulerSprite, dropRulerMat;
  let lastRulerH = -1;
  let landerRoot, chassisGroup, capMesh, payloadBeaconMesh, velArrowMesh;
  let legs = [];
  let contactRings = [];
  let shadowDecals = [];
  let rippleRings = [];
  let dustPuffGroups = [];
  let forceArrowsFn = [];
  let forceArrowsFt = [];
  let legLabels = [];
  let strokeGauges = [];
  let comTrailLine = null;
  let ghostGroup = null;
  let highlightRing = null;
  let capNormalMat, capAlertMat, beaconOkMat, beaconAlertMat;
  let envTextures = {};
  let currentEnv = 'earth';
  let axisTriadCanvas = null;
  let followLander = false;
  let showGhost = true;
  let showLegLabels = true;
  let showForceArrows = true;
  let highlightMode = null; // null | 'chassis' | 'springs' | 'dampers' | 'footpads'
  let camTween = null;
  let needsRender = true;
  let contextLost = false;

  let _vTop, _vLowL, _vLowR, _vFoot, _vFootHub, _vStrut, _vStrutDir, _vTmpA, _vTmpB, _vMid, _up, _quat, _quatStrut;
  let _vNormDir, _vTanDir, _cCyan, _cAmber, _cRed, _cTmp, _eTmp, _invCamQ, _axVec, _ndcTmp;
  let threeReady = false;

  // =========================================================================
  // 1. PROCEDURAL TEXTURES (SHADOW DECAL, SKY GRADIENTS, GROUND, RULER SPRITE)
  // =========================================================================
  function createRadialShadowTexture() {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 128;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
      g.addColorStop(0, 'rgba(0, 0, 0, 0.82)');
      g.addColorStop(0.55, 'rgba(0, 0, 0, 0.36)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0.0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createSkyGradientTexture(topHex, midHex, botHex) {
    const c = document.createElement('canvas');
    c.width = 16; c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0.0, topHex);
      g.addColorStop(0.52, midHex);
      g.addColorStop(0.70, botHex);
      g.addColorStop(1.0, topHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 16, 256);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createGroundSurfaceTexture(baseHex, speckLight, speckDark) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, 256, 256);
      // Deterministic pseudo-random grain / subtle crater texture
      let seed = 1337;
      const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
      for (let i = 0; i < 650; i++) {
        ctx.fillStyle = rnd() > 0.5 ? speckLight : speckDark;
        const r = 0.8 + rnd() * 2.4;
        ctx.beginPath();
        ctx.arc(rnd() * 256, rnd() * 256, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(8, 8);
    tex.needsUpdate = true;
    return tex;
  }

  function createTextSpriteTexture(text, color = '#7dd3fc') {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 64;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 256, 64);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.78)';
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(12, 10, 232, 44, 10);
      else ctx.rect(12, 10, 232, 44);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 26px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 128, 33);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  function createLegBadgeTexture(label) {
    const c = document.createElement('canvas');
    c.width = 128; c.height = 96;
    const ctx = c.getContext('2d');
    if (ctx) {
      ctx.clearRect(0, 0, 128, 96);
      ctx.fillStyle = 'rgba(2, 6, 23, 0.94)';
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(10, 10, 108, 76, 16);
      else ctx.rect(10, 10, 108, 76);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 46px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, 64, 50);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.needsUpdate = true;
    return tex;
  }

  // =========================================================================
  // 2. LANDER COMPONENT GEOMETRY BUILDERS
  // =========================================================================
  function createHelicalSpringGeometry(radius, height, turns, tubeRadius) {
    const points = [];
    const segments = 110;
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      const angle = u * turns * Math.PI * 2;
      points.push(new THREE.Vector3(
        Math.cos(angle) * radius,
        (u - 0.5) * height,
        Math.sin(angle) * radius
      ));
    }
    const curve = new THREE.CatmullRomCurve3(points);
    return new THREE.TubeGeometry(curve, segments, tubeRadius, 8, false);
  }

  function createLatticeStrutPrototype(chordMat, braceMat, pinMat) {
    const group = new THREE.Group();
    const halfSpread = 0.036;
    const chordGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.96, 8);

    const chordL = new THREE.Mesh(chordGeo, chordMat);
    chordL.position.set(-halfSpread, 0, 0);
    chordL.castShadow = true;
    group.add(chordL);

    const chordR = new THREE.Mesh(chordGeo, chordMat);
    chordR.position.set(halfSpread, 0, 0);
    chordR.castShadow = true;
    group.add(chordR);

    const bays = 6;
    const yStart = -0.44;
    const bayH = 0.88 / bays;
    const rungGeo = new THREE.CylinderGeometry(0.009, 0.009, halfSpread * 2, 6);
    const diagLen = Math.hypot(halfSpread * 2, bayH);
    const webGeo = new THREE.CylinderGeometry(0.0085, 0.0085, diagLen, 6);
    const diagTilt = Math.atan2(halfSpread * 2, bayH);

    for (let b = 0; b <= bays; b++) {
      const y = yStart + b * bayH;
      const rung = new THREE.Mesh(rungGeo, braceMat);
      rung.rotation.z = Math.PI / 2;
      rung.position.set(0, y, 0);
      group.add(rung);

      if (b < bays) {
        const web = new THREE.Mesh(webGeo, braceMat);
        web.position.set(0, y + bayH * 0.5, 0);
        web.rotation.z = (b % 2 === 0 ? 1 : -1) * diagTilt;
        group.add(web);
      }
    }

    const endEyeGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.052, 12);
    const topEye = new THREE.Mesh(endEyeGeo, pinMat);
    topEye.rotation.z = Math.PI / 2;
    topEye.position.set(0, 0.48, 0);
    group.add(topEye);

    const botEye = new THREE.Mesh(endEyeGeo, pinMat);
    botEye.rotation.z = Math.PI / 2;
    botEye.position.set(0, -0.48, 0);
    group.add(botEye);

    return group;
  }

  function createPinClevis(bracketMat, pinMat) {
    const g = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.16), bracketMat);
    base.position.set(-0.04, 0, 0);
    g.add(base);

    const earGeo = new THREE.BoxGeometry(0.16, 0.13, 0.032);
    const earL = new THREE.Mesh(earGeo, bracketMat);
    earL.position.set(0.03, 0, 0.055);
    earL.castShadow = true;
    g.add(earL);

    const earR = new THREE.Mesh(earGeo, bracketMat);
    earR.position.set(0.03, 0, -0.055);
    earR.castShadow = true;
    g.add(earR);

    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.175, 12), pinMat);
    pin.rotation.x = Math.PI / 2;
    pin.position.set(0.075, 0, 0);
    g.add(pin);

    const capGeo = new THREE.CylinderGeometry(0.033, 0.033, 0.018, 10);
    const capL = new THREE.Mesh(capGeo, bracketMat);
    capL.rotation.x = Math.PI / 2;
    capL.position.set(0.075, 0, 0.088);
    g.add(capL);
    const capR = new THREE.Mesh(capGeo, bracketMat);
    capR.rotation.x = Math.PI / 2;
    capR.position.set(0.075, 0, -0.088);
    g.add(capR);

    return g;
  }

  function createRibbedFootpadPrototype(footMat, rimMat, pinMat) {
    const foot = new THREE.Group();

    const padBase = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.30, 0.042, 24), footMat);
    padBase.position.y = 0.021;
    padBase.castShadow = true;
    padBase.receiveShadow = true;
    foot.add(padBase);

    const outerRim = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.022, 10, 28), rimMat);
    outerRim.rotation.x = Math.PI / 2;
    outerRim.position.y = 0.044;
    outerRim.castShadow = true;
    foot.add(outerRim);

    const midRing = new THREE.Mesh(new THREE.TorusGeometry(0.155, 0.013, 8, 24), rimMat);
    midRing.rotation.x = Math.PI / 2;
    midRing.position.y = 0.044;
    foot.add(midRing);

    const ribGeo = new THREE.BoxGeometry(0.19, 0.034, 0.022);
    for (let r = 0; r < 8; r++) {
      const ang = (r * Math.PI) / 4;
      const rib = new THREE.Mesh(ribGeo, rimMat);
      rib.position.set(Math.cos(ang) * 0.165, 0.046, Math.sin(ang) * 0.165);
      rib.rotation.y = -ang;
      rib.castShadow = true;
      foot.add(rib);
    }

    const hubBoss = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.098, 0.045, 16), rimMat);
    hubBoss.position.y = 0.052;
    foot.add(hubBoss);

    const lugGeo = new THREE.BoxGeometry(0.075, 0.085, 0.024);
    const lugL = new THREE.Mesh(lugGeo, rimMat);
    lugL.position.set(0, 0.092, 0.042);
    foot.add(lugL);
    const lugR = new THREE.Mesh(lugGeo, rimMat);
    lugR.position.set(0, 0.092, -0.042);
    foot.add(lugR);

    const anklePin = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.135, 12), pinMat);
    anklePin.rotation.x = Math.PI / 2;
    anklePin.position.set(0, 0.095, 0);
    foot.add(anklePin);

    return foot;
  }

  function createFramedOctagonDeck(yPos, frameMat, accentMat) {
    const deck = new THREE.Group();
    deck.position.y = yPos;

    const R_out = 1.06;
    const R_in = 0.56;
    const sideLen = 2 * R_out * Math.sin(Math.PI / 8);
    const apothem = R_out * Math.cos(Math.PI / 8);
    const railGeo = new THREE.BoxGeometry(0.085, 0.068, sideLen + 0.03);
    const cornerGeo = new THREE.CylinderGeometry(0.072, 0.072, 0.074, 8);
    const spokeGeo = new THREE.BoxGeometry(R_out - R_in - 0.04, 0.052, 0.055);
    const boltGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.09, 6);

    for (let i = 0; i < 8; i++) {
      const faceAng = (i * Math.PI) / 4;
      const cornerAng = faceAng + Math.PI / 8;

      const rail = new THREE.Mesh(railGeo, frameMat);
      rail.position.set(Math.cos(faceAng) * apothem, 0, Math.sin(faceAng) * apothem);
      rail.rotation.y = -faceAng;
      rail.castShadow = true;
      rail.receiveShadow = true;
      deck.add(rail);

      const cx = Math.cos(cornerAng) * R_out;
      const cz = Math.sin(cornerAng) * R_out;
      const gusset = new THREE.Mesh(cornerGeo, accentMat);
      gusset.position.set(cx, 0, cz);
      gusset.castShadow = true;
      deck.add(gusset);

      const bolt = new THREE.Mesh(boltGeo, frameMat);
      bolt.position.set(cx, 0, cz);
      deck.add(bolt);

      const spoke = new THREE.Mesh(spokeGeo, frameMat);
      const rMid = (R_out + R_in) * 0.5;
      spoke.position.set(Math.cos(cornerAng) * rMid, 0, Math.sin(cornerAng) * rMid);
      spoke.rotation.y = -cornerAng;
      spoke.castShadow = true;
      deck.add(spoke);
    }

    const innerRing = new THREE.Mesh(new THREE.TorusGeometry(R_in, 0.042, 8, 8), accentMat);
    innerRing.rotation.x = Math.PI / 2;
    innerRing.rotation.z = Math.PI / 8;
    innerRing.castShadow = true;
    deck.add(innerRing);

    return deck;
  }

  // =========================================================================
  // 3. ENVIRONMENT BACKDROPS, REFERENCE RULER, SHADOW DECALS & IMPACT CUES
  // =========================================================================
  function buildEnvironment() {
    envTextures = {
      earthSky: createSkyGradientTexture('#081020', '#13223b', '#274060'),
      earthGround: createGroundSurfaceTexture('#1e293b', 'rgba(148,163,184,0.14)', 'rgba(15,23,42,0.22)'),
      moonGround:  createGroundSurfaceTexture('#4b5563', 'rgba(229,231,235,0.16)', 'rgba(17,24,39,0.28)'),
      marsGround:  createGroundSurfaceTexture('#7c3621', 'rgba(251,146,60,0.18)', 'rgba(67,20,7,0.28)')
    };

    // Horizon gradient sky dome (Earth)
    const skyGeo = new THREE.SphereGeometry(155, 24, 16);
    const skyMat = new THREE.MeshBasicMaterial({ map: envTextures.earthSky, side: THREE.BackSide, fog: false });
    skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    // Starfield sky (Moon & Mars black space)
    const starCount = 460;
    const starPos = new Float32Array(starCount * 3);
    let sSeed = 42;
    const srnd = () => { sSeed = (sSeed * 16807) % 2147483647; return (sSeed - 1) / 2147483646; };
    for (let i = 0; i < starCount; i++) {
      const u = srnd() * Math.PI * 2;
      const v = Math.acos(2 * srnd() - 1);
      const r = 122 + srnd() * 22;
      starPos[i * 3]     = r * Math.sin(v) * Math.cos(u);
      starPos[i * 3 + 1] = Math.abs(r * Math.cos(v)) + 3.0; // upper hemisphere
      starPos[i * 3 + 2] = r * Math.sin(v) * Math.sin(u);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    const starMat = new THREE.PointsMaterial({ color: 0xe2e8f0, size: 0.42, transparent: true, opacity: 0.88, fog: false });
    starField = new THREE.Points(starGeo, starMat);
    starField.visible = false;
    scene.add(starField);

    terrainGroup = new THREE.Group();
    scene.add(terrainGroup);

    // Wide landing zone disc (radius = 120 units = 12.0 m at 1:10 scale) for high-drift & steep-slope runs
    const groundGeo = new THREE.CylinderGeometry(120, 120, 0.24, 96);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: envTextures.earthGround,
      roughness: 0.88,
      metalness: 0.08
    });
    groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.position.y = -0.12;
    groundMesh.receiveShadow = true;
    terrainGroup.add(groundMesh);

    // 100 mm grid (1.0 unit spacing across 80x80 units = 8.0 m x 8.0 m landing zone)
    gridHelper = new THREE.GridHelper(80, 80, 0x38bdf8, 0x1e293b);
    gridHelper.position.y = 0.006;
    gridHelper.material.opacity = 0.28;
    gridHelper.material.transparent = true;
    terrainGroup.add(gridHelper);

    // Subtle 100 mm scale bar markers placed on open front-right ground (+X, +Z)
    // completely clear of leg L4 (+X, -Z), all 4 footpads, and the bottom-left HUD
    scaleMarkersGroup = new THREE.Group();
    const tickMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.55 });
    const barMesh = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.008, 0.03), tickMat);
    barMesh.position.set(4.4, 0.012, 2.2);
    scaleMarkersGroup.add(barMesh);
    for (let mIdx = 0; mIdx <= 3; mIdx++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.01, 0.16), tickMat);
      tick.position.set(2.9 + mIdx * 1.0, 0.013, 2.2);
      scaleMarkersGroup.add(tick);
    }
    const scaleLblTex = createTextSpriteTexture('100 mm / grid', '#cbd5e1');
    const scaleLbl = new THREE.Sprite(new THREE.SpriteMaterial({ map: scaleLblTex, transparent: true, opacity: 0.78, depthWrite: false }));
    scaleLbl.scale.set(1.45, 0.36, 1);
    scaleLbl.position.set(4.4, 0.28, 2.45);
    scaleMarkersGroup.add(scaleLbl);
    terrainGroup.add(scaleMarkersGroup);

    const ringGeo = new THREE.RingGeometry(4.2, 4.32, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.35
    });
    padRing = new THREE.Mesh(ringGeo, ringMat);
    padRing.rotation.x = -Math.PI / 2;
    padRing.position.y = 0.012;
    terrainGroup.add(padRing);

    slopeArrowGroup = new THREE.Group();
    const arrowMat = new THREE.MeshBasicMaterial({
      color: 0xc084fc,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.65
    });
    for (let k = -1; k <= 1; k++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.65, 3), arrowMat);
      cone.rotation.z = -Math.PI / 2;
      cone.position.set(3.4 + k * 0.9, 0.03, 0);
      slopeArrowGroup.add(cone);
    }
    slopeArrowGroup.visible = false;
    terrainGroup.add(slopeArrowGroup);

    // Per-pad soft contact shadow decals, touchdown glow rings, expanding ripple rings & dust puffs
    const shadowTex = createRadialShadowTexture();
    const shadowGeo = new THREE.PlaneGeometry(1.15, 1.15);
    const cRingGeo = new THREE.RingGeometry(0.28, 0.44, 32);
    const rippleGeo = new THREE.RingGeometry(0.32, 0.40, 36);
    const puffGeo = new THREE.SphereGeometry(0.085, 8, 6);

    contactRings = [];
    shadowDecals = [];
    rippleRings = [];
    dustPuffGroups = [];

    for (let i = 0; i < 4; i++) {
      const sMat = new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.5,
        depthWrite: false
      });
      const sMesh = new THREE.Mesh(shadowGeo, sMat);
      sMesh.rotation.x = -Math.PI / 2;
      sMesh.position.y = 0.010;
      terrainGroup.add(sMesh);
      shadowDecals.push(sMesh);

      const cRingMat = new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(cRingGeo, cRingMat);
      mesh.rotation.x = -Math.PI / 2;
      mesh.position.y = 0.018;
      terrainGroup.add(mesh);
      contactRings.push(mesh);

      const rMat = new THREE.MeshBasicMaterial({
        color: 0x7dd3fc,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.0,
        depthWrite: false
      });
      const rMesh = new THREE.Mesh(rippleGeo, rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = 0.022;
      terrainGroup.add(rMesh);
      rippleRings.push(rMesh);

      const puffGrp = new THREE.Group();
      const puffs = [];
      for (let p = 0; p < 6; p++) {
        const ang = (p / 6) * Math.PI * 2 + i * 0.4;
        const pMat = new THREE.MeshBasicMaterial({
          color: 0x94a3b8,
          transparent: true,
          opacity: 0.0,
          depthWrite: false
        });
        const pm = new THREE.Mesh(puffGeo, pMat);
        puffGrp.add(pm);
        puffs.push({ mesh: pm, ang, rise: 0.45 + (p % 3) * 0.18, spread: 0.85 + (p % 2) * 0.25 });
      }
      puffGrp.userData.puffs = puffs;
      terrainGroup.add(puffGrp);
      dustPuffGroups.push(puffGrp);
    }

    // High-contrast Explain-Mode highlight ring (pops cleanly even on dark Moon sky)
    highlightRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.036, 12, 36),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92, depthTest: false })
    );
    highlightRing.renderOrder = 10;
    highlightRing.visible = false;
    scene.add(highlightRing);

    // Faint vertical drop-height reference ruler (fades out cleanly after touchdown)
    dropRulerGroup = new THREE.Group();
    dropRulerMat = new THREE.LineBasicMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.55 });
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(0, 3.0, 0)
    ]);
    dropRulerLine = new THREE.Line(lineGeo, dropRulerMat);
    dropRulerGroup.add(dropRulerLine);

    const tickGeoH = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-0.18, 0, 0),
      new THREE.Vector3(0.18, 0, 0)
    ]);
    dropRulerBotTick = new THREE.Line(tickGeoH, dropRulerMat);
    dropRulerTopTick = new THREE.Line(tickGeoH, dropRulerMat);
    dropRulerTopTick.position.y = 3.0;
    dropRulerGroup.add(dropRulerBotTick, dropRulerTopTick);

    const spMat = new THREE.SpriteMaterial({
      map: createTextSpriteTexture('H = 0.30 m', '#7dd3fc'),
      transparent: true,
      opacity: 0.85,
      depthWrite: false
    });
    dropRulerSprite = new THREE.Sprite(spMat);
    dropRulerSprite.scale.set(1.5, 0.38, 1);
    dropRulerSprite.position.set(-0.92, 1.5, 0);
    dropRulerGroup.add(dropRulerSprite);
    dropRulerGroup.position.set(-2.35, 0, 0);
    terrainGroup.add(dropRulerGroup);
  }

  function buildLander() {
    landerRoot = new THREE.Group();
    scene.add(landerRoot);

    const plateMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.72, roughness: 0.28 });
    const darkMetalMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.38 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.92, roughness: 0.12 });
    const pinSteelMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.95, roughness: 0.14 });
    const carbonMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.4, roughness: 0.5 });
    const latticeWebMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.55, roughness: 0.4 });
    const goldFoilMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.28 });
    const footMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.48, roughness: 0.52 });
    const footRimMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.68, roughness: 0.34 });

    capNormalMat = darkMetalMat;
    capAlertMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, metalness: 0.4, roughness: 0.3, emissive: 0xbe123c, emissiveIntensity: 0.55 });
    beaconOkMat = new THREE.MeshStandardMaterial({ color: 0x34d399, emissive: 0x059669, emissiveIntensity: 0.45, roughness: 0.25 });
    beaconAlertMat = new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 1.1, roughness: 0.25 });

    chassisGroup = new THREE.Group();
    landerRoot.add(chassisGroup);

    chassisGroup.add(createFramedOctagonDeck(0.30, plateMat, darkMetalMat));
    chassisGroup.add(createFramedOctagonDeck(-0.30, plateMat, darkMetalMat));

    const postGeo = new THREE.CylinderGeometry(0.042, 0.042, 0.62, 8);
    const R_post = 1.00;
    const sideSpan = 2 * R_post * Math.sin(Math.PI / 8);
    const braceLen = Math.hypot(sideSpan, 0.56);
    const sideBraceGeo = new THREE.CylinderGeometry(0.016, 0.016, braceLen, 6);
    const sideBraceTilt = Math.atan2(sideSpan, 0.56);

    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      const post = new THREE.Mesh(postGeo, chromeMat);
      post.position.set(Math.cos(a) * R_post, 0, Math.sin(a) * R_post);
      post.castShadow = true;
      chassisGroup.add(post);

      const faceAng = (i * Math.PI) / 4;
      const ap = R_post * Math.cos(Math.PI / 8);
      const brace = new THREE.Mesh(sideBraceGeo, darkMetalMat);
      brace.position.set(Math.cos(faceAng) * ap, 0, Math.sin(faceAng) * ap);
      brace.rotation.order = 'YXZ';
      brace.rotation.y = -faceAng;
      brace.rotation.x = (i % 2 === 0 ? 1 : -1) * sideBraceTilt;
      chassisGroup.add(brace);
    }

    const ballast = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.50, 0.52, 24), goldFoilMat);
    ballast.castShadow = true;
    chassisGroup.add(ballast);

    const bridgeGeo = new THREE.BoxGeometry(0.95, 0.03, 0.14);
    const bridgeA = new THREE.Mesh(bridgeGeo, plateMat);
    bridgeA.position.y = 0.335;
    chassisGroup.add(bridgeA);
    const bridgeB = new THREE.Mesh(bridgeGeo, plateMat);
    bridgeB.position.y = 0.335;
    bridgeB.rotation.y = Math.PI / 2;
    chassisGroup.add(bridgeB);

    capMesh = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.42), capNormalMat);
    capMesh.position.y = 0.40;
    capMesh.castShadow = true;
    chassisGroup.add(capMesh);

    payloadBeaconMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.055, 16), beaconOkMat);
    payloadBeaconMesh.position.y = 0.48;
    chassisGroup.add(payloadBeaconMesh);

    velArrowMesh = new THREE.ArrowHelper(
      new THREE.Vector3(1, 0, 0),
      new THREE.Vector3(0, 0, 0),
      1.2,
      0xc084fc,
      0.35,
      0.22
    );
    velArrowMesh.visible = false;
    landerRoot.add(velArrowMesh);

    const barrelGeo = new THREE.CylinderGeometry(0.095, 0.095, 1.15, 16);
    const pistonGeo = new THREE.CylinderGeometry(0.055, 0.055, 1.25, 16);
    const springGeo = createHelicalSpringGeometry(0.14, 1.0, 9, 0.022);
    const latticeProto = createLatticeStrutPrototype(carbonMat, latticeWebMat, pinSteelMat);
    const footGroupProto = createRibbedFootpadPrototype(footMat, footRimMat, pinSteelMat);

    const collarSleeveGeo = new THREE.CylinderGeometry(0.138, 0.138, 0.15, 16);
    const collarRingGeo = new THREE.TorusGeometry(0.142, 0.02, 8, 20);
    const collarPinGeo = new THREE.CylinderGeometry(0.024, 0.024, 0.38, 12);

    legs = [];
    forceArrowsFn = [];
    forceArrowsFt = [];
    legLabels = [];
    strokeGauges = [];

    // D3: Centre-of-mass trajectory trail & translucent Ghost Lander at peak compression/G
    const trailGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0.01, 0)]);
    const trailMat = new THREE.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.65 });
    comTrailLine = new THREE.Line(trailGeo, trailMat);
    comTrailLine.frustumCulled = false;
    landerRoot.add(comTrailLine);

    ghostGroup = new THREE.Group();
    const ghostMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, wireframe: true, transparent: true, opacity: 0.28 });
    const ghostBody = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.62, 8), ghostMat);
    ghostGroup.add(ghostBody);
    ghostGroup.visible = false;
    landerRoot.add(ghostGroup);

    const gaugeBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, transparent: true, opacity: 0.75, depthWrite: false });

    for (let i = 0; i < 4; i++) {
      const phi = Math.PI / 4 + (i * Math.PI) / 2;
      const cosP = Math.cos(phi), sinP = Math.sin(phi);

      const pTopLocal = new THREE.Vector3(cosP * 1.02, 0.30, sinP * 1.02);
      const phiL = phi - 0.56;
      const phiR = phi + 0.56;
      const pLowLLocal = new THREE.Vector3(Math.cos(phiL) * 1.00, -0.30, Math.sin(phiL) * 1.00);
      const pLowRLocal = new THREE.Vector3(Math.cos(phiR) * 1.00, -0.30, Math.sin(phiR) * 1.00);

      // Offset clevis brackets inward by 0.075 so each steel clevis pin sits strictly on pTopLocal / pLowLocal
      const upClevis = createPinClevis(darkMetalMat, pinSteelMat);
      upClevis.position.set(cosP * 0.945, 0.30, sinP * 0.945);
      upClevis.rotation.y = -phi;
      chassisGroup.add(upClevis);

      const lowClevisL = createPinClevis(darkMetalMat, pinSteelMat);
      lowClevisL.position.set(Math.cos(phiL) * 0.925, -0.30, Math.sin(phiL) * 0.925);
      lowClevisL.rotation.y = -phiL;
      chassisGroup.add(lowClevisL);

      const lowClevisR = createPinClevis(darkMetalMat, pinSteelMat);
      lowClevisR.position.set(Math.cos(phiR) * 0.925, -0.30, Math.sin(phiR) * 0.925);
      lowClevisR.rotation.y = -phiR;
      chassisGroup.add(lowClevisR);

      const barrel = new THREE.Group();
      const barrelTube = new THREE.Mesh(barrelGeo, darkMetalMat);
      barrelTube.castShadow = true;
      barrel.add(barrelTube);
      // Upper spring seat flange coaxially mounted on the barrel near the clevis
      const seatFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.045, 16), plateMat);
      seatFlange.position.y = -0.44;
      barrel.add(seatFlange);
      landerRoot.add(barrel);

      const piston = new THREE.Mesh(pistonGeo, chromeMat);
      piston.castShadow = true;
      landerRoot.add(piston);

      const collar = new THREE.Group();
      const collarSleeve = new THREE.Mesh(collarSleeveGeo, plateMat);
      collarSleeve.castShadow = true;
      collar.add(collarSleeve);
      const lowerSpringSeat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.036, 16), plateMat);
      lowerSpringSeat.position.y = -0.07;
      collar.add(lowerSpringSeat);
      const collarRing = new THREE.Mesh(collarRingGeo, darkMetalMat);
      collarRing.rotation.x = Math.PI / 2;
      collar.add(collarRing);
      const collarPin = new THREE.Mesh(collarPinGeo, pinSteelMat);
      collarPin.rotation.z = Math.PI / 2;
      collar.add(collarPin);
      landerRoot.add(collar);

      // Per-leg spring material for continuous cyan -> amber -> red stress glow
      const springMat = new THREE.MeshStandardMaterial({
        color: 0x38bdf8,
        emissive: 0x0c4a6e,
        emissiveIntensity: 0.25,
        metalness: 0.5,
        roughness: 0.25
      });
      const spring = new THREE.Mesh(springGeo, springMat);
      spring.castShadow = true;
      landerRoot.add(spring);

      const diagL = latticeProto.clone();
      landerRoot.add(diagL);

      const diagR = latticeProto.clone();
      landerRoot.add(diagR);

      const footpad = footGroupProto.clone();
      footpad.rotation.order = 'ZYX';
      landerRoot.add(footpad);

      // Live 3D footpad force arrows (F_n sky-cyan, F_t emerald)
      const arrFn = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 1.0, 0x38bdf8, 0.24, 0.14);
      arrFn.visible = false;
      landerRoot.add(arrFn);
      forceArrowsFn.push(arrFn);

      const arrFt = new THREE.ArrowHelper(new THREE.Vector3(1, 0, 0), new THREE.Vector3(), 1.0, 0x34d399, 0.22, 0.13);
      arrFt.visible = false;
      landerRoot.add(arrFt);
      forceArrowsFt.push(arrFt);

      // D2: High-contrast 3D Leg number badge (L1..L4) & per-leg stroke gauge bar
      const lblTex = createLegBadgeTexture(`L${i + 1}`);
      const lblSprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: lblTex, transparent: true, opacity: 0.96, depthTest: false, depthWrite: false }));
      lblSprite.scale.set(0.56, 0.42, 1);
      lblSprite.renderOrder = 8;
      landerRoot.add(lblSprite);
      legLabels.push(lblSprite);

      const gGrp = new THREE.Group();
      const gBg = new THREE.Mesh(new THREE.PlaneGeometry(0.10, 0.56), gaugeBgMat);
      gGrp.add(gBg);
      const gFillMat = new THREE.MeshBasicMaterial({ color: 0x34d399, side: THREE.DoubleSide, depthWrite: false });
      const gFill = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.50), gFillMat);
      gFill.position.z = 0.005;
      gGrp.add(gFill);
      gGrp.userData = { fill: gFill, mat: gFillMat };
      landerRoot.add(gGrp);
      strokeGauges.push(gGrp);

      legs.push({
        phi, pTopLocal, pLowLLocal, pLowRLocal,
        barrel, piston, collar, spring, springMat, diagL, diagR, footpad
      });
    }
  }

  function alignBetween(mesh, ptA, ptB, scaleYToDist = false) {
    _vStrut.subVectors(ptB, ptA);
    const dist = _vStrut.length();
    _vMid.addVectors(ptA, ptB).multiplyScalar(0.5);
    mesh.position.copy(_vMid);
    if (dist > 0.0001) {
      _quat.setFromUnitVectors(_up, _vStrut.divideScalar(dist));
      mesh.quaternion.copy(_quat);
    }
    if (scaleYToDist) {
      mesh.scale.set(1, Math.max(0.05, dist), 1);
    }
  }

  function localToWorldXY(outVec, localPt, cx, cy, cosP, sinP) {
    outVec.set(
      cx + localPt.x * cosP + localPt.y * sinP,
      cy - localPt.x * sinP + localPt.y * cosP,
      localPt.z
    );
    return outVec;
  }

  function initThree(container, envName) {
    if (typeof THREE === 'undefined') {
      container.innerHTML = '<div class="w-full h-full flex items-center justify-center p-6 text-center text-xs text-amber-300 font-mono-tech">3D WebGL library (Three.js CDN) could not load. Check internet connection — 2D telemetry, physics, FBD &amp; energy remain active.</div>';
      return false;
    }

    _vTop = new THREE.Vector3();
    _vLowL = new THREE.Vector3();
    _vLowR = new THREE.Vector3();
    _vFoot = new THREE.Vector3();
    _vFootHub = new THREE.Vector3();
    _vStrut = new THREE.Vector3();
    _vStrutDir = new THREE.Vector3();
    _vTmpA = new THREE.Vector3();
    _vTmpB = new THREE.Vector3();
    _vMid = new THREE.Vector3();
    _up = new THREE.Vector3(0, 1, 0);
    _quat = new THREE.Quaternion();
    _quatStrut = new THREE.Quaternion();
    _vNormDir = new THREE.Vector3(0, 1, 0);
    _vTanDir = new THREE.Vector3(1, 0, 0);
    _cCyan = new THREE.Color(0x38bdf8);
    _cAmber = new THREE.Color(0xf59e0b);
    _cRed = new THREE.Color(0xf43f5e);
    _cTmp = new THREE.Color();
    _eTmp = new THREE.Color();
    _invCamQ = new THREE.Quaternion();
    _axVec = new THREE.Vector3();
    _ndcTmp = new THREE.Vector3();

    axisTriadCanvas = document.getElementById('vpAxisTriad');

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1528);
    scene.fog = new THREE.FogExp2(0x16243a, 0.022);

    camera = new THREE.PerspectiveCamera(42, w / h, 0.1, 320);
    camera.position.set(8.6, 5.5, 9.2);

    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    // D6: Physically-based sRGB output, ACES Filmic tone mapping & procedural PMREM environment map
    if (THREE.sRGBEncoding !== undefined) renderer.outputEncoding = THREE.sRGBEncoding;
    if (THREE.ACESFilmicToneMapping !== undefined) {
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.12;
    }
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    if (typeof THREE.PMREMGenerator !== 'undefined') {
      try {
        const pmrem = new THREE.PMREMGenerator(renderer);
        const envScene = new THREE.Scene();
        envScene.background = new THREE.Color(0x0f172a);
        const panelTop = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), new THREE.MeshBasicMaterial({ color: 0xe2e8f0, side: THREE.DoubleSide }));
        panelTop.position.set(0, 8, 0); panelTop.rotation.x = Math.PI / 2; envScene.add(panelTop);
        const panelRim = new THREE.Mesh(new THREE.PlaneGeometry(14, 8), new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }));
        panelRim.position.set(-8, 2, -6); panelRim.lookAt(0, 0, 0); envScene.add(panelRim);
        const panelWarm = new THREE.Mesh(new THREE.PlaneGeometry(12, 8), new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }));
        panelWarm.position.set(8, 2, 6); panelWarm.lookAt(0, 0, 0); envScene.add(panelWarm);
        scene.environment = pmrem.fromScene(envScene, 0.04).texture;
        pmrem.dispose();
      } catch (_) {}
    }

    // F7: WebGL context loss / restoration handling
    renderer.domElement.addEventListener('webglcontextlost', e => {
      e.preventDefault();
      contextLost = true;
    }, false);
    renderer.domElement.addEventListener('webglcontextrestored', () => {
      contextLost = false;
      needsRender = true;
    }, false);
    // D8: Double-click resets camera smoothly to isometric
    renderer.domElement.addEventListener('dblclick', () => setCamera('iso'));

    if (typeof THREE.OrbitControls !== 'undefined') {
      controls = new THREE.OrbitControls(camera, renderer.domElement);
      controls.enableDamping = true;
      controls.dampingFactor = 0.06;
      controls.target.set(0, 1.85, 0);
      controls.maxPolarAngle = Math.PI / 2 + 0.35;
      controls.minDistance = 2.0;
      controls.maxDistance = 36.0;
      controls.addEventListener('change', () => { needsRender = true; });
    }

    ambientLight = new THREE.AmbientLight(0xbcd4f5, 0.58);
    scene.add(ambientLight);

    dirLight = new THREE.DirectionalLight(0xffffff, 1.15);
    dirLight.position.set(9, 16, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.width = 2048;
    dirLight.shadow.mapSize.height = 2048;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 56;
    const d = 18;
    dirLight.shadow.camera.left = -d;
    dirLight.shadow.camera.right = d;
    dirLight.shadow.camera.top = d;
    dirLight.shadow.camera.bottom = -d;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    rimLight = new THREE.DirectionalLight(0x38bdf8, 0.52);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    buildEnvironment();
    buildLander();
    applyEnvironmentTheme(envName || 'earth');
    threeReady = true;
    return true;
  }

  function updateTerrainGeometry(slopeDeg) {
    if (!terrainGroup) return;
    const slopeRad = P.degToRad(slopeDeg);
    terrainGroup.rotation.z = -slopeRad;
    if (slopeArrowGroup) {
      slopeArrowGroup.visible = slopeDeg > 0.5;
    }
  }

  function updateDropRuler(H, frameT, simFallTime) {
    if (!dropRulerGroup || !dropRulerLine) return;
    const hUnits = Math.max(0.3, H * P.SCALE);
    if (Math.abs(H - lastRulerH) > 1e-4) {
      lastRulerH = H;
      const posAttr = dropRulerLine.geometry.getAttribute('position');
      posAttr.setXYZ(1, 0, hUnits, 0);
      posAttr.needsUpdate = true;
      dropRulerTopTick.position.y = hUnits;
      dropRulerSprite.position.y = hUnits * 0.5;
      if (dropRulerSprite.material.map) dropRulerSprite.material.map.dispose();
      dropRulerSprite.material.map = createTextSpriteTexture(`H = ${H.toFixed(2)} m`, '#7dd3fc');
      dropRulerSprite.material.needsUpdate = true;
    }
    // Fade ruler out smoothly over 0.25 s after touchdown
    const postTd = frameT - simFallTime;
    const fade = postTd <= 0 ? 1.0 : Math.max(0.0, 1.0 - postTd / 0.25);
    dropRulerGroup.visible = fade > 0.02;
    dropRulerMat.opacity = 0.55 * fade;
    dropRulerSprite.material.opacity = 0.85 * fade;
  }

  function updateLanderPose(frame, params, simFallTime, simError, legTouchTimes) {
    if (!threeReady || !frame) return;
    const theta = P.degToRad(params.thetaDeg);
    const slope = P.degToRad(params.slopeDeg);
    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    const cosS = Math.cos(slope), sinS = Math.sin(slope);
    const cosP = Math.cos(frame.pitch), sinP = Math.sin(frame.pitch);
    const cx = frame.xc * P.SCALE;
    const cy = frame.yc * P.SCALE;

    chassisGroup.position.set(cx, cy, 0);
    chassisGroup.rotation.set(0, 0, -frame.pitch);

    const gExceededNow = !simError && frame.gLoad > params.gLimit;
    if (payloadBeaconMesh) payloadBeaconMesh.material = gExceededNow ? beaconAlertMat : beaconOkMat;
    capMesh.material = (!simError && (gExceededNow || frame.chassisHit)) ? capAlertMat : capNormalMat;

    if (params.vx0 > 0.05 && frame.t < simFallTime && !simError) {
      velArrowMesh.visible = true;
      velArrowMesh.position.set(cx + 0.8 * cosP, cy + 0.65, 0);
      velArrowMesh.setLength(0.7 + params.vx0 * 0.65, 0.3, 0.2);
    } else {
      velArrowMesh.visible = false;
    }

    updateDropRuler(params.H, frame.t, simFallTime);

    _vNormDir.set(sinS, cosS, 0).normalize();
    const ftTotal = frame.Ft_tot || 0;
    const fnTotal = Math.max(0.01, frame.Fn_tot || 0);
    const ftSign = ftTotal >= 0 ? 1 : -1;
    _vTanDir.set(cosS * ftSign, -sinS * ftSign, 0).normalize();

    const footRadiusU = 1.02 + P.L0 * sinT;
    const yFoot0LocalU = 0.30 - P.L0 * cosT - 0.09;
    const dtImpact = frame.t - simFallTime;
    const vImpScale = Math.min(1.6, Math.max(0.4, Math.sqrt(2 * params.g * params.H) / 2.4));

    for (let i = 0; i < 4; i++) {
      const leg = legs[i];
      const cosPhi = Math.cos(leg.phi), sinPhi = Math.sin(leg.phi);

      localToWorldXY(_vTop, leg.pTopLocal, cx, cy, cosP, sinP);
      localToWorldXY(_vLowL, leg.pLowLLocal, cx, cy, cosP, sinP);
      localToWorldXY(_vLowR, leg.pLowRLocal, cx, cy, cosP, sinP);

      const fxL = footRadiusU * cosPhi;
      const fyL = yFoot0LocalU;
      const fzL = footRadiusU * sinPhi;
      const fx0 = cx + fxL * cosP + fyL * sinP;
      const fy0 = cy - fxL * sinP + fyL * cosP;

      const penM = frame.legPen[i];
      const sinkM = frame.legSink ? frame.legSink[i] : 0;
      const strokeM = frame.legStroke ? frame.legStroke[i] : Math.max(0, penM);
      const Fn = frame.legFn[i];

      if (penM > 0) {
        const penU = Math.min(Math.max(0, penM - sinkM) * P.SCALE, 1.60);
        _vFoot.set(fx0 + penU * sinS, fy0 + penU * cosS, fzL);
        _vFootHub.set(_vFoot.x + 0.09 * sinS, _vFoot.y + 0.09 * cosS, fzL);
        leg.footpad.position.copy(_vFoot);
        leg.footpad.rotation.set(0, -leg.phi, -slope);
      } else {
        _vFoot.set(fx0, fy0, fzL);
        _vFootHub.set(_vFoot.x + 0.09 * sinP, _vFoot.y + 0.09 * cosP, fzL);
        leg.footpad.position.copy(_vFoot);
        leg.footpad.rotation.set(0, -leg.phi, -frame.pitch);
      }

      // Exact 3D strut axis from upper clevis to footpad hub
      _vStrutDir.subVectors(_vFootHub, _vTop);
      const currLen = Math.max(0.5, _vStrutDir.length());
      _vStrutDir.divideScalar(currLen);
      _quatStrut.setFromUnitVectors(_up, _vStrutDir);

      _vTmpA.copy(_vTop).addScaledVector(_vStrutDir, 0.58);
      leg.barrel.position.copy(_vTmpA);
      leg.barrel.quaternion.copy(_quatStrut);

      _vTmpA.copy(_vFootHub).addScaledVector(_vStrutDir, -0.62);
      leg.piston.position.copy(_vTmpA);
      leg.piston.quaternion.copy(_quatStrut);

      // 1. Concentric helical coil spring seated coaxially from upper barrel flange (0.14) to lower collar seat (currLen - 0.48)
      const springStart = 0.14;
      const springEnd = Math.max(springStart + 0.16, currLen - 0.48);
      const springLen = springEnd - springStart;
      _vMid.copy(_vTop).addScaledVector(_vStrutDir, (springStart + springEnd) * 0.5);
      leg.spring.position.copy(_vMid);
      leg.spring.quaternion.copy(_quatStrut);
      leg.spring.scale.set(1, springLen, 1);

      // 2b. Continuous emissive color shift (cyan -> amber -> red) based on stroke & G-load stress
      const strokeStress = (strokeM * 1000.0) / P.MAX_STROKE_MM;
      const gStress = frame.gLoad / Math.max(1.0, params.gLimit);
      const stress = Math.min(1.0, Math.max(0.0, Math.max(strokeStress, gStress * 0.92)));
      if (stress < 0.65) {
        const u = stress / 0.65;
        _cTmp.copy(_cCyan).lerp(_cAmber, u);
        _eTmp.setHex(0x0c4a6e).lerp(_cAmber, u * 0.65);
        leg.springMat.emissiveIntensity = 0.22 + u * 0.35;
      } else {
        const u = (stress - 0.65) / 0.35;
        _cTmp.copy(_cAmber).lerp(_cRed, u);
        _eTmp.copy(_cAmber).lerp(_cRed, u);
        leg.springMat.emissiveIntensity = 0.57 + u * 0.55;
      }
      leg.springMat.color.copy(_cTmp);
      leg.springMat.emissive.copy(_eTmp);

      // High-contrast Explain-Mode highlight boost on active part
      if (highlightMode === 'spring' || highlightMode === 'leg') {
        leg.springMat.emissive.setHex(0x38bdf8);
        leg.springMat.emissiveIntensity = 1.15;
      } else if (highlightMode === 'damper') {
        leg.springMat.emissive.setHex(0xc084fc);
        leg.springMat.emissiveIntensity = 0.95;
      }

      if (i === 0 && highlightRing) {
        if (!highlightMode || highlightMode === 'none' || highlightMode === 'all') {
          highlightRing.visible = false;
        } else {
          highlightRing.visible = true;
          if (highlightMode === 'footpad') {
            highlightRing.position.copy(_vFoot).add(new THREE.Vector3(0, 0.08, 0));
            highlightRing.rotation.set(Math.PI / 2, 0, 0);
            highlightRing.scale.set(1.05, 1.05, 1.05);
            highlightRing.material.color.setHex(0x34d399);
          } else if (highlightMode === 'spring' || highlightMode === 'leg') {
            highlightRing.position.copy(_vMid);
            highlightRing.quaternion.copy(_quatStrut);
            highlightRing.rotateX(Math.PI / 2);
            highlightRing.scale.set(0.75, 0.75, 0.75);
            highlightRing.material.color.setHex(0x38bdf8);
          } else if (highlightMode === 'damper') {
            highlightRing.position.copy(_vTop).addScaledVector(_vStrutDir, 0.58);
            highlightRing.quaternion.copy(_quatStrut);
            highlightRing.rotateX(Math.PI / 2);
            highlightRing.scale.set(0.72, 0.72, 0.72);
            highlightRing.material.color.setHex(0xc084fc);
          } else if (highlightMode === 'body') {
            highlightRing.position.set(cx, cy, 0);
            highlightRing.rotation.set(Math.PI / 2, 0, -frame.pitch);
            highlightRing.scale.set(2.55, 2.55, 2.55);
            highlightRing.material.color.setHex(0xf59e0b);
          }
        }
      }

      _vTmpB.copy(_vFootHub).addScaledVector(_vStrutDir, -0.42);
      leg.collar.position.copy(_vTmpB);
      leg.collar.quaternion.copy(_quatStrut);

      alignBetween(leg.diagL, _vLowL, _vTmpB, true);
      alignBetween(leg.diagR, _vLowR, _vTmpB, true);

      // Ground-plane projection X along terrain local axis
      const sLocalX = _vFoot.x * cosS - _vFoot.y * sinS;

      // 1b. Soft radial contact shadow decal beneath each footpad
      const shadow = shadowDecals[i];
      const heightM = Math.max(0.0, -penM);
      const hFade = Math.max(0.0, 1.0 - heightM / 0.65);
      shadow.position.set(sLocalX, 0.010, fzL);
      shadow.material.opacity = 0.62 * hFade * hFade;
      const shScale = 0.78 + (1.0 - hFade) * 0.95;
      shadow.scale.set(shScale, shScale, 1);

      // D2: Per-leg label (offset cleanly outside footpad rim; hidden if clipped near viewport edges)
      if (legLabels[i]) {
        legLabels[i].position.set(_vFoot.x + cosPhi * 0.46, _vFoot.y + 0.44, _vFoot.z + sinPhi * 0.46);
        let inFrame = true;
        if (camera && _ndcTmp) {
          _ndcTmp.copy(legLabels[i].position).project(camera);
          inFrame = Math.abs(_ndcTmp.x) <= 0.88 && Math.abs(_ndcTmp.y) <= 0.86 && _ndcTmp.z >= -1 && _ndcTmp.z <= 1;
        }
        legLabels[i].visible = showLegLabels && inFrame;
      }
      if (strokeGauges[i]) {
        const gGrp = strokeGauges[i];
        const frac = Math.min(1.0, Math.max(0.02, (strokeM * 1000.0) / P.MAX_STROKE_MM));
        gGrp.visible = !simError && penM > 0;
        gGrp.position.set(_vMid.x + cosPhi * 0.34, _vMid.y, _vMid.z + sinPhi * 0.34);
        if (camera) gGrp.quaternion.copy(camera.quaternion);
        const fill = gGrp.userData.fill;
        fill.scale.y = frac;
        fill.position.y = -0.25 * (1.0 - frac);
        const colHex = frac < 0.60 ? 0x34d399 : (frac < 0.92 ? 0xf59e0b : 0xf43f5e);
        gGrp.userData.mat.color.setHex(colHex);
      }

      // Touchdown glow ring
      const ring = contactRings[i];
      ring.position.set(sLocalX, 0.018, fzL);
      if (penM > 0 && Fn > 0.1) {
        const intensity = Math.min(1.0, Fn / (params.m * 9.81 * 1.5));
        ring.material.opacity = 0.20 + intensity * 0.70;
        const sc = 1.0 + intensity * 0.50;
        ring.scale.set(sc, sc, 1);
      } else {
        ring.material.opacity = 0.0;
      }

      // 2a. Live scaled 3D force vector arrows (F_n & F_t) at each footpad
      const arrFn = forceArrowsFn[i];
      const arrFt = forceArrowsFt[i];
      if (showForceArrows && !simError && penM > 0 && Fn > 0.2) {
        arrFn.visible = true;
        arrFn.position.copy(_vFoot);
        arrFn.setDirection(_vNormDir);
        const fnLen = Math.min(2.6, 0.35 + 0.55 * Math.sqrt(Fn / Math.max(1.0, params.m * 2.5)));
        arrFn.setLength(fnLen, Math.min(0.28, fnLen * 0.32), 0.13);

        const ftLeg = Math.abs(ftTotal) * (Fn / fnTotal);
        if (ftLeg > 0.15) {
          arrFt.visible = true;
          arrFt.position.copy(_vFoot).addScaledVector(_vNormDir, 0.06);
          arrFt.setDirection(_vTanDir);
          const ftLen = Math.min(2.0, 0.30 + 0.50 * Math.sqrt(ftLeg / Math.max(1.0, params.m * 2.5)));
          arrFt.setLength(ftLen, Math.min(0.24, ftLen * 0.34), 0.12);
        } else {
          arrFt.visible = false;
        }
      } else {
        arrFn.visible = false;
        arrFt.visible = false;
      }

      // 2c. Scrub-safe per-leg expanding touchdown ripple ring & subtle dust puff burst
      const hasLegTimes = Array.isArray(legTouchTimes);
      const dtImpactLeg = hasLegTimes
        ? (legTouchTimes[i] != null ? frame.t - legTouchTimes[i] : -1)
        : dtImpact;
      const ripple = rippleRings[i];
      ripple.position.set(sLocalX, 0.022, fzL);
      if (!simError && dtImpactLeg >= 0 && dtImpactLeg <= 0.38) {
        const u = dtImpactLeg / 0.38;
        const scR = 0.9 + u * 2.2 * vImpScale;
        ripple.scale.set(scR, scR, 1);
        ripple.material.opacity = (1.0 - u) * (1.0 - u) * 0.65;
      } else {
        ripple.material.opacity = 0.0;
      }

      const puffGrp = dustPuffGroups[i];
      puffGrp.position.set(sLocalX, 0.03, fzL);
      const puffs = puffGrp.userData.puffs;
      if (!simError && dtImpactLeg >= 0 && dtImpactLeg <= 0.48) {
        const u = dtImpactLeg / 0.48;
        const ease = 1.0 - Math.pow(1.0 - u, 2.2);
        const op = Math.sin(u * Math.PI) * 0.42 * Math.min(1.2, vImpScale);
        for (let p = 0; p < puffs.length; p++) {
          const pf = puffs[p];
          const rad = (0.28 + ease * 0.78 * pf.spread) * vImpScale;
          pf.mesh.position.set(Math.cos(pf.ang) * rad, 0.04 + ease * 0.28 * pf.rise * vImpScale, Math.sin(pf.ang) * rad);
          const pSc = 0.65 + ease * 1.35;
          pf.mesh.scale.set(pSc, pSc * 0.65, pSc);
          pf.mesh.material.opacity = Math.min(0.75, op);
        }
      } else {
        for (let p = 0; p < puffs.length; p++) puffs[p].mesh.material.opacity = 0.0;
      }
    }

    // D8: Follow mode gently tracks lander horizontal/vertical motion
    if (followLander && controls && !camTween) {
      controls.target.x += (cx - controls.target.x) * 0.12;
      controls.target.y += (Math.max(0.8, cy) - controls.target.y) * 0.10;
    }

    needsRender = true;
  }

  function updateTrajectoryAndGhost(simData, peakFrame, currentT) {
    if (!threeReady) return;
    if (comTrailLine && simData && simData.length > 1) {
      const pts = [];
      for (let i = 0; i < simData.length; i += 2) {
        const f = simData[i];
        if (f.t > currentT + 0.004) break;
        pts.push(new THREE.Vector3(f.xc * P.SCALE, f.yc * P.SCALE, 0));
      }
      if (pts.length >= 2) {
        comTrailLine.geometry.dispose();
        comTrailLine.geometry = new THREE.BufferGeometry().setFromPoints(pts);
        comTrailLine.visible = true;
      } else {
        comTrailLine.visible = false;
      }
    }
    if (ghostGroup) {
      if (showGhost && peakFrame && currentT >= peakFrame.t) {
        ghostGroup.visible = true;
        ghostGroup.position.set(peakFrame.xc * P.SCALE, peakFrame.yc * P.SCALE, 0);
        ghostGroup.rotation.set(0, 0, -peakFrame.pitch);
      } else {
        ghostGroup.visible = false;
      }
    }
    needsRender = true;
  }

  // =========================================================================
  // 4. ENVIRONMENT THEMES, CAMERA PRESETS & CORNER X/Y/Z AXIS TRIAD
  // =========================================================================
  function applyEnvironmentTheme(env) {
    currentEnv = env;
    if (!scene) return;
    let dustHex = 0x94a3b8;
    let rippleHex = 0x7dd3fc;

    if (env === 'earth') {
      scene.background.setHex(0x0b1528);
      scene.fog.color.setHex(0x16243a);
      scene.fog.density = 0.020;
      if (skyDome) { skyDome.visible = true; skyDome.material.map = envTextures.earthSky; skyDome.material.needsUpdate = true; }
      if (starField) starField.visible = false;
      groundMesh.material.map = envTextures.earthGround;
      groundMesh.material.color.setHex(0xffffff);
      groundMesh.material.needsUpdate = true;
      gridHelper.material.color.setHex(0x38bdf8);
      padRing.material.color.setHex(0x38bdf8);
      dirLight.color.setHex(0xffffff);
      rimLight.color.setHex(0x38bdf8);
      dustHex = 0x94a3b8;
      rippleHex = 0x7dd3fc;
    } else if (env === 'moon') {
      scene.background.setHex(0x02040a);
      scene.fog.color.setHex(0x02040a);
      scene.fog.density = 0.012;
      if (skyDome) skyDome.visible = false;
      if (starField) starField.visible = true;
      groundMesh.material.map = envTextures.moonGround;
      groundMesh.material.color.setHex(0xd1d5db);
      groundMesh.material.needsUpdate = true;
      gridHelper.material.color.setHex(0x9ca3af);
      padRing.material.color.setHex(0xe5e7eb);
      dirLight.color.setHex(0xf8fafc);
      rimLight.color.setHex(0x94a3b8);
      dustHex = 0xcbd5e1;
      rippleHex = 0xe2e8f0;
    } else if (env === 'mars') {
      scene.background.setHex(0x02040a);
      scene.fog.color.setHex(0x02040a);
      scene.fog.density = 0.012;
      if (skyDome) skyDome.visible = false;
      if (starField) starField.visible = true;
      groundMesh.material.map = envTextures.marsGround;
      groundMesh.material.color.setHex(0xfdba74);
      groundMesh.material.needsUpdate = true;
      gridHelper.material.color.setHex(0xfb923c);
      padRing.material.color.setHex(0xf97316);
      dirLight.color.setHex(0xffedd5);
      rimLight.color.setHex(0xea580c);
      dustHex = 0xd97746;
      rippleHex = 0xfdba74;
    }

    for (let i = 0; i < rippleRings.length; i++) rippleRings[i].material.color.setHex(rippleHex);
    for (let i = 0; i < dustPuffGroups.length; i++) {
      const puffs = dustPuffGroups[i].userData.puffs;
      for (let p = 0; p < puffs.length; p++) puffs[p].mesh.material.color.setHex(dustHex);
    }
    needsRender = true;
  }

  function drawAxisTriad() {
    if (!axisTriadCanvas || !camera) return;
    const ctx = axisTriadCanvas.getContext('2d');
    if (!ctx) return;
    const w = axisTriadCanvas.width, h = axisTriadCanvas.height;
    const cx = w * 0.5, cy = h * 0.5, len = w * 0.32;
    ctx.clearRect(0, 0, w, h);

    // Subtle circular dark backing
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.85)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, w * 0.46, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    _invCamQ.copy(camera.quaternion).invert();
    const axes = [
      { label: 'X', vec: [1, 0, 0], color: '#fb7185' },
      { label: 'Y', vec: [0, 1, 0], color: '#34d399' },
      { label: 'Z', vec: [0, 0, 1], color: '#38bdf8' }
    ].map(a => {
      _axVec.set(a.vec[0], a.vec[1], a.vec[2]).applyQuaternion(_invCamQ);
      return { label: a.label, x: _axVec.x, y: _axVec.y, z: _axVec.z, color: a.color };
    }).sort((a, b) => a.z - b.z); // painter's sort back-to-front

    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < axes.length; i++) {
      const a = axes[i];
      const ex = cx + a.x * len;
      const ey = cy - a.y * len;
      ctx.strokeStyle = a.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      ctx.fillStyle = a.color;
      ctx.beginPath();
      ctx.arc(ex, ey, 2.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillText(a.label, cx + a.x * (len + 10), cy - a.y * (len + 10));
    }
  }

  function setCamera(preset, instant = false) {
    if (!controls || !camera) return;
    let toPos, toTgt;
    if (preset === 'iso') {
      toPos = new THREE.Vector3(8.6, 5.5, 9.2);
      toTgt = new THREE.Vector3(0, 1.85, 0);
    } else if (preset === 'side') {
      toPos = new THREE.Vector3(0.0, 1.8, 8.2);
      toTgt = new THREE.Vector3(0, 1.3, 0);
    } else if (preset === 'leg') {
      toPos = new THREE.Vector3(3.2, 1.4, 3.2);
      toTgt = new THREE.Vector3(1.1, 0.9, 1.1);
    } else if (preset === 'poster') {
      toPos = new THREE.Vector3(4.8, 3.2, 5.2);
      toTgt = new THREE.Vector3(0, 1.25, 0);
    } else {
      return;
    }
    if (instant) {
      camTween = null;
      camera.position.copy(toPos);
      controls.target.copy(toTgt);
      controls.update();
    } else {
      camTween = {
        start: performance.now(),
        dur: 420,
        fromPos: camera.position.clone(),
        toPos,
        fromTgt: controls.target.clone(),
        toTgt
      };
    }
    needsRender = true;
  }

  function resize(container) {
    if (!container || !renderer || !camera) return;
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    needsRender = true;
  }

  function renderFrame() {
    if (contextLost || !renderer || !scene || !camera) return;
    if (camTween) {
      const u = Math.min(1, (performance.now() - camTween.start) / camTween.dur);
      const ease = 1 - Math.pow(1 - u, 3);
      camera.position.lerpVectors(camTween.fromPos, camTween.toPos, ease);
      controls.target.lerpVectors(camTween.fromTgt, camTween.toTgt, ease);
      if (u >= 1) camTween = null;
      needsRender = true;
    }
    if (controls && controls.update()) needsRender = true;
    if (!needsRender) return;
    needsRender = false;
    renderer.render(scene, camera);
    drawAxisTriad();
  }

  function captureScreenshotPng() {
    if (!renderer || !scene || !camera) return null;
    renderer.render(scene, camera);
    return renderer.domElement.toDataURL('image/png');
  }

  function recordWebM(durationMs, onDone) {
    if (!renderer || typeof renderer.domElement.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      if (onDone) onDone(null, 'WebM capture not supported in this browser.');
      return false;
    }
    try {
      const stream = renderer.domElement.captureStream(30);
      const mime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9') ? 'video/webm;codecs=vp9' : 'video/webm';
      const rec = new MediaRecorder(stream, { mimeType: mime });
      const chunks = [];
      rec.ondataavailable = e => { if (e.data && e.data.size > 0) chunks.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunks, { type: 'video/webm' });
        if (onDone) onDone(blob, null);
      };
      rec.start();
      setTimeout(() => { if (rec.state === 'recording') rec.stop(); }, durationMs || 2500);
      return true;
    } catch (err) {
      if (onDone) onDone(null, err.message);
      return false;
    }
  }

  root.LanderScene = {
    initThree,
    updateTerrainGeometry,
    updateLanderPose,
    updateTrajectoryAndGhost,
    applyEnvironmentTheme,
    setCamera,
    setFollow: v => { followLander = Boolean(v); needsRender = true; },
    isFollow: () => followLander,
    setShowVectors: v => { showForceArrows = Boolean(v); needsRender = true; },
    setShowLegLabels: v => { showLegLabels = Boolean(v); needsRender = true; },
    setHighlight: m => { highlightMode = m; needsRender = true; },
    markDirty: () => { needsRender = true; },
    captureScreenshotPng,
    recordWebM,
    resize,
    renderFrame,
    isReady: () => threeReady
  };
}(typeof self !== 'undefined' ? self : this));
