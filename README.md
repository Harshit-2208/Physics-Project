# Project 26: Spacecraft Landing-Leg Mechanism Simulator

**B.Tech First Year | NST-SVYASA End-Semester Project**  
**Reference:** *OpenStax University Physics*, Section 15.5 — Damped Oscillations  
**Scale:** 1:10 Reusable 4-Leg Spring-Damper Lander Model  
**Simulator Entry:** [`index.html`](./index.html) → [`vector.html`](./vector.html) *(also accessible in-app via the **Docs & FBD** button)*

---

## Overview

This project models and simulates the touchdown dynamics of a **4-leg spacecraft landing-leg mechanism** using a single-degree-of-freedom (plus planar rigid-body) spring-damper formulation. It visualizes how leg geometry, stiffness, and damping affect **axial strut stroke**, **peak deceleration (G-load)**, **rebound/bounce**, **energy dissipation**, **slope tip-over stability**, and **2D powered thruster descents** across Earth, Moon, and Mars gravity environments.

> **Note:** Per the project catalogue, this is an educational spring-damper mechanism study rather than a spacecraft structural qualification model. Structural failure animations and highlighted damage zones are illustrative.

---

## Mandatory Deliverables

- **Interactive Simulation** ([`index.html`](./index.html) / [`vector.html`](./vector.html)): Real-time 3D visualization, Drop Test & Powered Landing modes, synchronized plots, and live energy conservation breakdown.
- **Poster Presentation**: Explains the mechanism design, governing equations, **Free Body Diagram (FBD)**, and damping-regime tradeoffs ($\zeta < 1$, $\zeta \approx 0.7\text{–}1.0$, $\zeta > 1$).
- **Physical Prototype**: Optional — if built with an **MPU-6050 accelerometer**, its CSV data can be uploaded directly into [`vector.html`](./vector.html) to compare measured G-loads against the model prediction.

---

## Governing Physics (OpenStax §15.5)

The four symmetrically angled landing legs (inclined at angle $\theta$ from vertical) combine into an equivalent vertical spring-damper system acting on lander mass $m$:

$$k_{\text{eff}} = 4 \, k_{\text{leg}} \, \cos^2(\theta)$$

$$b_{\text{crit}} = \sqrt{4 \, m \, k_{\text{eff}}}, \qquad b_{\text{eff}} = \zeta \, b_{\text{crit}}$$

$$\omega_0 = \sqrt{\frac{k_{\text{eff}}}{m}}$$

During ground contact, vertical compression $y(t)$ satisfies the damped harmonic oscillator equation:

$$m\ddot{y} + b_{\text{eff}}\dot{y} + k_{\text{eff}}y = mg$$

Each leg tracks true axial stroke $s_i(t)$ along its strut axis with a stiff mechanical end stop at $50\ \text{mm}$. For planar stability on a slope $\alpha$ with footpad friction $\mu$, each leg resolves independent normal ($F_{n,i}$) and Coulomb friction ($F_{t,i}$) forces:

$$I_z \ddot{\phi} = \sum_{i=1}^{4} \left(r_{y,i} F_{x,i} - r_{x,i} F_{y,i}\right), \qquad |F_{t,i}| \le \mu F_{n,i}$$

### Energy Balance

$$E_{\text{total}} = E_k + E_g + E_s + E_d$$

- **$E_k$ (Kinetic):** Translational + rotational energy of the lander.
- **$E_g$ (Gravitational):** Potential energy $mgh$ relative to lowest touchdown height.
- **$E_s$ (Spring Elastic):** Temporarily stored elastic energy $\frac{1}{2}k_{\text{leg}}s^2$.
- **$E_d$ (Dissipated):** Irreversibly absorbed energy converted to heat by damping and friction.

---

## Free Body Diagram (FBD) Summary

Use these three phases on your poster to connect the physics directly to the simulation:

1. **Free Fall / Powered Approach (Pre-Touchdown)**
   - Downward gravity: $m\vec{g}$ (plus upward main thrust $T_{\text{main}}$ and side RCS thrust $T_{\text{side}}$ in Powered Landing mode).
   - No ground reaction, spring, or damping forces.
   - Energy converts from $E_g \rightarrow E_k$ during free fall.

2. **Touchdown & Compression**
   - Downward gravity: $m\vec{g}$
   - Upward/axial spring restoring force: $F_s = k_{\text{leg}} s$ (plus $80\ \text{kN/m}$ end stop past $50\ \text{mm}$)
   - Opposing axial damping force: $F_d = b_{\text{leg}} \dot{s}$
   - Tangential ground friction (on slope/drift): $|f_t| \le \mu F_n$
   - Peak deceleration (G-load) occurs here; $E_k \rightarrow E_s + E_d$.

3. **Settled Static Equilibrium**
   - $m\vec{g}$ is balanced by $\sum F_{n,i}$ (with $\dot{y} = 0$, so $F_d = 0$).
   - Static tip-over angle limit: $\alpha_{\max} = \arctan\!\left(\frac{R_{\text{foot}}\cos 45^\circ}{h_{\text{CoM}}}\right)$ *(static check only — dynamic impact and sideways drift can tip at shallower slopes)*.

---

## Key Simulation Features

- **Two Simulation Modes:**
  - **Drop Test Mode:** Pre-integrated high-precision touchdown run (settles up to a $5\ \text{s}$ cap) with timeline scrubbing, speed control (`1.0x`, `0.25x`, `0.1x`), and deterministic rewind.
  - **Powered Landing Mode:** Real-time 2D flight with controllable **Main Thrust** (`W`/`↑`/`Space`), **Left/Right RCS** (`A`/`D` or `←`/`→`), large touch buttons, limited fuel, optional **Auto-Hover** (`H`, descend with `S`/`↓`), and three landing zones (**Flat Pad**, **12° Slope**, and **Small Raised Platform**) feeding real contact velocities into the same 4-leg landing physics.
- **Gravity Environments & Controls:** Earth ($9.81\ \text{m/s}^2$), Moon ($1.62\ \text{m/s}^2$), and Mars ($3.71\ \text{m/s}^2$), plus sliders for mass ($m$), drop height ($H$), leg stiffness ($k_{\text{leg}}$), leg angle ($\theta$), damping ratio ($\zeta$), payload G-limit ($G_{\max}$), terrain slope ($\alpha$), initial tilt ($\phi_0$), sideways drift ($v_x$), and friction ($\mu$).
- **Damping Presets:** Quick comparison of **Underdamped** ($\zeta = 0.15$), **Fast Settle** ($\zeta = 0.80$), and **Overdamped** ($\zeta = 1.40$).
- **12 Built-In Challenges:** 6 Drop Test Leg-Design Challenges and 6 Powered Landing Challenges with pass/fail checklists, hints, and 1–3 ★ ratings.
- **Illustrative Failure & Highlighted Damage Zones:** Per-leg strut buckling & collar cracking ($>50\ \text{mm}$), secondary lattice snap ($\ge 54\ \text{mm}$), payload G-limit alerts & loose hull panels, tip-over footpad/panel shedding, localized amber/crimson 3D damage highlights with a live viewport callout (toggleable, respects `prefers-reduced-motion`, undone when scrubbing backwards).
- **Live Telemetry, Real-World Reference & Data Tools:** Synchronized stroke/G-load plots, real-time energy bar, **MPU-6050 CSV upload overlay** (RMSE, Peak Error, $R^2$), **CSV export**, **shareable URL links**, and a flight-hardware comparison panel (Apollo LM, Chandrayaan-3 Vikram, SpaceX Falcon 9).

---

## How to Run

### Locally
1. Keep `index.html`, `vector.html`, and `README.md` in the same folder.
2. Open [`index.html`](./index.html) (or directly open [`vector.html`](./vector.html)) in any modern browser (Chrome, Edge, Firefox, Safari).
3. An internet connection is recommended on first load for Three.js, Tailwind CSS, and fonts.
4. Click **Docs & FBD** inside the simulator header to read this documentation alongside the 3D view. *(To let the simulator dynamically load edits from `README.md`, serve the folder over a local web server such as `python3 -m http.server` or host via GitHub Pages; opening via `file://` uses the built-in synced copy.)*

### Hosting on GitHub Pages
1. Push this repository (`index.html`, `vector.html`, `README.md`) to GitHub.
2. Go to **Repository Settings → Pages**, set **Source** to **Deploy from a branch** (`main`, `/ (root)`), and save.
3. Your live simulator opens automatically at `https://<your-username>.github.io/<your-repo>/` via `index.html`.

---

## Repository Structure

```text
.
├── index.html   # Entry point that redirects to vector.html (preserving URL parameters)
├── vector.html  # Complete 3D landing-leg simulator, thrusters, challenges & telemetry dashboard
└── README.md    # Project documentation, governing physics, FBD summary & run guide
```

---

## References

- **OpenStax University Physics, Vol. 1**, Section 15.5: *Damped Oscillations*.
- **NST-SVYASA B.Tech First Year End-Semester Project Catalogue**, Project 26: *Spacecraft landing-leg mechanism*.
