'use strict';

const fs = require('fs');
const path = require('path');
const P = require('../js/physics.js');

const out = {
  baseline: [],
  repeat3x: [],
  strokeErrorGrowth: [],
  energyClosureScenarios: [],
  controlsEffect: [],
  failures: {},
  extremes: []
};

// A4, C1, C2: Baseline & Analytic §15.5
const expected = [
  { zeta: 0.15, expG: 10.52, expS: 33.7, expBounce: true,  anaG: 11.59, anaS: 33.3 },
  { zeta: 0.70, expG: 17.96, expS: 18.9, expBounce: false, anaG: 17.94, anaS: 18.7 },
  { zeta: 0.80, expG: 20.52, expS: 17.5, expBounce: false, anaG: 20.50, anaS: 17.3 },
  { zeta: 1.40, expG: 35.89, expS: 11.8, expBounce: false, anaG: 35.87, anaS: 11.7 }
];

for (const row of expected) {
  const params = Object.assign({}, P.DEFAULT_PARAMS, { zeta: row.zeta });
  const r = P.computePhysics(params);
  const a = P.computeAnalytic155(params, r.simSummary, r.simFallTime, r.simTotalTime);
  out.baseline.push({
    zeta: row.zeta,
    expG: row.expG, simG: +r.simSummary.gMax.toFixed(2),
    gDiffPct: +(((r.simSummary.gMax - row.expG) / row.expG) * 100).toFixed(2),
    expS: row.expS, simS: +r.simSummary.yMax_mm.toFixed(2),
    sDiffPct: +(((r.simSummary.yMax_mm - row.expS) / row.expS) * 100).toFixed(2),
    expBounce: row.expBounce, simBounce: r.simSummary.bounced,
    anaG: +a.peakG.toFixed(2), anaErrGPct: +a.errPeakGPct.toFixed(2),
    anaS: +a.peakStroke_mm.toFixed(2), anaErrSPct: +a.errStrokePct.toFixed(2),
    energyClosurePct: +r.simSummary.energyClosurePct.toFixed(4),
    settled: r.simSummary.settled,
    simTotalTime: +r.simTotalTime.toFixed(3)
  });
}

// A2: Repeat default drop 3 times end-to-end
for (let i = 1; i <= 3; i++) {
  const r = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS));
  out.repeat3x.push({
    run: i,
    fallTime: +r.simFallTime.toFixed(3),
    settled: r.simSummary.settled,
    passedAll: r.simSummary.passedAll,
    gMax: +r.simSummary.gMax.toFixed(2),
    yMax_mm: +r.simSummary.yMax_mm.toFixed(2)
  });
}

// C1: Error growth with stroke at zeta=0.15
for (const H of [0.055, 0.10, 0.30]) {
  const params = Object.assign({}, P.DEFAULT_PARAMS, { zeta: 0.15, H });
  const r = P.computePhysics(params);
  const a = P.computeAnalytic155(params, r.simSummary, r.simFallTime, r.simTotalTime);
  out.strokeErrorGrowth.push({
    H, simStroke_mm: +r.simSummary.yMax_mm.toFixed(1),
    simG: +r.simSummary.gMax.toFixed(2), anaG: +a.peakG.toFixed(2),
    errGPct: +a.errPeakGPct.toFixed(2)
  });
}

// C2: Energy closure in 6 scenarios
for (const sc of [
  { name: 'Level z=0.15', p: { zeta: 0.15 } },
  { name: 'Level z=0.70', p: { zeta: 0.70 } },
  { name: 'Level z=0.80', p: { zeta: 0.80 } },
  { name: 'Level z=1.40', p: { zeta: 1.40 } },
  { name: 'Slope 15 deg', p: { slopeDeg: 15, zeta: 0.70 } },
  { name: 'Drift vx=1.0 m/s', p: { vx0: 1.0, zeta: 0.70 } }
]) {
  const r = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, sc.p));
  out.energyClosureScenarios.push({
    name: sc.name,
    energyClosurePct: +r.simSummary.energyClosurePct.toFixed(4),
    passUnder2: r.simSummary.energyClosurePct < 2.0
  });
}

// A3: Every control effect
const base = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS)).simSummary;
for (const ct of [
  { name: 'mass (m=3.0)', p: { m: 3.0 } },
  { name: 'height (H=0.60)', p: { H: 0.60 } },
  { name: 'stiffness (k_leg=2500)', p: { k_leg: 2500 } },
  { name: 'damping (zeta=1.20)', p: { zeta: 1.20 } },
  { name: 'leg angle (thetaDeg=45)', p: { thetaDeg: 45 } },
  { name: 'slope (slopeDeg=15)', p: { slopeDeg: 15 } },
  { name: 'tilt (tiltDeg=10)', p: { tiltDeg: 10 } },
  { name: 'drift (vx0=1.0)', p: { vx0: 1.0 } },
  { name: 'friction level drop (mu=0.10)', p: { mu: 0.10 } },
  { name: 'friction 15 deg slope (mu=0.10 vs 0.75)', p: { slopeDeg: 15, mu: 0.10 }, refP: { slopeDeg: 15, mu: 0.75 } },
  { name: 'gravity Moon', p: { env: 'moon', g: 1.62 } },
  { name: 'gravity Mars', p: { env: 'mars', g: 3.71 } }
]) {
  const ref = ct.refP ? P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, ct.refP)).simSummary : base;
  const cur = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, ct.p)).simSummary;
  const changed = Math.abs(cur.gMax - ref.gMax) > 1e-4 || Math.abs(cur.yMax_mm - ref.yMax_mm) > 1e-4 || Math.abs(cur.maxRelTiltDeg - ref.maxRelTiltDeg) > 1e-3;
  out.controlsEffect.push({ name: ct.name, changed, refG: +ref.gMax.toFixed(2), curG: +cur.gMax.toFixed(2), refS: +ref.yMax_mm.toFixed(2), curS: +cur.yMax_mm.toFixed(2) });
}

// A6: Failures
out.failures = {
  bottomOut: (() => { const s = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { m: 3.5, H: 0.8, k_leg: 400, zeta: 0.2 })).simSummary; return { yMax_mm: +s.yMax_mm.toFixed(1), strokeFail: s.strokeFail }; })(),
  gLimit: (() => { const s = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { zeta: 1.4, gLimit: 22 })).simSummary; return { gMax: +s.gMax.toFixed(2), gFail: s.gFail }; })(),
  tipOver: (() => { const s = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, { slopeDeg: 35, vx0: 1.2 })).simSummary; return { maxRelTiltDeg: +s.maxRelTiltDeg.toFixed(1), tippedOver: s.tippedOver }; })()
};

// A7: Extreme slider min/max stress test
for (const ec of [
  { name: 'm min (0.5)', p: { m: 0.5 } }, { name: 'm max (5.0)', p: { m: 5.0 } },
  { name: 'H min (0.05)', p: { H: 0.05 } }, { name: 'H max (1.00)', p: { H: 1.00 } },
  { name: 'k_leg min (200)', p: { k_leg: 200 } }, { name: 'k_leg max (4000)', p: { k_leg: 4000 } },
  { name: 'theta min (15)', p: { thetaDeg: 15 } }, { name: 'theta max (55)', p: { thetaDeg: 55 } },
  { name: 'zeta min (0.05)', p: { zeta: 0.05 } }, { name: 'zeta max (1.50)', p: { zeta: 1.50 } },
  { name: 'slope max (35)', p: { slopeDeg: 35 } }, { name: 'tilt min (-25)', p: { tiltDeg: -25 } },
  { name: 'tilt max (+25)', p: { tiltDeg: 25 } }, { name: 'vx max (2.50)', p: { vx0: 2.50 } },
  { name: 'mu min (0.10)', p: { mu: 0.10 } }, { name: 'mu max (1.20)', p: { mu: 1.20 } },
  { name: 'ALL MAX combined', p: { m: 5.0, H: 1.0, k_leg: 4000, thetaDeg: 55, zeta: 1.50, slopeDeg: 35, tiltDeg: 25, vx0: 2.50, mu: 1.20 } },
  { name: 'ALL MIN combined', p: { m: 0.5, H: 0.05, k_leg: 200, thetaDeg: 15, zeta: 0.05, slopeDeg: 0, tiltDeg: -25, vx0: 0, mu: 0.10 } }
]) {
  const t0 = Date.now();
  const r = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, ec.p));
  const hasNaN = r.simError || !Number.isFinite(r.simSummary.gMax) || !Number.isFinite(r.simSummary.yMax_mm) || !Number.isFinite(r.simSummary.energyClosurePct);
  out.extremes.push({ name: ec.name, hasNaN, dtMs: Date.now() - t0, frames: r.simData.length });
}

fs.writeFileSync(path.join(__dirname, 'audit_results.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify(out, null, 2));
