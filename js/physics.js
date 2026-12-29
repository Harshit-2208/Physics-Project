(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.LanderPhysics = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // =========================================================================
  // 1. CONSTANTS, MAGIC-NUMBER DOCUMENTATION & DEFAULT PARAMETERS
  // =========================================================================
  const SCALE = 10.0;          // Visual scale: 1 m = 10 Three.js units
  const L0_M = 0.220;          // Primary strut extended length (220 mm, 1:10 scale)
  const L0 = L0_M * SCALE;     // 2.20 Three.js units
  const R_TOP_M = 0.102;       // Upper clevis mount radius (102 mm)
  const H_PAD_M = 0.009;       // Footpad hub vertical offset above sole (9 mm)
  const MAX_STROKE_MM = 50.0;  // Mechanical axial stroke limit before stiff end stop
  const DEG2RAD = Math.PI / 180;
  const RAD2DEG = 180 / Math.PI;
  const degToRad = d => d * DEG2RAD;
  const radToDeg = r => r * RAD2DEG;

  const G_MAP = Object.freeze({ earth: 9.81, moon: 1.62, mars: 3.71 });

  // Documented numerical & contact model constants (educational §15.5 model, not qualification limits)
  const MODEL_CONSTANTS = Object.freeze({
    dt: 0.00010,               // 2nd-order Velocity Verlet step (1e-4 s; energy closure < 0.05% in baseline)
    maxSimTime: 5.0,           // Hard simulation cap (s)
    storeStride: 30,           // Stored frame stride (30 steps = 3 ms; peak G & peak stroke frames also preserved)
    kStopNm: 80000.0,          // Stiff mechanical end stop past 50 mm axial stroke (80 kN/m)
    stopDampingRatio: 0.65,    // End-stop viscous damping ratio (0.65)
    kChassisNm: 25000.0,       // Chassis ground-contact penalty stiffness (25 kN/m)
    chassisDampingRatio: 0.75, // Chassis contact damping ratio (0.75)
    chassisFrictionMu: 0.60,   // Chassis-to-ground friction coefficient during tip-over
    stickKPerKg: 6000.0,       // Stick-slip static micro-asperity stiffness (6000*m N/m; tightened zero-creep hold)
    stickVelEps: 0.004,        // Stick-slip re-stick velocity threshold (4 mm/s; minimized numerical slope creep)
    kineticMuRatio: 0.85,      // Kinetic/static Coulomb friction ratio (mu_k = 0.85 * mu_s)
    maxRegolithSinkM: 0.040,   // Maximum footpad regolith sinkage before compacted hardpan (40 mm)
    bounceClearanceM: 0.0015,  // Chosen bounce rule: all 4 legs > 1.5 mm clear of ground after touchdown
    tipRelTiltDeg: 48.0,       // Chosen tip-over rule #1: relative tilt |phi - alpha| > 48 deg
    tipChassisTiltDeg: 15.0,   // Chosen tip-over rule #2: chassis contact while |phi - alpha| > 15 deg
    tipFinalTiltDeg: 30.0,     // Chosen tip-over rule #3: final |phi - alpha| > 30 deg
    settleSpeedMs: 0.004,      // Chosen settle rule: speed < 4 mm/s
    settleOmegaRadS: 0.02,     // Chosen settle rule: |omega| < 0.02 rad/s
    settleAccelMs2: 0.12,      // Chosen settle rule: |a| < 0.12 m/s^2
    settleAlphaRadS2: 0.5,     // Chosen settle rule: |alpha_ang| < 0.5 rad/s^2
    settleHoldS: 0.18,         // Chosen settle rule: hold still for 0.18 s
    rGyrBaseM: 0.060,          // Radius of gyration formula: rGyr = 0.060 + 0.075 * sin(theta) (m)
    rGyrLegSpanM: 0.075,
    chassisPts: Object.freeze([
      { x: -0.108, y: -0.033 }, { x: 0.108, y: -0.033 },
      { x: -0.108, y: 0.033 }, { x: 0.108, y: 0.033 },
      { x: -0.023, y: 0.043 }, { x: 0.023, y: 0.043 }
    ])
  });

  const DEFAULT_PARAMS = Object.freeze({
    env: 'earth',
    g: 9.81,
    m: 1.5,
    H: 0.30,
    k_leg: 1500,
    thetaDeg: 35,
    zeta: 0.70,
    gLimit: 22.0,
    slopeDeg: 0,
    tiltDeg: 0,
    vx0: 0.0,
    mu: 0.75,
    // Outward strut splay slip is ON by default so pad friction enforces mu >= tan(theta) (C2)
    useSplaySlip: true,
    useLegInertia: false,
    legMassFrac: 0.06,         // Per-leg lumped mass fraction (0.06 => 4*6% = 24% of total mass in legs)
    useCrushCore: false,
    crushForcePerLegN: 60.0,   // Yield force F_crush per leg in honeycomb mode (N/leg)
    useRegolith: false,
    regolithK: 6000.0          // Regolith Winkler bearing stiffness per pad (N/m)
  });

  const DEMO_PRESETS = Object.freeze({
    'earth-under': { label: 'Earth Underdamped (ζ=0.15)', overrides: { env: 'earth', g: 9.81, zeta: 0.15 } },
    'earth-crit':  { label: 'Earth Critically Damped (ζ=1.00, b=b_c)', overrides: { env: 'earth', g: 9.81, zeta: 1.00 } },
    'earth-fast':  { label: 'Earth Fast-Settle (ζ=0.80)', overrides: { env: 'earth', g: 9.81, zeta: 0.80 } },
    'earth-over':  { label: 'Earth Overdamped (ζ=1.40)', overrides: { env: 'earth', g: 9.81, zeta: 1.40 } },
    'mars-fast':   { label: 'Mars Fast-Settle (3.71 m/s², ζ=0.80)', overrides: { env: 'mars', g: 3.71, zeta: 0.80 } }
  });

  const RUNAWAY_LIMITS = Object.freeze({
    posM: 1000.0,
    speedMs: 500.0,
    omegaRadS: 200.0,
    gLoad: 5000.0
  });

  function isFiniteAndBounded(xc, yc, vx, vy, pitch, omega, gLoad) {
    return Number.isFinite(xc) && Number.isFinite(yc) &&
      Number.isFinite(vx) && Number.isFinite(vy) &&
      Number.isFinite(pitch) && Number.isFinite(omega) &&
      Number.isFinite(gLoad) &&
      Math.abs(xc) <= RUNAWAY_LIMITS.posM &&
      Math.abs(yc) <= RUNAWAY_LIMITS.posM &&
      Math.hypot(vx, vy) <= RUNAWAY_LIMITS.speedMs &&
      Math.abs(omega) <= RUNAWAY_LIMITS.omegaRadS &&
      gLoad <= RUNAWAY_LIMITS.gLoad;
  }

  // =========================================================================
  // 2. SPLAY / PAD-FRICTION MARGIN & 1:10 FROUDE/CAUCHY SCALING HELPER
  // =========================================================================
  function computeSplayMargin(p) {
    const thetaRad = degToRad(p.thetaDeg);
    const slopeRad = degToRad(Math.abs(p.slopeDeg || 0));
    const tanTheta = Math.tan(thetaRad);
    const levelMargin = p.mu - tanTheta;
    const effAngleRad = Math.min(degToRad(84), thetaRad + slopeRad);
    const tanEff = Math.tan(effAngleRad);
    const slopeMargin = p.mu - tanEff;
    const hasSlope = Math.abs(p.slopeDeg || 0) > 0.01;
    const activeMargin = hasSlope ? slopeMargin : levelMargin;
    const reqMu = hasSlope ? tanEff : tanTheta;
    return {
      mu: p.mu,
      tanTheta,
      tanEff,
      levelMargin,
      slopeMargin,
      activeMargin,
      reqMu,
      hasSlope,
      pass: activeMargin >= 0
    };
  }

  // Opt-in Froude / Cauchy 1:10 scaling calculator (L_ratio = 0.1)
  // Equal gravity (Fr = v/sqrt(gL)): v ~ L^0.5, t ~ L^0.5, m ~ L^3 (same density), k ~ m*w^2 ~ L^2
  function computeFroudeScaling(fullScale) {
    const lambda = 0.1; // 1:10 geometric length scale
    const g = fullScale.g || 9.81;
    const mFull = Math.max(10, fullScale.mFull || 1500);
    const vFull = Math.max(0.2, fullScale.vFull || 2.5);
    const kFull = Math.max(1000, fullScale.kFull || 150000);

    const vScale = Math.sqrt(lambda);         // 0.31623
    const mScale = lambda * lambda * lambda;  // 0.001
    const kScale = lambda * lambda;           // 0.01

    const mModel = mFull * mScale;
    const vModel = vFull * vScale;
    const hModel = (vModel * vModel) / (2 * g);
    const kModel = kFull * kScale;

    return {
      lambda,
      vScale,
      mScale,
      kScale,
      mModel,
      vModel,
      hModel,
      kModel,
      clampedM: Math.min(5.0, Math.max(0.5, mModel)),
      clampedH: Math.min(1.0, Math.max(0.05, hModel)),
      clampedK: Math.min(4000, Math.max(200, Math.round(kModel / 50) * 50))
    };
  }

  // =========================================================================
  // 3. CORE 4-LEG PLANAR RIGID-BODY + §15.5 ENGINE (WITH REALISM EXTENSIONS)
  // =========================================================================
  function computePhysics(rawParams) {
    const params = Object.assign({}, DEFAULT_PARAMS, rawParams);
    const {
      g, m, H, k_leg, thetaDeg, zeta, gLimit, slopeDeg, tiltDeg, vx0, mu,
      useSplaySlip, useLegInertia, legMassFrac, useCrushCore, crushForcePerLegN, useRegolith, regolithK
    } = params;

    let simError = false;
    let simErrorMsg = '';

    const inputsValid = [g, m, H, k_leg, thetaDeg, zeta, gLimit, slopeDeg, tiltDeg, vx0, mu].every(Number.isFinite) &&
      g > 0 && m > 0 && H > 0 && k_leg > 0 && gLimit > 0 && zeta >= 0 && mu >= 0 && Math.abs(thetaDeg) < 90 && Math.abs(slopeDeg) < 85;
    if (!inputsValid) {
      simError = true;
      simErrorMsg = 'Invalid physical parameters (NaN, Infinity, or non-positive mass/gravity/stiffness).';
      return {
        simData: [],
        simTotalTime: 0,
        simFallTime: 0,
        simEnergyTotal: 1.0,
        simError,
        simErrorMsg,
        simSummary: {
          w0: NaN, b_crit: NaN, k_eff: NaN, b_eff: NaN, y_eq_mm: NaN, s_eq_mm: NaN, vImpact: NaN, tPeakG: 0,
          yMax_mm: NaN, gMax: NaN, alpha_max: NaN, staticTipMarginDeg: NaN,
          maxRelTiltDeg: NaN, dynTipMarginDeg: NaN, tippedDynamicallyBelowStatic: false,
          maxSink_mm: 0, maxPlastic_mm: 0, splaySlipped: false,
          strokeFail: false, gFail: false, bounced: false, reboundCount: 0, maxReboundHeight_mm: 0, tippedOver: false,
          isDynamic2D: false, settled: false, simDuration: 0, settleElapsed: 0,
          energyClosurePct: NaN, splay: computeSplayMargin(params),
          passedAll: false, simError: true, simErrorMsg
        }
      };
    }

    const theta = degToRad(thetaDeg);
    const slope = degToRad(slopeDeg);
    const pitch0 = degToRad(tiltDeg);

    const cosT = Math.cos(theta), sinT = Math.sin(theta);
    const cosS = Math.cos(slope), sinS = Math.sin(slope);

    // 4-leg effective vertical stiffness & damping (§15.5) + per-leg axial damping
    const k_eff = 4.0 * k_leg * cosT * cosT;
    const b_crit = Math.sqrt(4.0 * m * k_eff);
    const b_eff = zeta * b_crit;
    const w0 = Math.sqrt(k_eff / m);
    const b_leg_axial = b_eff / (4.0 * cosT * cosT);

    // Feature 1: Optional per-leg lumped mass/inertia (m_pad = 0.5 * legMassFrac * m per unsprung footpad assembly)
    const clampedFrac = Math.min(0.15, Math.max(0.0, Number.isFinite(legMassFrac) ? legMassFrac : 0.06));
    const m_pad = useLegInertia ? (0.5 * clampedFrac * m) : 0.0;
    const m_sprung = m - 4.0 * m_pad;

    // Stiff mechanical end stop at 50 mm axial stroke (k_stop = 80 kN/m, damping ratio = 0.65)
    const MAX_STROKE_M = MAX_STROKE_MM / 1000.0;
    const k_stop = MODEL_CONSTANTS.kStopNm;
    const b_stop = 2.0 * MODEL_CONSTANTS.stopDampingRatio * Math.sqrt((m_sprung / 4.0) * k_stop);

    // Static slope tip-over stability angle (worst-case 45 deg edge distance R_foot * cos(45 deg))
    const R_foot_m = R_TOP_M + L0_M * sinT;
    const h_CoM_m = Math.max(0.05, L0_M * cosT + H_PAD_M - 0.030);
    const alpha_max = radToDeg(
      Math.atan((R_foot_m * Math.cos(Math.PI / 4)) / h_CoM_m)
    );

    // Rotational inertia about Z: rGyr = 0.060 + 0.075 * sin(theta)
    const rGyr = MODEL_CONSTANTS.rGyrBaseM + MODEL_CONSTANTS.rGyrLegSpanM * sinT;
    const Iz_base = m_sprung * rGyr * rGyr;

    // 4 legs placed at 45, 135, 225, 315 deg
    const y_foot0_L = 0.030 - L0_M * cosT - H_PAD_M;
    const legLocals = [];
    for (let i = 0; i < 4; i++) {
      const phi = Math.PI / 4 + (i * Math.PI) / 2;
      const cPhi = Math.cos(phi), sPhi = Math.sin(phi);
      legLocals.push({
        x: R_foot_m * cPhi,
        y: y_foot0_L,
        z: R_foot_m * sPhi,
        dxStrut0: L0_M * sinT * cPhi,
        dyStrut0: -L0_M * cosT,
        dzStrut0: L0_M * sinT * sPhi
      });
    }

    // 6 chassis boundary points for ground collision during tip-over
    const chassisPts = MODEL_CONSTANTS.chassisPts;
    const k_ch = MODEL_CONSTANTS.kChassisNm;
    const c_ch = 2.0 * MODEL_CONSTANTS.chassisDampingRatio * Math.sqrt(m_sprung * k_ch);

    // Feature 4: True static-to-kinetic Coulomb stick-slip parameters
    const k_stick = MODEL_CONSTANTS.stickKPerKg * m;
    const c_stick = 2.0 * 0.85 * Math.sqrt(m * k_stick);
    const mu_k = MODEL_CONSTANTS.kineticMuRatio * mu;
    const v_stick_eps = MODEL_CONSTANTS.stickVelEps;
    const c_ch_fric = 600.0 * m;

    // Feature 2 & 5 parameters
    const F_crush_leg = Math.max(5.0, Number.isFinite(crushForcePerLegN) ? crushForcePerLegN : 60.0);
    const k_soil = Math.max(500.0, Number.isFinite(regolithK) ? regolithK : 6000.0);

    // Initial position so lowest footpad has exact vertical clearance H above sloped terrain
    const tFallEst = Math.sqrt((2 * H) / g);
    const xc0 = vx0 > 0 ? -Math.min(0.45, vx0 * tFallEst * 0.5) : 0.0;
    const cosP0 = Math.cos(pitch0), sinP0 = Math.sin(pitch0);
    let minFootRelH = Infinity;
    for (let i = 0; i < 4; i++) {
      const L = legLocals[i];
      const rx = L.x * cosP0 + L.y * sinP0;
      const ry = -L.x * sinP0 + L.y * cosP0;
      const relH = ry + (xc0 + rx) * Math.tan(slope);
      if (relH < minFootRelH) minFootRelH = relH;
    }
    const yc0 = H - minFootRelH;

    const isDynamic2D = Math.abs(slopeDeg) > 0.01 || Math.abs(tiltDeg) > 0.01 || Math.abs(vx0) > 0.001;
    // 2nd-order Velocity Verlet with trapezoidal dissipation quadrature, dt = 1e-4 s; energy closure < 0.05% in baseline
    const dt = MODEL_CONSTANTS.dt;
    const MAX_SIM_TIME = MODEL_CONSTANTS.maxSimTime;
    const storeStride = MODEL_CONSTANTS.storeStride;

    let xc = xc0, yc = yc0, pitch = pitch0;
    let vx = vx0, vy = 0.0, omega = 0.0;
    let prevVx = vx0, prevVy = 0.0, prevOmega = 0.0;
    let prevAx = 0.0, prevAy = 0.0, prevAlpha = 0.0, prevEdRate = 0.0;

    // Per-leg stateful variables (stick-slip anchors, honeycomb plastic crush, regolith sinkage, unsprung pad state)
    const legStuck = [false, false, false, false];
    const legStickDisp = [0, 0, 0, 0];
    const legPlastic = [0, 0, 0, 0];
    const legSink = [0, 0, 0, 0];
    const legFnPrev = [0, 0, 0, 0];
    const legPadGrounded = [false, false, false, false];
    const legPadY = [yc0 + y_foot0_L, yc0 + y_foot0_L, yc0 + y_foot0_L, yc0 + y_foot0_L];
    const legTouchTimes = [null, null, null, null];

    let sMax_m = 0.0;
    let firstPeakS_m = 0.0;
    let tFirstPeakS = tFallEst;
    let firstPeakLocked = false;
    let gMax = 0.0;
    let tPeakG = tFallEst;
    let tPeakS = tFallEst;
    let tRebound = null;
    let maxRelTiltDeg = Math.abs(tiltDeg - slopeDeg);
    let maxSink_m = 0.0;
    let maxPlastic_m = 0.0;
    let splaySlipped = false;
    let bounced = false;
    let inAirRebound = false;
    let reboundCount = 0;
    let maxReboundHeight_m = 0.0;
    let bottomedOut = false;
    let hasTouched = false;
    let chassisHit = false;
    let tippedOver = false;
    let tTouchdown = tFallEst;
    let Ed_visc = 0.0;
    let Ed_plastic = 0.0;
    let Ed_other = 0.0; // pad impact, soil compaction, stick breakaway
    let minYc = yc;
    let settleTimer = 0.0;
    let settled = false;
    let actualEndTime = MAX_SIM_TIME;

    let vTdSpeed = Math.sqrt(2 * g * H);
    let peakGFrame = null, peakSFrame = null;
    const simData = [];
    const nStepsMax = Math.ceil(MAX_SIM_TIME / dt);

    for (let step = 0; step <= nStepsMax; step++) {
      const t = step * dt;
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch);

      let Fx_tot = 0.0, Fy_tot = 0.0, tau_tot = 0.0;
      let Fs_n_sum = 0.0, Fstop_n_sum = 0.0, Fd_n_sum = 0.0, Fn_sum = 0.0, Ft_sum = 0.0, Fch_sum = 0.0;
      let Es = 0.0;
      let dEd_visc_rate = 0.0;
      let maxPen = -Infinity;
      let maxStrokeStep = 0.0;
      let anyLegContact = false;
      let justTouched = false;
      let stepChassisHit = false;

      const legPen = [0, 0, 0, 0];
      const legStroke = [0, 0, 0, 0];
      const legFn = [0, 0, 0, 0];
      const legSinkNow = [legSink[0], legSink[1], legSink[2], legSink[3]];

      // Dynamic rotational inertia & translational mass including airborne unsprung leg pads (Feature 1)
      let Iz = Iz_base;
      let airbornePadMass = 0.0;
      let Ek_pads = 0.0;

      for (let i = 0; i < 4; i++) {
        const L = legLocals[i];
        const rx0 = L.x * cosP + L.y * sinP;
        const ry0 = -L.x * sinP + L.y * cosP;
        const x0 = xc + rx0;
        const y0 = yc + ry0;

        const rawPen = -(x0 * sinS + y0 * cosS);
        legPen[i] = rawPen;
        if (rawPen > maxPen) maxPen = rawPen;

        const vx0_pt = vx + ry0 * omega;
        const vy0_pt = vy - rx0 * omega;

        if (rawPen > 0.0) {
          anyLegContact = true;
          if (legTouchTimes[i] === null) legTouchTimes[i] = t;
          if (!hasTouched) {
            hasTouched = true;
            justTouched = true;
            tTouchdown = t;
            vTdSpeed = Math.hypot(vx, vy);
          }

          // Feature 1: Unsprung footpad arrests on touchdown, dissipating its KE cleanly
          if (useLegInertia && !legPadGrounded[i]) {
            legPadGrounded[i] = true;
            Ed_other += 0.5 * m_pad * (vx0_pt * vx0_pt + vy0_pt * vy0_pt);
          }
          const yGroundPad = y0 + rawPen * cosS;
          legPadY[i] = yGroundPad - (useRegolith ? legSink[i] * cosS : 0);

          // Feature 5: Optional Regolith / Footpad Sinking (series elastic-plastic Winkler soil)
          let pen = rawPen;
          let vSink = 0.0;
          let rimMuBonus = 0.0;
          if (useRegolith) {
            const targetSink = Math.min(MODEL_CONSTANTS.maxRegolithSinkM, legFnPrev[i] / k_soil);
            if (targetSink > legSink[i]) {
              const dSink = Math.min(targetSink - legSink[i], 0.08 * (targetSink - legSink[i]) + 1e-6);
              legSink[i] += dSink;
              vSink = dSink / dt;
              if (legSink[i] > maxSink_m) maxSink_m = legSink[i];
            }
            pen = Math.max(0.0, rawPen - legSink[i]);
            legSinkNow[i] = legSink[i];
            rimMuBonus = 0.18 * (legSink[i] / 0.020);
          }

          // World vector from upper clevis to current footpad hub
          const dx0 = L.dxStrut0 * cosP + L.dyStrut0 * sinP;
          const dy0 = -L.dxStrut0 * sinP + L.dyStrut0 * cosP;
          const sx = dx0 + pen * sinS;
          const sy = dy0 + pen * cosS;
          const sz = L.dzStrut0;
          const lenCurr = Math.max(0.05, Math.hypot(sx, sy, sz));
          const sAxialRaw = Math.max(0.0, L0_M - lenCurr);

          const ux = sx / lenCurr;
          const uy = sy / lenCurr;

          const vn = -(vx0_pt * sinS + vy0_pt * cosS);
          const vnEff = vn - vSink;
          const J_pen = Math.max(0.05, -(ux * sinS + uy * cosS));
          const J_rot = -(ux * dy0 - uy * dx0);
          const vAxialRaw = J_pen * vnEff + J_rot * omega;

          // Feature 3: Optional outward radial strut splay slip (off by default per C2; informational check always active)
          const effSplayAngle = Math.min(degToRad(84), theta + Math.abs(slope));
          const tanEff = Math.tan(effSplayAngle);
          const muEff = mu + rimMuBonus;
          let splayFactor = 1.0;
            if (useSplaySlip && muEff < tanEff && sAxialRaw > 1e-6) {
              splaySlipped = true;
              splayFactor = Math.max(0.20, muEff / tanEff);
            }

            const sAxial = sAxialRaw * splayFactor;
            const vAxial = vAxialRaw * splayFactor;
            legStroke[i] = sAxial;
            if (sAxial > maxStrokeStep) maxStrokeStep = sAxial;

            // Feature 2: Optional Piecewise Elastic-Plastic Crushable Honeycomb vs §15.5 Linear Spring-Damper
            let F_el_spring = 0.0;
            let F_el_stop = 0.0;
            let b_ax = useCrushCore ? (0.15 * b_leg_axial) : b_leg_axial;
            let Es_leg = 0.0;

            if (useCrushCore) {
              const k_crush_el = Math.max(k_leg * 12.0, 20000.0); // stiff elastic pre-yield (~2-3 mm spring-back)
              let sEl = Math.max(0.0, sAxial - legPlastic[i]);
              const F_trial = k_crush_el * sEl;
              if (F_trial > F_crush_leg) {
                const dsP = (F_trial - F_crush_leg) / k_crush_el;
                legPlastic[i] += dsP;
                if (legPlastic[i] > maxPlastic_m) maxPlastic_m = legPlastic[i];
                Ed_plastic += F_crush_leg * dsP;
                sEl = F_crush_leg / k_crush_el;
                F_el_spring = F_crush_leg;
              } else {
                F_el_spring = F_trial;
              }
              Es_leg = 0.5 * k_crush_el * sEl * sEl;
            } else {
              F_el_spring = k_leg * sAxial;
              Es_leg = 0.5 * k_leg * sAxial * sAxial;
            }

            if (sAxial > MAX_STROKE_M) {
              bottomedOut = true;
              const over = sAxial - MAX_STROKE_M;
              F_el_stop = k_stop * over;
              b_ax += b_stop;
              Es_leg += 0.5 * k_stop * over * over;
            }
            const F_el_ax = F_el_spring + F_el_stop;

            // One-way ground contact clamp (F >= 0)
            const F_axial = Math.max(0.0, F_el_ax + b_ax * vAxial);
            // Scale generalized force by splayFactor (virtual work: ds_axial = splayFactor * ds_raw)
            const F_gen = F_axial * splayFactor;
            const Fn = F_gen * J_pen;
            legFn[i] = Fn;
            legFnPrev[i] = Fn;
            if (useRegolith && vSink > 0.0) {
              Ed_other += Fn * vSink * dt;
            }

            if (F_gen > 0.0) {
              Fs_n_sum += (F_el_ax * splayFactor) * J_pen;
              Fstop_n_sum += (F_el_stop * splayFactor) * J_pen;
              Fd_n_sum += ((F_axial - F_el_ax) * splayFactor) * J_pen;
              Fn_sum += Fn;
            }

            // Feature 4: True Static Stick-Slip Coulomb Friction (exact integrated displacement d_t)
            const rxC = rx0 + rawPen * sinS;
            const ryC = ry0 + rawPen * cosS;
            const vxC = vx + ryC * omega;
            const vyC = vy - rxC * omega;
            const vt = vxC * cosS - vyC * sinS;

            let Ft = 0.0;
            let Es_stick = 0.0;
            if (Fn > 0.0) {
              const F_stat_max = muEff * Fn;
              const F_kin_mag = (mu_k + rimMuBonus) * Fn;
              if (!legStuck[i] && Math.abs(vt) < v_stick_eps) {
                legStuck[i] = true;
                legStickDisp[i] = 0.0;
              }
              if (legStuck[i]) {
                const dtDisp = legStickDisp[i];
                const F_stick = -k_stick * dtDisp - c_stick * vt;
                if (Math.abs(F_stick) <= F_stat_max) {
                  Ft = F_stick;
                  Es_stick = 0.5 * k_stick * dtDisp * dtDisp;
                  dEd_visc_rate += c_stick * vt * vt;
                  legStickDisp[i] += vt * dt;
                } else {
                  legStuck[i] = false;
                  Ed_other += 0.5 * k_stick * dtDisp * dtDisp;
                  legStickDisp[i] = 0.0;
                  const slipDir = Math.abs(vt) > 1e-6 ? Math.sign(vt) : -Math.sign(F_stick);
                  Ft = -slipDir * F_kin_mag;
                  dEd_visc_rate += Math.max(0.0, -Ft * vt);
                }
              } else {
                if (Math.abs(vt) > 1e-9) {
                  Ft = -Math.sign(vt) * F_kin_mag;
                  dEd_visc_rate += Math.max(0.0, -Ft * vt);
                }
              }
            } else {
              if (legStuck[i]) {
                Ed_other += 0.5 * k_stick * legStickDisp[i] * legStickDisp[i];
                legStickDisp[i] = 0.0;
                legStuck[i] = false;
              }
            }
            Ft_sum += Ft;

            const Fnx = Fn * sinS, Fny = Fn * cosS;
            const Ftx = Ft * cosS, Fty = -Ft * sinS;
            Fx_tot += Fnx + Ftx;
            Fy_tot += Fny + Fty;
            tau_tot += (ry0 * Fnx - rx0 * Fny) - F_gen * J_rot + (ryC * Ftx - rxC * Fty);

            Es += Es_leg + Es_stick;
            dEd_visc_rate += Math.max(0.0, (F_axial - F_el_ax) * vAxial);
          } else {
            // Leg airborne: release stick anchor & track unsprung pad inertia
            if (legStuck[i]) {
              Ed_other += 0.5 * k_stick * legStickDisp[i] * legStickDisp[i];
              legStickDisp[i] = 0.0;
              legStuck[i] = false;
            }
            legFnPrev[i] = 0.0;
            if (useLegInertia) {
              legPadGrounded[i] = false;
              legPadY[i] = y0;
              airbornePadMass += m_pad;
              Iz += m_pad * (rx0 * rx0 + ry0 * ry0);
              Ek_pads += 0.5 * m_pad * (vx0_pt * vx0_pt + vy0_pt * vy0_pt);
            }
          }
        }

        // Chassis ground collision points (prevents floor clipping during tip-over)
        for (let j = 0; j < chassisPts.length; j++) {
          const C = chassisPts[j];
          const rx = C.x * cosP + C.y * sinP;
          const ry = -C.x * sinP + C.y * cosP;
          const pen = -((xc + rx) * sinS + (yc + ry) * cosS);
          if (pen > 0.0) {
            chassisHit = true;
            stepChassisHit = true;
            const vxp = vx + ry * omega;
            const vyp = vy - rx * omega;
            const vn = -(vxp * sinS + vyp * cosS);
            const vt = vxp * cosS - vyp * sinS;

            const Fn = Math.max(0.0, k_ch * pen + c_ch * vn);
            let Ft = 0.0;
            if (Fn > 0.0 && Math.abs(vt) > 1e-9) {
              Ft = -Math.sign(vt) * Math.min(MODEL_CONSTANTS.chassisFrictionMu * Fn, c_ch_fric * Math.abs(vt));
            }
            Fch_sum += Fn;
            Ft_sum += Ft;
            const Fx = Fn * sinS + Ft * cosS;
            const Fy = Fn * cosS - Ft * sinS;
            Fx_tot += Fx;
            Fy_tot += Fy;
            tau_tot += ry * Fx - rx * Fy;

            Es += 0.5 * k_ch * pen * pen;
            dEd_visc_rate += Math.max(0.0, (Fn - k_ch * pen) * vn) + Math.max(0.0, -Ft * vt);
          }
        }

        if (hasTouched && !anyLegContact && !chassisHit && !tippedOver) {
          const clearanceM = Math.max(0.0, -maxPen);
          if (clearanceM > MODEL_CONSTANTS.bounceClearanceM) {
            bounced = true;
            if (tRebound === null) tRebound = t;
            if (!inAirRebound) {
              inAirRebound = true;
              reboundCount++;
            }
            if (clearanceM > maxReboundHeight_m) maxReboundHeight_m = clearanceM;
          }
        } else if (anyLegContact || stepChassisHit) {
          inAirRebound = false;
        }

        const F_total = Math.hypot(Fx_tot, Fy_tot);
        const gLoad = F_total / (m * 9.81);

        if (!isFiniteAndBounded(xc, yc, vx, vy, pitch, omega, gLoad)) {
          simError = true;
          simErrorMsg = `Invalid or runaway state detected at t = ${t.toFixed(3)} s — run halted.`;
          actualEndTime = simData.length > 0 ? simData[simData.length - 1].t : 0;
          break;
        }

        const newPeakS = maxStrokeStep > sMax_m;
        if (newPeakS) { sMax_m = maxStrokeStep; tPeakS = t; }
        if (hasTouched && !firstPeakLocked) {
          if (anyLegContact && maxStrokeStep >= firstPeakS_m) {
            firstPeakS_m = maxStrokeStep;
            tFirstPeakS = t;
          } else if (firstPeakS_m > 0.0005 && (!anyLegContact || maxStrokeStep < firstPeakS_m * 0.92)) {
            firstPeakLocked = true;
          }
        }
        const newPeakG = gLoad > gMax;
        if (newPeakG) { gMax = gLoad; tPeakG = t; }

        const relTiltDeg = Math.abs(radToDeg(pitch - slope));
        if (relTiltDeg > maxRelTiltDeg) maxRelTiltDeg = relTiltDeg;
        if (relTiltDeg > MODEL_CONSTANTS.tipRelTiltDeg || (stepChassisHit && relTiltDeg > MODEL_CONSTANTS.tipChassisTiltDeg)) {
          tippedOver = true;
        }

        if (yc < minYc) minYc = yc;
        if (useLegInertia) {
          for (let i = 0; i < 4; i++) if (legPadY[i] < minYc) minYc = legPadY[i];
        }

        const mTrans = m_sprung + airbornePadMass;
        const axNow = Fx_tot / mTrans;
        const ayNow = Fy_tot / mTrans - g;
        const alphaNow = tau_tot / Iz;

        // Velocity Verlet 2nd-order velocity & trapezoidal dissipation correction
        if (step > 0) {
          vx = prevVx + 0.5 * (prevAx + axNow) * dt;
          vy = prevVy + 0.5 * (prevAy + ayNow) * dt;
          omega = prevOmega + 0.5 * (prevAlpha + alphaNow) * dt;
          Ed_visc += 0.5 * (prevEdRate + dEd_visc_rate) * dt;
        }

        const Ek = 0.5 * m_sprung * (vx * vx + vy * vy) + 0.5 * Iz_base * omega * omega + Ek_pads;
        const Ed_total = Ed_visc + Ed_plastic + Ed_other;
        const inContact = anyLegContact || stepChassisHit;
        const isStill = inContact &&
          hasTouched &&
          (t - tTouchdown) >= 0.20 &&
          Math.hypot(vx, vy) < MODEL_CONSTANTS.settleSpeedMs &&
          Math.abs(omega) < MODEL_CONSTANTS.settleOmegaRadS &&
          Math.hypot(axNow, ayNow) < MODEL_CONSTANTS.settleAccelMs2 &&
          Math.abs(alphaNow) < MODEL_CONSTANTS.settleAlphaRadS2;

        if (isStill) settleTimer += dt;
        else settleTimer = 0.0;
        const reachedSettled = settleTimer >= MODEL_CONSTANTS.settleHoldS;
        const isFinalStep = reachedSettled || step === nStepsMax;

        const regularStore = step % storeStride === 0 || justTouched || isFinalStep;
        if (regularStore || newPeakG || newPeakS) {
          const displayStroke_mm = anyLegContact ? maxStrokeStep * 1000.0 : maxPen * 1000.0;
          const frameObj = {
            t, xc, yc, vx, vy, pitch,
            pitchDeg: radToDeg(pitch),
            y_m: anyLegContact ? maxStrokeStep : maxPen,
            y_mm: displayStroke_mm,
            downhill_mm: Math.max(legStroke[0], legStroke[3]) * 1000.0,
            uphill_mm: Math.max(legStroke[1], legStroke[2]) * 1000.0,
            legPen: [legPen[0], legPen[1], legPen[2], legPen[3]],
            legStroke: [legStroke[0], legStroke[1], legStroke[2], legStroke[3]],
            legSink: [legSinkNow[0], legSinkNow[1], legSinkNow[2], legSinkNow[3]],
            legFn: [legFn[0], legFn[1], legFn[2], legFn[3]],
            padY: [legPadY[0], legPadY[1], legPadY[2], legPadY[3]],
            Fs_n: Fs_n_sum,
            Fstop_n: Fstop_n_sum,
            Fd_n: Fd_n_sum,
            Fn_tot: Fn_sum,
            Fch_n: Fch_sum,
            Ft_tot: Ft_sum,
            ax: axNow,
            ay: ayNow,
            inContact,
            gLoad,
            F_total,
            chassisHit: stepChassisHit,
            Ek,
            Eg: 0,
            Es,
            Ed: Ed_total,
            Ed_visc,
            Ed_plastic,
            Ed_other
          };
          if (regularStore) simData.push(frameObj);
          if (newPeakG) peakGFrame = frameObj;
          if (newPeakS) peakSFrame = frameObj;
        }

        if (reachedSettled) {
          settled = true;
          actualEndTime = t;
          break;
        }

        // Save current 2nd-order state and advance position (Velocity Verlet) + predicted velocity
        prevVx = vx;
        prevVy = vy;
        prevOmega = omega;
        prevAx = axNow;
        prevAy = ayNow;
        prevAlpha = alphaNow;
        prevEdRate = dEd_visc_rate;

        xc += vx * dt + 0.5 * axNow * dt * dt;
        yc += vy * dt + 0.5 * ayNow * dt * dt;
        pitch += omega * dt + 0.5 * alphaNow * dt * dt;
        vx += axNow * dt;
        vy += ayNow * dt;
        omega += alphaNow * dt;
      }

      if (!simError && Math.abs(radToDeg(pitch - slope)) > MODEL_CONSTANTS.tipFinalTiltDeg) {
        tippedOver = true;
      }

      {
        let inserted = false;
        for (const pf of [peakGFrame, peakSFrame]) {
          if (pf && !simData.includes(pf)) {
            simData.push(pf);
            inserted = true;
          }
        }
        if (inserted) simData.sort((a, b) => a.t - b.t);
      }

      for (let i = 0; i < simData.length; i++) {
        const f = simData[i];
        let egPads = 0.0;
        if (useLegInertia) {
          for (let k = 0; k < 4; k++) egPads += m_pad * g * (f.padY[k] - minYc);
        }
        f.Eg = Math.max(0, m_sprung * g * (f.yc - minYc) + egPads);
      }

      const simFallTime = tTouchdown;
      const simTotalTime = actualEndTime;
      const simEnergyTotal = simData.length > 0
        ? Math.max(1e-5, simData[0].Ek + simData[0].Eg + simData[0].Es + simData[0].Ed)
        : 1.0;

      let energyClosurePct = 0;
      for (let i = 0; i < simData.length; i++) {
        const f = simData[i];
        const eNow = f.Ek + f.Eg + f.Es + f.Ed;
        const pct = Math.abs(eNow - simEnergyTotal) / simEnergyTotal * 100.0;
        if (pct > energyClosurePct) energyClosurePct = pct;
      }

      const yMax_mm = sMax_m * 1000.0;
      const strokeFail = !simError && (bottomedOut || yMax_mm > MAX_STROKE_MM);
      const gFail = !simError && (gMax > gLimit);
      const staticTipMarginDeg = alpha_max - slopeDeg;
      const dynTipMarginDeg = MODEL_CONSTANTS.tipRelTiltDeg - maxRelTiltDeg;
      const tippedDynamicallyBelowStatic = !simError && tippedOver && slopeDeg < alpha_max;
      const y_eq_mm = (m * g * Math.cos(slope) / k_eff) * 1000.0;
      const vImpact = vTdSpeed;
      const s_eq_mm = y_eq_mm * cosT;
      const splay = computeSplayMargin(params);

      // Estimate simulated in-contact damped frequency omega_d (rad/s) for underdamped runs (zeta < 1)
      // Strictly excludes airborne bounce intervals so low-zeta runs accurately reflect the small-damping limit (omega_d ≈ omega_0)
      let simOmegaD = null;
      if (!simError && zeta < 0.999 && simData.length > 6) {
        // Collect consecutive in-contact frames from the FIRST continuous contact interval after touchdown
        const firstContactSeg = [];
        for (let i = 0; i < simData.length; i++) {
          const f = simData[i];
          if (f.t < tTouchdown - 1e-6) continue;
          if (f.inContact) {
            firstContactSeg.push(f);
          } else if (firstContactSeg.length > 0) {
            break; // stop before airborne ballistic gap
          }
        }
        const segPeaks = [];
        for (let i = 1; i < firstContactSeg.length - 1; i++) {
          if (
            firstContactSeg[i].y_m > firstContactSeg[i - 1].y_m &&
            firstContactSeg[i].y_m >= firstContactSeg[i + 1].y_m &&
            firstContactSeg[i].y_m > 0.0005
          ) {
            segPeaks.push(firstContactSeg[i].t);
          }
        }
        if (segPeaks.length >= 2 && (segPeaks[1] - segPeaks[0]) > 0.01) {
          // Direct peak-to-peak measurement within continuous contact (e.g., non-bouncing multi-cycle SHM)
          simOmegaD = (2.0 * Math.PI) / (segPeaks[1] - segPeaks[0]);
        } else {
          // Single-peak contact cycle (bouncing run or near-critical settle):
          // Infer in-contact omega_d from exact dt=1e-4 s first-peak timing tp = tFirstPeakS - tTouchdown
          // Exact §15.5 peak condition for y(0)=0, y'(0)=v0: tan(wd*tp) = wd*v0 / (zeta*w0*v0 - g)
          const tp = tFirstPeakS - tTouchdown;
          if (tp > 0.002) {
            const wdNom = w0 * Math.sqrt(Math.max(1e-6, 1.0 - zeta * zeta));
            const phaseEst = Math.atan2(wdNom * vTdSpeed, zeta * w0 * vTdSpeed - g);
            if (phaseEst > 0.05) simOmegaD = phaseEst / tp;
          }
        }
      }

      // Dynamic tip-over momentum/drift index supplementing static alpha_max
      const driftAngleDeg = radToDeg(Math.atan2(Math.abs(vx0), Math.max(0.25, vTdSpeed)));
      const effDynSlopeDeg = Math.abs(slopeDeg) + Math.abs(tiltDeg) * 0.5 + driftAngleDeg * 0.65;
      const dynMomentumRisk = effDynSlopeDeg > alpha_max;

      const simSummary = {
        w0,
        simOmegaD,
        b_crit,
        k_eff,
        b_eff,
        y_eq_mm,
        s_eq_mm,
        vImpact,
        tPeakG,
        tPeakS,
        tRebound,
        legTouchTimes,
        peakGFrame,
        peakSFrame,
        yMax_mm,
        gMax,
        alpha_max,
        staticTipMarginDeg,
        maxRelTiltDeg,
        dynTipMarginDeg,
        effDynSlopeDeg,
        dynMomentumRisk,
        tippedDynamicallyBelowStatic,
        maxSink_mm: maxSink_m * 1000.0,
        maxPlastic_mm: maxPlastic_m * 1000.0,
        splaySlipped,
        strokeFail,
        gFail,
        bounced: !simError && bounced,
        reboundCount: simError ? 0 : reboundCount,
        maxReboundHeight_mm: simError ? 0 : (maxReboundHeight_m * 1000.0),
        tippedOver: !simError && tippedOver,
        isDynamic2D,
        settled: !simError && settled,
        simDuration: actualEndTime,
        settleElapsed: Math.max(0, actualEndTime - tTouchdown),
        energyClosurePct,
        splay,
        simError,
        simErrorMsg,
        passedAll: !simError && !strokeFail && !gFail && !bounced && !tippedOver
      };

      return { simData, simSummary, simTotalTime, simFallTime, simEnergyTotal, simError, simErrorMsg, peakGFrame, peakSFrame };
    }

    // =========================================================================
    // 4. CLOSED-FORM ANALYTIC §15.5 VALIDATION SOLVER
    // =========================================================================
    function computeAnalytic155(params, simSummary, simFallTime, simTotalTime) {
      const { g, m, H, k_leg, thetaDeg, zeta, slopeDeg, tiltDeg, vx0, useLegInertia, useCrushCore, useRegolith } = params;
      const theta = degToRad(thetaDeg);
      const cosT = Math.cos(theta);
      const k_eff = 4.0 * k_leg * cosT * cosT;
      const b_crit = Math.sqrt(4.0 * m * k_eff);
      const b_eff = zeta * b_crit;
      const w0 = Math.sqrt(k_eff / m);
      const v0 = Math.sqrt(2.0 * g * H);
      const yEq = g / (w0 * w0);
      const alpha = b_eff / (2.0 * m); // Decay constant alpha = b/(2m) = zeta * w0 (Eq. 15.24)
      const isUnderdamped = zeta < 0.9999;
      const omega_d = isUnderdamped ? w0 * Math.sqrt(Math.max(0, 1.0 - zeta * zeta)) : null;
      const wdRatio = omega_d !== null ? (omega_d / w0) : 0.0;
      const A_eq = -yEq;
      const B_eq = isUnderdamped ? ((v0 + zeta * w0 * A_eq) / Math.max(1e-9, omega_d)) : 0.0;
      const A0_m = isUnderdamped ? Math.hypot(A_eq, B_eq) : 0.0;
      const A0_axial_mm = A0_m * cosT * 1000.0;
      const phiRad = isUnderdamped ? Math.atan2(-B_eq, A_eq) : 0.0;

      const reasons = [];
      if (Math.abs(slopeDeg) > 0.01) reasons.push(`slope α = ${slopeDeg}° ≠ 0`);
      if (Math.abs(tiltDeg) > 0.01) reasons.push(`tilt φ₀ = ${tiltDeg}° ≠ 0`);
      if (Math.abs(vx0) > 0.001) reasons.push(`drift v_x = ${vx0.toFixed(2)} m/s ≠ 0`);
      if (useCrushCore) reasons.push('crushable honeycomb mode active');
      if (useRegolith) reasons.push('regolith sinking active');
      if (useLegInertia) reasons.push('unsprung leg inertia active');
      if (simSummary && simSummary.splaySlipped) reasons.push('outward pad splay slip active (μ < tan θ)');
      if (simSummary && simSummary.strokeFail) reasons.push('50 mm mechanical end stop reached');
      if (simSummary && simSummary.simError) reasons.push('simulation error');
      const valid = reasons.length === 0;

      const evalAt = tau => {
        const A = -yEq;
        let y, yp;
        if (zeta < 0.9999) {
          const wd = w0 * Math.sqrt(1.0 - zeta * zeta);
          const B = (v0 + zeta * w0 * A) / wd;
          const e = Math.exp(-zeta * w0 * tau);
          const c = Math.cos(wd * tau), s = Math.sin(wd * tau);
          y = yEq + e * (A * c + B * s);
          yp = e * ((B * wd - zeta * w0 * A) * c - (A * wd + zeta * w0 * B) * s);
        } else if (zeta > 1.0001) {
          const gam = w0 * Math.sqrt(zeta * zeta - 1.0);
          const r1 = -zeta * w0 + gam;
          const r2 = -zeta * w0 - gam;
          const C1 = (v0 - r2 * A) / (r1 - r2);
          const C2 = A - C1;
          const e1 = Math.exp(r1 * tau), e2 = Math.exp(r2 * tau);
          y = yEq + C1 * e1 + C2 * e2;
          yp = C1 * r1 * e1 + C2 * r2 * e2;
        } else {
          const B = v0 + w0 * A;
          const e = Math.exp(-w0 * tau);
          y = yEq + e * (A + B * tau);
          yp = e * (B - w0 * (A + B * tau));
        }
        const Fn = m * (w0 * w0 * y + 2.0 * zeta * w0 * yp);
        return { y, yp, Fn };
      };

      const tStart = Number.isFinite(simFallTime) ? simFallTime : Math.sqrt((2 * H) / g);
      const dur = Math.max(0.6, (Number.isFinite(simTotalTime) ? simTotalTime - tStart : 1.0));
      const nFine = 4000;
      const dtA = dur / nFine;

      let maxG = 0, maxY = 0;
      let linearTension = false;
      let analyticBounce = false;
      const series = [];
      const plotStride = Math.max(1, Math.floor(nFine / 220));

      const y_eq_mm = yEq * 1000.0;
      const s_eq_mm = y_eq_mm * cosT;

      // NOTE on Large-Stroke Geometric Nonlinearity:
      // The closed-form §15.5 ODE assumes constant strut angle (s ≈ y * cos(theta)).
      // In the 4-leg simulator, strut inclination increases as the leg compresses, lowering
      // effective vertical stiffness at large strokes (>20 mm). We document and flag this
      // explicitly via largeStrokeNonlinear when peakStroke_mm > 20 mm.
      for (let i = 0; i <= nFine; i++) {
        const tau = i * dtA;
        const { y, Fn } = evalAt(tau);
        if (tau > 0.001 && Fn < 0) linearTension = true;
        if (tau > 0.001 && y * cosT < -MODEL_CONSTANTS.bounceClearanceM) analyticBounce = true;
        const G = Math.max(0, Fn) / (m * 9.81);
        if (G > maxG) maxG = G;
        if (y > maxY) maxY = y;
        if (i % plotStride === 0 || i === nFine) {
          // Clamp brief linear-ODE tension dip (Fn < 0 without actual lift-off) cleanly at 0 mm
          const sPlotMm = (!analyticBounce && Fn < 0) ? Math.max(0, y * cosT * 1000.0) : (y * cosT * 1000.0);
          const envAmpMm = isUnderdamped ? (A0_axial_mm * Math.exp(-alpha * tau)) : 0.0;
          series.push({
            t: tStart + tau,
            s_mm: sPlotMm,
            gLoad: G,
            envUpper_mm: isUnderdamped ? (s_eq_mm + envAmpMm) : null,
            envLower_mm: isUnderdamped ? (s_eq_mm - envAmpMm) : null
          });
        }
      }

      const peakStroke_mm = maxY * cosT * 1000.0;
      const largeStrokeNonlinear = peakStroke_mm > 20.0;
      const pctErr = (simV, anaV) => (!Number.isFinite(simV) || !Number.isFinite(anaV) || Math.abs(anaV) < 1e-9)
        ? NaN
        : ((simV - anaV) / Math.abs(anaV)) * 100.0;

      return {
        valid,
        invalidReason: reasons.join(', '),
        peakG: maxG,
        peakStroke_mm,
        y_eq_mm,
        s_eq_mm,
        alpha,
        A0_axial_mm,
        phiRad,
        omega_d,
        wdRatio,
        linearTension,
        largeStrokeNonlinear,
        bounced: analyticBounce,
        errPeakGPct: simSummary ? pctErr(simSummary.gMax, maxG) : NaN,
        errStrokePct: simSummary ? pctErr(simSummary.yMax_mm, peakStroke_mm) : NaN,
        errEqSagPct: simSummary ? pctErr(simSummary.y_eq_mm, y_eq_mm) : NaN,
        errOmegaDPct: (simSummary && simSummary.simOmegaD != null && omega_d != null)
          ? pctErr(simSummary.simOmegaD, omega_d) : NaN,
        series
      };
    }

    // =========================================================================
    // 5. DESIGN MODE, PRESET COMPARISON & 1-DOF CRUSH-CORE HELPER
    // =========================================================================
    function evalAnalyticPoint(m, g, v0, k_leg, thetaDeg, zeta) {
      const cosT = Math.cos(degToRad(thetaDeg));
      const k_eff = 4.0 * k_leg * cosT * cosT;
      const w0 = Math.sqrt(k_eff / m);
      const yEq = g / (w0 * w0);
      const A = -yEq;
      let maxG = 0, maxY = 0, bounced = false;
      const T_eval = Math.min(2.5, Math.max(0.25, 10.0 / Math.max(1.0, w0 * Math.max(0.1, zeta))));
      const N = 260;
      const dtE = T_eval / N;
      for (let i = 0; i <= N; i++) {
        const tau = i * dtE;
        let y, yp;
        if (zeta < 0.9999) {
          const wd = w0 * Math.sqrt(1.0 - zeta * zeta);
          const B = (v0 + zeta * w0 * A) / wd;
          const e = Math.exp(-zeta * w0 * tau);
          const c = Math.cos(wd * tau), s = Math.sin(wd * tau);
          y = yEq + e * (A * c + B * s);
          yp = e * ((B * wd - zeta * w0 * A) * c - (A * wd + zeta * w0 * B) * s);
        } else if (zeta > 1.0001) {
          const gam = w0 * Math.sqrt(zeta * zeta - 1.0);
          const r1 = -zeta * w0 + gam, r2 = -zeta * w0 - gam;
          const C1 = (v0 - r2 * A) / (r1 - r2), C2 = A - C1;
          const e1 = Math.exp(r1 * tau), e2 = Math.exp(r2 * tau);
          y = yEq + C1 * e1 + C2 * e2;
          yp = C1 * r1 * e1 + C2 * r2 * e2;
        } else {
          const B = v0 + w0 * A;
          const e = Math.exp(-w0 * tau);
          y = yEq + e * (A + B * tau);
          yp = e * (B - w0 * (A + B * tau));
        }
        const Fn = m * (w0 * w0 * y + 2.0 * zeta * w0 * yp);
        if (tau > 0.002 && y * cosT < -MODEL_CONSTANTS.bounceClearanceM) bounced = true;
        const G = Math.max(0, Fn) / (m * 9.81);
        if (G > maxG) maxG = G;
        if (y > maxY) maxY = y;
      }
      return { peakG: maxG, stroke_mm: maxY * cosT * 1000.0, bounced, k_eff, b_crit: Math.sqrt(4.0 * m * k_eff) };
    }

    function computeDesignSpace(inputs) {
      const m = inputs.m, g = inputs.g, thetaDeg = inputs.thetaDeg;
      const maxStrokeMm = inputs.maxStrokeMm || MAX_STROKE_MM;
      const gLimit = inputs.gLimit || 22.0;
      const v0 = Number.isFinite(inputs.v0) ? inputs.v0 : Math.sqrt(2 * g * (inputs.H || 0.30));

      const kList = [];
      for (let k = 200; k <= 4000; k += 150) kList.push(k);
      const zList = [0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.70, 0.75, 0.80, 0.90, 1.00, 1.15, 1.30, 1.45];

      const points = [];
      let best = null, bestScore = -Infinity;
      for (let ki = 0; ki < kList.length; ki++) {
        for (let zi = 0; zi < zList.length; zi++) {
          const k_leg = kList[ki], zeta = zList[zi];
          const r = evalAnalyticPoint(m, g, v0, k_leg, thetaDeg, zeta);
          const feasible = r.stroke_mm <= maxStrokeMm && r.peakG <= gLimit && !r.bounced;
          const pt = { k_leg, zeta, peakG: r.peakG, stroke_mm: r.stroke_mm, bounced: r.bounced, feasible, k_eff: r.k_eff, b_crit: r.b_crit };
          points.push(pt);
          if (feasible) {
            const score = Math.min((gLimit - r.peakG) / gLimit, (maxStrokeMm - r.stroke_mm) / maxStrokeMm) - 0.15 * Math.abs(zeta - 0.80);
            if (score > bestScore) { bestScore = score; best = pt; }
          }
        }
      }

      let recommendation = null;
      if (best) {
        recommendation = { feasible: true, k_leg: best.k_leg, zeta: best.zeta, k_eff: best.k_eff, b_crit: best.b_crit, b_eff: best.zeta * best.b_crit, peakG: best.peakG, stroke_mm: best.stroke_mm };
      } else {
        let fallback = points[0], minViol = Infinity;
        for (let i = 0; i < points.length; i++) {
          const p = points[i];
          const viol = Math.max(0, (p.peakG - gLimit) / gLimit) + Math.max(0, (p.stroke_mm - maxStrokeMm) / maxStrokeMm) + (p.bounced ? 0.5 : 0);
          if (viol < minViol) { minViol = viol; fallback = p; }
        }
        recommendation = { feasible: false, k_leg: fallback.k_leg, zeta: fallback.zeta, k_eff: fallback.k_eff, b_crit: fallback.b_crit, b_eff: fallback.zeta * fallback.b_crit, peakG: fallback.peakG, stroke_mm: fallback.stroke_mm };
      }

      return { points, recommendation, maxStrokeMm, gLimit, v0, method: 'Analytic 1-DOF Model' };
    }

    function computeThetaSweep(params) {
      const out = [];
      const v0 = Math.sqrt(2 * params.g * params.H);
      for (let th = 15; th <= 55; th += 2) {
        const r = evalAnalyticPoint(params.m, params.g, v0, params.k_leg, th, params.zeta);
        out.push({ thetaDeg: th, peakG: r.peakG, stroke_mm: r.stroke_mm });
      }
      return out;
    }

    function computePresetComparison(baseParams) {
      const regimes = [
        { zeta: 0.15, label: 'Underdamped (ζ=0.15, b < b_c)', color: '#f59e0b' },
        { zeta: 1.00, label: 'Critically Damped (ζ=1.00, b = b_c)', color: '#34d399' },
        { zeta: 1.40, label: 'Overdamped (ζ=1.40, b > b_c)', color: '#c084fc' }
      ];
      return regimes.map(reg => {
        const p = Object.assign({}, baseParams, {
          zeta: reg.zeta, slopeDeg: 0, tiltDeg: 0, vx0: 0, useCrushCore: false
        });
        const res = computePhysics(p);
        const s = res.simSummary;
        let status = 'PASS', reason = 'Smooth landing within stroke & G limits';
        if (s.simError) { status = 'ERROR'; reason = s.simErrorMsg; }
        else if (s.strokeFail && s.gFail) { status = 'FAIL'; reason = `FAIL: bottomed out (${s.yMax_mm.toFixed(1)} > 50 mm) & exceeded ${p.gLimit.toFixed(1)} G`; }
        else if (s.strokeFail) { status = 'FAIL'; reason = `FAIL: bottomed out at 50 mm (${s.yMax_mm.toFixed(1)} mm)`; }
        else if (s.gFail) { status = 'FAIL'; reason = `FAIL: peak load ${s.gMax.toFixed(2)} G > ${p.gLimit.toFixed(1)} G limit`; }
        else if (s.bounced) { status = 'WARN'; reason = 'WARN: rebounded (> 1.5 mm clear of ground)'; }
        return { zeta: reg.zeta, label: reg.label, color: reg.color, summary: s, data: res.simData, fallTime: res.simFallTime, totalTime: res.simTotalTime, status, reason };
      });
    }

    function computeCrushCore(params, crushForcePerLegN) {
      const pCrush = Object.assign({}, params, {
        useCrushCore: true,
        crushForcePerLegN: Math.max(5.0, crushForcePerLegN)
      });
      const res = computePhysics(pCrush);
      const s = res.simSummary;
      const last = res.simData.length ? res.simData[res.simData.length - 1] : null;
      return {
        crushForcePerLegN: pCrush.crushForcePerLegN,
        verticalCrushForceN: 4.0 * pCrush.crushForcePerLegN * Math.cos(degToRad(params.thetaDeg)),
        peakStroke_mm: s.yMax_mm,
        peakG: s.gMax,
        bounced: s.bounced,
        bottomedOut: s.strokeFail,
        gFail: s.gFail,
        plasticWorkJ: last ? last.Ed_plastic : 0,
        viscousWorkJ: last ? last.Ed_visc : 0,
        crushCapacityJ: 4.0 * pCrush.crushForcePerLegN * (MAX_STROKE_MM / 1000.0),
        impactEnergyJ: res.simEnergyTotal,
        tFall: res.simFallTime,
        tEnd: res.simTotalTime,
        data: res.simData.map(f => ({ t: f.t, s_mm: Math.max(0, f.y_mm), gLoad: f.gLoad }))
      };
    }

    return {
      SCALE, L0_M, L0, R_TOP_M, H_PAD_M, MAX_STROKE_MM,
      DEG2RAD, RAD2DEG, degToRad, radToDeg,
      G_MAP, MODEL_CONSTANTS, DEFAULT_PARAMS, DEMO_PRESETS, RUNAWAY_LIMITS,
      computeSplayMargin,
      computeFroudeScaling,
      computePhysics,
      computeAnalytic155,
      computeDesignSpace,
      computeThetaSweep,
      computePresetComparison,
      computeCrushCore
    };
  }));
