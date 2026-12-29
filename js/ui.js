(function (root) {
  'use strict';

  const P = root.LanderPhysics;
  const S = root.LanderScene;

  // =========================================================================
  // 1. RUNTIME UI STATE
  // =========================================================================
  const params = Object.assign({}, P.DEFAULT_PARAMS);

  let simData = [];
  let simSummary = null;
  let simAnalytic = null;
  let simCrush = null;
  let simTotalTime = 0;
  let simFallTime = 0;
  let simEnergyTotal = 1;
  let simTime = 0;
  let isPaused = false;
  let playbackSpeed = 0.25;
  let lastFrameTime = 0;
  let simError = false;
  let simErrorMsg = '';
  let fbdViewMode = 'live';
  let fbdIsolationView = 'lander';
  let fbdTheme = 'dark';
  let explainActive = false;
  let explainStepIdx = 0;
  let posterViewActive = false;
  let showVectors3D = true;
  let showEnvelope = true;
  let plotHoverT = null;
  let lastDesignResult = null;
  let lastPresetComp = null;

  const SLIDER_SPECS = [
    { id: 'sl-m',     valId: 'val-m',     key: 'm',        fmt: v => `${v.toFixed(2)} kg` },
    { id: 'sl-H',     valId: 'val-H',     key: 'H',        fmt: v => `${v.toFixed(2)} m` },
    { id: 'sl-k',     valId: 'val-k',     key: 'k_leg',    fmt: v => `${v.toFixed(0)} N/m` },
    { id: 'sl-theta', valId: 'val-theta', key: 'thetaDeg', fmt: v => `${v.toFixed(0)}°` },
    { id: 'sl-zeta',  valId: 'val-zeta',  key: 'zeta',     fmt: v => `${v.toFixed(2)}` },
    { id: 'sl-glim',  valId: 'val-glim',  key: 'gLimit',   fmt: v => `${v.toFixed(1)} G` },
    { id: 'sl-slope', valId: 'val-slope', key: 'slopeDeg', fmt: v => `${v.toFixed(0)}°` },
    { id: 'sl-tilt',  valId: 'val-tilt',  key: 'tiltDeg',  fmt: v => `${v > 0 ? '+' : ''}${v.toFixed(0)}°` },
    { id: 'sl-vx',    valId: 'val-vx',    key: 'vx0',      fmt: v => `${v.toFixed(2)} m/s` },
    { id: 'sl-mu',    valId: 'val-mu',    key: 'mu',       fmt: v => `${v.toFixed(2)}` }
  ];

  const cleanZero = (v, d = 1) => {
    const eps = Math.pow(10, -d) / 2;
    return (Math.abs(v) < eps ? 0 : v).toFixed(d);
  };
  const cleanSignedZero = (v, d = 1) => {
    const eps = Math.pow(10, -d) / 2;
    const n = Math.abs(v) < eps ? 0 : v;
    return `${n > 0 ? '+' : ''}${n.toFixed(d)}`;
  };

  // =========================================================================
  // 2. SIMULATION DRIVER & FRAME SAMPLING
  // =========================================================================
  function runSimulation() {
    const res = P.computePhysics(params);
    simData = res.simData;
    simSummary = res.simSummary;
    simTotalTime = res.simTotalTime;
    simFallTime = res.simFallTime;
    simEnergyTotal = res.simEnergyTotal;
    simError = res.simError;
    simErrorMsg = res.simErrorMsg;
    if (simError) isPaused = true;

    simAnalytic = simError ? null : P.computeAnalytic155(params, simSummary, simFallTime, simTotalTime);
    // When Crush-Core is active, compute the baseline linear Spring-Damper run as the comparison overlay
    if (!simError && params.useCrushCore) {
      const refRes = P.computePhysics(Object.assign({}, params, { useCrushCore: false }));
      simCrush = {
        data: refRes.simData.map(f => ({ t: f.t, s_mm: Math.max(0, f.y_mm), gLoad: f.gLoad }))
      };
    } else {
      simCrush = null;
    }

    updateTelemetryUI();
    if (S) S.updateTerrainGeometry(params.slopeDeg);
    updateWalkthroughUI();
    updateValidationUI();
    updateCrushUI();
    updateScalingHelperUI();
    // Always populate Preset Overlay table so all 3 rows are ready; redraw canvases when expanded
    updatePresetOverlayUI();
    if (document.getElementById('secDesignMode')?.open) updateDesignModeUI();
    if (explainActive) applyExplainStep(explainStepIdx, true);
  }

  function sampleFrameAtTime(t) {
    if (simData.length === 0) return null;
    if (t <= simData[0].t) return simData[0];
    const last = simData[simData.length - 1];
    if (t >= last.t) return last;
    let lo = 0, hi = simData.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (simData[mid].t <= t) lo = mid;
      else hi = mid;
    }
    return simData[lo];
  }

  // =========================================================================
  // 3. TELEMETRY, CRITERIA (INCLUDING SPLAY MARGIN) & ENERGY UI
  // =========================================================================
  function setCritPill(id, label, ok, valueText, isWarning = false, titleText = '') {
    const el = document.getElementById(id);
    if (!el) return;
    if (titleText) el.title = titleText;
    const extraCls = id === 'crit-splay' ? ' cursor-help' : '';
    if (ok) {
      el.className = `crit-card bg-emerald-950/25 border-emerald-500/35${extraCls}`;
      el.innerHTML = `<div class="crit-card-head"><span class="text-slate-400 truncate">${label}</span><span class="text-emerald-300 font-bold shrink-0" aria-hidden="true">✓</span></div><div class="crit-card-val text-emerald-300">${valueText}</div>`;
    } else if (isWarning) {
      el.className = `crit-card bg-amber-950/35 border-amber-500/45${extraCls}`;
      el.innerHTML = `<div class="crit-card-head"><span class="text-slate-300 truncate">${label}</span><span class="text-amber-300 font-bold shrink-0" aria-hidden="true">⚠</span></div><div class="crit-card-val text-amber-300">${valueText}</div>`;
    } else {
      el.className = `crit-card bg-rose-950/35 border-rose-500/45${extraCls}`;
      el.innerHTML = `<div class="crit-card-head"><span class="text-slate-300 truncate">${label}</span><span class="text-rose-300 font-bold shrink-0" aria-hidden="true">✕</span></div><div class="crit-card-val text-rose-300">${valueText}</div>`;
    }
  }

  function updateScrubberBounds() {
    const sl = document.getElementById('sl-scrub');
    if (!sl) return;
    const maxT = Math.max(0.001, simTotalTime);
    sl.max = maxT.toFixed(4);
    sl.value = Math.min(maxT, simTime).toFixed(4);
    const valScrub = document.getElementById('val-scrub');
    if (valScrub) valScrub.textContent = `${Math.min(maxT, simTime).toFixed(3)} / ${simTotalTime.toFixed(3)} s`;
  }

  function updateTelemetryUI() {
    const s = simSummary;
    if (!s) return;

    const errBanner = document.getElementById('simErrorBanner');
    const badge = document.getElementById('statusBadge');
    const baseCls = 'vp-badge vp-hide-poster pointer-events-auto px-2.5 py-1 rounded-full text-[11px] font-bold tracking-wide border backdrop-blur-md ';
    if (s.simError) {
      badge.textContent = '✕ SIMULATION ERROR';
      badge.className = baseCls + 'bg-rose-950/95 border-rose-400 text-rose-100';
      if (errBanner) {
        errBanner.hidden = false;
        errBanner.textContent = `✕ Simulation error: ${simErrorMsg}`;
      }
      ['tel-w0', 'tel-bcrit', 'tel-ymax', 'tel-gmax', 'tel-alpha', 'tel-settle', 'tel-rebounds', 'tel-reb-height'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = 'ERR';
      });
      document.getElementById('tel-alpha-margin').textContent = 'Run halted';
      document.getElementById('tel-alpha-note').textContent = 'Invalid numerical state';
      setCritPill('crit-stroke', 'Stroke', false, 'Error');
      setCritPill('crit-gload', 'Load Factor', false, 'Error');
      setCritPill('crit-bounce', 'Bounce', false, 'Error');
      setCritPill('crit-tip', 'Stability', false, 'Error');
      setCritPill('crit-splay', 'Splay', false, 'Error');
      const btnScrubPlayErr = document.getElementById('btnScrubPlay');
      if (btnScrubPlayErr) btnScrubPlayErr.textContent = 'Play';
      ['hud-t', 'hud-y', 'hud-g', 'hud-pitch'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '--';
      });
      ['bar-ek-stack', 'bar-eg-stack', 'bar-es-stack', 'bar-ed-stack', 'bar-ek', 'bar-eg', 'bar-es', 'bar-ed'].forEach(id => {
        const el = document.getElementById(id);
        if (el && el.style) el.style.width = '0%';
      });
      ['en-ek-pct', 'en-eg-pct', 'en-es-pct', 'en-ed-pct'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '0%';
      });
      ['en-ek-val', 'en-eg-val', 'en-es-val', 'en-ed-val', 'en-tot'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '0.00 J';
      });
      const enClosure = document.getElementById('en-closure');
      if (enClosure) enClosure.textContent = 'Closure: ERR';
      const enNote = document.getElementById('energyPhaseNote');
      if (enNote) enNote.textContent = '— Simulation halted due to error';
      ['fbd-val-mg', 'fbd-val-fs', 'fbd-val-fd', 'fbd-val-ft'].forEach(id => {
        const el = document.getElementById(id);
        if (el) el.textContent = '-- N';
      });
      const elFnErr = document.getElementById('fbd-val-fn');
      if (elFnErr) elFnErr.textContent = 'F_n = -- N';
      const eqBarErr = document.getElementById('fbdEqBar');
      if (eqBarErr) eqBarErr.textContent = 'Simulation error — invalid parameters or numerical state.';
      const wtEqErr = document.getElementById('fbdDerivationSteps');
      if (wtEqErr) wtEqErr.textContent = 'Simulation error — check parameter bounds.';
      ['plotY', 'plotG', 'fbdCanvas'].forEach(cid => {
        const c = document.getElementById(cid);
        if (c && typeof c.getContext === 'function') {
          const c2d = c.getContext('2d');
          if (c2d && typeof c2d.clearRect === 'function') c2d.clearRect(0, 0, c.width, c.height);
        }
      });
      updateScrubberBounds();
      return;
    }

    if (errBanner) {
      errBanner.hidden = true;
      errBanner.textContent = '';
    }

    // Edge-case validation warnings (near-zero damping or 50 mm end-stop bottoming)
    const warnBanner = document.getElementById('simWarningBanner');
    if (warnBanner) {
      const warns = [];
      if (params.zeta <= 0.05) {
        warns.push(`Near-zero damping (ζ = ${params.zeta.toFixed(2)}): expect sustained oscillation and repeated rebounds.`);
      }
      if (s.strokeFail) {
        warns.push(`50 mm mechanical end stop engaged (k_stop = 80 kN/m, peak ${s.yMax_mm.toFixed(1)} mm) — increase k_leg or reduce drop height/mass.`);
      } else if (s.y_eq_mm > 40.0) {
        warns.push(`Low stiffness k_leg (${params.k_leg} N/m): static sag y_eq = ${s.y_eq_mm.toFixed(1)} mm is close to the 50 mm end stop.`);
      }
      if (s.splaySlipped) {
        warns.push(`Outward footpad splay slip active (μ = ${params.mu.toFixed(2)} < tan(θ+|α|) = ${s.splay.tanEff.toFixed(2)}).`);
      }
      if (warns.length > 0) {
        warnBanner.hidden = false;
        warnBanner.textContent = `⚠ ${warns.join(' • ')}`;
      } else {
        warnBanner.hidden = true;
        warnBanner.textContent = '';
      }
    }

    document.getElementById('tel-w0').textContent = `${s.w0.toFixed(1)} rad/s`;
    document.getElementById('tel-bcrit').textContent = `${s.b_crit.toFixed(1)} N·s/m`;
    document.getElementById('tel-ymax').textContent = `${s.yMax_mm.toFixed(1)} mm`;
    document.getElementById('tel-gmax').textContent = `${s.gMax.toFixed(2)} G`;
    document.getElementById('tel-alpha').textContent = `${s.alpha_max.toFixed(1)}°`;
    document.getElementById('plotGLimitLegend').textContent = `--- ${params.gLimit.toFixed(1)} G Limit`;

    // Main touchdown metrics: settling time, rebound count, max rebound height
    const elSettle = document.getElementById('tel-settle');
    if (elSettle) {
      elSettle.textContent = s.settled ? `${s.settleElapsed.toFixed(2)} s` : `>${s.settleElapsed.toFixed(2)} s`;
      elSettle.className = s.settled
        ? 'text-sm sm:text-base font-bold font-mono-tech text-sky-300 mt-0.5'
        : 'text-sm sm:text-base font-bold font-mono-tech text-amber-300 mt-0.5';
    }
    const elRebCnt = document.getElementById('tel-rebounds');
    if (elRebCnt) {
      const cnt = s.reboundCount || 0;
      elRebCnt.textContent = `${cnt}`;
      elRebCnt.className = cnt > 0
        ? 'text-sm sm:text-base font-bold font-mono-tech text-amber-300 mt-0.5'
        : 'text-sm sm:text-base font-bold font-mono-tech text-emerald-400 mt-0.5';
    }
    const elRebHt = document.getElementById('tel-reb-height');
    if (elRebHt) {
      const ht = s.maxReboundHeight_mm || 0;
      elRebHt.textContent = `${ht.toFixed(1)} mm`;
      elRebHt.className = ht > 1.5
        ? 'text-sm sm:text-base font-bold font-mono-tech text-amber-300 mt-0.5'
        : 'text-sm sm:text-base font-bold font-mono-tech text-emerald-400 mt-0.5';
    }
    syncBeffControls();

    // Energy closure badge (< 2% pass)
    const enClosure = document.getElementById('en-closure');
    if (enClosure) {
      const okClose = s.energyClosurePct < 2.0;
      enClosure.className = okClose
        ? 'text-xs font-mono-tech px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300'
        : 'text-xs font-mono-tech px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-300';
      enClosure.textContent = `${okClose ? '✓' : '⚠'} Energy closure: ${s.energyClosurePct.toFixed(2)}%`;
    }

    // Static + Dynamic tip-over safety margin
    const margin = s.staticTipMarginDeg;
    const cardAlpha = document.getElementById('card-alpha');
    const marginEl = document.getElementById('tel-alpha-margin');
    const dynTipEl = document.getElementById('tel-dyn-tip');
    const noteEl = document.getElementById('tel-alpha-note');
    const signStr = margin >= 0 ? '+' : '';
    if (dynTipEl) {
      if (s.tippedDynamicallyBelowStatic) {
        dynTipEl.className = 'text-[10px] font-mono-tech text-rose-300 font-semibold leading-tight mt-0.5';
        dynTipEl.textContent = `⚠ Dynamic tip-over (α < α_max! max ${s.maxRelTiltDeg.toFixed(0)}°)`;
      } else if (s.dynMomentumRisk) {
        dynTipEl.className = 'text-[10px] font-mono-tech text-amber-300 font-semibold leading-tight mt-0.5';
        dynTipEl.textContent = `⚠ High drift/momentum risk (eff ${s.effDynSlopeDeg.toFixed(1)}° > α_max) • max |φ−α|: ${s.maxRelTiltDeg.toFixed(1)}°`;
      } else {
        dynTipEl.className = 'text-[10px] font-mono-tech text-sky-300 leading-tight mt-0.5';
        dynTipEl.textContent = `Dyn max |φ−α|: ${s.maxRelTiltDeg.toFixed(1)}° (margin ${s.dynTipMarginDeg >= 0 ? '+' : ''}${s.dynTipMarginDeg.toFixed(1)}°)`;
      }
    }
    if (margin < 0) {
      cardAlpha.className = 'bg-rose-950/40 border border-rose-500/60 rounded-xl p-2.5 col-span-2 transition-colors';
      marginEl.className = 'text-[11px] font-mono-tech text-rose-300 mt-0.5';
      marginEl.textContent = `✕ Static ${margin.toFixed(1)}° (${params.slopeDeg}° slope)`;
      noteEl.textContent = 'Static check failed: slope exceeds α_max';
    } else if (s.tippedOver) {
      cardAlpha.className = 'bg-rose-950/40 border border-rose-500/60 rounded-xl p-2.5 col-span-2 transition-colors';
      marginEl.className = 'text-[11px] font-mono-tech text-amber-300 mt-0.5';
      marginEl.textContent = `Static ${signStr}${margin.toFixed(1)}° (${params.slopeDeg}° slope)`;
      noteEl.textContent = 'Tipped dynamically from impact / drift!';
    } else if (margin < 10) {
      cardAlpha.className = 'bg-amber-950/30 border border-amber-500/50 rounded-xl p-2.5 col-span-2 transition-colors';
      marginEl.className = 'text-[11px] font-mono-tech text-amber-300 mt-0.5';
      marginEl.textContent = `⚠ Static ${signStr}${margin.toFixed(1)}° (${params.slopeDeg}° slope)`;
      noteEl.textContent = 'Static α_max + live dynamic pitch check';
    } else {
      cardAlpha.className = 'bg-slate-900/80 border border-slate-800 rounded-xl p-2.5 col-span-2 transition-colors';
      marginEl.className = 'text-[11px] font-mono-tech text-emerald-300 mt-0.5';
      marginEl.textContent = `Static ${signStr}${margin.toFixed(1)}° (${params.slopeDeg}° slope)`;
      noteEl.textContent = 'Static α_max + live dynamic pitch check';
    }

    const cardY = document.getElementById('card-ymax');
    const telY = document.getElementById('tel-ymax');
    if (s.strokeFail) {
      cardY.className = 'bg-rose-950/40 border border-rose-500/60 rounded-xl p-3 transition-colors';
      telY.className = 'text-base sm:text-lg font-bold font-mono-tech text-rose-300 mt-0.5';
    } else {
      cardY.className = 'bg-slate-900/80 border border-slate-800 rounded-xl p-3 transition-colors';
      telY.className = 'text-base sm:text-lg font-bold font-mono-tech text-emerald-400 mt-0.5';
    }

    const cardG = document.getElementById('card-gmax');
    const telG = document.getElementById('tel-gmax');
    if (s.gFail) {
      cardG.className = 'bg-rose-950/40 border border-rose-500/60 rounded-xl p-3 transition-colors';
      telG.className = 'text-base sm:text-lg font-bold font-mono-tech text-rose-300 mt-0.5';
    } else {
      cardG.className = 'bg-slate-900/80 border border-slate-800 rounded-xl p-3 transition-colors';
      telG.className = 'text-base sm:text-lg font-bold font-mono-tech text-amber-400 mt-0.5';
    }

    // 5-Pill Safety & Informational Criteria Strip (standardized precision: 1 dec mm, 2 dec G)
    setCritPill('crit-stroke', 'Stroke', !s.strokeFail, `${s.yMax_mm.toFixed(1)}/${P.MAX_STROKE_MM} mm`, false,
      'Axial strut stroke limit 50 mm; stiff mechanical end stop (k_stop = 80 kN/m, damping ratio 0.65) engages past 50 mm.');
    setCritPill('crit-gload', 'Load Factor', !s.gFail, `${s.gMax.toFixed(2)}/${params.gLimit.toFixed(1)} G`, false,
      'Total ground-reaction force divided by m·9.81 (includes 1 G static weight at rest and ground friction).');
    const bounceTxt = s.bounced
      ? `${s.reboundCount || 1}× (${(s.maxReboundHeight_mm || 0).toFixed(0)} mm)`
      : 'None';
    setCritPill('crit-bounce', 'Bounce', !s.bounced, bounceTxt, true,
      'Chosen threshold (not a physical limit): all 4 legs > 1.5 mm clear of the ground after initial contact. Shows rebound count and peak rebound height.');
    setCritPill('crit-tip', 'Stability', !s.tippedOver, s.tippedOver ? 'Tipped' : 'Upright', false,
      'Chosen tip-over thresholds: relative tilt > 48°, chassis contact (k_ch = 25 kN/m) with tilt > 15°, or final tilt > 30°.');

    const sp = s.splay;
    const spSign = sp.activeMargin >= 0 ? '+' : '';
    const spFormula = sp.hasSlope
      ? `μ − tan(θ+α) = ${params.mu.toFixed(2)} − ${sp.tanEff.toFixed(2)} = ${spSign}${sp.activeMargin.toFixed(2)}`
      : `μ − tan(θ) = ${params.mu.toFixed(2)} − ${sp.tanTheta.toFixed(2)} = ${spSign}${sp.activeMargin.toFixed(2)}`;
    const spTip = `Footpad splay-friction check: splayed strut exerts F_axial·sin(θ), requiring μ ≥ tan(θ) on level ground (or μ ≥ tan(θ+|α|) on slope). Current: ${spFormula}. Pad friction enforces this outward splay threshold.`;
    setCritPill('crit-splay', 'Splay μ', sp.pass, `${spSign}${sp.activeMargin.toFixed(2)}`, true, spTip);

    if (s.tippedOver) {
      badge.textContent = '✕ TIPPED OVER';
      badge.className = baseCls + 'bg-rose-950/90 border-rose-500/70 text-rose-200';
    } else if (s.strokeFail && s.gFail) {
      badge.textContent = `✕ BOTTOMED OUT & > ${params.gLimit.toFixed(1)} G`;
      badge.className = baseCls + 'bg-rose-950/90 border-rose-500/70 text-rose-200';
    } else if (s.strokeFail) {
      badge.textContent = `✕ BOTTOMED OUT (${s.yMax_mm.toFixed(1)} > 50 mm)`;
      badge.className = baseCls + 'bg-rose-950/90 border-rose-500/70 text-rose-200';
    } else if (s.gFail) {
      badge.textContent = `✕ LOAD LIMIT EXCEEDED (${s.gMax.toFixed(2)} > ${params.gLimit.toFixed(1)} G)`;
      badge.className = baseCls + 'bg-rose-950/90 border-rose-500/70 text-rose-200';
    } else if (s.bounced) {
      badge.textContent = '⚠ BOUNCED — UNDERDAMPED';
      badge.className = baseCls + 'bg-amber-950/90 border-amber-500/70 text-amber-200';
    } else {
      badge.textContent = '✓ SAFE SMOOTH LANDING';
      badge.className = baseCls + 'bg-emerald-950/90 border-emerald-500/70 text-emerald-200';
    }

    updateScrubberBounds();
  }

  function updateEnergyUI(frame) {
    const tot = simEnergyTotal;
    const pEk = Math.min(100, Math.max(0, (frame.Ek / tot) * 100));
    const pEg = Math.min(100, Math.max(0, (frame.Eg / tot) * 100));
    const pEs = Math.min(100, Math.max(0, (frame.Es / tot) * 100));
    const pEd = Math.min(100, Math.max(0, (frame.Ed / tot) * 100));
    const sumP = Math.max(0.001, pEk + pEg + pEs + pEd);

    document.getElementById('bar-ek-stack').style.width = `${(pEk / sumP * 100).toFixed(1)}%`;
    document.getElementById('bar-eg-stack').style.width = `${(pEg / sumP * 100).toFixed(1)}%`;
    document.getElementById('bar-es-stack').style.width = `${(pEs / sumP * 100).toFixed(1)}%`;
    document.getElementById('bar-ed-stack').style.width = `${(pEd / sumP * 100).toFixed(1)}%`;

    document.getElementById('bar-ek').style.width = `${pEk.toFixed(1)}%`;
    document.getElementById('bar-eg').style.width = `${pEg.toFixed(1)}%`;
    document.getElementById('bar-es').style.width = `${pEs.toFixed(1)}%`;
    document.getElementById('bar-ed').style.width = `${pEd.toFixed(1)}%`;

    document.getElementById('en-ek-pct').textContent = `${pEk.toFixed(0)}%`;
    document.getElementById('en-eg-pct').textContent = `${pEg.toFixed(0)}%`;
    document.getElementById('en-es-pct').textContent = `${pEs.toFixed(0)}%`;
    document.getElementById('en-ed-pct').textContent = `${pEd.toFixed(0)}%`;

    document.getElementById('en-ek-val').textContent = `${frame.Ek.toFixed(2)} J`;
    document.getElementById('en-eg-val').textContent = `${frame.Eg.toFixed(2)} J`;
    document.getElementById('en-es-val').textContent = `${frame.Es.toFixed(2)} J`;
    document.getElementById('en-ed-val').textContent = `${frame.Ed.toFixed(2)} J`;
    const edSplitEl = document.getElementById('en-ed-split');
    if (edSplitEl) {
      const parts = [];
      if (frame.Ed_plastic > 0.005) parts.push(`W_p ${frame.Ed_plastic.toFixed(2)} J`);
      if (frame.Ed_visc > 0.005 || parts.length > 0) parts.push(`Visc ${frame.Ed_visc.toFixed(2)} J`);
      if (frame.Ed_other > 0.005) parts.push(`Pad/Soil ${frame.Ed_other.toFixed(2)} J`);
      edSplitEl.textContent = (frame.Ed_plastic > 0.005 || frame.Ed_other > 0.005) ? parts.join(' • ') : '';
    }
    document.getElementById('en-tot').textContent = `${tot.toFixed(2)} J`;

    const noteEl = document.getElementById('energyPhaseNote');
    const storyEl = document.getElementById('energyStoryText');
    if (frame.t < simFallTime) {
      noteEl.textContent = '— Free-fall: E_g → E_k';
      if (storyEl) storyEl.textContent = `Energy Story: Dropping from H = ${params.H.toFixed(2)} m converts gravitational potential (${frame.Eg.toFixed(2)} J) into kinetic energy (${frame.Ek.toFixed(2)} J). No spring storage or damping heat yet.`;
    } else if (pEs > 12) {
      noteEl.textContent = '— Compression: E_k → E_s + E_d';
      if (storyEl) storyEl.textContent = `Energy Story: Impact kinetic energy (${frame.Ek.toFixed(2)} J left) is compressing the 4 springs (${frame.Es.toFixed(2)} J stored, ${pEs.toFixed(0)}%) while the dampers convert ${frame.Ed.toFixed(2)} J (${pEd.toFixed(0)}%) irreversibly into heat.`;
    } else if (pEk > 5) {
      noteEl.textContent = '— Rebound / settling';
      if (storyEl) storyEl.textContent = `Energy Story: Stored spring energy returns as motion (${frame.Ek.toFixed(2)} J) while dampers continue dissipating heat (${frame.Ed.toFixed(2)} J, ${pEd.toFixed(0)}%) so oscillations die out.`;
    } else {
      noteEl.textContent = `— Settled (${pEd.toFixed(0)}% dissipated)`;
      if (storyEl) storyEl.textContent = `Energy Story: Settled — ${frame.Ed.toFixed(2)} J (${pEd.toFixed(0)}%) of the ${tot.toFixed(2)} J drop energy was dissipated by the dampers, leaving ${frame.Es.toFixed(2)} J stored statically in the 4 compressed springs.`;
    }
  }

  // =========================================================================
  // 4. TASK 2: ANALYTIC §15.5 VALIDATION PANEL UI
  // =========================================================================
  function updateValidationUI() {
    const wrap = document.getElementById('validationTableWrap');
    const statusEl = document.getElementById('validationStatus');
    const tbody = document.getElementById('validationTbody');
    const closureEl = document.getElementById('valEnergyClosure');
    if (!wrap || !tbody) return;

    if (!simSummary || !simAnalytic || simError) {
      wrap.classList.add('validation-disabled');
      if (statusEl) statusEl.textContent = 'Unavailable (simulation error)';
      tbody.innerHTML = '';
      if (closureEl) closureEl.textContent = '--';
      return;
    }

    const s = simSummary;
    const a = simAnalytic;
    if (closureEl) {
      const ok = s.energyClosurePct < 2.0;
      closureEl.className = ok ? 'font-mono-tech font-bold text-emerald-300' : 'font-mono-tech font-bold text-amber-300';
      closureEl.textContent = `${ok ? '✓' : '⚠'} ${s.energyClosurePct.toFixed(2)}% (target < 2.0%)`;
    }

    if (!a.valid) {
      wrap.classList.add('validation-disabled');
      if (statusEl) {
        statusEl.className = 'text-[11px] font-mono-tech px-2 py-0.5 rounded bg-amber-950/60 border border-amber-500/40 text-amber-300';
        statusEl.textContent = `Not valid: ${a.invalidReason}`;
      }
    } else {
      wrap.classList.remove('validation-disabled');
      if (statusEl) {
        statusEl.className = 'text-[11px] font-mono-tech px-2 py-0.5 rounded bg-emerald-950/60 border border-emerald-500/40 text-emerald-300';
        statusEl.textContent = 'Valid level-drop comparison (dashed line on stroke plot)';
      }
    }

    const fmtPct = v => Number.isFinite(v) ? `${v >= 0 ? '+' : ''}${v.toFixed(2)}%` : '—';
    const wdText = a.omega_d !== null ? `${a.omega_d.toFixed(2)} rad/s` : 'N/A (ζ ≥ 1)';
    const simWdText = (a.omega_d !== null && s.simOmegaD != null)
      ? `${s.simOmegaD.toFixed(2)} rad/s`
      : 'N/A (ζ ≥ 1)';
    const wdErrText = (a.omega_d !== null && Number.isFinite(a.errOmegaDPct))
      ? fmtPct(a.errOmegaDPct)
      : '—';
    const anaRatioTxt = a.omega_d !== null ? `${a.wdRatio.toFixed(3)}` : '0.000 (b ≥ b_c)';
    const simRatioVal = (a.omega_d !== null && s.simOmegaD != null && s.w0 > 0) ? (s.simOmegaD / s.w0) : null;
    const simRatioTxt = simRatioVal !== null ? `${simRatioVal.toFixed(3)}` : '0.000 (b ≥ b_c)';
    const ratioNoteTxt = a.omega_d !== null
      ? (params.zeta <= 0.20 ? 'Small-damping (ω≈ω₀)' : 'Damping-slowed')
      : 'Non-oscillatory';
    const bounceAnaTxt = a.bounced
      ? 'Yes'
      : (a.linearTension ? 'No (brief F<0 clamped)' : 'No');

    tbody.innerHTML = `
      <tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 text-slate-300">Peak Load Factor [G]</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${a.peakG.toFixed(2)} G</td>
        <td class="py-1.5 px-2 font-mono-tech text-amber-300">${s.gMax.toFixed(2)} G</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-200">${fmtPct(a.errPeakGPct)}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 text-slate-300">Peak Axial Stroke [mm]</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${a.peakStroke_mm.toFixed(1)} mm</td>
        <td class="py-1.5 px-2 font-mono-tech text-emerald-300">${s.yMax_mm.toFixed(1)} mm</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-200">${fmtPct(a.errStrokePct)}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 text-slate-300">Equilibrium Sag y_eq (axial s_eq)</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${a.y_eq_mm.toFixed(1)} (${a.s_eq_mm.toFixed(1)}) mm</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-200">${s.y_eq_mm.toFixed(1)} (${s.s_eq_mm.toFixed(1)}) mm</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-200">${fmtPct(a.errEqSagPct)}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 text-slate-300">Damped Frequency ω_d (Eq. 15.26)</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${wdText}</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-200">${simWdText}</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-200">${wdErrText}</td>
      </tr>
      <tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 text-slate-300">Frequency Ratio ω_d / ω₀</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${anaRatioTxt}</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-200">${simRatioTxt}</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-400 text-[10px]">${ratioNoteTxt}</td>
      </tr>
      <tr>
        <td class="py-1.5 pr-2 text-slate-300">Bounce / Lift-Off</td>
        <td class="py-1.5 px-2 font-mono-tech text-sky-300">${bounceAnaTxt}</td>
        <td class="py-1.5 px-2 font-mono-tech ${s.bounced ? 'text-amber-300' : 'text-emerald-300'}">${s.bounced ? `Yes (${s.reboundCount}×, ${(s.maxReboundHeight_mm || 0).toFixed(1)} mm)` : 'No'}</td>
        <td class="py-1.5 pl-2 font-mono-tech text-slate-400">${(s.bounced === a.bounced) ? 'Match' : 'Diff'}</td>
      </tr>
    `;
  }

  // =========================================================================
  // 5. INTERACTIVE FREE BODY DIAGRAM (FBD: A1–A8) & EXPLAIN MODE (A9)
  // =========================================================================
  const FBD_VIEW_CAPTIONS = {
    lander: 'Whole lander: external weight W = mg at CoM balanced by total ground normal N (per-leg N_i) and friction f.',
    leg: 'Isolated leg #1 (barrel, piston, spring, damper, footpad): internal F_k = k·s and F_c = b·ṡ sum to axial force F_ax.',
    footpad: 'Footpad #1 alone: ground normal N_i and friction f_i oppose strut axial force F_ax (vertical F·cosθ, radial splay F·sinθ).'
  };

  function setFbdView(view) {
    if (!FBD_VIEW_CAPTIONS[view]) return;
    fbdIsolationView = view;
    ['lander', 'leg', 'footpad'].forEach(v => {
      const btn = document.getElementById(`fbd-view-${v}`);
      if (!btn) return;
      btn.className = v === view
        ? 'px-2 py-1 rounded-md transition bg-sky-600 text-white shadow'
        : 'px-2 py-1 rounded-md transition text-slate-300 hover:text-white';
    });
    const cap = document.getElementById('fbdViewCaption');
    if (cap) cap.textContent = FBD_VIEW_CAPTIONS[view];
    const frame = sampleFrameAtTime(simTime) || simData[0];
    if (frame) drawFbd(frame);
  }

  function setFbdMode(mode, skipScrub = false) {
    fbdViewMode = mode;
    ['live', 'freefall', 'peakcomp', 'peakg', 'equilibrium', 'rebound'].forEach(m => {
      const btn = document.getElementById(`fbd-mode-${m}`);
      if (!btn) return;
      btn.className = m === mode
        ? 'px-2 py-1 rounded-md transition bg-sky-600 text-white shadow'
        : 'px-2 py-1 rounded-md transition text-slate-300 hover:text-white';
    });
    if (skipScrub || simError || !simSummary || simData.length === 0) return;

    if (mode === 'live') {
      if (isPaused) togglePause();
    } else if (mode === 'freefall') {
      scrubToTime(Math.max(0, simFallTime * 0.55), true);
    } else if (mode === 'peakcomp') {
      scrubToTime(simSummary.tPeakS || (simFallTime + 0.025), true);
    } else if (mode === 'peakg') {
      scrubToTime(simSummary.tPeakG || (simFallTime + 0.01), true);
    } else if (mode === 'equilibrium') {
      scrubToTime(simTotalTime, true);
    } else if (mode === 'rebound') {
      if (simSummary.bounced && simSummary.tRebound != null) {
        scrubToTime(simSummary.tRebound, true);
      } else {
        showToast('No rebound in this run (try Underdamped ζ = 0.15)');
        scrubToTime(Math.min(simTotalTime, (simSummary.tPeakS || simFallTime) + 0.08), true);
      }
    }
  }

  function updateWalkthroughUI() {
    const s = simSummary;
    if (!s || s.simError) return;

    const W = params.m * params.g;
    const alphaDecay = s.b_eff / (2.0 * params.m);
    const a = simAnalytic;
    const wdStr = (a && a.omega_d !== null)
      ? `<span class="text-sky-300 font-semibold">${a.omega_d.toFixed(2)} rad/s</span> (&omega;/&omega;&#8320; = ${a.wdRatio.toFixed(3)})`
      : `<span class="text-purple-300 font-semibold">0 rad/s (b &ge; b_c, non-oscillatory)</span>`;
    const solLine = params.zeta < 0.9999
      ? `x(t) = A&#8320;&middot;e<sup>&minus;&alpha;t</sup>cos(&omega;t + &phi;), &alpha; = b/(2m) = <span class="text-amber-300 font-semibold">${alphaDecay.toFixed(2)} s<sup>&minus;1</sup></span>, A&#8320; = <span class="text-amber-300 font-semibold">${a ? a.A0_axial_mm.toFixed(1) : '--'} mm</span>`
      : (Math.abs(params.zeta - 1.0) <= 0.005
        ? `Critically damped (b = b_c = ${s.b_crit.toFixed(1)} N&middot;s/m): x(t) = (A + Bt)e<sup>&minus;&omega;&#8320;t</sup> (&alpha; = ${alphaDecay.toFixed(2)} s<sup>&minus;1</sup>)`
        : `Overdamped (b = ${s.b_eff.toFixed(1)} &gt; b_c = ${s.b_crit.toFixed(1)} N&middot;s/m): dual exponential decay, no oscillation`);
    const derivEl = document.getElementById('fbdDerivationSteps');
    if (derivEl) {
      derivEl.innerHTML =
        `<div><span class="text-slate-400">1. Force Balance &amp; ODE (Eq. 15.23):</span> ma = &minus;bv &minus; kx &rArr; m&middot;x&Prime; + b&middot;x&prime; + k&middot;x = 0 around y_eq = mg/k_eff = ${s.y_eq_mm.toFixed(1)} mm (W = ${W.toFixed(1)} N)</div>` +
        `<div><span class="text-slate-400">2. Stiffness &amp; Critical Damping:</span> k_eff = 4k_leg cos&sup2;&theta; = <span class="text-sky-300 font-semibold">${s.k_eff.toFixed(0)} N/m</span> &bull; b_c = &radic;(4mk_eff) = <span class="text-purple-300 font-semibold">${s.b_crit.toFixed(1)} N&middot;s/m</span> &bull; b_eff = <span class="text-purple-300 font-semibold">${s.b_eff.toFixed(1)} N&middot;s/m</span> (&zeta; = ${params.zeta.toFixed(2)})</div>` +
        `<div><span class="text-slate-400">3. Natural Freq (Eq. 15.25):</span> &omega;&#8320; = &radic;(k_eff/m) = <span class="text-sky-300 font-semibold">${s.w0.toFixed(2)} rad/s</span></div>` +
        `<div><span class="text-slate-400">4. Damped Freq (Eq. 15.26):</span> &omega; = &radic;(&omega;&#8320;&sup2; &minus; (b/2m)&sup2;) = ${wdStr}</div>` +
        `<div><span class="text-slate-400">5. Solution &amp; Envelope (Eq. 15.24, Fig. 15.26):</span> ${solLine}</div>`;
    }
    const p1 = document.getElementById('wt-p1-stat');
    if (p1) p1.textContent = `v₀ = ${s.vImpact.toFixed(2)} m/s (${simFallTime.toFixed(2)} s)`;
    const p2 = document.getElementById('wt-p2-stat');
    if (p2) p2.textContent = `Peak: ${s.gMax.toFixed(2)} G / ${s.yMax_mm.toFixed(1)} mm`;
    const p3 = document.getElementById('wt-p3-stat');
    if (p3) p3.textContent = `y_eq = ${s.y_eq_mm.toFixed(1)} mm (s_eq = ${s.s_eq_mm.toFixed(1)} mm)`;

    const rUnder = document.getElementById('wt-reg-under');
    const rFast = document.getElementById('wt-reg-fast');
    const rCrit = document.getElementById('wt-reg-crit');
    const rOver = document.getElementById('wt-reg-over');
    const baseRow = 'w-full text-left flex items-baseline justify-between gap-2 px-2 py-1 rounded border transition ';
    if (rUnder && rFast && rCrit && rOver) {
      rUnder.className = baseRow + (params.zeta < 0.70 ? 'bg-amber-950/35 border-amber-500/50' : 'border-transparent hover:bg-slate-900');
      rFast.className = baseRow + (params.zeta >= 0.70 && params.zeta < 0.99 ? 'bg-sky-950/35 border-sky-500/50' : 'border-transparent hover:bg-slate-900');
      rCrit.className = baseRow + (params.zeta >= 0.99 && params.zeta <= 1.01 ? 'bg-emerald-950/35 border-emerald-500/50' : 'border-transparent hover:bg-slate-900');
      rOver.className = baseRow + (params.zeta > 1.01 ? 'bg-purple-950/35 border-purple-500/50' : 'border-transparent hover:bg-slate-900');
    }
  }

  function drawArrow2D(ctx, x1, y1, x2, y2, color, lineWidth = 2.6, dashed = false) {
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;
    const ux = dx / len, uy = dy / len;
    const headLen = Math.min(11, Math.max(7, len * 0.28));
    const headW = headLen * 0.48;

    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    if (dashed) ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2 - ux * (headLen * 0.7), y2 - uy * (headLen * 0.7));
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(x2, y2);
    ctx.lineTo(x2 - ux * headLen - uy * headW, y2 - uy * headLen + ux * headW);
    ctx.lineTo(x2 - ux * headLen + uy * headW, y2 - uy * headLen - ux * headW);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawFbdLabel(ctx, text, x, y, color, align = 'center', bounds = null, isLight = false) {
    ctx.save();
    const maxW = bounds ? bounds.w : Infinity;
    const maxH = bounds ? bounds.h : Infinity;
    let fontSize = 10.5;
    ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
    const padX = 5;
    let w = ctx.measureText(text).width + padX * 2;
    if (Number.isFinite(maxW) && w > maxW - 8) {
      fontSize = 9;
      ctx.font = `bold ${fontSize}px "JetBrains Mono", monospace`;
      w = ctx.measureText(text).width + padX * 2;
    }
    const h = 16;
    let bx = x - w / 2;
    if (align === 'left') bx = x;
    else if (align === 'right') bx = x - w;
    let by = y - h / 2;
    if (Number.isFinite(maxW)) bx = Math.max(4, Math.min(maxW - w - 4, bx));
    if (Number.isFinite(maxH)) by = Math.max(4, Math.min(maxH - h - 4, by));
    ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.94)' : 'rgba(2, 6, 23, 0.88)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx, by, w, h, 4) : ctx.rect(bx, by, w, h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, bx + w / 2, by + h / 2 + 0.5);
    ctx.restore();
  }

  function renderFbdToContext(ctx, w, h, frame, viewMode, theme) {
    const isLight = theme === 'light';
    const pal = isLight ? {
      bg: '#ffffff', grid: 'rgba(148, 163, 184, 0.22)', border: '#475569',
      title: '#0f172a', sub: '#475569', bodyFill: '#e2e8f0', bodyStroke: '#334155',
      groundFill: 'rgba(203, 213, 225, 0.6)', groundStroke: '#475569',
      W: '#b45309', N: '#0284c7', Fc: '#7e22ce', f: '#047857', Fax: '#be123c', axis: '#334155'
    } : {
      bg: '#020617', grid: 'rgba(30, 41, 59, 0.45)', border: '#64748b',
      title: '#f1f5f9', sub: '#94a3b8', bodyFill: '#1e293b', bodyStroke: '#94a3b8',
      groundFill: 'rgba(30, 41, 59, 0.55)', groundStroke: '#64748b',
      W: '#f59e0b', N: '#38bdf8', Fc: '#c084fc', f: '#34d399', Fax: '#fb7185', axis: '#94a3b8'
    };

    const W = params.m * params.g;
    const Fs = frame.Fs_n || 0;
    const Fstop = frame.Fstop_n || 0;
    const Fd = frame.Fd_n || 0;
    const Ft = frame.Ft_tot || 0;
    const FnLegs = frame.Fn_tot || 0;
    const Fch = frame.Fch_n || 0;
    const Fn = FnLegs + Fch;
    const slope = P.degToRad(params.slopeDeg);
    const theta = P.degToRad(params.thetaDeg);
    const cosS = Math.cos(slope), sinS = Math.sin(slope);
    const cosT = Math.cos(theta), sinT = Math.sin(theta);

    // Per-leg forces (leg #1)
    const Ni = (frame.legFn && frame.legFn[0] != null) ? frame.legFn[0] : (FnLegs / 4);
    const fi = Ft / 4;
    const Fk_leg = Fs / 4;
    const Fc_leg = Fd / 4;
    const Fax = Math.max(0, Ni / Math.max(0.25, cosT));
    const Fax_y = Fax * cosT;
    const Fax_x = Fax * sinT;
    const bounds = { w, h };

    // Background + faint grid
    ctx.fillStyle = pal.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = pal.grid;
    ctx.lineWidth = 1;
    for (let gx = 24; gx < w; gx += 24) { ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, h); ctx.stroke(); }
    for (let gy = 24; gy < h; gy += 24) { ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke(); }

    // A1: System boundary box + title + sign convention
    ctx.save();
    ctx.strokeStyle = pal.border;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(8, 28, w - 16, h - 54);
    ctx.setLineDash([]);
    ctx.restore();

    const titleText = viewMode === 'leg'
      ? `Free body diagram: isolated leg #1 (t = ${frame.t.toFixed(3)} s)`
      : (viewMode === 'footpad'
        ? `Free body diagram: footpad #1 alone (t = ${frame.t.toFixed(3)} s)`
        : `Free body diagram: lander, ${params.slopeDeg > 0 ? `${params.slopeDeg}° slope` : 'vertical'} touchdown (t = ${frame.t.toFixed(3)} s)`);
    ctx.fillStyle = pal.title;
    ctx.font = 'bold 11.5px "Inter", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(titleText, 10, 15);

    // A3: Linear force scale key ("1 cm = X N", assuming 37.8 px = 1 cm at 96 dpi)
    const maxRefF = viewMode === 'lander'
      ? Math.max(W, Fn, Math.abs(Fd), Math.abs(Ft), 15)
      : Math.max(Ni, Fax, Math.abs(Fk_leg), Math.abs(Fc_leg), Math.abs(fi), 5);
    const maxArrowPx = Math.min(82, h * 0.27);
    const pxPerN = maxArrowPx / maxRefF;
    const nPerCm = 37.8 / Math.max(1e-4, pxPerN);
    const scaleArrow = mag => Math.min(maxArrowPx, Math.max(mag > 0.05 ? 16 : 0, Math.abs(mag) * pxPerN));
    const hasHighRatioBreak = viewMode === 'lander' && (Fn / Math.max(0.1, W) > 10 || (W > 0.05 && W * pxPerN < 16));

    ctx.fillStyle = pal.sub;
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`Scale: 1 cm = ${nPerCm.toFixed(1)} N${hasHighRatioBreak ? ' (// min 16 px)' : ''}`, w - 10, 15);

    // A1: Coordinate axes (+y up, +x right, compression s+)
    const axX = 28, axY = h - 42;
    drawArrow2D(ctx, axX, axY, axX, axY - 22, pal.axis, 1.5);
    drawArrow2D(ctx, axX, axY, axX + 22, axY, pal.axis, 1.5);
    ctx.fillStyle = pal.axis;
    ctx.font = 'bold 9px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText('+y up', axX - 6, axY - 28);
    ctx.fillText('+x (s+ comp.)', axX + 25, axY + 3);

    // A3: Bottom Colour Legend
    const legItems = [
      { c: pal.W, t: 'W = mg' },
      { c: pal.N, t: 'N / F_k (spring)' },
      { c: pal.Fc, t: 'F_c (damper)' },
      { c: pal.f, t: 'f (friction)' },
      { c: pal.Fax, t: 'F_ax (strut)' }
    ];
    let lx = 12;
    const ly = h - 12;
    ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    legItems.forEach(item => {
      ctx.fillStyle = item.c;
      ctx.fillRect(lx, ly - 4, 9, 8);
      lx += 12;
      ctx.fillStyle = pal.sub;
      ctx.fillText(item.t, lx, ly);
      lx += ctx.measureText(item.t).width + 11;
    });

    // ---- VIEW (a): WHOLE LANDER ----
    if (viewMode === 'lander') {
      const tx = cosS, ty = sinS;
      const nx = sinS, ny = -cosS;
      const gx0 = w * 0.50, gy0 = h * 0.72;
      const strokeCompPx = frame.inContact ? Math.min(18, Math.max(0, (frame.y_mm / 50.0) * 16)) : 0;
      const legLenPx = 52 - strokeCompPx;
      const liftGapPx = frame.inContact ? 0 : 22;
      const comDist = 14 + legLenPx * cosT + liftGapPx;
      const comX = gx0 + nx * comDist;
      const comY = gy0 + ny * comDist;

      // Ground
      const span = Math.max(w * 0.36, 130);
      ctx.save();
      ctx.strokeStyle = pal.groundStroke; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(gx0 - tx * span, gy0 - ty * span); ctx.lineTo(gx0 + tx * span, gy0 + ty * span); ctx.stroke();
      ctx.restore();

      // Body & 2 visible legs
      const visPitch = Math.max(-0.5, Math.min(0.5, frame.pitch));
      const cosP = Math.cos(visPitch), sinP = Math.sin(visPitch);
      const toBody = (bx, by) => ({ x: comX + bx * cosP - by * sinP, y: comY + bx * sinP + by * cosP });
      const bW = 32, bH = 13;
      const footSpanX = bW * 0.72 + legLenPx * sinT;
      const footDropY = bH + legLenPx * cosT - 5;
      const footL = toBody(-footSpanX, footDropY), footR = toBody(footSpanX, footDropY);

      [[-1, footL], [1, footR]].forEach(([sgn, ft]) => {
        const hip = toBody(sgn * bW * 0.72, -bH * 0.25);
        ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(hip.x, hip.y); ctx.lineTo(ft.x, ft.y); ctx.stroke();
        ctx.strokeStyle = pal.N; ctx.lineWidth = 1.5;
        const dx = ft.x - hip.x, dy = ft.y - hip.y, len = Math.max(10, Math.hypot(dx, dy));
        const ux = dx / len, uy = dy / len, px = -uy, py = ux;
        ctx.beginPath();
        for (let k = 0; k <= 8; k++) {
          const frac = 0.22 + (k / 8) * 0.52;
          const amp = (k === 0 || k === 8) ? 0 : ((k % 2 === 0 ? 1 : -1) * 4.5);
          const sx = hip.x + ux * (len * frac) + px * amp, sy = hip.y + uy * (len * frac) + py * amp;
          if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(ft.x - tx * 9, ft.y - ty * 9); ctx.lineTo(ft.x + tx * 9, ft.y + ty * 9); ctx.stroke();
      });

      const tL = toBody(-bW * 0.85, -bH), tR = toBody(bW * 0.85, -bH), bR = toBody(bW, bH), bL = toBody(-bW, bH);
      ctx.fillStyle = pal.bodyFill; ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.moveTo(tL.x, tL.y); ctx.lineTo(tR.x, tR.y); ctx.lineTo(bR.x, bR.y); ctx.lineTo(bL.x, bL.y); ctx.closePath();
      ctx.fill(); ctx.stroke();

      // CoM marker
      ctx.beginPath(); ctx.arc(comX, comY, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = pal.bg; ctx.fill(); ctx.strokeStyle = pal.title; ctx.lineWidth = 1.3; ctx.stroke();

      // W = mg downward at CoM
      const lenW = scaleArrow(W);
      drawArrow2D(ctx, comX, comY + 6, comX, Math.min(h - 32, comY + 6 + lenW), pal.W, 2.8);
      drawFbdLabel(ctx, `W = mg = ${W.toFixed(1)} N`, comX + 10, Math.min(h - 42, comY + lenW * 0.7), pal.W, 'left', bounds, isLight);

      // Total Normal N & Spring F_k upward
      if (Fn > 0.05) {
        const lenN = scaleArrow(Fn);
        const sx0 = comX - 18, sy0 = comY - 6;
        const sy1 = Math.max(42, sy0 - lenN);
        drawArrow2D(ctx, sx0, sy0, sx0, sy1, pal.N, 2.8);
        if (hasHighRatioBreak) {
          const midY = (sy0 + sy1) * 0.5;
          ctx.save();
          ctx.strokeStyle = pal.bg; ctx.lineWidth = 4;
          ctx.beginPath(); ctx.moveTo(sx0 - 5, midY - 2); ctx.lineTo(sx0 + 5, midY + 2); ctx.stroke();
          ctx.strokeStyle = pal.N; ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(sx0 - 5, midY - 4); ctx.lineTo(sx0 + 5, midY);
          ctx.moveTo(sx0 - 5, midY + 1); ctx.lineTo(sx0 + 5, midY + 5);
          ctx.stroke();
          ctx.restore();
        }
        drawFbdLabel(ctx, `N = ${Fn.toFixed(1)} N (N_i=${Ni.toFixed(1)} | F_k=${Fs.toFixed(1)})`, sx0 - 6, sy1, pal.N, 'right', bounds, isLight);
      }
      // Damper F_c
      if (Math.abs(Fd) > 0.08) {
        const lenFd = scaleArrow(Fd);
        const dir = Fd >= 0 ? -1 : 1;
        const dx0 = comX + 18, dy0 = comY - 6;
        const dy1 = Math.max(42, Math.min(h - 36, dy0 + dir * lenFd));
        drawArrow2D(ctx, dx0, dy0, dx0, dy1, pal.Fc, 2.5);
        drawFbdLabel(ctx, `F_c = b·s′ = ${cleanSignedZero(Fd, 1)} N`, dx0 + 8, dy1, pal.Fc, 'left', bounds, isLight);
      }
      // Friction f
      if (frame.inContact && Math.abs(Ft) > 0.05) {
        const lenFt = scaleArrow(Ft);
        const sgn = Ft >= 0 ? 1 : -1;
        drawArrow2D(ctx, gx0, gy0 - 2, gx0 + tx * lenFt * sgn, gy0 - 2 + ty * lenFt * sgn, pal.f, 2.6);
        drawFbdLabel(ctx, `f = ${Math.abs(Ft).toFixed(1)} N (f_i=${Math.abs(fi).toFixed(1)})`, gx0 + tx * lenFt * sgn, gy0 + 14, pal.f, 'center', bounds, isLight);
      }
    }
    // ---- VIEW (b): ONE ISOLATED LEG (barrel, piston, spring, damper, footpad) ----
    else if (viewMode === 'leg') {
      const hipX = w * 0.36, hipY = h * 0.25;
      const len = Math.min(w, h) * 0.50;
      const footX = hipX + len * sinT;
      const footY = hipY + len * cosT;
      const ux = (footX - hipX) / len, uy = (footY - hipY) / len;
      const px = -uy, py = ux;

      // Upper clevis & barrel
      ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 8; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(hipX, hipY); ctx.lineTo(hipX + ux * len * 0.48, hipY + uy * len * 0.48); ctx.stroke();
      // Inner piston
      ctx.strokeStyle = pal.sub; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(hipX + ux * len * 0.42, hipY + uy * len * 0.42); ctx.lineTo(footX, footY); ctx.stroke();
      // Parallel spring zigzag (left side of barrel)
      ctx.strokeStyle = pal.N; ctx.lineWidth = 2;
      ctx.beginPath();
      for (let k = 0; k <= 10; k++) {
        const fr = 0.20 + (k / 10) * 0.56;
        const amp = (k === 0 || k === 10) ? 0 : ((k % 2 === 0 ? 1 : -1) * 6);
        const sx = hipX + ux * len * fr - px * 16 + px * amp;
        const sy = hipY + uy * len * fr - py * 16 + py * amp;
        if (k === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
      }
      ctx.stroke();
      // Parallel damper dashpot symbol (right side of barrel)
      const d1x = hipX + ux * len * 0.30 + px * 16, d1y = hipY + uy * len * 0.30 + py * 16;
      const d2x = hipX + ux * len * 0.66 + px * 16, d2y = hipY + uy * len * 0.66 + py * 16;
      ctx.strokeStyle = pal.Fc; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(d1x, d1y); ctx.lineTo(d2x, d2y); ctx.stroke();
      ctx.fillStyle = pal.Fc;
      ctx.fillRect((d1x + d2x) / 2 - 5, (d1y + d2y) / 2 - 5, 10, 10);

      // Footpad
      ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(footX - 20, footY); ctx.lineTo(footX + 20, footY); ctx.stroke();

      // Component labels
      ctx.fillStyle = pal.sub; ctx.font = 'bold 9.5px "Inter", sans-serif'; ctx.textAlign = 'left';
      ctx.fillText(`Barrel + Piston (θ=${params.thetaDeg}°)`, hipX + 14, hipY - 4);
      ctx.fillText('Spring (k_leg)', hipX - 88, hipY + len * 0.45);
      ctx.fillText('Damper (b_leg)', hipX + len * 0.55 + 24, hipY + len * 0.35);
      ctx.fillText('Footpad', footX + 24, footY + 3);

      // Force arrows on isolated leg
      const lenFax = scaleArrow(Fax);
      if (Fax > 0.05) {
        drawArrow2D(ctx, footX, footY, footX - ux * lenFax, footY - uy * lenFax, pal.Fax, 3);
        drawFbdLabel(ctx, `F_ax = ${Fax.toFixed(1)} N`, footX - ux * lenFax - 8, footY - uy * lenFax - 10, pal.Fax, 'right', bounds, isLight);
      }
      if (Ni > 0.05) {
        const lenNi = scaleArrow(Ni);
        drawArrow2D(ctx, footX, footY + 4, footX, Math.max(40, footY - lenNi), pal.N, 2.6);
        drawFbdLabel(ctx, `N_1 = ${Ni.toFixed(1)} N (F_k=${Fk_leg.toFixed(1)})`, footX + 12, footY - lenNi * 0.7, pal.N, 'left', bounds, isLight);
      }
      if (Math.abs(Fc_leg) > 0.05) {
        drawFbdLabel(ctx, `F_c,1 = ${cleanSignedZero(Fc_leg, 1)} N`, w - 16, 54, pal.Fc, 'right', bounds, isLight);
      }
      if (Math.abs(fi) > 0.02) {
        const sgn = fi >= 0 ? 1 : -1;
        drawArrow2D(ctx, footX, footY + 3, footX + sgn * scaleArrow(fi), footY + 3, pal.f, 2.4);
        drawFbdLabel(ctx, `f_1 = ${Math.abs(fi).toFixed(1)} N`, footX, footY + 18, pal.f, 'center', bounds, isLight);
      }
    }
    // ---- VIEW (c): FOOTPAD ALONE (N_i, friction f_i, strut F_ax + F·cosθ, F·sinθ) ----
    else {
      const px0 = w * 0.48, py0 = h * 0.64;
      // Ground line
      ctx.strokeStyle = pal.groundStroke; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(w * 0.14, py0 + 8); ctx.lineTo(w * 0.86, py0 + 8); ctx.stroke();
      // Ribbed footpad disc
      ctx.fillStyle = pal.bodyFill; ctx.strokeStyle = pal.bodyStroke; ctx.lineWidth = 2.2;
      ctx.beginPath(); ctx.roundRect ? ctx.roundRect(px0 - 34, py0 - 6, 68, 13, 4) : ctx.rect(px0 - 34, py0 - 6, 68, 13);
      ctx.fill(); ctx.stroke();

      // Strut axial force pushing down-outward along leg onto pad
      const lenFax = scaleArrow(Fax);
      if (Fax > 0.05) {
        const axStartX = px0 - lenFax * sinT, axStartY = py0 - 6 - lenFax * cosT;
        drawArrow2D(ctx, axStartX, axStartY, px0, py0 - 6, pal.Fax, 3);
        drawFbdLabel(ctx, `F_ax = ${Fax.toFixed(1)} N`, axStartX - 6, axStartY, pal.Fax, 'right', bounds, isLight);
        // Components: F·cosθ (vertical) & F·sinθ (outward splay)
        drawArrow2D(ctx, axStartX, axStartY, axStartX, py0 - 6, pal.Fax, 1.6, true);
        drawArrow2D(ctx, axStartX, py0 - 6, px0, py0 - 6, pal.Fax, 1.6, true);
        drawFbdLabel(ctx, `F·cosθ = ${Fax_y.toFixed(1)} N`, axStartX - 8, (axStartY + py0) / 2, pal.Fax, 'right', bounds, isLight);
        drawFbdLabel(ctx, `F·sinθ = ${Fax_x.toFixed(1)} N (splay)`, px0 + 10, py0 - 24, pal.Fax, 'left', bounds, isLight);
      }
      // Normal reaction N_i upward from ground
      if (Ni > 0.05) {
        const lenNi = scaleArrow(Ni);
        drawArrow2D(ctx, px0, py0 + 8 + lenNi * 0.65, px0, py0 + 8, pal.N, 2.8);
        drawFbdLabel(ctx, `N_1 = ${Ni.toFixed(1)} N`, px0 + 12, py0 + 24, pal.N, 'left', bounds, isLight);
      }
      // Friction f_i (direction follows actual sign of f_i; enforces outward splay mu >= tan(theta))
      const fSgn = Math.abs(fi) >= 0.05 ? (fi >= 0 ? 1 : -1) : -1;
      const lenFi = Math.max(fi !== 0 ? scaleArrow(fi) : 0, 26);
      drawArrow2D(ctx, px0, py0 + 8, px0 + fSgn * lenFi, py0 + 8, pal.f, 2.6, Math.abs(fi) < 0.05);
      const splayStatusTxt = simSummary && simSummary.splaySlipped ? 'SPLAY SLIP!' : 'μ ≥ tanθ OK';
      drawFbdLabel(ctx, `f_1 = ${cleanZero(Math.abs(fi), 1)} N (${splayStatusTxt})`, px0 + fSgn * (lenFi + 4), py0 + 24, pal.f, fSgn > 0 ? 'left' : 'right', bounds, isLight);
    }
  }

  function drawFbd(frame, forceSize = null, overrideTheme = null) {
    const canvas = document.getElementById('fbdCanvas');
    if (!canvas || !frame) return;

    const W = params.m * params.g;
    const Fs = frame.Fs_n || 0;
    const Fstop = frame.Fstop_n || 0;
    const Fd = frame.Fd_n || 0;
    const Ft = frame.Ft_tot || 0;
    const FnLegs = frame.Fn_tot || 0;
    const Fch = frame.Fch_n || 0;
    const Fn = FnLegs + Fch;
    const slope = P.degToRad(params.slopeDeg);
    const cosS = Math.cos(slope);
    const sinS = Math.sin(slope);

    const isSettledEq = Boolean(
      simSummary && !simSummary.tippedOver && !frame.chassisHit &&
      ((simSummary.settled && frame.t >= simTotalTime - 0.03) ||
       (Math.hypot(frame.vx, frame.vy) < 0.015 && Math.hypot(frame.ax, frame.ay) < 0.25 && Math.abs(Fd) < 0.15 && frame.t > simFallTime + 0.15))
    );
    let phaseNum = 2;
    if (!frame.inContact && frame.t <= simFallTime + 0.004) phaseNum = 1;
    else if (isSettledEq) phaseNum = 3;

    const elMg = document.getElementById('fbd-val-mg');
    const elFs = document.getElementById('fbd-val-fs');
    const elFn = document.getElementById('fbd-val-fn');
    const elFd = document.getElementById('fbd-val-fd');
    const elFt = document.getElementById('fbd-val-ft');
    const eqBar = document.getElementById('fbdEqBar');
    if (elMg) elMg.textContent = `${W.toFixed(1)} N`;
    if (elFs) elFs.textContent = Fstop > 0.1 ? `${Fs.toFixed(1)} N (+Stop)` : `${Fs.toFixed(1)} N`;
    if (elFn) elFn.textContent = Fch > 0.1 ? `N = ${Fn.toFixed(1)} N (+Hull)` : `N = ${Fn.toFixed(1)} N`;
    if (elFd) elFd.textContent = `${cleanSignedZero(Fd, 1)} N`;
    if (elFt) elFt.textContent = `${cleanZero(Math.abs(Ft), 1)} N${Math.abs(Ft) > 0.05 ? (Ft < 0 ? ' (←)' : ' (→)') : ''}`;

    const FnetY = Fn * cosS - Ft * sinS - W;
    const ay = FnetY / params.m;
    if (eqBar) {
      const slopeTerm = Math.abs(params.slopeDeg) > 0.01
        ? `N·cosα (${(Fn * cosS).toFixed(1)} N) − f·sinα (${(Ft * sinS).toFixed(1)} N)`
        : `N (${Fn.toFixed(1)} N)`;
      eqBar.textContent = `ΣF_y = ${slopeTerm} − mg (${W.toFixed(1)} N) = m·a_y = ${cleanSignedZero(FnetY, 1)} N  (a_y = ${cleanSignedZero(ay, 2)} m/s², LF = ${frame.gLoad.toFixed(2)} G)`;
    }

    [1, 2, 3].forEach(n => {
      const card = document.getElementById(`wt-phase-${n}`);
      if (!card) return;
      card.className = n === phaseNum
        ? 'rounded-lg border border-sky-400/70 bg-sky-950/30 p-2 transition-colors'
        : 'rounded-lg border border-slate-800 bg-slate-950/70 p-2 transition-colors';
    });

    const rect = forceSize || canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;

    const dpr = forceSize ? 1 : (window.devicePixelRatio || 1);
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    ctx.save();
    ctx.scale(dpr, dpr);
    renderFbdToContext(ctx, rect.width, rect.height, frame, fbdIsolationView, overrideTheme || fbdTheme);
    ctx.restore();
  }

  // A9: Guided 7-Step "Explain" Mode
  function getExplainSteps() {
    const s = simSummary || {};
    const tFall = simFallTime || 0.24;
    const tPeakS = s.tPeakS || (tFall + 0.02);
    const tPeakG = s.tPeakG || (tFall + 0.01);
    const tMid = tFall + (tPeakS - tFall) * 0.45;
    const tReb = (s.bounced && s.tRebound != null) ? s.tRebound : Math.min(simTotalTime, tPeakS + 0.09);
    const W = params.m * params.g;
    return [
      {
        title: '1. Free Fall (Pre-Touchdown)',
        t: Math.max(0, tFall * 0.5),
        highlight: 'body', highlightLabel: 'Lander Chassis', fbdView: 'lander', camera: 'iso',
        text: `The ${params.m.toFixed(2)} kg lander falls freely from H = ${params.H.toFixed(2)} m. Only gravity W = mg acts; legs are unloaded and gravitational energy converts into kinetic energy.`,
        math: `ΣF_y = −mg = −${W.toFixed(1)} N  ⇒  v₀ = √(2gH) = ${(s.vImpact || 0).toFixed(2)} m/s`
      },
      {
        title: '2. First Contact at Footpads',
        t: Math.min(simTotalTime, tFall + 0.003),
        highlight: 'footpad', highlightLabel: 'Footpad #1', fbdView: 'footpad', camera: 'leg',
        text: 'All 4 footpads touch the ground simultaneously (on a level drop). Because the struts are splayed at θ, ground normal force N_i creates an axial strut load F_ax = N_i / cos(θ).',
        math: `k_eff = 4·k_leg·cos²(${params.thetaDeg}°) = ${(s.k_eff || 0).toFixed(0)} N/m  |  splay check: μ − tanθ = ${s.splay && Number.isFinite(s.splay.levelMargin) ? s.splay.levelMargin.toFixed(2) : '--'}`
      },
      {
        title: '3. Springs Compress & Store Energy',
        t: Math.min(simTotalTime, tMid),
        highlight: 'spring', highlightLabel: 'Helical Springs', fbdView: 'leg', camera: 'leg',
        text: 'As the chassis descends, each telescoping strut compresses by axial stroke s. The 4 helical springs exert restoring force F_k = k_leg·s and store elastic energy E_s = Σ ½ k_leg s_i².',
        math: `F_s(vertical) ≈ k_eff · y   |   ω₀ = √(k_eff / m) = ${(s.w0 || 0).toFixed(1)} rad/s`
      },
      {
        title: '4. Damper Dissipates Impact Energy',
        t: Math.min(simTotalTime, tPeakG),
        highlight: 'damper', highlightLabel: 'Damper Struts', fbdView: 'leg', camera: 'leg',
        text: 'While downward speed ẏ is high, the viscous damper adds F_c = b_eff·ẏ, turning kinetic energy irreversibly into heat E_d. Too much damping (ζ > 1) spikes this initial shock load.',
        math: `b_eff = ζ·b_crit = ${params.zeta.toFixed(2)} × ${(s.b_crit || 0).toFixed(1)} = ${(s.b_eff || 0).toFixed(1)} N·s/m  |  Peak LF = ${(s.gMax || 0).toFixed(2)} G`
      },
      {
        title: '5. Peak Compression (Maximum Stroke)',
        t: Math.min(simTotalTime, tPeakS),
        highlight: 'leg', highlightLabel: 'Compressed Leg Struts', fbdView: 'lander', camera: 'iso',
        text: `Downward velocity reaches zero at maximum axial stroke s_max = ${(s.yMax_mm || 0).toFixed(1)} mm (end stop at 50 mm). Here damping force drops to zero and spring force peaks.`,
        math: `y″ + 2ζω₀y′ + ω₀²y = g  ⇒  s_max = ${(s.yMax_mm || 0).toFixed(1)} mm (${s.strokeFail ? 'HIT 50 mm STOP' : 'within 50 mm limit'})`
      },
      {
        title: '6. Rebound or Smooth Settle',
        t: tReb,
        highlight: 'body', highlightLabel: 'Lander Chassis', fbdView: 'lander', camera: 'iso',
        text: s.bounced
          ? `With low damping (ζ = ${params.zeta.toFixed(2)}), stored spring energy launches the lander back into the air (bounce > 1.5 mm).`
          : `With sufficient damping (ζ = ${params.zeta.toFixed(2)}), the damper absorbs the stored spring energy during extension so the pads stay planted with zero bounce.`,
        math: `One-way contact: F_n ≥ 0 (ground cannot pull down)  |  Bounce: ${s.bounced ? 'YES' : 'NO'}`
      },
      {
        title: '7. Static Equilibrium',
        t: simTotalTime,
        highlight: 'none', highlightLabel: '', fbdView: 'lander', camera: 'iso',
        text: 'All motion stops (ẏ = 0 ⇒ F_c = 0). The 4 springs statically support the lander weight at equilibrium sag y_eq = mg / k_eff, and the remaining drop energy is now heat E_d.',
        math: `N = mg = ${W.toFixed(1)} N (1.00 G)  |  y_eq = ${(s.y_eq_mm || 0).toFixed(1)} mm (axial s_eq = ${(s.s_eq_mm || 0).toFixed(1)} mm)`
      }
    ];
  }

  function applyExplainStep(idx, skipCamera = false) {
    const steps = getExplainSteps();
    explainStepIdx = Math.max(0, Math.min(steps.length - 1, idx));
    const st = steps[explainStepIdx];
    const badge = document.getElementById('explainStepBadge');
    const title = document.getElementById('explainStepTitle');
    const text = document.getElementById('explainStepText');
    const math = document.getElementById('explainStepMath');
    const hl = document.getElementById('explainStepHighlight');
    if (badge) badge.textContent = `Step ${explainStepIdx + 1} / ${steps.length}`;
    if (title) title.textContent = st.title;
    if (text) text.textContent = st.text;
    if (math) math.textContent = st.math;
    if (hl) {
      const hasHighlight = Boolean(st.highlightLabel && st.highlight && st.highlight !== 'none' && st.highlight !== 'all');
      hl.hidden = !hasHighlight;
      hl.textContent = hasHighlight ? `3D highlight: ${st.highlightLabel}` : '';
    }

    setFbdView(st.fbdView);
    if (S && typeof S.setHighlight === 'function') S.setHighlight(st.highlight || 'none');
    if (!skipCamera && S && st.camera && typeof S.setCamera === 'function') S.setCamera(st.camera);
    scrubToTime(st.t, true);
  }

  function toggleExplainMode(forceState = null) {
    explainActive = forceState !== null ? forceState : !explainActive;
    const panel = document.getElementById('explainPanel');
    const btn = document.getElementById('btnExplainMode');
    if (panel) panel.hidden = !explainActive;
    if (btn) {
      btn.setAttribute('aria-pressed', String(explainActive));
      btn.className = explainActive
        ? 'px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 border border-emerald-400/60 text-xs font-semibold text-white transition inline-flex items-center gap-1 shadow'
        : 'px-2.5 py-1 rounded-lg bg-indigo-600/90 hover:bg-indigo-500 border border-indigo-400/50 text-xs font-semibold text-white transition inline-flex items-center gap-1';
    }
    if (explainActive) {
      applyExplainStep(explainStepIdx);
      const sr = document.getElementById('scrollRegion');
      if (sr) sr.scrollTo({ top: 0, behavior: 'smooth' });
      if (panel && typeof panel.focus === 'function') panel.focus({ preventScroll: true });
    } else {
      if (S && typeof S.setHighlight === 'function') S.setHighlight('none');
      if (S && typeof S.setCamera === 'function') S.setCamera('iso');
      const frame = sampleFrameAtTime(simTime) || simData[0];
      if (frame && S) S.updateLanderPose(frame, params, simFallTime, simError, simSummary?.legTouchTimes);
    }
  }

  // =========================================================================
  // 6. SYNCHRONIZED 2D TELEMETRY PLOTS (+ ANALYTIC & CRUSH-CORE OVERLAYS)
  // =========================================================================
  function drawPlots(currentT) {
    drawSinglePlot('plotY', 'y_mm', '#38bdf8', P.MAX_STROKE_MM, currentT, true);
    drawSinglePlot('plotG', 'gLoad', '#f59e0b', params.gLimit, currentT, false);
  }

  function drawSinglePlot(canvasId, key, color, limitLine, currentT, isStrokePlot) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx || typeof ctx.fillRect !== 'function') return;
    ctx.save();
    ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, w, h);

    if (simData.length < 2) { ctx.restore(); return; }

    const padL = 60, padR = 14, padT = 18, padB = 28;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const tStart = Math.max(0, simFallTime - 0.05);
    const tEnd = simTotalTime;
    const visible = simData.filter(d => d.t >= tStart);
    if (visible.length < 2) { ctx.restore(); return; }

    let minVal = 0;
    let maxVal = limitLine ? limitLine * 1.15 : 1.0;
    for (let i = 0; i < visible.length; i++) {
      const v = visible[i][key];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    if (simCrush && simCrush.data) {
      for (let i = 0; i < simCrush.data.length; i++) {
        const cv = isStrokePlot ? simCrush.data[i].s_mm : simCrush.data[i].gLoad;
        if (cv > maxVal) maxVal = cv;
      }
    }
    maxVal *= 1.1;
    if (minVal < 0) minVal = Math.max(minVal, -30);

    const mapX = t => padL + ((t - tStart) / Math.max(1e-6, tEnd - tStart)) * plotW;
    const mapY = val => padT + plotH * (1 - (val - minVal) / Math.max(1e-6, maxVal - minVal));

    ctx.strokeStyle = 'rgba(51, 65, 85, 0.35)';
    ctx.lineWidth = 1;
    const midVal = maxVal * 0.5;
    ctx.beginPath(); ctx.moveTo(padL, mapY(midVal)); ctx.lineTo(padL + plotW, mapY(midVal)); ctx.stroke();

    const yZero = mapY(0);
    ctx.strokeStyle = '#334155';
    ctx.beginPath(); ctx.moveTo(padL, yZero); ctx.lineTo(padL + plotW, yZero); ctx.stroke();

    if (limitLine !== null) {
      const yLim = mapY(limitLine);
      ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 1.25; ctx.setLineDash([5, 4]);
      ctx.beginPath(); ctx.moveTo(padL, yLim); ctx.lineTo(padL + plotW, yLim); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Secondary uphill leg trace on stroke plot when sloped/tilted/drifting
    if (isStrokePlot && simSummary && simSummary.isDynamic2D) {
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.45)'; ctx.lineWidth = 1.1;
      ctx.beginPath();
      visible.forEach((d, idx) => {
        const px = mapX(d.t), py = mapY(Math.max(minVal, d.uphill_mm));
        if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.stroke();
    }

    // Task 2: Analytic §15.5 dashed overlay + OpenStax Fig. 15.26 exponential decay envelope on stroke plot
    if (isStrokePlot && simAnalytic && simAnalytic.valid && simAnalytic.series.length > 1) {
      if (showEnvelope && params.zeta < 0.999) {
        const envPts = simAnalytic.series.filter(pt => pt.t >= tStart && pt.t <= tEnd && pt.envUpper_mm !== null);
        if (envPts.length > 1) {
          ctx.save();
          // Shaded envelope band between s_eq + A0*e^(-alpha*t) and s_eq - A0*e^(-alpha*t)
          ctx.fillStyle = 'rgba(251, 191, 36, 0.08)';
          ctx.beginPath();
          envPts.forEach((pt, idx) => {
            const px = mapX(pt.t), py = mapY(Math.min(maxVal, Math.max(minVal, pt.envUpper_mm)));
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          for (let i = envPts.length - 1; i >= 0; i--) {
            const pt = envPts[i];
            ctx.lineTo(mapX(pt.t), mapY(Math.min(maxVal, Math.max(minVal, pt.envLower_mm))));
          }
          ctx.closePath();
          ctx.fill();

          // Upper & lower exponential envelope curves
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
          ctx.lineWidth = 1.25;
          ctx.setLineDash([3, 3]);
          ctx.beginPath();
          envPts.forEach((pt, idx) => {
            const px = mapX(pt.t), py = mapY(Math.min(maxVal, Math.max(minVal, pt.envUpper_mm)));
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.stroke();

          ctx.beginPath();
          envPts.forEach((pt, idx) => {
            const px = mapX(pt.t), py = mapY(Math.min(maxVal, Math.max(minVal, pt.envLower_mm)));
            if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
          });
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = '#fbbf24';
          ctx.font = 'bold 10px "JetBrains Mono", monospace';
          ctx.textAlign = 'right';
          ctx.fillText(`±A₀e^(-${simAnalytic.alpha.toFixed(1)}t)`, padL + plotW - 4, padT + 11);
          ctx.restore();
        }
      }

      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < simAnalytic.series.length; i++) {
        const pt = simAnalytic.series[i];
        if (pt.t < tStart || pt.t > tEnd) continue;
        const px = mapX(pt.t), py = mapY(Math.max(minVal, pt.s_mm));
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Optional comparison overlay (when Crush-Core is active, shows baseline linear Spring-Damper for comparison)
    if (params.useCrushCore && simCrush && simCrush.data.length > 1) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < simCrush.data.length; i++) {
        const pt = simCrush.data[i];
        if (pt.t < tStart || pt.t > tEnd) continue;
        const val = isStrokePlot ? pt.s_mm : pt.gLoad;
        const px = mapX(pt.t), py = mapY(Math.max(minVal, val));
        if (!started) { ctx.moveTo(px, py); started = true; } else ctx.lineTo(px, py);
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Simulated Spring-Damper Curve
    ctx.strokeStyle = color; ctx.lineWidth = 2;
    ctx.beginPath();
    visible.forEach((d, idx) => {
      const px = mapX(d.t), py = mapY(Math.max(minVal, d[key]));
      if (idx === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.stroke();

    if (currentT >= tStart && currentT <= tEnd) {
      const cx = mapX(currentT);
      ctx.strokeStyle = '#e2e8f0'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(cx, padT); ctx.lineTo(cx, padT + plotH); ctx.stroke();
    }

    // Hover crosshair & projector-readable live value readout pill
    if (plotHoverT !== null && plotHoverT >= tStart && plotHoverT <= tEnd) {
      const hf = sampleFrameAtTime(plotHoverT);
      if (hf) {
        const hx = mapX(hf.t);
        const hv = Math.max(minVal, hf[key]);
        const hy = mapY(hv);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath(); ctx.moveTo(hx, padT); ctx.lineTo(hx, padT + plotH); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = color; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(hx, hy, 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        const hoverTxt = isStrokePlot
          ? `t=${hf.t.toFixed(3)}s  s=${Math.max(0, hf.y_mm).toFixed(1)} mm`
          : `t=${hf.t.toFixed(3)}s  LF=${hf.gLoad.toFixed(2)} G`;
        ctx.font = 'bold 11.5px "JetBrains Mono", monospace';
        const tw = ctx.measureText(hoverTxt).width + 12;
        const bx = Math.min(padL + plotW - tw, Math.max(padL, hx + 8 > padL + plotW - tw ? hx - tw - 8 : hx + 8));
        const by = padT + 2;
        ctx.fillStyle = 'rgba(2, 6, 23, 0.92)';
        ctx.strokeStyle = color; ctx.lineWidth = 1.1;
        ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, tw, 20, 4) : ctx.rect(bx, by, tw, 20);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#f8fafc'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.fillText(hoverTxt, bx + 6, by + 10.5);
        ctx.restore();
      }
    }

    const unitStr = isStrokePlot ? ' mm' : ' G';
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 12.5px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${maxVal.toFixed(0)}${unitStr}`, padL - 6, padT + 10);
    ctx.fillText(`${midVal.toFixed(0)}${unitStr}`, padL - 6, mapY(midVal) + 4);
    ctx.fillText(`0${unitStr}`, padL - 6, yZero + 4);

    ctx.textAlign = 'right';
    const endLabel = simSummary && !simSummary.settled
      ? `+${(tEnd - simFallTime).toFixed(2)} s (5s cap)`
      : `+${(tEnd - simFallTime).toFixed(2)} s`;
    ctx.fillText(endLabel, padL + plotW, h - 7);
    ctx.textAlign = 'left';
    ctx.fillText('t=0 (Touchdown)', Math.max(padL, mapX(simFallTime) - 4), h - 7);
    ctx.restore();
  }

  // =========================================================================
  // 7. TASK 4A: DESIGN MODE, DESIGN-SPACE PLOT & THETA SWEEP
  // =========================================================================
  function getDesignInputs() {
    const dm = parseFloat(document.getElementById('dm-m')?.value || params.m);
    const dv0 = parseFloat(document.getElementById('dm-v0')?.value || Math.sqrt(2 * params.g * params.H));
    const dsmax = parseFloat(document.getElementById('dm-smax')?.value || P.MAX_STROKE_MM);
    const dglim = parseFloat(document.getElementById('dm-glim')?.value || params.gLimit);
    return {
      m: Number.isFinite(dm) && dm > 0 ? dm : params.m,
      g: params.g,
      v0: Number.isFinite(dv0) && dv0 > 0 ? dv0 : Math.sqrt(2 * params.g * params.H),
      maxStrokeMm: Number.isFinite(dsmax) && dsmax > 5 ? dsmax : P.MAX_STROKE_MM,
      gLimit: Number.isFinite(dglim) && dglim > 1 ? dglim : params.gLimit,
      thetaDeg: params.thetaDeg
    };
  }

  function updateDesignModeUI() {
    const recEl = document.getElementById('dmRecommendation');
    if (!recEl || simError) return;
    const inp = getDesignInputs();
    const ds = P.computeDesignSpace(inp);
    lastDesignResult = { inp, ds };
    const r = ds.recommendation;
    const hEq = (inp.v0 * inp.v0) / (2 * inp.g);
    const hClamped = Math.min(1.0, Math.max(0.05, hEq));
    const hWasClamped = Math.abs(hClamped - hEq) > 0.005;
    // Verify recommended (k_leg, zeta) directly in the full 4-leg simulator
    const simCheck = P.computePhysics(Object.assign({}, P.DEFAULT_PARAMS, {
      env: params.env, g: inp.g, m: inp.m, H: hClamped,
      k_leg: r.k_leg, thetaDeg: inp.thetaDeg, zeta: r.zeta, gLimit: inp.gLimit
    })).simSummary;
    const dGPct = ((simCheck.gMax - r.peakG) / Math.max(0.01, r.peakG)) * 100;
    const dSPct = ((simCheck.yMax_mm - r.stroke_mm) / Math.max(0.01, r.stroke_mm)) * 100;
    const simOk = !simCheck.strokeFail && !simCheck.gFail && !simCheck.bounced;
    const clampNote = hWasClamped ? ` (H clamped to ${hClamped.toFixed(2)} m slider max)` : '';

    recEl.innerHTML =
      `<div class="flex flex-wrap items-center justify-between gap-2">` +
        `<span class="font-semibold ${r.feasible ? 'text-emerald-300' : 'text-amber-300'}">${r.feasible ? '✓ Feasible Recommendation' : '⚠ Closest Tradeoff (No exact feasible point in bounds)'}</span>` +
        `<span class="text-[11px] text-slate-400">H_eq = ${hEq.toFixed(2)} m at g = ${inp.g} m/s² (${ds.method})</span>` +
      `</div>` +
      `<div class="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-2 font-mono-tech text-xs">` +
        `<div class="bg-slate-950/90 border border-slate-800 rounded p-2"><div class="text-[10px] text-slate-400">k_leg</div><div class="text-sky-300 font-bold">${r.k_leg} N/m</div></div>` +
        `<div class="bg-slate-950/90 border border-slate-800 rounded p-2"><div class="text-[10px] text-slate-400">ζ</div><div class="text-emerald-300 font-bold">${r.zeta.toFixed(2)}</div></div>` +
        `<div class="bg-slate-950/90 border border-slate-800 rounded p-2"><div class="text-[10px] text-slate-400">k_eff / b_crit</div><div class="text-slate-200 font-bold">${r.k_eff.toFixed(0)} / ${r.b_crit.toFixed(1)}</div></div>` +
        `<div class="bg-slate-950/90 border border-slate-800 rounded p-2"><div class="text-[10px] text-slate-400">Analytic Load / Stroke</div><div class="text-amber-300 font-bold">${r.peakG.toFixed(1)} G / ${r.stroke_mm.toFixed(1)} mm</div></div>` +
      `</div>` +
      `<div class="text-[11px] font-mono-tech text-slate-400 mt-1.5">b_eff = ζ·b_crit = ${r.zeta.toFixed(2)} × ${r.b_crit.toFixed(1)} = <span class="text-purple-300">${r.b_eff.toFixed(1)} N·s/m</span> (at θ = ${inp.thetaDeg}°)</div>` +
      `<div class="mt-1.5 px-2 py-1 rounded border font-mono-tech text-[11px] ${simOk ? 'bg-emerald-950/30 border-emerald-500/35 text-emerald-200' : 'bg-amber-950/30 border-amber-500/35 text-amber-200'}">` +
        `4-Leg Sim Check: <strong>${simCheck.gMax.toFixed(2)} G</strong> (${dGPct >= 0 ? '+' : ''}${dGPct.toFixed(1)}% vs analytic) &bull; <strong>${simCheck.yMax_mm.toFixed(1)} mm</strong> (${dSPct >= 0 ? '+' : ''}${dSPct.toFixed(1)}%) &bull; ${simOk ? '✓ PASS' : (simCheck.bounced ? '⚠ Bounced' : '⚠ Check limits')}${clampNote}` +
      `</div>`;

    drawDesignSpacePlot(ds);
    drawThetaSweepPlot(P.computeThetaSweep(params));
  }

  function drawDesignSpacePlot(ds) {
    const canvas = document.getElementById('plotDesignSpace');
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save(); ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, w, h);

    const padL = 52, padR = 14, padT = 18, padB = 28;
    const pw = w - padL - padR, ph = h - padT - padB;
    const maxS = Math.max(ds.maxStrokeMm * 1.4, 70);
    const maxG = Math.max(ds.gLimit * 1.6, 40);
    const mx = s => padL + Math.min(1, Math.max(0, s / maxS)) * pw;
    const my = g => padT + (1 - Math.min(1, Math.max(0, g / maxG))) * ph;

    // Shaded feasible region (s <= maxStrokeMm && G <= gLimit)
    const fx2 = mx(ds.maxStrokeMm), fy1 = my(ds.gLimit);
    ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
    ctx.fillRect(padL, fy1, fx2 - padL, (padT + ph) - fy1);
    ctx.strokeStyle = 'rgba(52, 211, 153, 0.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 3]);
    ctx.strokeRect(padL, fy1, fx2 - padL, (padT + ph) - fy1);
    ctx.setLineDash([]);

    // Grid points (k_leg x zeta, Analytic §15.5)
    for (let i = 0; i < ds.points.length; i++) {
      const pt = ds.points[i];
      if (pt.stroke_mm > maxS || pt.peakG > maxG) continue;
      ctx.fillStyle = pt.feasible ? 'rgba(52, 211, 153, 0.72)' : (pt.bounced ? 'rgba(245, 158, 11, 0.45)' : 'rgba(244, 63, 94, 0.42)');
      ctx.beginPath(); ctx.arc(mx(pt.stroke_mm), my(pt.peakG), 2.3, 0, Math.PI * 2); ctx.fill();
    }

    // Recommended point
    const rec = ds.recommendation;
    if (rec && rec.stroke_mm <= maxS && rec.peakG <= maxG) {
      ctx.fillStyle = '#34d399'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(mx(rec.stroke_mm), my(rec.peakG), 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    // Current simulator design marker
    if (simSummary && !simError) {
      const cx = mx(Math.min(maxS, simSummary.yMax_mm));
      const cy = my(Math.min(maxG, simSummary.gMax));
      ctx.fillStyle = '#38bdf8'; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, 5.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }

    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${maxG.toFixed(0)} G`, padL - 5, padT + 8);
    ctx.fillText(`${ds.gLimit.toFixed(0)} G`, padL - 5, fy1 + 4);
    ctx.fillText('0 G', padL - 5, padT + ph + 3);
    ctx.textAlign = 'center';
    ctx.fillText(`Max Axial Stroke [mm] (limit ${ds.maxStrokeMm} mm)`, padL + pw / 2, h - 7);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#94a3b8'; ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText('Blue=Current • Green=Recommended (Analytic §15.5)', padL + 4, padT + 10);
    ctx.restore();
  }

  function drawThetaSweepPlot(sweep) {
    const canvas = document.getElementById('plotThetaSweep');
    if (!canvas || !sweep || sweep.length < 2) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save(); ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, w, h);

    const padL = 46, padR = 46, padT = 18, padB = 26;
    const pw = w - padL - padR, ph = h - padT - padB;
    const maxG = Math.max(25, ...sweep.map(d => d.peakG)) * 1.1;
    const maxS = Math.max(50, ...sweep.map(d => d.stroke_mm)) * 1.1;
    const mx = th => padL + ((th - 15) / 40) * pw;
    const myG = g => padT + (1 - g / maxG) * ph;
    const myS = s => padT + (1 - s / maxS) * ph;

    // Load Factor curve (amber, left axis)
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 2;
    ctx.beginPath();
    sweep.forEach((d, i) => { const x = mx(d.thetaDeg), y = myG(d.peakG); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();

    // Stroke curve (sky, right axis)
    ctx.strokeStyle = '#38bdf8'; ctx.lineWidth = 2;
    ctx.beginPath();
    sweep.forEach((d, i) => { const x = mx(d.thetaDeg), y = myS(d.stroke_mm); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();

    // Current theta vertical marker
    const curX = mx(params.thetaDeg);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.7)'; ctx.lineWidth = 1.2; ctx.setLineDash([3, 3]);
    ctx.beginPath(); ctx.moveTo(curX, padT); ctx.lineTo(curX, padT + ph); ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.fillStyle = '#f59e0b'; ctx.textAlign = 'right';
    ctx.fillText(`${maxG.toFixed(0)} G`, padL - 5, padT + 8);
    ctx.fillText('0 G', padL - 5, padT + ph + 3);
    ctx.fillStyle = '#38bdf8'; ctx.textAlign = 'left';
    ctx.fillText(`${maxS.toFixed(0)} mm`, padL + pw + 5, padT + 8);
    ctx.fillText('0 mm', padL + pw + 5, padT + ph + 3);
    ctx.fillStyle = '#cbd5e1'; ctx.textAlign = 'center';
    ctx.fillText(`Leg Angle θ (15°–55°) • Current: ${params.thetaDeg}°`, padL + pw / 2, h - 7);
    ctx.restore();
  }

  // =========================================================================
  // 8. TASK 4B: PRESET OVERLAY COMPARISON (ζ = 0.15, 0.80, 1.40)
  // =========================================================================
  function updatePresetOverlayUI() {
    const tbody = document.getElementById('presetOverlayTbody');
    if (!tbody || simError) return;
    lastPresetComp = P.computePresetComparison(params);

    tbody.innerHTML = lastPresetComp.map(item => {
      const s = item.summary;
      const badgeCls = item.status === 'PASS'
        ? 'text-emerald-300 bg-emerald-950/50 border-emerald-500/40'
        : (item.status === 'WARN' ? 'text-amber-300 bg-amber-950/50 border-amber-500/40' : 'text-rose-300 bg-rose-950/50 border-rose-500/40');
      const setTxt = s.settled ? `${s.settleElapsed.toFixed(2)} s` : `>${s.settleElapsed.toFixed(2)} s`;
      return `<tr class="border-b border-slate-800/80">
        <td class="py-1.5 pr-2 font-semibold" style="color:${item.color}">${item.label}</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-200">${s.gMax.toFixed(2)} G</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-200">${s.yMax_mm.toFixed(1)} mm</td>
        <td class="py-1.5 px-2 font-mono-tech text-slate-300">${setTxt}</td>
        <td class="py-1.5 px-2 font-mono-tech ${s.bounced ? 'text-amber-300' : 'text-emerald-300'}">${s.bounced ? 'Yes' : 'No'}</td>
        <td class="py-1.5 pl-2"><span class="px-1.5 py-0.5 rounded border text-[10px] font-mono-tech ${badgeCls}">${item.reason}</span></td>
      </tr>`;
    }).join('');

    drawPresetOverlayPlot('plotPresetS', true);
    drawPresetOverlayPlot('plotPresetG', false);
  }

  function drawPresetOverlayPlot(canvasId, isStroke) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !lastPresetComp) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 20 || rect.height < 20) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.save(); ctx.scale(dpr, dpr);
    const w = rect.width, h = rect.height;
    ctx.fillStyle = '#020617'; ctx.fillRect(0, 0, w, h);

    const padL = 52, padR = 14, padT = 14, padB = 24;
    const pw = w - padL - padR, ph = h - padT - padB;
    const tEndRel = Math.min(2.0, Math.max(0.5, ...lastPresetComp.map(c => c.totalTime - c.fallTime)));
    const limitLine = isStroke ? P.MAX_STROKE_MM : params.gLimit;
    let maxVal = limitLine * 1.15;
    let minVal = 0;
    lastPresetComp.forEach(c => {
      c.data.forEach(d => {
        if (d.t < c.fallTime - 0.02) return;
        const v = isStroke ? d.y_mm : d.gLoad;
        if (v > maxVal) maxVal = v;
        if (v < minVal) minVal = v;
      });
    });
    maxVal *= 1.08;
    if (minVal < -25) minVal = -25;

    const mx = dtRel => padL + Math.min(1, Math.max(0, dtRel / tEndRel)) * pw;
    const my = val => padT + ph * (1 - (val - minVal) / Math.max(1e-6, maxVal - minVal));

    ctx.strokeStyle = '#334155'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, my(0)); ctx.lineTo(padL + pw, my(0)); ctx.stroke();

    ctx.strokeStyle = '#f43f5e'; ctx.lineWidth = 1.2; ctx.setLineDash([5, 4]);
    ctx.beginPath(); ctx.moveTo(padL, my(limitLine)); ctx.lineTo(padL + pw, my(limitLine)); ctx.stroke();
    ctx.setLineDash([]);

    lastPresetComp.forEach(c => {
      ctx.strokeStyle = c.color; ctx.lineWidth = 2;
      ctx.beginPath();
      let started = false;
      for (let i = 0; i < c.data.length; i++) {
        const d = c.data[i];
        const rel = d.t - c.fallTime;
        if (rel < 0 || rel > tEndRel) continue;
        const x = mx(rel), y = my(Math.max(minVal, isStroke ? d.y_mm : d.gLoad));
        if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
      }
      ctx.stroke();
    });

    const unit = isStroke ? ' mm' : ' G';
    ctx.fillStyle = '#cbd5e1'; ctx.font = 'bold 11px "JetBrains Mono", monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${maxVal.toFixed(0)}${unit}`, padL - 5, padT + 8);
    ctx.fillText(`0${unit}`, padL - 5, my(0) + 3);
    ctx.fillText(`+${tEndRel.toFixed(2)} s`, padL + pw, h - 6);
    ctx.textAlign = 'left';
    ctx.fillText('t=0', padL, h - 6);
    ctx.restore();
  }

  // =========================================================================
  // 9. OPTIONAL CRUSH-CORE COMPARISON UI
  // =========================================================================
  function updateCrushUI() {
    const box = document.getElementById('crushStatsBox');
    const ctrl = document.getElementById('crushControlsWrap');
    if (ctrl) ctrl.hidden = !params.useCrushCore;
    if (!box) return;
    if (!params.useCrushCore) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const s = simSummary;
    const last = simData.length ? simData[simData.length - 1] : null;
    if (last) {
      box.innerHTML = `<div class="bg-slate-950/85 border border-emerald-500/35 rounded p-2 font-mono-tech text-[11px]"><div class="text-slate-400">Honeycomb Crush (F_c=${params.crushForcePerLegN} N/leg)</div><div class="text-emerald-300 font-bold">W_p = ${last.Ed_plastic.toFixed(2)} J • Max plastic ${s.maxPlastic_mm.toFixed(1)} mm</div></div>`;
    }
  }

  function applyFroudeScalingFromInputs(silent = false) {
    const mFull = parseFloat(document.getElementById('sc-m-full')?.value || 1500);
    const vFull = parseFloat(document.getElementById('sc-v-full')?.value || 2.5);
    const kFull = parseFloat(document.getElementById('sc-k-full')?.value || 150000);
    const sc = P.computeFroudeScaling({ mFull, vFull, kFull, g: params.g });
    params.m = sc.clampedM;
    params.H = sc.clampedH;
    params.k_leg = sc.clampedK;
    syncAllControlsFromParams();
    runSimulation();
    triggerDrop();
    if (!silent) {
      showToast(`Applied 1:10 Froude scale: m=${params.m.toFixed(2)} kg, H=${params.H.toFixed(2)} m, k=${params.k_leg} N/m`);
    }
  }

  function updateScalingHelperUI() {
    const outEl = document.getElementById('scOutput');
    if (!outEl) return;
    const mFull = parseFloat(document.getElementById('sc-m-full')?.value || 1500);
    const vFull = parseFloat(document.getElementById('sc-v-full')?.value || 2.5);
    const kFull = parseFloat(document.getElementById('sc-k-full')?.value || 150000);
    const sc = P.computeFroudeScaling({ mFull, vFull, kFull, g: params.g });
    const autoOn = Boolean(document.getElementById('chkAutoScale')?.checked);
    outEl.textContent = `${autoOn ? '✓ Auto-synced' : 'Preview'} 1:10 Froude (g=${params.g}): m = ${sc.mModel.toFixed(2)} kg, v₀ = ${sc.vModel.toFixed(2)} m/s (H = ${sc.hModel.toFixed(3)} m), k_leg = ${sc.kModel.toFixed(0)} N/m`;
  }

  // =========================================================================
  // 10. EXPORTS (CSV, PLOT PNG, FBD PNG) & SHAREABLE URL (TASK 9)
  // =========================================================================
  function downloadTextFile(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportCanvasPng(canvasId, filename, toastMsg) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || typeof canvas.toDataURL !== 'function' || simError) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    showToast(toastMsg);
  }

  // A7: High-resolution FBD PNG export (>= 2400 px wide, light or dark theme)
  function exportFbdPng() {
    if (simError || simData.length === 0) return;
    const frame = sampleFrameAtTime(simTime) || simData[0];
    if (!frame) return;
    const expW = 2400, expH = 1400;
    const logicalW = 600, logicalH = 350;
    const off = document.createElement('canvas');
    off.width = expW;
    off.height = expH;
    const octx = off.getContext('2d');
    if (!octx) return;
    octx.save();
    octx.scale(expW / logicalW, expH / logicalH);
    renderFbdToContext(octx, logicalW, logicalH, frame, fbdIsolationView, fbdTheme);
    octx.restore();
    const url = off.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `fbd_${fbdIsolationView}_${fbdViewMode}_${fbdTheme}_2400px.png`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    showToast(`Exported 2400×1400 ${fbdTheme} FBD PNG (${fbdIsolationView})!`);
  }

  function exportSimulationCsv() {
    if (simData.length === 0) return;
    const lines = [
      `# Spacecraft Landing-Leg Simulator (OpenStax 15.5) — ${new Date().toISOString()}`,
      `# env=${params.env}, g=${params.g} m/s2, m=${params.m} kg, H=${params.H} m, k_leg=${params.k_leg} N/m, theta=${params.thetaDeg} deg, zeta=${params.zeta}, gLimit=${params.gLimit} G, slope=${params.slopeDeg} deg, tilt=${params.tiltDeg} deg, vx0=${params.vx0} m/s, mu=${params.mu}`,
      'time_s,x_m,axial_stroke_mm,pitch_deg,load_factor_G,F_total_N,leg1_axial_mm,leg2_axial_mm,leg3_axial_mm,leg4_axial_mm,Ek_J,Eg_J,Es_J,Ed_J'
    ];
    for (let i = 0; i < simData.length; i++) {
      const f = simData[i];
      lines.push([
        f.t.toFixed(4),
        f.xc.toFixed(4),
        Math.max(0, f.y_mm).toFixed(2),
        f.pitchDeg.toFixed(2),
        f.gLoad.toFixed(3),
        f.F_total.toFixed(2),
        ((f.legStroke ? f.legStroke[0] : Math.max(0, f.legPen[0])) * 1000).toFixed(2),
        ((f.legStroke ? f.legStroke[1] : Math.max(0, f.legPen[1])) * 1000).toFixed(2),
        ((f.legStroke ? f.legStroke[2] : Math.max(0, f.legPen[2])) * 1000).toFixed(2),
        ((f.legStroke ? f.legStroke[3] : Math.max(0, f.legPen[3])) * 1000).toFixed(2),
        f.Ek.toFixed(4), f.Eg.toFixed(4), f.Es.toFixed(4), f.Ed.toFixed(4)
      ].join(','));
    }
    const fname = `lander_${params.env}_m${params.m}_k${params.k_leg}_z${params.zeta.toFixed(2)}.csv`;
    downloadTextFile(lines.join('\n'), fname, 'text/csv;charset=utf-8');
    showToast(`Exported ${simData.length} rows to ${fname}`);
  }

  function buildShareUrl() {
    const q = new URLSearchParams({
      env: params.env,
      m: params.m.toFixed(2),
      H: params.H.toFixed(2),
      k: params.k_leg.toFixed(0),
      th: params.thetaDeg.toFixed(0),
      z: params.zeta.toFixed(2),
      gl: params.gLimit.toFixed(1),
      a: params.slopeDeg.toFixed(0),
      p0: params.tiltDeg.toFixed(0),
      vx: params.vx0.toFixed(2),
      mu: params.mu.toFixed(2)
    });
    if (params.useCrushCore) {
      q.set('cc', '1');
      q.set('cf', (params.crushForcePerLegN || 60).toFixed(0));
    }
    const base = window.location.origin && window.location.origin !== 'null'
      ? `${window.location.origin}${window.location.pathname}`
      : window.location.href.split('?')[0];
    return `${base}?${q.toString()}`;
  }

  function loadParamsFromQuery() {
    if (!window.location || !window.location.search) return;
    const q = new URLSearchParams(window.location.search);
    const env = q.get('env');
    if (env && P.G_MAP[env]) {
      params.env = env;
      params.g = P.G_MAP[env];
    }
    const readNum = (key, paramKey, min, max) => {
      if (!q.has(key)) return;
      const v = parseFloat(q.get(key));
      if (Number.isFinite(v) && v >= min && v <= max) params[paramKey] = v;
    };
    readNum('m',  'm',        0.5, 5.0);
    readNum('H',  'H',        0.05, 1.0);
    readNum('k',  'k_leg',    200, 4000);
    readNum('th', 'thetaDeg', 15, 55);
    readNum('z',  'zeta',     0.0, 3.0);
    readNum('gl', 'gLimit',   3.0, 40.0);
    readNum('a',  'slopeDeg', 0, 35);
    readNum('p0', 'tiltDeg',  -25, 25);
    readNum('vx', 'vx0',      0, 2.5);
    readNum('mu', 'mu',       0.1, 1.2);
    if (q.get('cc') === '1') params.useCrushCore = true;
    readNum('cf', 'crushForcePerLegN', 15, 200);
  }

  function copyShareUrl() {
    const url = buildShareUrl();
    if (window.history && typeof window.history.replaceState === 'function') {
      try { window.history.replaceState(null, '', url); } catch (_) {}
    }
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(url).then(
        () => showToast('Copied shareable parameter URL to clipboard!'),
        () => showToast('Updated browser URL with current parameters!')
      );
    } else {
      showToast('Updated browser URL with current parameters!');
    }
  }

  // =========================================================================
  // 11. PROJECT DOCS MODAL (LOADS ./README.md WITH COMPACT OFFLINE SUMMARY)
  // =========================================================================
  let readmeLoaded = false;

  function escapeHtml(str) {
    return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  async function openProjectDocsDialog() {
    const dlg = document.getElementById('readmeDialog');
    const body = document.getElementById('readmeDialogBody');
    const pill = document.getElementById('readmeSourcePill');
    if (!dlg || !body) return;
    dlg.showModal();
    if (readmeLoaded) return;

    const isHttp = window.location && (window.location.protocol === 'http:' || window.location.protocol === 'https:');
    if (isHttp && typeof fetch === 'function') {
      try {
        const resp = await fetch('./README.md', { cache: 'no-cache' });
        if (resp.ok) {
          const text = await resp.text();
          body.innerHTML = `<pre class="whitespace-pre-wrap font-sans text-xs sm:text-sm text-slate-200 leading-relaxed">${escapeHtml(text)}</pre>`;
          if (pill) pill.textContent = 'Live from ./README.md';
          readmeLoaded = true;
          return;
        }
      } catch (_) {}
    }
    body.innerHTML = `
      <div class="space-y-2.5 text-xs sm:text-sm text-slate-300">
        <p><strong class="text-slate-100">Project 26: Spacecraft Landing-Leg Mechanism</strong> — OpenStax University Physics &sect;15.5 (Damped Oscillations), 1:10 scale spring-damper study.</p>
        <div class="bg-slate-950 border border-slate-800 rounded-lg p-3 font-mono-tech text-xs text-sky-300 space-y-1">
          <div>k_eff = 4&middot;k_leg&middot;cos&sup2;(&theta;), &nbsp; b_crit = &radic;(4&middot;m&middot;k_eff), &nbsp; &omega;&#8320; = &radic;(k_eff / m)</div>
          <div>m&middot;y&Prime; + b_eff&middot;y&prime; + k_eff&middot;y = m&middot;g, &nbsp; E_s = &Sigma;(1/2&middot;k_leg&middot;s_i&sup2;) + E_stop + E_chassis</div>
        </div>
        <p class="text-slate-400">Open <a href="./README.md" target="_blank" rel="noopener noreferrer" class="text-sky-400 underline">README.md</a> directly for the full equations, magic-number table, validation results, limitations, and references.</p>
      </div>`;
    if (pill) pill.textContent = 'Offline Summary';
    readmeLoaded = true;
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toastBanner');
    if (!el) return;
    el.textContent = msg;
    el.dataset.visible = 'true';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.dataset.visible = 'false'; }, 2800);
  }

  // =========================================================================
  // 12. CONTROLS, PLAYBACK & ANIMATION LOOP
  // =========================================================================
  function computeCurrentBCrit() {
    const cosT = Math.cos(P.degToRad(params.thetaDeg));
    const kEff = 4.0 * params.k_leg * cosT * cosT;
    return Math.sqrt(4.0 * params.m * kEff);
  }

  function syncBeffControls() {
    const bCrit = computeCurrentBCrit();
    const bMax = Math.max(10, 3.0 * bCrit);
    const bEff = params.zeta * bCrit;
    const slB = document.getElementById('sl-beff');
    const numB = document.getElementById('num-beff');
    if (slB) {
      slB.max = bMax.toFixed(1);
      slB.value = Math.min(bMax, Math.max(0, bEff)).toFixed(1);
    }
    if (numB && document.activeElement !== numB) {
      numB.max = bMax.toFixed(1);
      numB.value = bEff.toFixed(1);
    }
  }

  function syncAllControlsFromParams() {
    SLIDER_SPECS.forEach(s => {
      const el = document.getElementById(s.id);
      if (el) el.value = String(params[s.key]);
      const valEl = document.getElementById(s.valId);
      if (valEl) valEl.textContent = s.fmt(params[s.key]);
    });
    syncBeffControls();

    ['earth', 'moon', 'mars'].forEach(e => {
      const btn = document.getElementById(`env-${e}`);
      if (!btn) return;
      btn.className = e === params.env
        ? 'p-2 rounded-lg border text-xs font-semibold transition bg-sky-600/20 border-sky-400 text-sky-300'
        : 'p-2 rounded-lg border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-xs font-semibold text-slate-300 transition';
    });

    // Sync optional crush-core toggle & slider
    const chkCr = document.getElementById('chkCrushCore');
    if (chkCr) chkCr.checked = Boolean(params.useCrushCore);
    const slCr = document.getElementById('sl-crush-f');
    if (slCr) slCr.value = String(params.crushForcePerLegN || 60);
    const vCr = document.getElementById('val-crush-f');
    if (vCr) vCr.textContent = `${(params.crushForcePerLegN || 60).toFixed(0)} N/leg`;

    // Keep Design Mode defaults in sync when reset
    const dmM = document.getElementById('dm-m');
    const dmV0 = document.getElementById('dm-v0');
    const dmG = document.getElementById('dm-glim');
    if (dmM && !dmM.dataset.userEdited) dmM.value = params.m.toFixed(2);
    if (dmV0 && !dmV0.dataset.userEdited) dmV0.value = Math.sqrt(2 * params.g * params.H).toFixed(2);
    if (dmG && !dmG.dataset.userEdited) dmG.value = params.gLimit.toFixed(1);
  }

  function applyDemoPreset(presetKey) {
    const preset = P.DEMO_PRESETS[presetKey];
    if (!preset) return;
    Object.assign(params, P.DEFAULT_PARAMS, preset.overrides);
    syncAllControlsFromParams();
    if (S) S.applyEnvironmentTheme(params.env);
    runSimulation();
    triggerDrop();
    showToast(`Loaded preset: ${preset.label}`);
  }

  function resetAllDefaults() {
    Object.assign(params, P.DEFAULT_PARAMS);
    ['dm-m', 'dm-v0', 'dm-glim'].forEach(id => {
      const el = document.getElementById(id);
      if (el) delete el.dataset.userEdited;
    });
    setSpeed(0.25);
    if (S) S.setCamera('iso');
    syncAllControlsFromParams();
    if (S) S.applyEnvironmentTheme(params.env);
    runSimulation();
    triggerDrop();
    showToast('Reset all parameters to default Earth baseline');
  }

  function setEnvironment(env) {
    if (!P.G_MAP[env]) return;
    params.env = env;
    params.g = P.G_MAP[env];
    if (document.getElementById('chkAutoScale')?.checked) {
      if (S) S.applyEnvironmentTheme(env);
      applyFroudeScalingFromInputs(true);
      return;
    }
    syncAllControlsFromParams();
    if (S) S.applyEnvironmentTheme(env);
    runSimulation();
    triggerDrop();
  }

  function setDampingPreset(z) {
    params.zeta = z;
    document.getElementById('sl-zeta').value = String(z);
    document.getElementById('val-zeta').textContent = z.toFixed(2);
    syncBeffControls();
    runSimulation();
    triggerDrop();
  }

  function setSpeed(spd) {
    playbackSpeed = spd;
    document.querySelectorAll('[data-speed]').forEach(btn => {
      const val = parseFloat(btn.getAttribute('data-speed'));
      btn.className = val === spd
        ? 'px-2 py-1 rounded-md transition bg-sky-600 text-white shadow'
        : 'px-2 py-1 rounded-md transition text-slate-300 hover:text-white';
    });
  }

  function togglePause() {
    if (simError) return;
    isPaused = !isPaused;
    if (!isPaused) {
      if (fbdViewMode !== 'live') setFbdMode('live', true);
      if (simTime >= simTotalTime - 1e-4) simTime = 0;
    }
    const btnPlay = document.getElementById('btnScrubPlay');
    if (btnPlay) btnPlay.textContent = isPaused ? 'Play' : 'Pause';
  }

  function triggerDrop() {
    simTime = 0;
    if (fbdViewMode !== 'live') setFbdMode('live', true);
    isPaused = simError;
    const btnPlay = document.getElementById('btnScrubPlay');
    if (btnPlay) btnPlay.textContent = isPaused ? 'Play' : 'Pause';
    if (!simError) renderAtCurrentTime();
  }

  function scrubToTime(targetT, keepFbdMode = false) {
    if (simError || simData.length === 0) return;
    if (!keepFbdMode && fbdViewMode !== 'live') setFbdMode('live', true);
    simTime = Math.min(simTotalTime, Math.max(0, targetT));
    isPaused = true;
    const btnPlay = document.getElementById('btnScrubPlay');
    if (btnPlay) btnPlay.textContent = 'Play';
    renderAtCurrentTime();
  }

  function updateEventTagUI(frame) {
    const tag = document.getElementById('vpEventTag');
    if (!tag || !simSummary || !frame) return;
    let text = '';
    let borderCls = 'border-sky-400/50 text-sky-200';
    if (Math.abs(frame.t - simFallTime) < 0.015) {
      text = `TOUCHDOWN  •  v₀ = ${simSummary.vImpact.toFixed(2)} m/s`;
      borderCls = 'border-sky-400/70 text-sky-200';
    } else if (simSummary.tPeakG != null && Math.abs(frame.t - simSummary.tPeakG) < 0.016) {
      text = `PEAK LOAD = ${simSummary.gMax.toFixed(2)} G${simSummary.gFail ? ' (EXCEEDED)' : ''}`;
      borderCls = simSummary.gFail ? 'border-rose-400/80 text-rose-200' : 'border-amber-400/70 text-amber-200';
    } else if (simSummary.tPeakS != null && Math.abs(frame.t - simSummary.tPeakS) < 0.016) {
      text = `PEAK STROKE = ${simSummary.yMax_mm.toFixed(1)} mm${simSummary.strokeFail ? ' (END STOP)' : ''}`;
      borderCls = simSummary.strokeFail ? 'border-rose-400/80 text-rose-200' : 'border-emerald-400/70 text-emerald-200';
    } else if (simSummary.bounced && simSummary.tRebound != null && Math.abs(frame.t - simSummary.tRebound) < 0.03) {
      text = 'REBOUND — AIRBORNE';
      borderCls = 'border-amber-400/70 text-amber-200';
    }
    if (text) {
      tag.textContent = text;
      tag.style.opacity = '';
      tag.className = `vp-hide-poster pointer-events-none absolute top-12 left-1/2 -translate-x-1/2 z-10 px-3 py-1 rounded-full bg-slate-950/90 border ${borderCls} text-[11px] font-mono-tech font-bold tracking-wide shadow-lg backdrop-blur-sm transition-opacity duration-200 opacity-100`;
    } else {
      tag.style.opacity = '';
      tag.classList.remove('opacity-100');
      tag.classList.add('opacity-0');
    }
  }

  function renderAtCurrentTime() {
    if (simError) {
      if (S) S.renderFrame();
      return;
    }
    if (simData.length > 0) {
      const frame = sampleFrameAtTime(simTime) || simData[0];
      if (S) {
        S.updateLanderPose(frame, params, simFallTime, simError, simSummary?.legTouchTimes);
        if (typeof S.updateTrajectoryAndGhost === 'function' && simSummary) {
          S.updateTrajectoryAndGhost(simData, simSummary.peakGFrame || simSummary.peakSFrame, frame.t);
        }
      }
      updateEnergyUI(frame);
      updateEventTagUI(frame);

      document.getElementById('hud-t').textContent = `${frame.t.toFixed(3)} s`;
      document.getElementById('hud-y').textContent = `${cleanZero(Math.max(0, frame.y_mm), 1)} mm`;
      document.getElementById('hud-g').textContent = `${frame.gLoad.toFixed(2)} G`;
      document.getElementById('hud-pitch').textContent = `${cleanZero(frame.pitchDeg, 1)}°`;

      const slScrub = document.getElementById('sl-scrub');
      if (slScrub) slScrub.value = frame.t.toFixed(4);
      const valScrub = document.getElementById('val-scrub');
      if (valScrub) valScrub.textContent = `${frame.t.toFixed(3)} / ${simTotalTime.toFixed(3)} s`;

      drawPlots(frame.t);
      drawFbd(frame);
    }
  }

  function animate(now) {
    requestAnimationFrame(animate);
    const dtReal = lastFrameTime ? Math.min(0.05, (now - lastFrameTime) / 1000) : 0.016;
    lastFrameTime = now;

    if (!simError && !isPaused && simData.length > 0) {
      simTime += dtReal * playbackSpeed;
      if (simTime >= simTotalTime) {
        simTime = simTotalTime;
        isPaused = true;
        const btnPlay = document.getElementById('btnScrubPlay');
        if (btnPlay) btnPlay.textContent = 'Play';
      }
      renderAtCurrentTime();
    }
    if (S) S.renderFrame();
  }

  function bindControls() {
    SLIDER_SPECS.forEach(s => {
      const el = document.getElementById(s.id);
      if (!el) return;
      el.addEventListener('input', () => {
        params[s.key] = parseFloat(el.value);
        document.getElementById(s.valId).textContent = s.fmt(params[s.key]);
        syncBeffControls();
        runSimulation();
        triggerDrop();
      });
    });

    // Direct b_eff (N*s/m) slider & numeric input synced with zeta
    const applyBeffInput = rawVal => {
      const bVal = parseFloat(rawVal);
      if (!Number.isFinite(bVal)) return;
      const bCrit = Math.max(1e-6, computeCurrentBCrit());
      const newZeta = Math.min(3.0, Math.max(0.0, bVal / bCrit));
      params.zeta = newZeta;
      const slZ = document.getElementById('sl-zeta');
      if (slZ) slZ.value = newZeta.toFixed(2);
      const valZ = document.getElementById('val-zeta');
      if (valZ) valZ.textContent = newZeta.toFixed(2);
      syncBeffControls();
      runSimulation();
      triggerDrop();
    };
    document.getElementById('sl-beff')?.addEventListener('input', e => applyBeffInput(e.target.value));
    document.getElementById('num-beff')?.addEventListener('input', e => applyBeffInput(e.target.value));

    // Toggle for OpenStax Fig. 15.26 exponential decay envelope overlay on #plotY
    document.getElementById('chkShowEnvelope')?.addEventListener('change', e => {
      showEnvelope = Boolean(e.target.checked);
      drawPlots(simTime);
    });

    document.querySelectorAll('[data-env]').forEach(btn => {
      btn.addEventListener('click', () => setEnvironment(btn.getAttribute('data-env')));
    });
    document.querySelectorAll('[data-zeta]').forEach(btn => {
      btn.addEventListener('click', () => setDampingPreset(parseFloat(btn.getAttribute('data-zeta'))));
    });
    document.querySelectorAll('[data-demo]').forEach(btn => {
      btn.addEventListener('click', () => applyDemoPreset(btn.getAttribute('data-demo')));
    });
    document.querySelectorAll('[data-speed]').forEach(btn => {
      btn.addEventListener('click', () => setSpeed(parseFloat(btn.getAttribute('data-speed'))));
    });
    document.querySelectorAll('[data-fbd-mode]').forEach(btn => {
      btn.addEventListener('click', () => setFbdMode(btn.getAttribute('data-fbd-mode')));
    });
    document.querySelectorAll('[data-fbd-view]').forEach(btn => {
      btn.addEventListener('click', () => setFbdView(btn.getAttribute('data-fbd-view')));
    });
    document.getElementById('fbdThemeSelect')?.addEventListener('change', e => {
      fbdTheme = e.target.value === 'light' ? 'light' : 'dark';
      const frame = sampleFrameAtTime(simTime) || simData[0];
      if (frame) drawFbd(frame);
    });
    document.querySelectorAll('[data-camera]').forEach(btn => {
      btn.addEventListener('click', () => { if (S) S.setCamera(btn.getAttribute('data-camera')); });
    });

    // A9: Explain Mode controls
    document.getElementById('btnExplainMode')?.addEventListener('click', () => toggleExplainMode());
    document.getElementById('btnExplainPrev')?.addEventListener('click', () => applyExplainStep(explainStepIdx - 1));
    document.getElementById('btnExplainNext')?.addEventListener('click', () => applyExplainStep(explainStepIdx + 1));
    document.getElementById('btnExplainClose')?.addEventListener('click', () => toggleExplainMode(false));

    // D1/D8/D9: Follow, Vectors, Poster View, PNG, WebM
    const btnFollow = document.getElementById('btnCamFollow');
    const syncFollowBtn = () => {
      if (!btnFollow || !S || typeof S.isFollow !== 'function') return;
      const on = S.isFollow();
      btnFollow.className = on
        ? 'vp-cam-btn vp-secondary-btn px-2 py-1 rounded-lg bg-sky-600 text-white border border-sky-400 text-[11px] font-semibold backdrop-blur-sm transition'
        : 'vp-cam-btn vp-secondary-btn px-2 py-1 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-300 backdrop-blur-sm transition';
    };
    btnFollow?.addEventListener('click', () => {
      if (S && typeof S.setFollow === 'function') S.setFollow(!S.isFollow());
      syncFollowBtn();
    });

    const btnVec = document.getElementById('btnToggleVectors');
    btnVec?.addEventListener('click', () => {
      showVectors3D = !showVectors3D;
      if (S && typeof S.setShowVectors === 'function') S.setShowVectors(showVectors3D);
      btnVec.className = showVectors3D
        ? 'vp-cam-btn vp-secondary-btn px-2 py-1 rounded-lg bg-sky-900/70 hover:bg-sky-800 border border-sky-500/60 text-[11px] font-medium text-sky-200 backdrop-blur-sm transition'
        : 'vp-cam-btn vp-secondary-btn px-2 py-1 rounded-lg bg-slate-900/85 hover:bg-slate-800 border border-slate-700 text-[11px] font-medium text-slate-400 backdrop-blur-sm transition';
    });

    const setPosterView = on => {
      posterViewActive = on;
      document.body.classList.toggle('poster-view', on);
      const exitBtn = document.getElementById('btnExitPosterView');
      if (exitBtn) exitBtn.hidden = !on;
      if (S) {
        if (on) { S.setCamera('poster'); if (typeof S.setShowLegLabels === 'function') S.setShowLegLabels(true); }
        else { S.setCamera('iso'); }
      }
      if (on) showToast('Clean View: fixed camera & leg labels ON (click Exit Clean View or press Esc)');
    };
    document.getElementById('btnPosterView')?.addEventListener('click', () => setPosterView(true));
    document.getElementById('btnExitPosterView')?.addEventListener('click', () => setPosterView(false));

    document.getElementById('btnVpPng')?.addEventListener('click', () => {
      if (!S || typeof S.captureScreenshotPng !== 'function') return;
      const url = S.captureScreenshotPng();
      if (!url) { showToast('3D screenshot unavailable'); return; }
      const a = document.createElement('a');
      a.href = url;
      a.download = `lander_3d_${params.env}_z${params.zeta.toFixed(2)}_t${simTime.toFixed(2)}s.png`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      showToast('Saved 3D viewport PNG screenshot!');
    });

    const btnWebm = document.getElementById('btnVpWebm');
    btnWebm?.addEventListener('click', () => {
      if (!S || typeof S.recordWebM !== 'function') return;
      btnWebm.disabled = true;
      btnWebm.textContent = '● Rec…';
      triggerDrop();
      const ok = S.recordWebM(3500, blob => {
        btnWebm.disabled = false;
        btnWebm.textContent = '● WebM';
        if (!blob) { showToast('WebM recording not supported in this browser'); return; }
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `lander_3d_${params.env}_z${params.zeta.toFixed(2)}.webm`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        showToast('Saved 3D touchdown WebM clip!');
      });
      if (!ok) { btnWebm.disabled = false; btnWebm.textContent = '● WebM'; showToast('WebM recording not supported in this browser'); }
    });

    // D8 & A9 Keyboard Shortcuts (1/2/3 camera, F follow, Space play/pause, Left/Right in Explain mode, Esc exits Poster View)
    window.addEventListener('keydown', e => {
      const tag = (e.target && e.target.tagName) ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '1') { if (S) S.setCamera('iso'); }
      else if (e.key === '2') { if (S) S.setCamera('side'); }
      else if (e.key === '3') { if (S) S.setCamera('leg'); }
      else if (e.key === 'f' || e.key === 'F') {
        if (S && typeof S.setFollow === 'function') S.setFollow(!S.isFollow());
        syncFollowBtn();
      } else if (e.key === ' ') {
        e.preventDefault();
        togglePause();
      } else if (e.key === 'Escape') {
        if (posterViewActive) setPosterView(false);
        if (explainActive) toggleExplainMode(false);
      } else if (explainActive && e.key === 'ArrowRight') {
        e.preventDefault();
        applyExplainStep(explainStepIdx + 1);
      } else if (explainActive && e.key === 'ArrowLeft') {
        e.preventDefault();
        applyExplainStep(explainStepIdx - 1);
      }
    });

    document.getElementById('btnExportFbdPng')?.addEventListener('click', exportFbdPng);
    document.getElementById('btnExportPlotY')?.addEventListener('click', () => {
      exportCanvasPng('plotY', `stroke_${params.env}_z${params.zeta.toFixed(2)}.png`, 'Exported Stroke s(t) PNG!');
    });
    document.getElementById('btnExportPlotG')?.addEventListener('click', () => {
      exportCanvasPng('plotG', `loadfactor_${params.env}_z${params.zeta.toFixed(2)}.png`, 'Exported Load Factor G(t) PNG!');
    });
    document.getElementById('btnToggleFbd')?.addEventListener('click', () => {
      const body = document.getElementById('fbdPanelBody');
      const btn = document.getElementById('btnToggleFbd');
      if (!body || !btn) return;
      const nowHidden = !body.hidden;
      body.hidden = nowHidden;
      btn.setAttribute('aria-expanded', String(!nowHidden));
      btn.textContent = nowHidden ? 'Show FBD' : 'Hide';
      if (!nowHidden) drawFbd(sampleFrameAtTime(simTime) || simData[0]);
    });

    document.getElementById('btnDrop')?.addEventListener('click', triggerDrop);
    document.getElementById('btnResetDefaults')?.addEventListener('click', resetAllDefaults);
    document.getElementById('btnExportCsv')?.addEventListener('click', exportSimulationCsv);
    document.getElementById('btnShareUrl')?.addEventListener('click', copyShareUrl);

    document.getElementById('btnResetLevel')?.addEventListener('click', () => {
      params.slopeDeg = 0; params.tiltDeg = 0; params.vx0 = 0; params.mu = 0.75;
      syncAllControlsFromParams();
      runSimulation();
      triggerDrop();
    });

    // Optional Crushable Honeycomb Core toggle
    document.getElementById('chkCrushCore')?.addEventListener('change', e => {
      params.useCrushCore = e.target.checked;
      runSimulation(); triggerDrop();
    });
    document.getElementById('sl-crush-f')?.addEventListener('input', e => {
      params.crushForcePerLegN = parseFloat(e.target.value);
      const vEl = document.getElementById('val-crush-f');
      if (vEl) vEl.textContent = `${params.crushForcePerLegN.toFixed(0)} N/leg`;
      if (params.useCrushCore) { runSimulation(); triggerDrop(); }
    });

    // Opt-in 1:10 Froude Scaling Helper (with optional live Auto-apply)
    ['sc-m-full', 'sc-v-full', 'sc-k-full'].forEach(id => {
      document.getElementById(id)?.addEventListener('input', () => {
        if (document.getElementById('chkAutoScale')?.checked) applyFroudeScalingFromInputs(true);
        else updateScalingHelperUI();
      });
    });
    document.getElementById('chkAutoScale')?.addEventListener('change', e => {
      if (e.target.checked) applyFroudeScalingFromInputs(false);
      else updateScalingHelperUI();
    });
    document.getElementById('btnApplyScaling')?.addEventListener('click', () => {
      applyFroudeScalingFromInputs(false);
    });

    // Design Mode inputs & Apply button (Task 4a)
    ['dm-m', 'dm-v0', 'dm-smax', 'dm-glim'].forEach(id => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener('input', () => {
        el.dataset.userEdited = '1';
        updateDesignModeUI();
      });
    });
    document.getElementById('btnApplyDesign')?.addEventListener('click', () => {
      if (!lastDesignResult) return;
      const { inp, ds } = lastDesignResult;
      const r = ds.recommendation;
      params.m = Math.min(5.0, Math.max(0.5, inp.m));
      params.H = Math.min(1.0, Math.max(0.05, (inp.v0 * inp.v0) / (2 * params.g)));
      params.k_leg = Math.min(4000, Math.max(200, r.k_leg));
      params.zeta = Math.min(3.0, Math.max(0.0, r.zeta));
      params.gLimit = Math.min(40.0, Math.max(3.0, inp.gLimit));
      params.slopeDeg = 0; params.tiltDeg = 0; params.vx0 = 0;
      syncAllControlsFromParams();
      runSimulation();
      triggerDrop();
      showToast(`Applied design: k_leg=${params.k_leg} N/m, ζ=${params.zeta.toFixed(2)}`);
    });

    // Redraw secondary plots when their <details> sections open
    ['secDesignMode', 'secPresetOverlay'].forEach(id => {
      const det = document.getElementById(id);
      if (!det) return;
      det.addEventListener('toggle', () => {
        if (det.open) {
          if (id === 'secDesignMode') updateDesignModeUI();
          if (id === 'secPresetOverlay') updatePresetOverlayUI();
        }
      });
    });

    // Docs dialog
    const readmeDialog = document.getElementById('readmeDialog');
    readmeDialog?.addEventListener('click', e => { if (e.target === readmeDialog) readmeDialog.close(); });
    document.getElementById('btnOpenDocs')?.addEventListener('click', openProjectDocsDialog);

    // Scrubber
    const slScrub = document.getElementById('sl-scrub');
    slScrub?.addEventListener('input', () => scrubToTime(parseFloat(slScrub.value)));
    document.getElementById('btnScrubPlay')?.addEventListener('click', togglePause);
    document.getElementById('btnScrubReset')?.addEventListener('click', triggerDrop);

    ['plotY', 'plotG'].forEach(canvasId => {
      const cvs = document.getElementById(canvasId);
      if (!cvs) return;
      let dragging = false;
      const timeFromPointer = e => {
        const rect = cvs.getBoundingClientRect();
        const padL = 60, padR = 14;
        const plotW = Math.max(1, rect.width - padL - padR);
        const frac = Math.min(1, Math.max(0, (e.clientX - rect.left - padL) / plotW));
        const tStart = Math.max(0, simFallTime - 0.05);
        return tStart + frac * (simTotalTime - tStart);
      };
      const scrubFromPointer = e => {
        if (simError || simData.length < 2) return;
        scrubToTime(timeFromPointer(e));
      };
      cvs.addEventListener('pointerdown', e => { dragging = true; scrubFromPointer(e); });
      cvs.addEventListener('pointermove', e => {
        if (simError || simData.length < 2) return;
        plotHoverT = timeFromPointer(e);
        if (!dragging) drawPlots(simTime);
      });
      cvs.addEventListener('pointerleave', () => {
        if (plotHoverT !== null) {
          plotHoverT = null;
          drawPlots(simTime);
        }
      });
      window.addEventListener('pointermove', e => { if (dragging) scrubFromPointer(e); });
      window.addEventListener('pointerup', () => { dragging = false; });
    });

    const vp = document.getElementById('viewport3d');
    const orbitHint = document.getElementById('vpOrbitHint');
    if (vp && orbitHint) {
      const dismissHint = () => {
        orbitHint.style.opacity = '0';
        orbitHint.style.pointerEvents = 'none';
      };
      vp.addEventListener('pointerdown', dismissHint, { once: true });
      vp.addEventListener('wheel', dismissHint, { once: true, passive: true });
    }
    const handleResize = () => {
      if (S) S.resize(vp);
      if (!simError && simData.length > 0) {
        drawPlots(simTime);
        drawFbd(sampleFrameAtTime(simTime) || simData[0]);
        if (document.getElementById('secDesignMode')?.open) updateDesignModeUI();
        if (document.getElementById('secPresetOverlay')?.open) updatePresetOverlayUI();
      }
    };
    if (vp && typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(handleResize).observe(vp);
    }
    window.addEventListener('resize', handleResize);
  }

  window.addEventListener('load', () => {
    loadParamsFromQuery();
    try {
      const vp = document.getElementById('viewport3d');
      if (S && vp) S.initThree(vp, params.env);
    } catch (err) {
      console.error('3D WebGL initialization error:', err);
      const vp = document.getElementById('viewport3d');
      if (vp) {
        vp.innerHTML = `<div class="w-full h-full flex items-center justify-center p-6 text-center text-xs text-rose-300 font-mono-tech">WebGL 3D view unavailable (${err.message}). 2D telemetry, FBD &amp; energy remain active.</div>`;
      }
    }
    try {
      bindControls();
      syncAllControlsFromParams();
      if (S) S.applyEnvironmentTheme(params.env);
      runSimulation();
      triggerDrop();
      requestAnimationFrame(animate);
    } catch (err) {
      console.error('Simulation initialization error:', err);
    }
  });

  // Expose helpers for testing/inspection
  root.LanderUI = {
    params,
    runSimulation,
    buildShareUrl
  };
}(typeof self !== 'undefined' ? self : this));
