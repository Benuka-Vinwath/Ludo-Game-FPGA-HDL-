// Rule tests for ludo_fsm. Run:  iverilog -o tb fpga/sim/tb_ludo_fsm.v fpga/src/ludo_fsm.v && vvp tb
// (or add it as a simulation source in Vivado and Run Behavioral Simulation).
`timescale 1ns/1ps
module tb_ludo_fsm;
    reg clk = 0, rst = 1, roll = 0, up = 0, right = 0, down = 0, left = 0;
    reg  [2:0]  dice_value = 1;
    wire [1:0]  status, cur;
    wire [2:0]  dice, sel, winner, unlocked;
    wire [3:0]  valid;
    wire [95:0] pos;
    integer errors = 0;

    ludo_fsm #(.NOMOVE_TICKS(5)) dut (
        .clk(clk), .rst(rst), .roll(roll),
        .pick_up(up), .pick_right(right), .pick_down(down), .pick_left(left),
        .dice_value(dice_value), .status(status), .cur(cur), .dice(dice), .valid(valid),
        .sel(sel), .winner(winner), .pos(pos), .unlocked(unlocked)
    );
    always #5 clk = ~clk;

    function [5:0] q; input [1:0] p; input [1:0] t; q = pos[6*(4*p + t) +: 6]; endfunction

    task check; input ok; input [8*48-1:0] what;
        if (!ok) begin errors = errors + 1; $display("FAIL: %0s (status=%0d cur=%0d dice=%0d valid=%b sel=%0d)", what, status, cur, dice, valid, sel); end
    endtask

    task tick; begin @(posedge clk); #1; end endtask
    task do_roll; input [2:0] v; begin dice_value = v; roll = 1; tick; roll = 0; tick; tick; end endtask
    task press; input [1:0] t; begin
        up = (t == 0); right = (t == 1); down = (t == 2); left = (t == 3);
        tick; {up, right, down, left} = 0; tick;
    end endtask
    task wait_nomove; begin repeat (10) tick; end endtask
    task set_q; input [1:0] p; input [1:0] t; input [5:0] v; begin dut.pos[6*(4*p + t) +: 6] = v; tick; end endtask

    initial begin
        tick; tick; rst = 0; tick;
        check(status == 1 && cur == 0 && pos == 0 && sel == 4 && winner == 4, "reset state");

        // Red rolls 3 with everything in the yard: no move, turn passes after the pause.
        do_roll(3);
        check(dice == 3 && valid == 0 && status == 1, "3 cannot unlock");
        wait_nomove;
        check(cur == 1 && dice == 0, "no-move passes turn");

        // Green rolls 6: preview then move token 1 out; 6 gives another roll.
        do_roll(6);
        check(valid == 4'b1111 && status == 2, "6 unlocks any token");
        press(0);
        check(sel == 0 && q(1, 0) == 0, "first press only previews");
        press(0);
        check(q(1, 0) == 1 && cur == 1 && status == 1 && sel == 4, "second press moves, bonus roll");
        check(unlocked == 1, "unlocked count");

        // Green rolls 1: change preview from token 2 to token 1, move token 1 one step; bonus again.
        do_roll(1);
        press(1); check(sel == 1, "preview token 2");
        press(0); check(sel == 0, "preview switches to token 1");
        press(0); check(q(1, 0) == 2 && cur == 1, "1 moves and gives bonus");

        // Green rolls 4: yard tokens cannot move; pressing them is ignored.
        do_roll(4);
        check(valid == 4'b0001, "only the unlocked token can move on a 4");
        press(2); check(sel == 4, "invalid token ignored");
        press(0); press(0);
        check(q(1, 0) == 6 && cur == 2, "4 moves, turn passes");

        // Capture: blue lands on green's cell where two green tokens are stacked; both go home.
        // Green q=6 -> cell 5+13 = 18. Blue q=45 -> cell 44+26-52 = 18.
        set_q(1, 1, 6);
        set_q(2, 0, 42);
        set_q(0, 0, 10);                            // red bystander on cell 9
        do_roll(3);
        press(0); press(0);
        check(q(2, 0) == 45, "blue moved");
        check(q(1, 0) == 0 && q(1, 1) == 0, "both stacked green tokens captured");
        check(q(0, 0) == 10, "bystander untouched");
        check(cur == 3, "capture gives no bonus");

        // Exact roll: yellow at q=55 cannot move 3 (would pass the centre).
        set_q(3, 0, 55);
        do_roll(3);
        check(valid == 0, "overshoot is not allowed");
        wait_nomove;
        check(cur == 0, "turn passed to red");

        // Own tokens share a cell; no capture of own tokens.
        set_q(0, 1, 7);
        do_roll(3);
        press(1); press(1);
        check(q(0, 1) == 10 && q(0, 0) == 10, "own tokens share a cell");

        // Win: red needs a 3 to finish its last token.
        set_q(0, 0, 57); set_q(0, 1, 57); set_q(0, 2, 57); set_q(0, 3, 54);
        dut.cur = 0; tick;
        do_roll(3);
        press(3); press(3);
        check(winner == 0 && status == 3, "red wins");
        do_roll(6);
        check(dice == 3 && status == 3, "game stops after a win");

        rst = 1; tick; rst = 0; tick;
        check(status == 1 && winner == 4 && pos == 0, "reset after win");

        if (errors == 0) $display("tb_ludo_fsm: all checks passed");
        else             $display("tb_ludo_fsm: %0d checks FAILED", errors);
        $finish;
    end
endmodule
