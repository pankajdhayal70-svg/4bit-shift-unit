# 4-Bit Left, Right & Circular Shift Unit

An interactive web-based digital logic workbench for a **4-bit Universal Combinational & Sequential Shift Unit** supporting **Left Shift (`SHL`)**, **Right Shift (`SHR`)**, **Circular Left (`ROL`)**, and **Circular Right (`ROR`)**.

## Features

- **Interactive 4-Bit Input Vector (`A[3:0]`)**: Clickable bit pads, keyboard shortcuts (`1`–`4`), quick presets (`1010`, `1100`, `0001`, `1001`, `1111`), invert (`~A`), random, and reset.
- **4 Operation Modes (`S[1:0]`)**:
  - `00` **SHL** — Logical Left Shift (vacated LSB filled with `I_in`)
  - `01` **SHR** — Logical Right Shift (vacated MSB filled with `I_in`)
  - `10` **ROL** — Circular Left Shift (MSB wraps into LSB)
  - `11` **ROR** — Circular Right Shift (LSB wraps into MSB)
- **Shift Amount (`k = 0..3`) & Serial Fill (`I_in`)**: Full 0–3 bit barrel-shift routing plus configurable serial fill bit for linear shifts.
- **Live 4:1 MUX Hardware Schematic**: Dynamic SVG circuit diagram showing bit-routing wires, circular wrap arcs, carry/dropped bit (`C_out`), and hover inspection.
- **Sequential Clock Feedback (`Y -> A`)**: Step cycle-by-cycle or run auto-clocking with a live step trace table.
- **Synthesizable Verilog HDL**: Includes [`verilog/shift_unit_4bit.v`](verilog/shift_unit_4bit.v) matching the exact hardware unit.

## Control Select Truth Table (`k = 1`)

| `S1` | `S0` | Mode | `Y3` | `Y2` | `Y1` | `Y0` | `C_out` |
| :---: | :---: | :--- | :---: | :---: | :---: | :---: | :---: |
| `0` | `0` | `SHL` (Left Shift) | `A2` | `A1` | `A0` | `I_in` | `A3` |
| `0` | `1` | `SHR` (Right Shift) | `I_in` | `A3` | `A2` | `A1` | `A0` |
| `1` | `0` | `ROL` (Circular Left) | `A2` | `A1` | `A0` | `A3` | `A3` |
| `1` | `1` | `ROR` (Circular Right) | `A0` | `A3` | `A2` | `A1` | `A0` |

## Run Locally

Because this project uses ES modules (`type="module"`), serve it over any local HTTP server:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.

## Deploy & Push to Git

```bash
git remote add origin <YOUR_GIT_REPO_URL>
git push -u origin main
```

If pushing to GitHub, enable **Settings → Pages → Deploy from a branch (`main`, `/ (root)`)** to publish the static site directly.
