# Project #26 Simulation-Only Audit Report

**Date:** 2026-12-20  
**Scope:** Simulation only (physics engine, controls, plots, FBD, energy panel, 3D viewport, in-app docs, repo files). CAD, poster, and physical prototype are out of scope.  
**Mode:** Read-only audit (no simulation files modified; test artifacts saved in `audit/run_audit.js`, `audit/audit_results.json`, `audit/browser_audit.js`, `audit/browser_audit.json`, and `audit/screenshots/`).

---

## 1. Verdict

**VERDICT: NEARLY THERE (0 `[MUST]` FAIL; 1 `[MUST]` `CANNOT-VERIFY` offline)**

- Every tested `[MUST]` item in Sections A, B, C, and E is **PASS** (**23/24 PASS, 0 FAIL**), with **100% of Section B (Key Criterion — FBD & Explanation)** passing.
- The single remaining `[MUST]` (`A1`) is **`CANNOT-VERIFY`** in this sandbox solely because external CDN network access is disabled here (blocking Three.js & Tailwind CDNs); however, `pageErrors` was `[]` in headless Chromium and your local online screenshot `screenshots/layout_1920x1080.png` shows WebGL rendering cleanly. Running `node scripts/verify-layout.js` online on your Mac closes `A1` to **DONE**.

| Tag | PASS | FAIL | CANNOT-VERIFY | Total |
| :--- | :-: | :-: | :-: | :-: |
| **`[MUST]`** | **23** | **0** | **1** (`A1`) | **24** |
| **`[SHOULD]`** | **13** | **0** | **0** | **13** |
| **`[OPTIONAL]`** | **1** | **0** | **0** | **1** |

---

## 2. Repository Tree (Simulation Scope)

```text
.
├── LICENSE
├── README.md
├── css/style.css
├── index.html
├── js/
│   ├── physics.js
│   ├── three-scene.js
│   └── ui.js
├── package.json / package-lock.json
├── screenshots/layout_{1920x1080,1366x768,768x1024,390x844}.png
├── scripts/verify-layout.js
├── tests/physics.test.js
└── vector.html
```

---

## 3. Full Audit Checklist

| Item | Tag | Status | Evidence |
| :--- | :-: | :-: | :--- |
| **A1** Page loads with no console errors / no fallback | MUST | **CANNOT-VERIFY** | `audit/browser_audit.json`: `pageErrors: []`, but offline sandbox blocks external CDNs (`ERR_NAME_NOT_RESOLVED` → Three.js fallback). Online `screenshots/layout_1920x1080.png` renders 3D cleanly; run `node scripts/verify-layout.js` online to confirm 0 console errors. |
| **A2** Drop runs end to end, repeated 3× | MUST | **PASS** | `audit/audit_results.json` `repeat3x`: 3/3 runs identical (`fallTime=0.247 s`, `settled=true`, `gMax=17.99 G`, `yMax=19.04 mm`). |
| **A3** Every control changes outputs; list any that do nothing | MUST | **PASS** | `audit/audit_results.json` `controlsEffect`: `m, H, k_leg, ζ, θ, α, φ₀, v_x`, Moon, Mars all change outputs. **Control that does nothing on level drop:** `μ` (`17.99 G` at `μ=0.10` & `0.75`, documented per C3); `μ` **does** change 15° slope (`12.87 G` vs `12.34 G`). |
| **A4** Baseline table reproduced within 1% | MUST | **PASS** | `audit/audit_results.json` `baseline`: max diff vs expected is `0.17%` in Peak G and `0.98%` in stroke across all 4 `ζ` cases (see Section 4). |
| **A5** Pause/resume/replay/speed/scrubber work & sync all panels | MUST | **PASS** | `audit/browser_audit.json` `interactive.eqCheck`: paused & scrubbed to `0.627 s` → `hudG="1.00 G"`, `fbdMg="14.7 N"`, `fbdFn="N = 14.7 N"`, `fbdEqBar="ΣF_y = N (14.7 N) − mg (14.7 N) = m·a_y = +0.0 N"`. |
| **A6** Failures detected: bottom-out, G-limit, slope tip-over | MUST | **PASS** | `audit/audit_results.json` `failures`: bottom-out (`56.8 mm`, `strokeFail=true`), G-limit (`35.92 G > 22 G`, `gFail=true`), tip-over (`maxRelTilt=988.6°`, `tippedOver=true`). |
| **A7** Extreme slider values: no NaN, freeze or blank plots | MUST | **PASS** | `audit/audit_results.json` `extremes`: all 18 single & combined min/max cases finished in `2–27 ms`, `hasNaN=false`, `164–1671` frames each. |
| **A8** CSV export columns match plots | SHOULD | **PASS** | `js/ui.js:1495–1520` exports `time_s`, `axial_stroke_mm` (`y_mm`), `load_factor_G` (`gLoad`), matching `drawPlots()` (`js/ui.js:1032–1033`). |
| **A9** Usable at ~390 px wide | SHOULD | **PASS** | `audit/browser_audit.json` `390x844`: `pageScrollX=false`, `pageScrollY=false`, `panelScrollable=true`, `secHidden=true` (secondary viewport buttons hidden); screenshot saved at `audit/screenshots/audit_390x844.png`. |
| **A10** No page-level scroll on desktop (1366×768 & 1920×1080) | SHOULD | **PASS** | `audit/browser_audit.json`: both `1366x768` and `1920x1080` report `pageScrollY=false`, `pageScrollX=false`, `panelScrollable=true`. |
| **B1** FBD has title, axes, sign convention and boundary | MUST | **PASS** | `js/ui.js:682–720` draws dashed boundary box, dynamic title (`"Free body diagram: lander, vertical touchdown"`), and `+y up` / `+x (s+ comp.)` axes. |
| **B2** Every force labelled with symbol, name and live value | MUST | **PASS** | `js/ui.js:780–905` & `index.html:495–520` label `W = mg`, `N`/`N_i`, `F_k`, `F_c = b·ṡ`, `f`/`f_i`, `F_ax` (`F·cosθ`, `F·sinθ`) with live values. |
| **B3** Arrow lengths scale with force + scale key + colour legend | MUST | **PASS** | `js/ui.js:698–742` uses linear `pxPerN` scaling, `Scale: 1 cm = X N` (+ `// min 16 px` break when `N/W > 10`), and 5-colour bottom legend. |
| **B4** FBD follows scrubber & agrees with telemetry (`N=mg` at rest) | MUST | **PASS** | `audit/browser_audit.json` `eqCheck`: at `t=0.627 s` settled equilibrium, `N = 14.7 N`, `W = mg = 14.7 N`, `LF = 1.00 G`. |
| **B5** Equation of motion derived from FBD with live numbers | MUST | **PASS** | `js/ui.js:495–505` populates `#fbdDerivationSteps` (`ΣF_y = N − mg = m·a_y`, `k_eff = 4·k_leg·cos²θ`, `ω₀`, `b_crit`, `ζ`, `y″ + 2ζω₀y′ + ω₀²y = g`) with live substituted values. |
| **B6** Plain-language explanation of free fall, contact, peak, settling | MUST | **PASS** | `index.html:540–562` (3-phase cards) and `js/ui.js:972–1030` (7-step plain-language Explain Mode). |
| **B7** Energy explained (`E_k → E_s → E_d`) and totals add up | MUST | **PASS** | `index.html:586–650` + `updateEnergyUI()` (`js/ui.js:322–368`); energy closure `0.001%–0.0135%`. |
| **B8** Under/crit/overdamped explained with presets & bounce vs G trade-off | MUST | **PASS** | `index.html:565–582` contrasts `ζ=0.15` (10.5 G, bounces), `ζ=0.80` (20.5 G, zero bounce), `ζ=1.40` (35.9 G viscous shock). |
| **B9** Separate FBD views: whole lander, one leg, footpad | SHOULD | **PASS** | `index.html:478–483` + `renderFbdToContext()` (`js/ui.js:740–905`). |
| **B10** Key-moment snapshots with net-force equation | SHOULD | **PASS** | `index.html:486–493` (`Before Contact`, `Peak Comp.`, `Peak G`, `Equilibrium`, `Rebound`) + `#fbdEqBar`; verified live in `audit/browser_audit.json`. |
| **B11** Guided "Explain" walkthrough + glossary with units | SHOULD | **PASS** | `#btnExplainMode` / `#explainPanel` (`index.html:180–200`, `js/ui.js:972–1067`) + `#secGlossary` (`index.html:885–900`). |
| **B12** FBD exportable as high-resolution PNG | SHOULD | **PASS** | `exportFbdPng()` (`js/ui.js:1468–1487`) exports `2400×1400` PNG with Dark/Light selector. |
| **C1** Analytic §15.5 match & stroke error growth | MUST | **PASS** | `audit/audit_results.json`: `+0.12–0.29%` at `ζ=0.70–1.40`; at `ζ=0.15` error grows `-3.53%` (15.8 mm) → `-4.86%` (20.4 mm) → `-9.24%` (33.7 mm); explained as likely strut geometry vs `s ≈ y·cosθ` (`index.html:705–715`, `README.md:86`). |
| **C2** Energy closure < 2% in ≥ 4 scenarios | MUST | **PASS** | `audit/audit_results.json`: all 6 scenarios `0.001%–0.0135%` (4 level + 15° slope `0.012%` + 1.0 m/s drift `0.009%`). |
| **C3** Limitations visible in UI & README (all 9 items) | MUST | **PASS** | All 9 caveats present in `index.html:915–932` and `README.md:97–107` (rigid body, linear vs honeycomb, no sinking/leg mass, 1:10 scale, no pad splay / `μ=0` identical, regularised Coulomb, static `α_max`, educational only). |
| **C4** App & README separate textbook §15.5 vs extensions | MUST | **PASS** | `index.html:903–914` and `README.md:27–55` clearly separate §15.5 Core from Project Extensions. |
| **C5** "Peak G" defined as ground-reaction load factor | MUST | **PASS** | Labelled "Peak Load Factor" / `|F_ground|/(m·9.81)` (includes 1 G weight & friction) in `index.html:430–438`, `README.md:58`, `js/ui.js:277`. |
| **C6** README energy definition matches code (4 legs + stop + chassis) | MUST | **PASS** | `README.md:62` writes $E_s = \sum_{i=1}^4 \frac{1}{2}k_{\text{leg}}s_i^2 + E_{s,\text{stop}} + E_{s,\text{chassis}}$, matching `js/physics.js:611–616`. |
| **C7** Real-world figures confirmed or flagged "citation needed" | MUST | **PASS** | `index.html:845–880` & `README.md:149–157` cite NASA TN D-6850 (`19720018253`) & ISRO envelope and flag Vikram energy & Falcon 9 `[citation needed]`. |
| **C8** Magic numbers documented | SHOULD | **PASS** | `js/physics.js:18–45` & `README.md:67–76` document `k_stop`, `k_ch`, `rGyr`, friction, bounce `1.5 mm`, settle, and tip-over `48°/15°/30°`. |
| **C9** Automated baseline test exists & passes | SHOULD | **PASS** | `node tests/physics.test.js` exits 0 (`ALL PHYSICS TESTS PASSED.`). |
| **C10** In-app validation panel greyed out when invalid | SHOULD | **PASS** | `audit/browser_audit.json` `slopeStatus.valDisabled: true` on 35° slope; active with `%` error on level drop. |
| **D1** Design logic shown (`k, ζ` from `m, v₀, s_max, G_max`) | SHOULD | **PASS** | `#secDesignMode` (`index.html:740–785`) + 4-leg simulator verification bar (`js/ui.js:1255–1285`). |
| **D2** Viewport supports explanation (arrows, stroke gauge, event tags) | SHOULD | **PASS** | `forceArrowsFn/Ft`, `strokeGauges[i]`, `legLabels[i]` (`js/three-scene.js`), `#vpEventTag` (`js/ui.js:1860–1885`). |
| **D3** Camera presets work & lander not lost on drift/slope | SHOULD | **PASS** | `1/2/3` presets, `Follow (F)` tracking (`js/three-scene.js:1210–1215`), double-click reset, updated `iso` framing `(6.6, 4.7, 7.0)`. *(Note: expanding ground pad radius > 40 units / 4 m will further improve high-drift runs.)* |
| **D4** Crush-core, screenshot/video, per-planet visuals | OPTIONAL | **PASS** | `#chkCrushCore`, `#btnVpPng`, `#btnVpWebm`, Earth / Moon / Mars black-space themes. |
| **E1** 3-minute demo path works end-to-end | MUST | **PASS** | Verified in `audit/browser_audit.json`: default drop → 3 presets (`BOUNCED` / `SAFE` / `LOAD LIMIT EXCEEDED`) → FBD Peak Comp (`ΣF_y = 56.9 − 14.7 = +42.2 N`) → 35° slope (`TIPPED OVER`). |
| **E2** App/docs cover all 7 defence questions | MUST | **PASS** | All 7 topics directly answered across FBD, Explain Mode, Energy Story, Validation note, Glossary, and `README.md`. |

---

## 4. Baseline Results (Expected vs Actual & Analytic §15.5)

Default Earth level drop (`m = 1.50 kg`, `H = 0.30 m`, `k_leg = 1500 N/m`, `θ = 35°`, `μ = 0.75`, 2nd-order Velocity Verlet `dt = 1e-4 s`):

| $\zeta$ | Expected G | Actual Sim G | Diff vs Exp | Analytic §15.5 G | Sim vs Analytic | Expected Stroke | Actual Sim Stroke | Analytic Stroke | Bounce | Energy Closure |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|:---:|---:|
| **0.15** | 10.52 | **10.52** | +0.01% | 11.59 | -9.24% | 33.7 mm | **33.70 mm** | 33.29 mm | Yes | **0.001%** |
| **0.70** | 17.96 | **17.99** | +0.17% | 17.94 | +0.29% | 18.9 mm | **19.04 mm** | 18.72 mm | No | **0.003%** |
| **0.80** | 20.52 | **20.55** | +0.15% | 20.50 | +0.25% | 17.5 mm | **17.58 mm** | 17.28 mm | No | **0.005%** |
| **1.40** | 35.89 | **35.92** | +0.08% | 35.88 | +0.12% | 11.8 mm | **11.92 mm** | 11.72 mm | No | **0.014%** |

**Stroke error growth at $\zeta = 0.15$:** `15.8 mm → -3.53%`, `20.4 mm → -4.86%`, `33.7 mm → -9.24%`.

---

## 5. Unnecessary Things Review (16 Suspects Checked)

1. **`index.html` dual redirect to `vector.html`:** **REFUTED.** `index.html` is the main app; `vector.html` uses only JS `location.replace` + manual link.
2. **Monolithic 3,690-line file / dead code:** **REFUTED (mostly), 2 minor dead remnants found:** Already split into `index.html`, `css/style.css`, `js/physics.js`, `js/three-scene.js`, `js/ui.js`. Minor unused code still in `js/physics.js` (`useLegInertia`, `useRegolith` code paths whose UI toggles were removed) and `js/three-scene.js:990–992` (`padLocalX`, `padLocalZ`, `padSinkU` unused arrays after regolith mesh removal) + `envTextures.earthSoil/moonSoil/marsSoil` (`js/three-scene.js:347–349`).
3. **Unpinned CDNs / offline risk:** **CONFIRMED (offline risk).** CDNs are version-pinned (`Tailwind 3.4.17`, `Three r128`, `OrbitControls 0.128.0`), **but** offline Chromium audit confirmed `ERR_NAME_NOT_RESOLVED` breaks styling & 3D without Wi-Fi.
4. **Comment `"10 kHz for exact stability"`:** **REFUTED.** Already updated to `"2nd-order Velocity Verlet, dt = 1e-4 s; energy closure < 0.05%"`.
5. **README energy formula vs code:** **REFUTED.** `README.md:62` matches `js/physics.js:611–616` (4 legs + end-stop + chassis).
6. **Label `"Peak Deceleration"`:** **REFUTED.** Zero occurrences; renamed to `"Peak Load Factor"`.
7. **Unexplained constants in UI:** **PARTIALLY CONFIRMED.** Documented in `README.md`/Docs modal, not inline in UI tooltips for `k_stop`, `k_ch`, `rGyr`.
8. **Pad splay omission (`μ=0` identical on level drops):** **CONFIRMED & PROPERLY FLAGGED.** Explicitly warned via `#crit-splay` pill, Footpad FBD note (`index.html:552`), and Limitations (`index.html:925`, `README.md:102`).
9. **Static `α_max` vs dynamic tip-over:** **REFUTED.** Card explicitly shows both `Static +XX°` and `Dyn max |φ−α|` (`index.html:439–445`).
10. **Chosen thresholds presented as physical:** **REFUTED.** Explicitly labelled `"Chosen Pass/Fail Thresholds (not spacecraft qualification limits)"` in `README.md:74` and tooltips.
11. **Per-planet visual themes:** **REFUTED.** Each preset changes gravity (`9.81 / 1.62 / 3.71 m/s²`) AND distinct ground/starfield/lighting visuals.
12. **Duplicate readouts:** **PARTIALLY CONFIRMED.** Live `t, s, LF` appear in both the viewport HUD (`#hud-t/y/g`) and plots/FBD; acceptable because the HUD stays visible while scrolling the right panel.
13. **Non-§15.5 modes/controls:** **PARTIALLY CONFIRMED.** UI is now clean (only Crush-Core comparison kept), **but** dead `useLegInertia` & `useRegolith` branches remain inside `js/physics.js` and `tests/physics.test.js`.
14. **Advertised features that do not exist:** **PARTIALLY CONFIRMED.** `index.html:820–840` still shows CAD placeholder cards (`assets/cad/*`) even though CAD is out of scope for this repo, and `README.md:3–5` still has `[Add your live Vercel URL]` & `[Roll No. / Section]` placeholders.
15. **Decorative 3D effects hiding forces:** **REFUTED.** Touchdown ripples/dust fade within `0.48 s` and stay below the pad force arrows.
16. **Invalid analytic comparison without warning:** **REFUTED.** `audit/browser_audit.json` confirmed `#validationTableWrap` gets `.validation-disabled` (greyed out) on slope/tilt/drift/end-stop.

### 5.1 REMOVE / SIMPLIFY Table (Risk First, Effort Second)

| File & Line | What it is | Why unnecessary / risk | Action | Effort |
| :--- | :--- | :--- | :-: | :-: |
| `index.html:8–13` | External CDN Tailwind Play + Three.js + OrbitControls + Google Fonts. | **High risk:** Offline audit proved `ERR_NAME_NOT_RESOLVED` breaks 3D & CSS if exam hall has no Wi-Fi. | **SIMPLIFY** (vendor locally) | M |
| `js/physics.js` (`useLegInertia`, `useRegolith`, `useSplaySlip`) | Unused physics branches left after UI toggles were removed. | **Medium risk:** Dead code (~120 lines) complicates code walkthrough if examiner reads `physics.js`. | **REMOVE** | S |
| `js/three-scene.js:347–349, 990–992, 1218` | Unused `earthSoil/moonSoil/marsSoil` textures, `padLocalX/Z/SinkU` arrays, stale `highlightMode === 'springs'` check. | **Low risk:** Minor dead allocations per init/frame. | **REMOVE** | S |
| `index.html:820–840` | CAD placeholder cards (`assets/cad/leg.png`, `assembly.png`, `drawing.pdf`). | **Low risk:** Advertises missing files in a simulation-only repo. | **REMOVE** (keep Key Dimensions & 1:10 Scaling table) | S |

### 5.2 IMPROVE Table (Weak but Worth Keeping)

| File & Line | What it is | Why improve | Effort |
| :--- | :--- | :--- | :-: |
| `js/three-scene.js:385–415` | 3D landing ground disc (`r = 40` units = `4.0 m`) & grid (`28×28` units = `2.8 m`). | User requested a larger landing spot range; expanding the pad disc (`r = 80`), grid (`60×60`), and `OrbitControls.maxDistance` prevents high-drift (`vx = 2.5 m/s`) or steep-slope runs from sliding off the grid. | S |
| `index.html:660–710` (`#secValidation`) | Inline magic-number summary. | Add a compact 1-line footnote or tooltip on the 50 mm stop & bounce criteria showing `k_stop = 80 kN/m` and `1.5 mm` clearance without needing to open Docs. | S |
| `README.md:3–5` | Remaining `[Add your live Vercel URL]` & `[Roll No. / Section]` placeholders. | Fill in before final GitHub push & Vercel deployment. | S |

### 5.3 Ranked Top-5 Changes to Maximize Mark (Explanation & FBD First)
1. **Vendor Tailwind CSS & Three.js locally** (`index.html`) so `A1` passes 100% offline in an exam hall.
2. **Increase the 3D landing pad / grid range** (`js/three-scene.js`) so high-drift (`v_x = 2.5 m/s`) and steep-slope runs stay comfortably on the landing zone.
3. **Remove dead `useLegInertia` / `useRegolith` branches & unused 3D soil textures** (`js/physics.js`, `js/three-scene.js`) so every line of code maps cleanly to the §15.5 UI.
4. **Remove missing `assets/cad/*` placeholder cards** (`index.html`) so no UI element advertises a nonexistent file.
5. **Run `node scripts/verify-layout.js` online** after committing & pushing to confirm `A1` (zero console errors, WebGL live).

### 5.4 Remaining Physics Risks & Honest Wording
1. **Outward splay force omitted on level drops (`μ=0` matches `μ=0.75`):** *"In default §15.5 mode, pad friction resists lateral chassis velocity only and does not carry the splayed strut's outward component $F_{\text{ax}}\sin\theta$; the Splay $\mu$ indicator flags whether $\mu \ge \tan\theta$."*
2. **9.2% Peak-G gap at `ζ = 0.15` (33.7 mm stroke):** *"The textbook ODE assumes small-angle constant inclination ($s \approx y\cos\theta$), whereas the simulator updates true 3D strut geometry as it compresses—the likely cause of the stroke-dependent gap."*
3. **2D planar pitch only:** *"Motion is restricted to the vertical $X$–$Y$ plane (heave, slide, pitch); 3D yaw/roll coupling is omitted."*
4. **Linear spring-damper vs. flight crushable honeycomb:** *"Real planetary landers crush aluminum honeycomb plastically for zero rebound; this educational model uses a reusable linear spring-damper (§15.5) with an optional Crush-Core comparison."*
5. **1:10 geometric scale without automatic dynamic scaling:** *"Only geometry is scaled 1:10 (`L0 = 220 mm`); mass, stiffness, and speed are direct benchtop inputs unless scaled via the opt-in Froude helper ($v \propto \sqrt{L}$)."*

### 5.5 Viva Cheat Sheet (10 Likely Examiner Questions)
1. **Write the governing equation:** $m\ddot{y} + b_{\text{eff}}\dot{y} + k_{\text{eff}}y = mg$, with $k_{\text{eff}} = 4k_{\text{leg}}\cos^2\theta$, $b_{\text{crit}} = \sqrt{4mk_{\text{eff}}}$, $b_{\text{eff}} = \zeta b_{\text{crit}}$, $\omega_0 = \sqrt{k_{\text{eff}}/m}$.
2. **Why $\cos^2\theta$ in $k_{\text{eff}}$?** First $\cos\theta$ projects vertical drop $y$ into axial stroke $s \approx y\cos\theta$; second $\cos\theta$ projects axial force $k_{\text{leg}}s$ back vertically. Four legs give $4k_{\text{leg}}\cos^2\theta$.
3. **Why is $N = mg$ at rest (1.00 G)?** At static equilibrium $\dot{y} = \ddot{y} = 0$, so damper force $F_c = 0$ and the 4 springs support weight ($N = mg = 14.7\text{ N}$). Load factor $|F_{\text{ground}}|/(m \cdot 9.81) = 1.00\text{ G}$.
4. **Why does higher damping ($\zeta = 1.40$) give a higher Peak G (35.9 G) than $\zeta = 0.15$ (10.5 G)?** At impact $t = 0^+$, stroke $y = 0$ (spring force $= 0$) while impact speed $v_0 = \sqrt{2gH} = 2.43\text{ m/s}$ is maximum, so viscous damping $F_c = b_{\text{eff}}v_0$ creates an immediate shock spike.
5. **Why is $\zeta \approx 0.70\text{–}0.80$ preferred?** Zero bounce, fast settle (`0.63 s`), and stays inside both the `50 mm` stroke stop (`17.6–19.0 mm`) and `22 G` load limit (`18.0–20.6 G`).
6. **Where does the kinetic energy go?** Free fall converts $E_g \to E_k$; after touchdown, dampers dissipate $\sim 95\%+$ irreversibly into heat $E_d$, leaving static elastic energy $E_s = \sum_{i=1}^4 \frac{1}{2}k_{\text{leg}}s_i^2$ at equilibrium sag $y_{\text{eq}} = mg/k_{\text{eff}}$.
7. **How did you verify numerical accuracy?** Closed-form §15.5 comparison (`+0.12%–0.29%` at `ζ=0.70–1.40`) plus energy conservation closure `0.001%–0.014%` (2nd-order Velocity Verlet, `dt = 1e-4 s`).
8. **Why do simulation and analytic differ by ~9% at `ζ = 0.15`?** Likely geometric nonlinearity: at `33.7 mm` stroke the true strut angle changes during compression, whereas textbook §15.5 assumes constant $s \approx y\cos\theta$.
9. **Why does $\mu = 0$ match $\mu = 0.75$ on a level drop?** Default pad friction resists lateral chassis velocity ($v_t = 0$ on a symmetric vertical drop) and does not carry outward strut splay $F_{\text{ax}}\sin\theta$; flagged via Splay $\mu = \mu - \tan\theta$.
10. **How do real flight legs (Apollo LM) differ?** They crush aluminum honeycomb plastically at nearly constant force for maximum energy absorption per unit stroke and zero rebound in vacuum/low gravity (demonstrable via the Crushable Honeycomb toggle).

---

## 6. Prioritised Fix List (Awaiting Your Approval)

1. **Verify `A1` online** (`node scripts/verify-layout.js` on your Mac with internet) + optionally vendor Tailwind/Three.js locally for offline exam-hall safety.
2. **Increase the 3D landing spot range** (your previous request: larger ground disc, wider 100 mm grid, larger `padRing` & camera `maxDistance` in `js/three-scene.js`).
3. **REMOVE dead code & out-of-scope placeholders:** strip unused `useLegInertia` / `useRegolith` physics branches (`js/physics.js`), unused soil textures & `padLocalX/Z/SinkU` (`js/three-scene.js`), and missing `assets/cad/*` placeholder cards (`index.html`).
4. **Fill remaining `README.md` placeholders** (`[Roll No. / Section]`, `[Add your live Vercel URL]`) and commit/push when ready.

---

## 7. What You Must Still Supply (Simulation Only)

- **Online verification of `A1`:** Run `node scripts/verify-layout.js` on your Mac with internet access to confirm 0 console errors & WebGL load.
- **README details:** Your Roll No./Section and live Vercel URL.
- **Optional confirmed references:** Primary citations if you want to remove `[citation needed]` on Vikram energy (`1,700 J / 4,000 J`) or Falcon 9 leg specs.
