# Project 26: 3D Spacecraft Landing-Leg Mechanism Simulator

**Live Demo (Vercel):** `[Replace with your live Vercel URL, e.g. https://physics-project-harshit.vercel.app]`  
**Repository:** `Harshit-2208/Physics-Project`  
**Author:** `[Your Name — Roll No. / Section]`  
**Licence:** `[MIT / Academic Project — add LICENSE file if desired]`  
**Course:** NST-SVYASA B.Tech First Year End-Semester Project (Catalogue Project #26)  
**Primary Reference:** *OpenStax University Physics, Vol. 1*, Section 15.5 — Damped Oscillations  

> **Scope Note:** Per the project catalogue, this is an educational **spring-damper principles** project (mechanism design + CAD + numerical modelling), **not** a spacecraft structural qualification model.

*(Optional visual: add `assets/demo.gif` or `assets/screenshot.png` captured via the simulator's Poster View / PNG button.)*

---

## Objectives

1. Design and model a reusable 1:10-scale 4-leg spacecraft landing-leg mechanism grounded in OpenStax University Physics §15.5 (damped harmonic oscillation).
2. Numerically simulate touchdown dynamics across Earth (`9.81 m/s²`), Moon (`1.62 m/s²`), and Mars (`3.71 m/s²`) gravities, measuring axial strut stroke, ground-reaction load factor (`G`), rebound/bounce, energy conservation, and slope tip-over stability.
3. Validate the numerical 4-leg solver against the closed-form §15.5 damped oscillator solution and document where extensions and assumptions diverge.
4. Provide interactive Free Body Diagrams (FBD), Design Mode sizing, preset overlays, and CSV/PNG exports for poster presentation and Q&A.

---

## Method & Governing Equations

### A. Textbook Core (OpenStax University Physics §15.5)

Four symmetrically angled legs inclined at angle $\theta$ from vertical combine into an equivalent vertical spring-damper system acting on lander mass $m$:

$$k_{\text{eff}} = 4 \, k_{\text{leg}} \, \cos^2(\theta)$$

$$b_{\text{crit}} = \sqrt{4 \, m \, k_{\text{eff}}}, \qquad b_{\text{eff}} = \zeta \, b_{\text{crit}}, \qquad \omega_0 = \sqrt{\frac{k_{\text{eff}}}{m}}$$

During a level touchdown with initial velocity $v_0 = \sqrt{2gH}$, vertical compression $y(t)$ satisfies the linear damped oscillator ODE:

$$m\ddot{y} + b_{\text{eff}}\dot{y} + k_{\text{eff}}y = mg$$

- **Underdamped ($\zeta < 1$):** Oscillates at damped frequency $\omega_d = \omega_0\sqrt{1-\zeta^2}$; low initial load factor but rebounds/bounces.
- **Critically / Near-Critically Damped ($\zeta \approx 0.7\text{–}1.0$):** Settles rapidly without bounce at moderate load factor and stroke.
- **Overdamped ($\zeta > 1$):** No bounce, but large initial viscous force $F_d = b_{\text{eff}} v_0$ spikes peak load factor.

### B. Project Extensions Beyond §15.5

To study realistic touchdown behaviour, the simulator extends the 1-DOF linear textbook ODE with:
1. **True 4-leg geometry & axial stroke:** Each leg $i \in \{1..4\}$ computes its exact 3D strut length and axial stroke $s_i(t)$ as the inclination angle changes during compression, with a **one-way ground contact clamp** ($F_{\text{axial},i} \ge 0$). Note that near $\zeta \approx 0.70$, the linear ODE briefly predicts a tensile pull ($F < 0$), which the unilateral contact clamp removes.
2. **Mechanical end stop at $50\ \text{mm}$:** Stiff bump stop ($k_{\text{stop}} = 80\ \text{kN/m}$, damping ratio $0.65$) engages past $s_i = 50\ \text{mm}$.
3. **Planar rigid-body rotation ($\phi$) & terrain slope ($\alpha$):** Rotational dynamics $I_z\ddot{\phi} = \sum(r_y F_x - r_x F_y)$ with initial tilt $\phi_0$ and horizontal drift $v_x$.
4. **Coulomb stick-slip friction & informational Splay μ check:** Static hold locks pad displacement (`k_stick = 4000·m`) up to $|F_t| \le \mu_s F_n$, transitioning to kinetic friction ($\mu_k = 0.85\,\mu_s$) on breakaway. In default §15.5 mode, pad friction opposes lateral chassis velocity only and does **not** carry the splayed strut's outward component ($F_{\text{axial}}\sin\theta$), so $\mu = 0$ gives identical level-drop results to $\mu = 0.75$; the required friction ($\mu \ge \tan\theta$) is reported via the informational **Splay $\mu$** check.
5. **Chassis ground-contact points:** 6 hull boundary vertices ($k_{\text{ch}} = 25\ \text{kN/m}$, damping ratio $0.75$) prevent floor clipping during tip-over, paired with a **Dynamic Tip-Over** assessment tracking peak pitch excursion $\max|\phi - \alpha|$ and flagging dynamic tip-overs even when $\alpha < \alpha_{\max}$.
6. **Optional Crushable Honeycomb comparison (off by default):** Piecewise elastic-plastic strut crushing at yield force $F_{\text{crush}}$ with irreversible plastic work $W_p$ separated from viscous damping in the energy breakdown, allowing direct comparison against the §15.5 spring-damper baseline.

### C. Load Factor & Energy Balance

- **Load Factor (G):** Reported as total ground-reaction force divided by Earth weight: $\text{LF} = |\vec{F}_{\text{ground}}| / (m \cdot 9.81)$. Because it is a load factor rather than net acceleration alone, it equals **1.00 G at rest on Earth** and includes ground friction on slopes.
- **Energy Balance:** $E_{\text{total}} = E_k + E_g + E_s + E_d$, where:
  - $E_k = \frac{1}{2}m(v_x^2 + v_y^2) + \frac{1}{2}I_z\omega^2$ (translational + rotational kinetic energy)
  - $E_g = m g (y_c - y_{c,\min})$ (gravitational potential energy relative to lowest CoM height)
  - $E_s = \sum_{i=1}^{4} \frac{1}{2}k_{\text{leg}} s_i^2 + E_{s,\text{stop}} + E_{s,\text{chassis}}$ (sum of elastic energy over **all four legs**, plus end-stop and chassis-contact springs)
  - $E_d = \int (\text{damper} + \text{friction power})\,dt$ (irreversibly dissipated heat)

---

## Numerical Assumptions, Constants & Chosen Thresholds

- **Integrator:** 2nd-order Velocity Verlet with trapezoidal dissipation quadrature, `dt = 1e-4 s` (energy closure `≤ 0.01%` in all tested baseline cases), hard cap `MAX_SIM_TIME = 5.0 s`.
- **End Stop:** `k_stop = 80 kN/m`, viscous damping ratio `0.65` past `50 mm` axial stroke.
- **Chassis Contact:** `k_ch = 25 kN/m`, damping ratio `0.75`, friction `0.60`, 6 boundary points `(±0.108, ±0.033) m` and `(±0.023, +0.043) m`.
- **Inertia & Friction:** Radius of gyration `rGyr = 0.060 + 0.075·sin(θ) m`; static stick-slip Coulomb friction (`k_stick = 4000·m`, re-stick `< 8 mm/s`, kinetic ratio `μ_k = 0.85·μ_s`).
- **Chosen Pass/Fail Thresholds (not spacecraft qualification limits):**
  - **Bounce:** All 4 legs more than `1.5 mm` clear of the ground after initial contact.
  - **Tip-Over:** Relative tilt `|φ − α| > 48°`, or chassis contact with `|φ − α| > 15°`, or final tilt `|φ − α| > 30°`.
  - **Settle:** Speed `< 4 mm/s`, `|ω| < 0.02 rad/s`, `|a| < 0.12 m/s²`, `|α_ang| < 0.5 rad/s²` held continuously for `0.18 s`.

---

## Validation (Closed-Form §15.5 Analytic vs 4-Leg Simulator)

Level drop on Earth (`g = 9.81 m/s²`, `m = 1.50 kg`, `H = 0.30 m`, `k_leg = 1500 N/m`, `θ = 35°`, `μ = 0.75`), reproduced by `node tests/physics.test.js`:

| Damping Ratio ($\zeta$) | Analytic Peak Load (G) | Simulated Peak Load (G) | Load Error | Analytic Axial Stroke (mm) | Simulated Axial Stroke (mm) | Stroke Error | Bounce (Sim) | Energy Closure Drift |
|---:|---:|---:|---:|---:|---:|---:|:---:|---:|
| **0.15** | 11.59 | **10.52** | -9.2% | 33.3 | **33.7** | +1.2% | Yes | **0.00%** |
| **0.70** | 17.94 | **17.99** | +0.3% | 18.7 | **19.0** | +1.4% | No | **0.00%** |
| **0.80** | 20.50 | **20.55** | +0.2% | 17.3 | **17.6** | +1.6% | No | **0.00%** |
| **1.40** | 35.88 | **35.92** | +0.1% | 11.7 | **11.9** | +1.2% | No | **0.01%** |

- **Why the gap grows with stroke at $\zeta = 0.15$:** The gap between simulated and linear analytic peak load grows with stroke (~3% at 15 mm, ~5% at 20 mm, ~9% at 34 mm). A likely explanation (not formally proven here) is that the 4-leg simulator updates the true strut inclination as the leg compresses, whereas the textbook linear ODE assumes constant $s \approx y\cos\theta$.
- **Energy closure:** Maximum drift $|E_{\text{tot}}(t) - E_{\text{tot}}(0)| / E_{\text{tot}}(0)$ is `0.00%–0.01%` across all baseline runs (well under the `2%` target).

---

## 1:10 Scaling Note

This simulator scales **geometric length** by `1:10` (`L0 = 220 mm` ↔ `2.20 m` full-scale). It does **not** automatically scale mass, stiffness, or touchdown velocity. Under Froude similarity in equal gravity ($\text{Fr} = v/\sqrt{gL}$), touchdown speed scales as $v \propto \sqrt{L}$ (`1/√10 ≈ 0.316`), time scales as $\sqrt{L}$, mass as $L^3$ (same material density), and stiffness as $L^2$. Default values (`m = 1.5 kg`, `k_leg = 1500 N/m`, `H = 0.30 m`) are direct benchtop prototype inputs.

---

## Limitations & Scope

1. **Educational §15.5 model only** — illustrates damped-oscillation and touchdown-mechanism principles, **not** a spacecraft structural qualification or flight-certification tool.
2. **Rigid body** — ignores chassis structural flex, joint backlash, and strut buckling.
3. **Linear spring-damper default (not crushable honeycomb)** — real flight landers use one-time plastic aluminum honeycomb crushing (available as an optional comparison toggle).
4. **No footpad sinking & massless legs** — ground is modeled as a rigid plane and leg strut inertia is neglected in the default §15.5 baseline.
5. **1:10 geometric scale** — lengths scale 1:10 (`L0 = 220 mm`), while mass, stiffness, and touchdown speed are independent benchtop inputs unless explicitly scaled via the opt-in Froude helper.
6. **Pad does not carry strut sideways splay force in default mode** — outward radial strut load ($F_{\text{axial}}\sin\theta$) is not carried by pad friction, so $\mu = 0$ produces identical level-drop results to $\mu = 0.75$ (flagged via the informational **Splay $\mu$** indicator $\mu - \tan\theta$).
7. **Regularised / piecewise Coulomb friction** — static hold uses a stiff penalty spring (`k_stick = 4000·m`) and velocity threshold rather than exact rigid complementarity.
8. **Static tip-over $\alpha_{\max}$ ignores drift and impact momentum** — check the live dynamic pitch excursion $\max|\phi - \alpha|$ alongside $\alpha_{\max}$.
9. **2D planar rigid-body pitch** — captures pitch, downhill slide, and tip-over in the X–Y plane, omitting 3D yaw/roll coupling.

---

## How to Use & Run Tests

### Run Locally (Static Site — No Build Step)
1. Open [`index.html`](./index.html) directly in a modern browser (or serve the folder with any static HTTP server, e.g. `npx serve .`).
2. Existing links to [`vector.html`](./vector.html) redirect automatically to `index.html` while preserving query parameters.
3. Use **Start Here**, **Q&A Comparison Presets**, **Free Body Diagram**, **Validation**, **Design Mode**, **Preset Overlay**, **CSV / Plot PNG**, and **Share** URL buttons in the interface.

### Run Headless Physics Tests (Node.js)
```bash
node tests/physics.test.js
```
Verifies the baseline table (`ζ = 0.15, 0.70, 0.80, 1.40`), analytic §15.5 match, energy closure `< 2%`, `μ = 0` level-drop splay limitation, Design Mode recommendation, and Crush-Core mode.

---

## Repository Structure

```text
.
├── index.html             # Main simulator entry point (no build step)
├── vector.html            # Lightweight redirect to index.html (preserves old links)
├── css/
│   └── style.css          # Custom styling, responsive 390px rules, accessible focus/disclosures
├── js/
│   ├── physics.js         # Pure §15.5 + 4-leg ODE, analytic solver, design space, crush-core (Node-importable)
│   ├── three-scene.js     # Three.js r128 3D lander, terrain, camera presets, environment themes
│   └── ui.js              # Controls, live FBD, plots, validation, exports, share URL, docs modal
├── tests/
│   └── physics.test.js    # Plain Node regression test suite
└── README.md              # Documentation, equations, validation, limitations & references
```

---

## Deliverables Checklist

- [x] Interactive 3D & 2D Numerical Simulator (`index.html`, `js/physics.js`, `js/three-scene.js`, `js/ui.js`)
- [x] Automated Headless Physics Validation Suite (`tests/physics.test.js`)
- [ ] **CAD Files (to be supplied by author):** `assets/cad/leg.png`, `assets/cad/assembly.png`, `assets/cad/drawing.pdf`, plus `.STEP`/`.STL` source models
- [ ] **Demo Screenshot / GIF (to be supplied by author):** `assets/demo.gif` (or `assets/screenshot.png`)
- [ ] **Poster / Project Report PDF (to be supplied by author)**
- [ ] **Primary citations for flagged `[citation needed]` items below**

---

## References

1. **OpenStax University Physics, Vol. 1**, Section 15.5: *Damped Oscillations* — https://openstax.org/books/university-physics-volume-1/pages/15-5-damped-oscillations
2. **Rogers, W. F. (1972).** *Apollo Experience Report: Lunar Module Landing Gear Subsystem*, NASA TN D-6850 (NTRS ID 19720018253) — https://ntrs.nasa.gov/citations/19720018253 *(supports 4 tripod legs, crushable aluminum honeycomb cartridges, and touchdown velocity envelope up to 3.0 m/s vertical level or 2.1 m/s vertical + 1.2 m/s horizontal).*
3. **ISRO — Chandrayaan-3 Vikram Lander Touchdown Envelope:** Official ISRO mission specifications list nominal touchdown limits of `≤ 2 m/s` vertical velocity, `≤ 0.5 m/s` horizontal velocity, and `≤ 12°` slope (`isro.gov.in`). *(Energy absorption figures `~1,700 J` nominal / `4,000 J` limit and `3.0 m/s` qualification limits require a primary ISRO technical paper — marked `[citation needed]`.)*
4. **SpaceX Falcon 9 Landing Legs:** Primary engineering publication for exact leg span, helium pneumatic actuator details, and replaceable honeycomb crush-core specifications — `[citation needed]`.
5. **NST-SVYASA B.Tech First Year End-Semester Project Catalogue**, Project #26: *Spacecraft landing-leg mechanism*.
