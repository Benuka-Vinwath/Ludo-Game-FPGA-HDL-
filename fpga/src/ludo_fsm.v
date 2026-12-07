// Ludo game engine: the single source of truth for the whole game.
//
// Token position q (6 bits, one per token, index k = 4*player + token):
//   0       in the yard
//   1..51   on the shared track (progress 0..50 counted from the player's start cell)
//   52..56  on the player's home column
//   57      reached the centre
// The UI uses progress = q - 1 (so yard = -1, centre = 56).
//
// Rules:
//   - A token leaves the yard only with a 1 or 6; that uses the roll (it lands on its start cell).
//   - Exact roll needed to reach the centre.
//   - Landing on opponents sends every opponent token on that cell back to its yard. No safe cells.
//   - Own tokens may share a cell.
//   - A roll of 1 or 6 gives the same player another roll. Captures give nothing extra.
//   - First player with all 4 tokens at the centre wins; the game stops until reset.
//
// Turn: BTNC rolls. A direction button previews a token (U=1, R=2, D=3, L=4);
// pressing the same button again moves it. Buttons for tokens that cannot move are ignored.
// If no token can move, the dice stays on show for NOMOVE_TICKS and the turn passes.
module ludo_fsm #(
    parameter NOMOVE_TICKS = 150_000_000          // 1.5 s at 100 MHz
)(
    input  wire        clk,
    input  wire        rst,                       // synchronous, active high: new game
    input  wire        roll,                      // one-clock pulses from the debounced buttons
    input  wire        pick_up, pick_right, pick_down, pick_left,
    input  wire [2:0]  dice_value,                // 1..6, from the free-running dice
    output reg  [1:0]  status,                    // 1 ROLL, 2 MOVE, 3 GAME_OVER
    output reg  [1:0]  cur,                       // 0 red, 1 green, 2 blue, 3 yellow
    output reg  [2:0]  dice,                      // 0 = not rolled yet this turn
    output reg  [3:0]  valid,                     // which of cur's tokens can move with this dice
    output reg  [2:0]  sel,                       // previewed token 0..3, 4 = none
    output reg  [2:0]  winner,                    // 0..3, 4 = none
    output reg  [95:0] pos,                       // 16 x 6-bit q
    output reg  [2:0]  unlocked                   // cur's tokens out of the yard
);
    localparam ST_ROLL = 2'd1, ST_MOVE = 2'd2, ST_OVER = 2'd3;
    localparam NONE = 3'd4;

    // Shared-track cell (0..51) of a token of `player` at track position q (1..51).
    function [5:0] track_cell;
        input [1:0] player;
        input [5:0] q;
        reg   [6:0] s;
        begin
            s    = q - 1 + 13 * player;
            track_cell = (s >= 52) ? s - 52 : s;
        end
    endfunction

    // ---- combinational: legal moves, and the whole board after moving token `sel` ----
    reg [95:0] moved_pos;
    reg        moved_win;
    reg [5:0]  q, tq, nq, target;
    integer    i, k;

    always @* begin
        unlocked = 0;
        for (i = 0; i < 4; i = i + 1) begin
            q        = pos[6*(4*cur + i) +: 6];
            valid[i] = (dice != 0) && ((q == 0) ? (dice == 1 || dice == 6) : (q + dice <= 57));
            unlocked = unlocked + (q != 0);
        end

        moved_pos = pos;
        tq = pos[6*(4*cur + sel[1:0]) +: 6];
        nq = (tq == 0) ? 6'd1 : tq + dice;
        moved_pos[6*(4*cur + sel[1:0]) +: 6] = nq;
        target = track_cell(cur, nq);
        if (nq <= 51)
            for (k = 0; k < 16; k = k + 1) begin
                q = pos[6*k +: 6];
                if (k[3:2] != cur && q != 0 && q <= 51 && track_cell(k[3:2], q) == target)
                    moved_pos[6*k +: 6] = 0;
            end
        moved_win = 1;
        for (i = 0; i < 4; i = i + 1)
            if (moved_pos[6*(4*cur + i) +: 6] != 57) moved_win = 0;
    end

    // ---- sequential ----
    wire       pick     = pick_up | pick_right | pick_down | pick_left;
    wire [1:0] pick_idx = pick_up ? 2'd0 : pick_right ? 2'd1 : pick_down ? 2'd2 : 2'd3;
    reg  [27:0] timer;

    task end_turn;
        begin
            if (dice != 1 && dice != 6) cur <= cur + 1;
            dice   <= 0;
            sel    <= NONE;
            status <= ST_ROLL;
        end
    endtask

    always @(posedge clk) begin
        if (rst) begin
            status <= ST_ROLL;
            cur    <= 0;
            dice   <= 0;
            sel    <= NONE;
            winner <= NONE;
            pos    <= 0;
            timer  <= 0;
        end else case (status)
            ST_ROLL:
                if (dice == 0) begin
                    if (roll) dice <= dice_value;          // `valid` follows on the next clock
                end else if (|valid) begin
                    status <= ST_MOVE;
                end else if (timer == NOMOVE_TICKS - 1) begin
                    timer <= 0;
                    end_turn;
                end else
                    timer <= timer + 1;

            ST_MOVE:
                if (pick && valid[pick_idx]) begin
                    if (sel == {1'b0, pick_idx}) begin     // second press on the same button: move
                        pos <= moved_pos;
                        if (moved_win) begin
                            winner <= {1'b0, cur};
                            sel    <= NONE;
                            status <= ST_OVER;
                        end else
                            end_turn;
                    end else
                        sel <= {1'b0, pick_idx};           // first press: preview
                end

            default: ;                                     // ST_OVER: wait for reset
        endcase
    end
endmodule
