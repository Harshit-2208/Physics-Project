# Optional Physical Prototype Plan (1:10 Drop-Test Rig)

> **Status:** Optional deliverable (never blocks submission). All measurements, part numbers, and prices below are intentionally left blank for you to fill in if you build the rig.

---

## 1. Target Dimensions (Matched to Simulator Constants)

| Dimension | Simulator Constant | 1:10 Target |
| :--- | :--- | :--- |
| Total Lander Mass (`m`) | `DEFAULT_PARAMS.m` | 1.50 kg (adjustable with ballast) |
| Primary Strut Extended Length (`L0`) | `L0_M = 0.220 m` | 220 mm |
| Upper Clevis Radius (`R_TOP`) | `R_TOP_M = 0.102 m` | 102 mm |
| Leg Splay Angle (`θ`) | `DEFAULT_PARAMS.thetaDeg` | 35° from vertical |
| Footpad Stance Diameter | `2·(R_TOP + L0·sin 35°)` | 456 mm |
| Max Axial Stroke (`MAX_STROKE_MM`) | `50 mm` | 50 mm (add rubber/elastomer end-stop bumper) |
| Leg Axial Stiffness (`k_leg`) | `DEFAULT_PARAMS.k_leg` | 1500 N/m per leg (or measure actual spring `k` and enter into simulator) |

---

## 2. Bill of Materials (BOM) Template

*Fill in actual vendor, part number, and unit cost when sourcing — no prices or part numbers are assumed here.*

| # | Component | Purpose | Qty | Material / Spec (Fill In) | Part No. / Source | Unit Cost |
| :-: | :--- | :--- | :-: | :--- | :--- | :--- |
| 1 | Octagonal chassis plates (top & bottom) | Rigid central frame | 2 | _e.g. laser-cut acrylic / plywood / 3D-printed PLA_ | `[TBD]` | `[TBD]` |
| 2 | Outer strut barrels (telescopic cylinder) | Primary leg upper sleeve | 4 | _e.g. aluminum / PVC / carbon tube_ | `[TBD]` | `[TBD]` |
| 3 | Inner piston rods | Sliding lower strut | 4 | _sliding fit inside barrel_ | `[TBD]` | `[TBD]` |
| 4 | Helical compression springs | Axial restoring force (`k_leg`) | 4 | _measure actual `k` via static weight test_ | `[TBD]` | `[TBD]` |
| 5 | Viscous / friction damper cartridge (or foam/oil sleeve) | Energy dissipation (`b_leg`) | 4 | _tunable to compare low vs. high damping_ | `[TBD]` | `[TBD]` |
| 6 | Secondary lattice / drag struts | Lateral triangulation | 8 | _thin rods + clevis pins_ | `[TBD]` | `[TBD]` |
| 7 | Pin-joint clevises & fasteners | Hinged upper & lower mounts | 12 | _M3/M4 bolts + locknuts_ | `[TBD]` | `[TBD]` |
| 8 | Ribbed footpads | Ground contact discs | 4 | _3D-printed discs + rubber grip pads_ | `[TBD]` | `[TBD]` |
| 9 | Ballast mass + optional IMU/phone mount | Reach target mass `m` & log data | 1 | _calibrated weights + foam mount_ | `[TBD]` | `[TBD]` |

---

## 3. Drop-Test Procedure

1. **Measure actual spring constant `k_leg`:** Load one leg statically with known masses (0.5 kg, 1.0 kg, 2.0 kg), measure axial compression `Δs`, and fit `k_leg = ΔF / Δs`. Enter your measured `k_leg` and actual lander mass `m` into the simulator before comparing!
2. **Level drop setup:** Place a printed millimeter ruler vertically beside the drop zone and use a flat, high-friction mat (`μ ≥ tan θ ≈ 0.70`) so pads do not splay outward.
3. **Drop heights:** Test at `H = 0.15 m`, `0.25 m`, and `0.30 m` (release cleanly without imparting pitch or spin).
4. **Data capture (choose one):**
   - **Phone slow-motion video (240 fps):** Track a high-contrast marker on the chassis and one strut collar frame-by-frame to read peak axial stroke `s_max`, bounce height, and settle time.
   - **Optional accelerometer (e.g. MPU-6050 / Phyphox app):** Sample at ≥ 200 Hz, subtract static offset or compare directly against the simulator's Ground-Reaction Load Factor (which reads `1.00 G` at rest).
5. **Repeat for two damping setups:** (a) springs only (low damping / underdamped) and (b) springs + dampers (higher damping) to demonstrate the bounce vs. peak-load trade-off.

---

## 4. Measured vs. Simulated Results Table (Blank Template)

*Record your measured values alongside the simulator predictions for your exact measured `m`, `k_leg`, and `θ`.*

| Trial | Drop Height `H` [m] | Damping Config | Sim Peak Stroke [mm] | Measured Stroke [mm] | Stroke Error [%] | Sim Peak Load [G] | Measured Peak Load [G] | Sim Bounce? | Measured Bounce? |
| :-: | :-: | :--- | :-: | :-: | :-: | :-: | :-: | :-: | :-: |
| 1 | 0.15 | Low damping | `[from sim]` | `[measure]` | `[calc]` | `[from sim]` | `[measure]` | `[Y/N]` | `[Y/N]` |
| 2 | 0.30 | Low damping | `[from sim]` | `[measure]` | `[calc]` | `[from sim]` | `[measure]` | `[Y/N]` | `[Y/N]` |
| 3 | 0.15 | High damping | `[from sim]` | `[measure]` | `[calc]` | `[from sim]` | `[measure]` | `[Y/N]` | `[Y/N]` |
| 4 | 0.30 | High damping | `[from sim]` | `[measure]` | `[calc]` | `[from sim]` | `[measure]` | `[Y/N]` | `[Y/N]` |
