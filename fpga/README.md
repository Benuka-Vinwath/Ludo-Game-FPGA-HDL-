# Ludo on the Nexys A7-100T

The FPGA runs the whole game. The web UI only draws what the board reports.

## Vivado

1. **Create Project** → RTL project → part **xc7a100tcsg324-1** (Nexys A7-100T).
2. **Add Sources**: every file in `src/`. Set `ludo_top` as top.
3. **Add Constraints**: `constraints/nexys_a7_100t.xdc`.
4. *(optional)* **Add Simulation Sources**: `sim/tb_ludo_fsm.v` → Run Behavioral Simulation. The Tcl console should print `all checks passed`.
5. **Generate Bitstream** → **Open Hardware Manager** → Auto Connect → **Program Device**.

## Playing

| Button | Action |
|---|---|
| BTNC (centre) | Roll the dice |
| BTNU / BTNR / BTND / BTNL | Preview token 1 / 2 / 3 / 4. Press the same button again to move it |
| CPU_RESET | New game |

Buttons for tokens that cannot move are ignored. If no token can move, the dice stays shown for 1.5 s and the turn passes.

7-segment display: `P1.U3.t2.d6` = player 1, 3 tokens unlocked, token 2 previewed, dice 6.
`-` means not picked / not rolled yet. The display blinks when someone has won.

## Connecting the UI

Keep the board's USB cable plugged in (it carries the UART). Run `npm run dev`, open the app in **Chrome or Edge**,
then **Settings → USB serial (Nexys A7) → Apply** and pick the board's COM port.
The browser remembers the port after that. The UI's restart button sends `R`, which resets the board.

## Simulate without Vivado (Icarus Verilog)

```
iverilog -o tb fpga/sim/tb_ludo_fsm.v fpga/src/ludo_fsm.v && vvp tb
iverilog -o tbtop fpga/sim/tb_ludo_top.v fpga/src/*.v && vvp tbtop
```
