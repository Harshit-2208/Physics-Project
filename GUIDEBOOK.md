# User Guidebook: 3D Spacecraft Landing-Leg Touchdown Simulator

**Reference Curriculum:** *OpenStax University Physics, Volume 1*, [Section 15.5 — Damped Oscillations](https://openstax.org/books/university-physics-volume-1/pages/15-5-damped-oscillations)  
**Project:** Catalogue Project #26 — 1:10 Scale Spring-Damper Landing-Leg Mechanism  
**Entry Point:** [`index.html`](./index.html) (no build step required)

---

## 1. Getting Started

### Launching the Simulator
1. **Direct Browser Open:** Double-click [`index.html`](./index.html) in Chrome, Edge, Firefox, or Safari. *(Legacy links to [`vector.html`](./vector.html) automatically redirect to `index.html` while preserving URL parameters.)*
2. **Local Static Server (recommended for live `README.md` modal loading):**
   ```bash
   npx serve .
   ```
   Then open the displayed `http://localhost:...` URL.
3. **Run the Automated Physics Verification Suite:**
   ```bash
   npm test
   ```
   Runs [`tests/physics.test.js`](./tests/physics.test.js) and verifies all 12 test groups (baseline §15.5 table, zero-damping conservation, critical damping, high-damping stability, splay friction, stick-slip, crushable honeycomb, regolith sinking, dynamic tip-over, and 1:10 Froude scaling).

### Default Baseline Scenario
On load, the simulator runs a **level vertical drop on Earth**:
- **Mass ($m$):** `1.50 kg` (1:10 benchtop scale)
- **Drop Height ($H$):** `0.30 m` (touchdown speed $v_0 = \sqrt{2gH} = 2.43\ \text{m/s}$)
- **Gravity ($g$):** `9.81 m/s²` (Earth)
- **Leg Stiffness ($k_{\text{leg}}$):** `1500 N/m` per strut ($k_{\text{eff}} = 4026\ \text{N/m}$)
- **Leg Splay Angle ($\theta$):** `35°` from vertical
- **Damping Ratio ($\zeta$):** `0.70` ($b_{\text{eff}} = 108.8\ \text{N}\cdot\text{s/m}$, $b_c = 155.4\ \text{N}\cdot\text{s/m}$)
- **Pad Friction ($\mu$):** `0.75` ($\ge \tan 35^\circ = 0.70$, no splay slip)
- **Expected Baseline Outcome:** `✓ SAFE SMOOTH LANDING` — Peak Load `17.99 G`, Max Axial Stroke `19.0 mm`, `0` rebounds, Settling Time `0.38 s`, Energy Closure `0.00%`.

---

## 2. Interface Tour & Controls

### Top Mission Control Bar
| Control | Action |
|---|---|
| **📚 Explain** | Opens/closes the guided **7-Step Physics Walkthrough**, automatically syncing the simulation timeline, camera angle, 3D part highlight, and Free Body Diagram view for each landing phase. |
| **1.0x / 0.25x / 0.1x** | Sets playback slow-motion speed (`0.25x` default makes the ~30 ms compression stroke easy to observe). |
| **▶ Drop** | Restarts playback from $t = 0\ \text{s}$ at the current settings. |
| **↺ Reset** | Restores all sliders, gravity, speed (`0.25x`), and camera (`1: Iso`) to the Earth baseline. |
| **⇩ CSV** | Downloads the complete time-series telemetry (`time_s`, stroke, pitch, load factor, per-leg strokes, and $E_k, E_g, E_s, E_d$) as a `.csv` file. |
| **🔗 Share** | Encodes all current parameters (including Crushable Honeycomb settings) into the browser URL and copies it to the clipboard. |
| **📄 Docs** | Opens the project documentation modal (`README.md`). |

### 3D Touchdown Viewport & Playback Bar
- **Camera Presets:** `1: Iso` (full framed isometric view), `2: Side` (planar X–Y profile view), `3: Leg` (close-up on Leg #1 spring/damper/footpad).
- **Follow:** Smoothly tracks the lander's center of mass during high-drift or sloped landings.
- **Vectors:** Toggles live 3D ground normal ($F_n$, cyan) and tangential friction ($F_t$, emerald) force arrows at each contacting footpad.
- **Clean View:** Hides HUD overlays and locks a crisp framing angle with `L1`–`L4` badges for clean report/poster screenshots. Press `Esc` or click **Exit Clean View** to return.
- **⇩ PNG / ● WebM:** Captures a PNG snapshot or records a 3.5-second WebM video clip of the 3D touchdown.
- **Live Telemetry HUD (bottom-left):** Displays real-time simulation clock `t` (s), axial compression `s` (mm), total load factor `LF` (G), and pitch angle `φ` (°).
- **Timeline Scrubber:** Use `Pause` / `Play`, the single `↺ Replay` button, or drag the time slider (or click/drag directly on either 2D chart) to inspect any millisecond of impact.

### Keyboard Shortcuts
| Key / Gesture | Function |
|---|---|
| `1` / `2` / `3` | Switch camera to **Iso**, **Side**, or **Leg** close-up |
| `F` | Toggle **Follow CoM** camera |
| `Space` | **Play / Pause** timeline playback |
| `←` / `→` | Step backward / forward through **Explain Mode** (when open) |
| `Esc` | Close **Explain Mode** or exit **Clean View** |
| **Drag / Scroll** | Orbit / zoom 3D camera |
| **Double-click 3D view** | Smoothly reset camera to `1: Iso` |

### Right Sidebar Parameters
1. **Gravity Environment:** Switch between **Earth** (`9.81 m/s²`), **Moon** (`1.62 m/s²`), and **Mars** (`3.71 m/s²`). Changes gravity, backdrop/skybox, and ground texture.
2. **Damping & Mission Presets:** One-click level drops (`m = 1.5 kg`, `H = 0.30 m`, `k = 1500 N/m`, `θ = 35°`) for:
   - **Underdamped** (`ζ = 0.15`, $b < b_c$)
   - **Critically Damped** (`ζ = 1.00`, $b = b_c = \sqrt{4mk_{\text{eff}}}$)
   - **Overdamped** (`ζ = 1.40`, $b > b_c$)
   - **Earth Fast-Settle** (`ζ = 0.80` engineering sweet spot)
   - **Mars Fast-Settle** (`3.71 m/s²`, `ζ = 0.80`)
3. **Core Sliders:**
   - **Lander Mass $m$:** `0.5 – 5.0 kg`
   - **Drop Height $H$:** `0.05 – 1.00 m`
   - **Leg Stiffness $k_{\text{leg}}$:** `200 – 4000 N/m`
   - **Leg Angle $\theta$:** `15° – 55°` from vertical
   - **Damping Ratio $\zeta$:** `0.00 – 3.00` (supports zero damping `b = 0` up to strongly overdamped `b = 3 b_c`)
   - **Effective Damping $b_{\text{eff}}$:** Synced slider & numeric input in `N·s/m` ($b_{\text{eff}} = \zeta b_c$)
   - **Load Factor Limit $G_{\max}$:** `3.0 – 40.0 G`
4. **Slope, Tilt & Drift:** Adjust terrain slope $\alpha$ (`0° – 35°`), initial pitch tilt $\phi_0$ (`-25°` to `+25°`), horizontal drift $v_x$ (`0 – 2.50 m/s`), and pad Coulomb friction $\mu$ (`0.10 – 1.20`).
5. **Crushable Honeycomb (Optional):** Enables Apollo-style piecewise elastic-plastic strut crushing at configurable yield force $F_{\text{crush}}$ (`15 – 200 N/leg`), overlaying the baseline spring-damper curve on the plots and separating irreversible plastic work $W_p$ in the energy readout.

---

## 3. Physics Model (OpenStax §15.5 Core & Extensions)

### OpenStax University Physics Vol. 1, Section 15.5 Equations
Four symmetric legs inclined at angle $\theta$ combine into an equivalent vertical spring-damper:

$$k_{\text{eff}} = 4\,k_{\text{leg}}\cos^2\theta, \qquad b_c = \sqrt{4\,m\,k_{\text{eff}}}, \qquad b_{\text{eff}} = \zeta\,b_c$$

Measuring displacement $u = y - y_{\text{eq}}$ from the static gravitational equilibrium sag $y_{\text{eq}} = \frac{mg}{k_{\text{eff}}}$ cancels gravity $mg$ out of the equation of motion without changing $\omega_0$ or $\omega_d$:

- **Force Balance & Homogeneous ODE (Eq. 15.23):**
  $$ma = -b_{\text{eff}}v - k_{\text{eff}}u \quad \Longrightarrow \quad m\frac{d^2u}{dt^2} + b_{\text{eff}}\frac{du}{dt} + k_{\text{eff}}u = 0$$
- **Natural Angular Frequency (Eq. 15.25):**
  $$\omega_0 = \sqrt{\frac{k_{\text{eff}}}{m}}$$
- **Damped Angular Frequency (Eq. 15.26):**
  $$\omega = \sqrt{\omega_0^2 - \left(\frac{b_{\text{eff}}}{2m}\right)^2} = \omega_0\sqrt{1 - \zeta^2} \quad (\text{for } b_{\text{eff}} < b_c)$$
- **Underdamped Solution & Decay Envelope (Eq. 15.24, Fig. 15.26):**
  $$u(t) = A_0\,e^{-\alpha t}\cos(\omega t + \phi), \qquad \alpha = \frac{b_{\text{eff}}}{2m} = \zeta\omega_0$$

### The Four Damping Regimes
| Regime | Condition | Physical Behavior |
|---|---|---|
| **Undamped** | $b = 0$ ($\zeta = 0$) | Zero dissipation ($E_d = 0\ \text{J}$); oscillates/bounces indefinitely with constant amplitude at $\omega_0$. |
| **Underdamped** | $0 < b < b_c$ ($0 < \zeta < 1$) | Oscillates inside the decaying envelope $\pm A_0 e^{-\alpha t}$. Low initial G-load, but rebounds off the ground at low $\zeta$. |
| **Critically Damped** | $b = b_c$ ($\zeta = 1.00$) | Boundary where $\omega = 0$; fastest non-oscillatory return to equilibrium with zero bounce. |
| **Overdamped** | $b > b_c$ ($\zeta > 1$) | No bounce and short stroke, but high viscous impact shock $b_{\text{eff}} v_0$ spikes peak G-load. |

> **Small-Damping Limit:** When $b \ll b_c$ (e.g., $\zeta \le 0.15$), $\omega / \omega_0 = \sqrt{1 - \zeta^2} \approx 0.989$, so the oscillation frequency and period barely change. At higher damping (e.g., $\zeta = 0.80$), $\omega / \omega_0 = 0.600$ slows noticeably before vanishing at $\zeta = 1.00$.

### Energy Flow & Conservation
```mermaid
flowchart LR
    Eg["Gravitational Potential (E_g)"] -->|"Free Fall"| Ek["Kinetic Energy (E_k)"]
    Ek -->|"Touchdown Compression"| Es["Elastic Spring Energy (E_s, 4 legs)"]
    Ek -->|"Viscous Damper / Friction / Crush"| Ed["Dissipated Thermal & Plastic Work (E_d)"]
    Es -->|"Extension / Settling"| Ed
```
The 2nd-order **Velocity Verlet** integrator (`dt = 0.0001 s`) with trapezoidal dissipation quadrature conserves $E_{\text{tot}} = E_k + E_g + E_s + E_d$ to **`0.00%–0.01%`** on baseline runs (and `< 0.6%` even at $\zeta = 10$).

### Extensions Beyond 1-DOF Textbook §15.5
1. **True 3D Strut Geometry & Unilateral Contact:** Tracks each leg's exact changing inclination angle during compression with one-way ground contact ($F_{\text{axial}} \ge 0$ — ground pushes up, never pulls down).
2. **Mechanical End Stop (`50 mm`):** Past `50 mm` axial stroke, a stiff bumper ($k_{\text{stop}} = 80\ \text{kN/m}$, damping ratio `0.65`) engages and flags a stroke failure.
3. **Footpad Splay Friction (`C2`):** Enforces $\mu \ge \tan(\theta + |\alpha|)$ against the splayed strut's outward radial load $F_{\text{axial}}\sin\theta$; lower $\mu$ triggers outward splay slip.
4. **Stick-Slip Coulomb Friction & Dynamic Tip-Over:** Tracks 2D planar pitch $\phi$, 6 hull collision vertices ($k_{\text{ch}} = 25\ \text{kN/m}$), static stick-slip hold (`k_stick = 6000·m`, re-stick `< 4 mm/s`), and dynamic pitch excursion $\max|\phi - \alpha|$ alongside static $\alpha_{\max}$.

---

## 4. Reading the Diagnostics & Analysis Panels

### Safety Criteria Strip (Below Viewport)
- **Stroke:** Pass if peak axial stroke $\le 50\ \text{mm}$.
- **Load Factor:** Pass if peak total ground reaction $\text{LF} = |\vec{F}_{\text{ground}}|/(m\cdot 9.81) \le G_{\max}$ (equals `1.00 G` at rest on Earth).
- **Bounce:** Pass if no full airborne rebound (`> 1.5 mm` clearance) occurs; shows rebound count & peak height when bounced (e.g., `3× (115 mm)`).
- **Stability:** Pass if upright (fails if $|\phi - \alpha| > 48^\circ$, hull contacts ground with $|\phi - \alpha| > 15^\circ$, or final $|\phi - \alpha| > 30^\circ$).
- **Splay $\mu$:** Shows friction margin $\mu - \tan(\theta + |\alpha|)$.

### Telemetry Cards
Displays **Natural Freq $\omega_0$**, **Crit. Damping $b_{\text{crit}}$**, **Max Axial Stroke**, **Peak Load Factor**, **Tip-Over $\alpha_{\max}$ / Dyn**, **Settling Time**, **Rebound Count**, and **Max Rebound Height**.

### Interactive Free Body Diagram (FBD)
- **3 Isolation Views:** `(a) Whole Lander` (external $W, N, f$), `(b) Isolated Leg` (barrel, piston, $F_k$, $F_c$, $F_{\text{ax}}$), and `(c) Footpad Alone` ($N_1, f_1$, vertical $F\cos\theta$, radial splay $F\sin\theta$).
- **6 Snapshot Buttons:** `Live`, `Before Contact`, `Peak Comp.`, `Peak G`, `Equilibrium`, and `Rebound`.
- **2400 px Export:** Choose `Dark FBD` or `Light FBD` and click `⇩ 2400px PNG` for a print-ready `2400 × 1400 px` figure.

### Synchronized 2D Plots & Analysis Panels
- **Axial Strut Stroke $s(t)$:** Shows simulated stroke (blue), closed-form §15.5 analytic curve (dashed white), toggleable **Fig. 15.26 Exponential Envelope** ($\pm A_0 e^{-\alpha t}$, amber band), and `50 mm` stop limit (dashed red). Hover for exact values or click/drag to scrub.
- **Validation Table:** Compares closed-form §15.5 analytic vs. 4-leg simulation for Peak Load Factor, Peak Axial Stroke, Equilibrium Sag, Damped Frequency $\omega_d$ (Eq. 15.26), Frequency Ratio $\omega_d / \omega_0$, and Bounce.
- **Preset Overlay (Fig. 15.27):** Overlays Underdamped (`ζ = 0.15`), Critically Damped (`ζ = 1.00`), and Overdamped (`ζ = 1.40`) on shared stroke and G-load axes with a summary table.
- **Design Mode & Sizing:** Sweeps $(k_{\text{leg}}, \zeta)$ space to recommend a feasible design inside your target mass, touchdown speed, max stroke, and G-limit, verified directly against the 4-leg simulator.
- **Dimensions & 1:10 Scaling:** Lists exact geometry constants (`L0 = 220 mm`, `R_TOP = 102 mm`, stance `456.4 mm`) and provides a **1:10 Froude Scaling Helper** ($m \propto L^3$, $k \propto L^2$, $v \propto \sqrt{L}$) with optional live **Auto-apply**.

---

## 5. Five Guided Lab Exercises (With Expected Results)

### Lab 1: Compare the Three §15.5 Regimes (OpenStax Fig. 15.27)
1. Click **Underdamped (`ζ = 0.15`)** → Observe `10.52 G`, `33.7 mm` stroke, **`3` rebounds (`115.2 mm` max height)**, settling time `1.64 s`. Turn on **Envelope (Fig. 15.26)** on `#plotY` to see the amber decay band $\pm A_0 e^{-7.8t}$.
2. Click **Critically Damped (`ζ = 1.00`)** → Observe $b_{\text{eff}} = b_c = 155.4\ \text{N}\cdot\text{s/m}$, **`0` rebounds**, `15.2 mm` stroke, `0.38 s` settle, `25.67 G` (exceeds `22.0 G` limit due to viscous shock).
3. Click **Overdamped (`ζ = 1.40`)** → Observe **`0` rebounds**, shorter `11.9 mm` stroke, but peak load spikes to `35.92 G`.
4. Click **Earth Fast-Settle (`ζ = 0.80`)** → Observe the engineering sweet spot: **`0` rebounds**, `17.6 mm` stroke, `20.55 G` (within `22.0 G` limit), `0.38 s` settle.

### Lab 2: Zero-Damping Conservation ($b = 0$) & High-Damping Stability ($b \gg b_c$)
1. Set **Effective Damping `b_eff`** to `0` (verify `ζ` auto-syncs to `0.00`).
2. Observe: `Ed = 0.00 J`, energy closure `0.00%`, **`9` bounces** over 5 s reaching exact **`300.0 mm`** rebound height (= initial drop height $H = 0.30\ \text{m}$), and a yellow near-zero damping warning banner.
3. Drag `ζ` up to `3.00` (`b_eff = 466.3 N·s/m`, $3\times b_c$). Observe smooth monotonic settling in `0.44 s` with zero oscillation, zero blow-up, and `0.06%` energy closure.

### Lab 3: Observe the Small-Damping Limit (Eq. 15.26)
1. Open **Validation: §15.5 Analytic vs Sim** and watch the **Frequency Ratio $\omega_d / \omega_0$** row:
   - At `ζ = 0.05`: analytic $\omega_d / \omega_0 = 0.999$ (`51.74` vs `51.81 rad/s`) — frequency barely changes.
   - At `ζ = 0.50`: $\omega_d / \omega_0 = 0.866$ (`44.87 rad/s`).
   - At `ζ = 0.80`: $\omega_d / \omega_0 = 0.600$ (`31.08 rad/s`, simulated `30.89 rad/s`).
   - At `ζ = 1.00`: $\omega_d = 0$ (`N/A`), marking the boundary of oscillatory motion.

### Lab 4: Footpad Splay Slip & Dynamic Tip-Over on Slopes
1. Click **↺ Reset**, then open **Slope, Tilt & Drift**.
2. Lower **Pad Friction $\mu$** to `0.50` (`< tan 35° = 0.70`): watch the **Splay $\mu$** pill turn amber (`-0.20`), the warning banner flag outward splay slip, and peak load drop from `17.99 G` to `9.17 G`.
3. Restore `μ = 1.00`, set **Terrain Slope $\alpha = 25^\circ$** (well below static limit $\alpha_{\max} = 45.4^\circ$), and **Sideways Drift $v_x = 2.20\ \text{m/s}$**: observe a **Dynamic Tip-Over** (`✕ TIPPED OVER`) even though the static slope check passes!

### Lab 5: Spring-Damper vs. Apollo-Style Crushable Honeycomb & Planetary Gravity
1. Click **↺ Reset** and open **Crushable Honeycomb (Optional)**.
2. Check **Crushable Honeycomb Core** at `60 N/leg`: compare the crushed trajectory against the dashed green spring-damper reference curve (`15.77 G` vs `17.99 G`, `W_p = 3.80 J` irreversible plastic work, `0` rebounds).
3. Uncheck honeycomb and click **Moon (`1.62 m/s²`)** and **Mars (`3.71 m/s²`)** to see how lower gravity reduces impact velocity $v_0 = \sqrt{2gH}$, static sag $y_{\text{eq}}$, and peak load factor while keeping $\omega_0$ and $b_c$ unchanged.

---

## 6. Quick Q&A / Viva Cheat Sheet

- **Why does `Load Factor` equal `1.00 G` at rest on Earth instead of `0 G`?**  
  Load factor is defined as $|\vec{F}_{\text{ground}}|/(m\cdot 9.81)$. At rest on Earth, the ground pushes upward with $N = mg = 1\ \text{G}$ to support the lander's weight.
- **Why does gravity not change $\omega_0$ or $b_c$?**  
  Constant weight $mg$ only shifts the equilibrium compression by $y_{\text{eq}} = mg/k_{\text{eff}}$; substituting $u = y - y_{\text{eq}}$ recovers the homogeneous ODE $m\ddot{u} + b_{\text{eff}}\dot{u} + k_{\text{eff}}u = 0$ with identical $\omega_0 = \sqrt{k_{\text{eff}}/m}$ and $b_c = \sqrt{4mk_{\text{eff}}}$.
- **Why is there a small (~7–9%) difference between simulated and analytic peak load at $\zeta = 0.15$?**  
  At large strokes (`> 20 mm`), the 4-leg simulator updates the true increasing leg inclination angle $\theta(t)$ as the strut compresses, whereas the textbook linear ODE assumes constant $s \approx y\cos\theta$.
- **Why do real spacecraft (Apollo LM, Vikram, Falcon 9) use crushable honeycomb instead of pure springs?**  
  In low gravity, stored elastic energy in springs can bounce a lander back into the air; crushable honeycomb dissipates kinetic energy irreversibly as plastic deformation ($W_p$) with nearly constant crush force and zero rebound.

---

## 7. Attribution & License

- **Physics Textbook Reference:** *OpenStax University Physics, Volume 1*, Section 15.5: [Damped Oscillations](https://openstax.org/books/university-physics-volume-1/pages/15-5-damped-oscillations) (Eq. 15.23–15.26, Fig. 15.26–15.27), Rice University (CC BY 4.0).
- **Educational Content License:** [CC-BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | **Source Code License:** [MIT License](./LICENSE).
