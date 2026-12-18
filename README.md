# Project 26: Spacecraft Landing-Leg Mechanism Simulator

**B.Tech First Year | NST-SVYASA End-Semester Project**  
**Reference:** *OpenStax University Physics*, Section 15.5 — Damped Oscillations  
**Scale:** 1:10 Reusable 4-Leg Spring-Damper Lander Model  
**Simulator Entry:** [`index.html`](./index.html) → [`vector.html`](./vector.html) *(also accessible in-app via the **Docs & FBD** button)*

---

## Overview

This project models and simulates the touchdown dynamics of a **4-leg spacecraft landing-leg mechanism** using a single-degree-of-freedom (plus planar rigid-body) spring-damper formulation. It visualizes how leg geometry, stiffness, and damping affect **axial strut stroke**, **peak deceleration (G-load)**, **rebound/bounce**, **energy dissipation**, and **slope tip-over stability** across Earth, Moon, and Mars gravity environments, paired with a **live interactive Free Body Diagram (FBD)** and poster-ready physical walkthrough.

> **Note:** Per the project catalogue, this is an educational spring-damper mechanism study rather than a spacecraft structural qualification model.

---

## Mandatory Deliverables

- **Interactive Simulation** ([`index.html`](./index.html) / [`vector.html`](./vector.html)): Real-time 3D visualization, live synchronized Free Body Diagram (with PNG export), energy conservation breakdown, and 2D time-series plots.
- **Poster Presentation**: Explains the mechanism design, governing equations, **3-phase Free Body Diagram (FBD)**, and damping-regime tradeoffs ($\zeta < 1$, $\zeta \approx 0.7\text{–}1.0$, $\zeta > 1$).
- **Physical Prototype**: Optional (recommended for validation if built).

---

## Governing Physics (OpenStax §15.5)

The four symmetrically angled landing legs (inclined at angle $\theta$ from vertical) combine into an equivalent vertical spring-damper system acting on lander mass $m$:

$$k_{\text{eff}} = 4 \, k_{\text{leg}} \, \cos^2(\theta)$$

$$b_{\text{crit}} = \sqrt{4 \, m \, k_{\text{eff}}}, \qquad b_{\text{eff}} = \zeta \, b_{\text{crit}}$$

$$\omega_0 = \sqrt{\frac{k_{\text{eff}}}{m}}$$

During ground contact, vertical compression $y(t)$ satisfies the damped harmonic oscillator equation:

$$m\ddot{y} + b_{\text{eff}}\dot{y} + k_{\text{eff}}y = mg$$

Each leg tracks axial stroke $s_i(t)$ along its strut axis with a stiff mechanical end stop at $50\ \text{mm}$. For planar stability on a slope $\alpha$ with footpad friction $\mu$, each leg resolves independent normal ($F_{n,i}$) and Coulomb friction ($F_{t,i}$) forces:

$$I_z \ddot{\phi} = \sum_{i=1}^{4} \left(r_{y,i} F_{x,i} - r_{x,i} F_{y,i}\right), \qquad |F_{t,i}| \le \mu F_{n,i}$$

### Energy Balance

$$E_{\text{total}} = E_k + E_g + E_s + E_d$$

- **$E_k$ (Kinetic):** Translational + rotational energy of the lander.
- **$E_g$ (Gravitational):** Potential energy $mgh$ relative to lowest touchdown height.
- **$E_s$ (Spring Elastic):** Temporarily stored elastic energy $\frac{1}{2}k_{\text{leg}}s^2$.
- **$E_d$ (Dissipated):** Irreversibly absorbed energy converted to heat by damping and friction.

---

## Free Body Diagram (FBD) Summary

The simulator includes an **Interactive Free Body Diagram** synchronized with the ODE solver (with quick **Live**, **1. Free Fall**, **2. Touchdown**, and **3. Equilibrium** phase buttons plus **FBD PNG** export) that mirrors these three phases directly for your poster:

1. **Free-Fall (Pre-Touchdown)**
   - Downward gravity: $m\vec{g}$
   - No ground reaction, spring, damping, or friction forces ($F_s = F_d = F_t = 0$).
   - Energy converts from $E_g \rightarrow E_k$; impact velocity $v_0 = \sqrt{2gH}$.

2. **Touchdown Compression (Damped Oscillator)**
   - Downward gravity: $m\vec{g}$
   - Total normal ground reaction: $F_n = F_s + F_d$
     - Spring restoring force: $F_s = k_{\text{leg}} s$ (plus $50\ \text{mm}$ stiff mechanical end stop)
     - Opposing viscous damping force: $F_d = b_{\text{leg}} \dot{s}$ (points upward during compression, reverses downward during rebound)
   - Tangential ground friction (on slope/drift): $|F_t| \le \mu F_n$
   - Peak deceleration (G-load) occurs here; $E_k \rightarrow E_s + E_d$.

3. **Settled Static Equilibrium**
   - Velocity stops ($\dot{y} = 0 \Rightarrow F_d = 0$).
   - Springs balance weight ($F_s = F_n = mg\cos\alpha$) at static sag $y_{\text{eq}} = \frac{mg\cos\alpha}{k_{\text{eff}}}$, and friction holds the slope ($F_t = mg\sin\alpha$).
   - Static tip-over angle limit: $\alpha_{\max} = \arctan\!\left(\frac{R_{\text{foot}}\cos 45^\circ}{h_{\text{CoM}}}\right)$ *(static check only — dynamic impact and sideways drift can tip at shallower slopes)*.

### Damping Regimes (Poster Comparison)
- **Underdamped ($\zeta < 1$, e.g. $\zeta = 0.15$):** Weak damping ($b_{\text{eff}} < b_{\text{crit}}$); lower viscous G initially, but springs rebound the lander causing bouncing/oscillation (with $F_d$ flipping downward on lift-off).
- **Near-Critical / Fast-Settle ($\zeta \approx 0.7\text{–}1.0$, e.g. $\zeta = 0.80$):** Best engineering tradeoff ($b_{\text{eff}} \approx b_{\text{crit}}$); dissipates impact energy rapidly with zero bounce, controlled axial stroke ($\le 50\ \text{mm}$), and moderate peak G.
- **Overdamped ($\zeta > 1$, e.g. $\zeta = 1.40$):** Heavy damping ($b_{\text{eff}} > b_{\text{crit}}$); prevents bounce, but the large initial viscous force $F_d = b_{\text{eff}} v_0$ at touchdown causes a sharp peak-G deceleration spike and slow creeping settle.

---

## Key Simulation Features

- **Interactive Free Body Diagram (FBD) & Walkthrough:** Toggleable FBD card displaying live scaled vectors ($m\vec{g}$, $F_s / F_n$, $F_d$, $F_t$), live Newton balance equations, 3-phase poster cards, clickable damping-regime demos, and one-click **FBD PNG** export.
- **Gravity Environments & Controls:** Earth ($9.81\ \text{m/s}^2$), Moon ($1.62\ \text{m/s}^2$), and Mars ($3.71\ \text{m/s}^2$), plus sliders for mass ($m$), drop height ($H$), leg stiffness ($k_{\text{leg}}$), leg angle ($\theta$), damping ratio ($\zeta$), payload G-limit ($G_{\max}$), terrain slope ($\alpha$), initial tilt ($\phi_0$), sideways drift ($v_x$), and friction ($\mu$).
- **Damping Presets:** Quick comparison of **Underdamped** ($\zeta = 0.15$), **Fast Settle** ($\zeta = 0.80$), and **Overdamped** ($\zeta = 1.40$).
- **Clean Threshold Indicators:** Clear pass/fail criteria strip and status badge checking axial stroke ($\le 50\ \text{mm}$), peak G-load ($\le G_{\max}$), rebound/bounce, and tip-over stability, plus numerical error safeguards.
- **Live Telemetry, Plots & Export:** Synchronized stroke $s(t)$ and G-load plots with threshold lines and timeline scrubbing, real-time energy conservation bar ($E_k, E_g, E_s, E_d$), CSV data export for poster charts, and a real-spacecraft reference panel (Apollo LM, Chandrayaan-3 Vikram, SpaceX Falcon 9).

---

## How to Run

### Locally
1. Keep `index.html`, `vector.html`, and `README.md` in the same folder.
2. Open [`index.html`](./index.html) (or directly open [`vector.html`](./vector.html)) in any modern browser (Chrome, Edge, Firefox, Safari).
3. An internet connection is recommended on first load for Three.js, Tailwind CSS, and fonts.
4. Click **Docs & FBD** inside the simulator header to read this documentation alongside the 3D view. *(When served over HTTP/GitHub Pages, it dynamically loads `README.md`; opening via `file://` uses the built-in synced copy.)*

### Hosting on GitHub Pages
1. Push this repository (`index.html`, `vector.html`, `README.md`) to GitHub.
2. Go to **Repository Settings → Pages**, set **Source** to **Deploy from a branch** (`main`, `/ (root)`), and save.
3. Your live simulator opens automatically at `https://<your-username>.github.io/<your-repo>/` via `index.html`.

---

## Repository Structure

```text
.
├── index.html   # Entry point that redirects to vector.html
├── vector.html  # Single-file 3D landing-leg simulator, live FBD, walkthrough & telemetry dashboard
└── README.md    # Project documentation, governing physics, FBD summary & run guide
```

---

## References

- **OpenStax University Physics, Vol. 1**, Section 15.5: *Damped Oscillations*.
- **NST-SVYASA B.Tech First Year End-Semester Project Catalogue**, Project 26: *Spacecraft landing-leg mechanism*.
