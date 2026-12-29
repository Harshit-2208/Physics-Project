'use strict';

const assert = require('assert');
const P = require('../js/physics.js');

const BASELINE = [
  { zeta: 0.15, peakG: 10.52, strokeMm: 33.7, bounce: true,  anaG: 11.59, anaStrokeMm: 33.3 },
  { zeta: 0.70, peakG: 17.96, strokeMm: 18.9, bounce: false, anaG: 17.94, anaStrokeMm: 18.7 },
  { zeta: 0.80, peakG: 20.52, strokeMm: 17.5, bounce: false, anaG: 20.50, anaStrokeMm: 17.3 },
  { zeta: 1.40, peakG: 35.89, strokeMm: 11.8, bounce: false, anaG: 35.88, anaStrokeMm: 11.7 }
];

console.log('=== Project 26 Physics Module Test Suite (js/physics.js) ===\n');

// 1. Baseline reproduction, energy closure < 2%, and analytic §15.5 check
console.log('Baseline Table (Earth, m=1.5 kg, H=0.30 m, k_leg=1500 N/m, theta=35 deg, mu=0.75):');
for (const tc of BASELINE) {
  const params = Object.assign({}, P.DEFAULT_PARAMS, { zeta: tc.zeta });
  const res = P.computePhysics(params);
  const s = res.simSummary;
  const ana = P.computeAnalytic155(params, s, res.simFallTime, res.simTotalTime);

  assert.strictEqual(res.simError, false, `Unexpected simError for zeta=${tc.zeta}`);
  assert(Math.abs(s.gMax - tc.peakG) <= 0.05, `zeta=${tc.zeta}: peakG ${s.gMax.toFixed(2)} != ${tc.peakG}`);
  assert(Math.abs(s.yMax_mm - tc.strokeMm) <= 0.15, `zeta=${tc.zeta}: stroke ${s.yMax_mm.toFixed(1)} != ${tc.strokeMm}`);
  assert.strictEqual(s.bounced, tc.bounce, `zeta=${tc.zeta}: bounce ${s.bounced} != ${tc.bounce}`);
  assert(s.energyClosurePct < 2.0, `zeta=${tc.zeta}: energy closure ${s.energyClosurePct.toFixed(2)}% >= 2%`);
  assert.strictEqual(ana.valid, true, `zeta=${tc.zeta}: analytic should be valid on level drop`);
  assert(Math.abs(ana.peakG - tc.anaG) <= 0.05, `zeta=${tc.zeta}: analytic peakG ${ana.peakG.toFixed(2)} != ${tc.anaG}`);
  assert(Math.abs(ana.peakStroke_mm - tc.anaStrokeMm) <= 0.15, `zeta=${tc.zeta}: analytic stroke ${ana.peakStroke_mm.toFixed(1)} != ${tc.anaStrokeMm}`);

  console.log(
    `  zeta=${tc.zeta.toFixed(2)} | Sim: ${s.gMax.toFixed(2)} G, ${s.yMax_mm.toFixed(1)} mm, bounce=${s.bounced ? 'yes' : 'no '}` +
    ` | Analytic: ${ana.peakG.toFixed(2)} G (${ana.errPeakGPct >= 0 ? '+' : ''}${ana.errPeakGPct.toFixed(1)}%), ${ana.peakStroke_mm.toFixed(1)} mm` +
    ` | E-closure: ${s.energyClosurePct.toFixed(2)}%`
  );
}

// 2. Feature 1: Per-leg lumped mass/inertia toggle
{
  const rLeg = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { useLegInertia: true, legMassFrac: 0.06 }));
  assert(!rLeg.simError, 'Leg inertia run must not error');
  assert(rLeg.simSummary.energyClosurePct < 2.0, `Leg inertia energy closure ${rLeg.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
  console.log(`\n[1] Leg Inertia (6%/leg): peakG=${rLeg.simSummary.gMax.toFixed(2)} G, stroke=${rLeg.simSummary.yMax_mm.toFixed(1)} mm, E-closure=${rLeg.simSummary.energyClosurePct.toFixed(2)}%`);
}

// 3. Feature 2: Piecewise elastic-plastic crushable honeycomb mode
{
  const rCrush = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { useCrushCore: true, crushForcePerLegN: 60 }));
  const last = rCrush.simData[rCrush.simData.length - 1];
  assert(!rCrush.simError, 'Crush-core run must not error');
  assert(!rCrush.simSummary.bounced, 'Crush-core must not bounce');
  assert(last.Ed_plastic > 1.0, `Crush-core plastic work W_p should be > 1 J (got ${last.Ed_plastic.toFixed(2)} J)`);
  assert(rCrush.simSummary.energyClosurePct < 2.0, `Crush-core energy closure ${rCrush.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
  console.log(`[2] Crushable Honeycomb (60 N/leg): peakG=${rCrush.simSummary.gMax.toFixed(2)} G, stroke=${rCrush.simSummary.yMax_mm.toFixed(1)} mm, W_p=${last.Ed_plastic.toFixed(2)} J, E_visc=${last.Ed_visc.toFixed(2)} J, E-closure=${rCrush.simSummary.energyClosurePct.toFixed(2)}%`);
}

// 4. C2: Footpad splay friction enforces mu >= tan(theta) by default:
// mu = 0.75 >= tan(35°) = 0.70 holds without splay slip; mu < tan(35°) triggers outward splay slip
{
  const rOk = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { mu: 0.75 }));
  const rSlip = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { mu: 0.50 }));
  const rZero = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { mu: 0.0 }));
  assert.strictEqual(rOk.simSummary.splay.pass, true, 'mu=0.75 at 35 deg must pass splay margin');
  assert.strictEqual(rOk.simSummary.splaySlipped, false, 'mu=0.75 >= tan 35° must not splay slip');
  assert.strictEqual(rSlip.simSummary.splay.pass, false, 'mu=0.50 at 35 deg must fail splay margin');
  assert.strictEqual(rSlip.simSummary.splaySlipped, true, 'mu=0.50 < tan 35° must trigger outward splay slip');
  assert.strictEqual(rZero.simSummary.splaySlipped, true, 'mu=0.00 < tan 35° must trigger outward splay slip');
  assert(rSlip.simSummary.gMax < rOk.simSummary.gMax, 'Outward splay slip should soften vertical peak load');
  assert(rSlip.simSummary.energyClosurePct < 2.0, `Splay-slip energy closure ${rSlip.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
  console.log(`[3] Splay Check (C2): mu=0.75 holds (${rOk.simSummary.gMax.toFixed(2)} G, margin +${rOk.simSummary.splay.activeMargin.toFixed(2)}); mu=0.50 slips (${rSlip.simSummary.gMax.toFixed(2)} G, E-closure=${rSlip.simSummary.energyClosurePct.toFixed(2)}%)`);
}

// 5. Feature 4: True static stick-slip friction (zero downhill creep on stable 20° slope)
{
  const rSlope = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { slopeDeg: 20, mu: 0.90 }));
  const last = rSlope.simData[rSlope.simData.length - 1];
  const vEnd = Math.hypot(last.vx, last.vy);
  assert(rSlope.simSummary.settled, 'Stable 20° slope with stick-slip friction must settle');
  assert(vEnd < 0.001, `Stick-slip final speed must be near zero (<1 mm/s), got ${(vEnd * 1000).toFixed(2)} mm/s`);
  console.log(`[4] Stick-Slip Friction (20° slope, mu=0.90): settled=${rSlope.simSummary.settled} at ${rSlope.simTotalTime.toFixed(2)} s, |v_end|=${(vEnd * 1000).toFixed(3)} mm/s, E-closure=${rSlope.simSummary.energyClosurePct.toFixed(2)}%`);
}

// 6. Feature 5: Optional Regolith / Footpad Sinking
{
  const rReg = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { useRegolith: true, regolithK: 6000 }));
  assert(!rReg.simError, 'Regolith run must not error');
  assert(rReg.simSummary.maxSink_mm > 1.0, `Regolith sinkage should be > 1 mm (got ${rReg.simSummary.maxSink_mm.toFixed(2)} mm)`);
  assert(rReg.simSummary.energyClosurePct < 2.0, `Regolith energy closure ${rReg.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
  console.log(`[5] Regolith Sinking (k_soil=6000 N/m): maxSink=${rReg.simSummary.maxSink_mm.toFixed(1)} mm, stroke=${rReg.simSummary.yMax_mm.toFixed(1)} mm, peakG=${rReg.simSummary.gMax.toFixed(2)} G, E-closure=${rReg.simSummary.energyClosurePct.toFixed(2)}%`);
}

// 7. Feature 6: Dynamic Tip-Over Detection (tips dynamically even when alpha < alpha_max)
{
  const rDynTip = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { slopeDeg: 25, vx0: 2.2, mu: 1.0 }));
  assert(rDynTip.simSummary.tippedOver, 'High drift on 25° slope should tip dynamically');
  assert(rDynTip.simSummary.tippedDynamicallyBelowStatic, 'Must flag tippedDynamicallyBelowStatic when alpha < alpha_max');
  console.log(`[6] Dynamic Tip-Over (25° < alpha_max=${rDynTip.simSummary.alpha_max.toFixed(1)}°, vx=2.2 m/s): tipped=${rDynTip.simSummary.tippedOver}, dynamicBelowStatic=${rDynTip.simSummary.tippedDynamicallyBelowStatic}, maxRelTilt=${rDynTip.simSummary.maxRelTiltDeg.toFixed(1)}°`);
}

// 8. Feature 7: 1:10 Froude Scaling Helper
{
  const sc = P.computeFroudeScaling({ mFull: 1500, vFull: 2.5, kFull: 150000, g: 9.81 });
  assert(Math.abs(sc.mModel - 1.5) < 1e-6 && Math.abs(sc.kModel - 1500) < 1e-6, 'Froude 1:10 scaling math mismatch');
  console.log(`[7] 1:10 Froude Scaling (1500 kg, 2.5 m/s, 150 kN/m): m=${sc.mModel.toFixed(2)} kg, v=${sc.vModel.toFixed(2)} m/s (H=${sc.hModel.toFixed(3)} m), k=${sc.kModel.toFixed(0)} N/m`);
}

// 9. OpenStax §15.5 Zero-Damping Test (b = 0, zeta = 0): no artificial numerical damping, constant amplitude, SHM at w0
{
  const r0 = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.0 }));
  const last0 = r0.simData[r0.simData.length - 1];
  const peaks = [];
  for (let i = 1; i < r0.simData.length - 1; i++) {
    const prev = r0.simData[i - 1], cur = r0.simData[i], nxt = r0.simData[i + 1];
    if (cur.t > r0.simFallTime && cur.y_m > prev.y_m && cur.y_m >= nxt.y_m && cur.y_m > 0.005) {
      peaks.push(cur.y_m * 1000);
    }
  }
  const ampSpreadMm = Math.max(...peaks) - Math.min(...peaks);
  assert(!r0.simError, 'Zero-damping run must not error');
  assert(!r0.simSummary.settled, 'Zero-damping run must oscillate indefinitely until cap');
  assert(last0.Ed < 1e-9, `Zero-damping must dissipate ~0 J (got ${last0.Ed})`);
  assert(r0.simSummary.energyClosurePct < 0.05, `Zero-damping energy closure ${r0.simSummary.energyClosurePct.toFixed(4)}% >= 0.05%`);
  assert(peaks.length >= 6, `Zero-damping must sustain repeated cycles (got ${peaks.length})`);
  assert(ampSpreadMm < 0.2, `Zero-damping peak amplitude drifted by ${ampSpreadMm.toFixed(3)} mm`);
  assert(Math.abs(r0.simSummary.maxReboundHeight_mm - 300.0) < 1.5, `Zero-damping rebound height ${r0.simSummary.maxReboundHeight_mm.toFixed(1)} mm != 300 mm`);

  // Continuous-contact SHM check at small drop (H = 0.0001 m, b = 0): oscillates continuously at omega_0
  const rShm = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.0, H: 0.0001 }));
  assert(!rShm.simError && !rShm.simSummary.bounced, 'Small-amplitude b=0 contact SHM should not bounce');
  const shmFreqErr = Math.abs(rShm.simSummary.simOmegaD - rShm.simSummary.w0) / rShm.simSummary.w0 * 100;
  assert(shmFreqErr < 2.0, `Contact SHM frequency error ${shmFreqErr.toFixed(2)}% >= 2%`);
  console.log(`[8] Zero-Damping (b=0, ζ=0): ${peaks.length} constant peaks (spread ${ampSpreadMm.toFixed(3)} mm), rebHt=${r0.simSummary.maxReboundHeight_mm.toFixed(1)} mm, contact SHM ω=${rShm.simSummary.simOmegaD.toFixed(2)} vs ω₀=${rShm.simSummary.w0.toFixed(2)} rad/s, E-closure=${r0.simSummary.energyClosurePct.toFixed(4)}%`);
}

// 10. OpenStax §15.5 Exact Critical Damping (zeta = 1.00, b = b_c = sqrt(4*m*k_eff)): clean omega=0, zero NaNs, zero bounce
{
  const pCrit = Object.assign({}, P.DEFAULT_PARAMS, { zeta: 1.00 });
  const rCrit = P.computePhysics(pCrit);
  const aCrit = P.computeAnalytic155(pCrit, rCrit.simSummary, rCrit.simFallTime, rCrit.simTotalTime);
  assert(!rCrit.simError, 'Critical damping run must not error');
  assert(Math.abs(rCrit.simSummary.b_eff - rCrit.simSummary.b_crit) < 1e-6, 'b_eff must equal b_crit at zeta=1.00');
  assert.strictEqual(rCrit.simSummary.bounced, false, 'Critical damping must not bounce');
  assert.strictEqual(rCrit.simSummary.reboundCount, 0, 'Critical damping reboundCount must be 0');
  assert.strictEqual(aCrit.omega_d, null, 'Analytic omega_d must be null (clean omega=0) at zeta=1.00');
  assert.strictEqual(rCrit.simSummary.simOmegaD, null, 'Simulated omega_d must be null at zeta=1.00');
  assert(Number.isFinite(aCrit.peakG) && Number.isFinite(aCrit.peakStroke_mm), 'Critical damping analytic metrics must be finite (no NaNs)');
  assert(rCrit.simSummary.energyClosurePct < 2.0, `Critical damping energy closure ${rCrit.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
  console.log(`[9] Critical Damping (ζ=1.00, b=b_c=${rCrit.simSummary.b_crit.toFixed(1)} N·s/m): peakG=${rCrit.simSummary.gMax.toFixed(2)} G, stroke=${rCrit.simSummary.yMax_mm.toFixed(1)} mm, settle=${rCrit.simSummary.settleElapsed.toFixed(2)} s, E-closure=${rCrit.simSummary.energyClosurePct.toFixed(2)}%`);
}

// 11. OpenStax §15.5 High-Damping Stability Test (b >> b_c: zeta = 3.0, 5.0, 10.0)
{
  const hiLogs = [];
  for (const z of [3.0, 5.0, 10.0]) {
    const rHi = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: z }));
    assert(!rHi.simError, `High-damping zeta=${z} must not error`);
    assert(Number.isFinite(rHi.simSummary.gMax) && Number.isFinite(rHi.simSummary.yMax_mm), `High-damping zeta=${z} produced NaN`);
    assert.strictEqual(rHi.simSummary.bounced, false, `High-damping zeta=${z} must not bounce`);
    assert.strictEqual(rHi.simSummary.settled, true, `High-damping zeta=${z} must settle cleanly`);
    assert(rHi.simSummary.energyClosurePct < 2.0, `High-damping zeta=${z} closure ${rHi.simSummary.energyClosurePct.toFixed(2)}% >= 2%`);
    hiLogs.push(`ζ=${z}(${rHi.simSummary.yMax_mm.toFixed(1)}mm,E=${rHi.simSummary.energyClosurePct.toFixed(2)}%)`);
  }
  console.log(`[10] High-Damping Stability (b >> b_c): ${hiLogs.join(' | ')}`);
}

// 12. Small-Damping Limit, Eq. 15.24 Envelope & Fig. 15.27 3-Regime Comparison
{
  const rLow = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.05 }));
  const rMid = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.50 }));
  const rHiU = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.80 }));
  assert(rLow.simSummary.simOmegaD > rMid.simSummary.simOmegaD && rMid.simSummary.simOmegaD > rHiU.simSummary.simOmegaD,
    'In-contact damped frequency must decrease monotonically as damping increases');

  const a15 = P.computeAnalytic155(
    Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.15 }),
    P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.15 })).simSummary,
    0.247, 1.8
  );
  assert(a15.alpha > 0 && a15.A0_axial_mm > 0 && a15.wdRatio > 0.98, 'Eq. 15.24 envelope & small-damping ratio check failed');
  assert(a15.series.some(pt => pt.envUpper_mm !== null && pt.envLower_mm !== null), 'Envelope series missing upper/lower bounds');

  const comp = P.computePresetComparison(P.DEFAULT_PARAMS);
  assert.strictEqual(comp.length, 3, '3-regime comparison must return 3 regimes');
  assert(comp.some(c => Math.abs(c.zeta - 1.00) < 1e-6), '3-regime comparison must include exact critically damped zeta=1.00');
  console.log(`[11] Small-Damping Limit & Envelope (Eq. 15.24 / Fig. 15.26-15.27): ω_sim(0.05)=${rLow.simSummary.simOmegaD.toFixed(1)} > ω_sim(0.50)=${rMid.simSummary.simOmegaD.toFixed(1)} > ω_sim(0.80)=${rHiU.simSummary.simOmegaD.toFixed(1)} rad/s | α(0.15)=${a15.alpha.toFixed(2)} s⁻¹, A₀=${a15.A0_axial_mm.toFixed(1)} mm`);
}

console.log('\nALL PHYSICS TESTS PASSED.');
