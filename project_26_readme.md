# Project 26: Spacecraft Landing-Leg Mechanism Simulator

**B.Tech First Year | NST-SVYASA End-Semester Project**  
**Reference:** *OpenStax University Physics*, Section 15.5 — Damped Oscillations  
**Scale:** 1:10 Reusable 4-Leg Spring-Damper Lander Model

---

## Overview

This project models and simulates the touchdown dynamics of a **4-leg spacecraft landing-leg mechanism** using a single-degree-of-freedom (plus planar rigid-body) spring-damper formulation. It visualizes how leg geometry, stiffness, and damping affect **axial strut stroke**, **peak deceleration (G-load)**, **rebound/bounce**, **energy dissipation**, and **slope tip-over stability** across Earth, Moon, and Mars gravity environments.

> **Note:** Per the project catalogue, this is an educational spring-damper mechanism study rather than a spacecraft structural qualification model.

---

## Mandatory Deliverables

- **Interactive Simulation** (`index.html` / `vector.html`): Real-time 3D visualization, synchronized plots, and energy conservation breakdown.
- **Poster Presentation**: Explains the mechanism design, governing equations, **Free Body Diagram (FBD)**, and damping-regime tradeoffs ($\zeta < 1$, $\zeta \approx 0.7\text{–}1.0$, $\zeta > 1$).
- **Physical Prototype**: Optional (recommended for validation if built).

---

## Governing Physics (OpenStax §15.5)

The four symmetrically angled landing legs (inclined at angle $\theta$ from vertical) combine into an equivalent vertical spring-damper system acting on lander mass $m$:

$$k_{\text{eff}} = 4 \, k_{\text{leg}} \, \cos^2(\theta)$$

$$b_{\text{crit}} = \sqrt{4 \, m \, k_{\text{eff}}}, \qquad b_{\text{eff}} = \zeta \, b_{\text{crit}}$$

$$\omega_0 = \sqrt{\frac{k_{\text{eff}}}{m}}$$

During ground contact, vertical compression $y(t)$ satisfies the damped harmonic oscillator equation:

$$m\ddot{y} + b_{\text{eff}}\dot{y} + k_{\text{eff}}y = mg$$

For planar stability on a slope $\alpha$ with footpad friction $\mu$, each leg resolves independent normal ($F_{n,i}$) and Coulomb friction ($F_{t,i}$) forces:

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

1. **Free Fall (Pre-Touchdown)**
   - Downward gravity: $m\vec{g}$
   - No ground reaction, spring, or damping forces.
   - Energy converts from $E_g \rightarrow E_k$.

2. **Touchdown & Compression**
   - Downward gravity: $m\vec{g}$
   - Upward/axial spring restoring force: $F_s = k_{\text{leg}} s$
   - Opposing axial damping force: $F_d = b_{\text{leg}} \dot{s}$
   - Tangential ground friction (on slope/drift): $|f_t| \le \mu F_n$
   - Peak deceleration (G-load) occurs here; $E_k \rightarrow E_s + E_d$.

3. **Settled Static Equilibrium**
   - $m\vec{g}$ is balanced by $\sum F_{n,i}$ (with $\dot{y} = 0$, so $F_d = 0$).
   - Static tip-over angle limit: $\alpha_{\max} = \arctan\!\left(\frac{R_{\text{foot}}\cos 45^\circ}{h_{\text{CoM}}}\right)$.

---

## Key Simulation Features

- **Gravity Environments:** Earth ($9.81\ \text{m/s}^2$), Moon ($1.62\ \text{m/s}^2$), and Mars ($3.71\ \text{m/s}^2$).
- **Interactive Controls:** Lander mass ($m$), drop height ($H$), leg stiffness ($k_{\text{leg}}$), leg angle ($\theta$), damping ratio ($\zeta$), payload G-limit ($G_{\max}$), terrain slope ($\alpha$), initial tilt ($\phi_0$), sideways drift ($v_x$), and friction ($\mu$).
- **Damping Presets:** Quick comparison of **Underdamped** ($\zeta = 0.15$), **Fast Settle** ($\zeta = 0.80$), and **Overdamped** ($\zeta = 1.40$).
- **Live Telemetry & Plots:** Natural frequency ($\omega_0$), critical damping ($b_{\text{crit}}$), max axial stroke $s(t)$ (vs. $50\ \text{mm}$ stop), peak deceleration in Earth G, and real-time energy bar.
- **CSV Export:** Download simulated time-series data for poster charts or report verification.

---

## How to Run

1. Place `index.html` and `vector.html` in the same folder.
2. Open `index.html` (or directly open `vector.html`) in any modern web browser (Chrome, Edge, Firefox, Safari).
3. An internet connection is recommended on first load for Three.js, Tailwind CSS, and fonts.
4. Use **Isometric**, **Side**, and **Leg Close-Up** camera buttons to inspect leg compression, and adjust playback speed (`1.0x`, `0.25x`, `0.1x`) or scrub the timeline to examine touchdown.

---

## Repository Structure

```text
.
├── index.html   # Redirect entry point to the simulator
├── vector.html  # Complete 3D landing-leg simulator & telemetry dashboard
└── README.md    # Project documentation, physics, and FBD summary
```

---

## References

- **OpenStax University Physics, Vol. 1**, Section 15.5: *Damped Oscillations*.
- **NST-SVYASA B.Tech First Year End-Semester Project Catalogue**, Project 26: *Spacecraft landing-leg mechanism*.