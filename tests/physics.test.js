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

console.log('\nALL PHYSICS TESTS PASSED.');
