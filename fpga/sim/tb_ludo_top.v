// End-to-end test of ludo_top with fast timing: button -> game -> UART snapshot frames, and the 'R' reset byte.
// Run:  iverilog -o tbtop fpga/sim/tb_ludo_top.v fpga/src/*.v && vvp tbtop
// Writes the received bytes to frames.hex so the JavaScript decoder can be checked against real output.
`timescale 1ns/1ps
module tb_ludo_top;
    localparam CPB = 8;                             // clocks per UART bit in simulation
    reg clk = 0, resetn = 1, btnc = 0, btnu = 0, btnd = 0, btnl = 0, btnr = 0;
    wire fpga_tx, pc_tx;
    wire CA, CB, CC, CD, CE, CF, CG, DP;
    wire [7:0] AN;
    integer errors = 0;

    ludo_top #(.DEBOUNCE_BITS(3), .CLKS_PER_BIT(CPB), .NOMOVE_TICKS(50)) dut (
        .CLK100MHZ(clk), .CPU_RESETN(resetn),
        .BTNC(btnc), .BTNU(btnu), .BTND(btnd), .BTNL(btnl), .BTNR(btnr),
        .UART_TXD_IN(pc_tx), .UART_RXD_OUT(fpga_tx),
        .CA(CA), .CB(CB), .CC(CC), .CD(CD), .CE(CE), .CF(CF), .CG(CG), .DP(DP), .AN(AN)
    );
    always #5 clk = ~clk;

    // The "PC": a receiver for the FPGA's frames and a transmitter for the reset byte.
    wire       pc_valid;
    wire [7:0] pc_byte;
    reg        pc_start = 0;
    reg  [7:0] pc_data  = 0;
    uart_rx #(.CLKS_PER_BIT(CPB)) pc_rx (.clk(clk), .rx(fpga_tx), .valid(pc_valid), .data(pc_byte));
    uart_tx #(.CLKS_PER_BIT(CPB)) pc_txm (.clk(clk), .start(pc_start), .data(pc_data), .tx(pc_tx), .busy());

    // Reassemble frames; keep the last good one.
    reg [7:0] f [0:24];
    reg [7:0] last [0:24];
    integer n = 0, good = 0, bad = 0, i, fd, p, tries = 1;
    reg [7:0] x, gid;
    initial fd = $fopen("frames.hex", "w");
    always @(posedge clk) if (pc_valid) begin
        $fwrite(fd, "%02x\n", pc_byte);
        if (n == 0 && pc_byte != 8'hA5) ;           // wait for sync
        else begin
            f[n] = pc_byte;
            n = n + 1;
            if (n == 25) begin
                n = 0;
                x = 0;
                for (i = 1; i < 24; i = i + 1) x = x ^ f[i];
                if (x == f[24]) begin good = good + 1; for (i = 0; i < 25; i = i + 1) last[i] = f[i]; end
                else bad = bad + 1;
            end
        end
    end

    task check; input ok; input [8*48-1:0] what;
        if (!ok) begin errors = errors + 1; $display("FAIL: %0s", what); end
    endtask
    task hold_btn; input integer which; begin   // 0 C, 1 U, 2 R
        case (which) 0: btnc = 1; 1: btnu = 1; 2: btnr = 1; endcase
        repeat (40) @(posedge clk);
        {btnc, btnu, btnr} = 0;
        repeat (40) @(posedge clk);
    end endtask
    task wait_frames; input integer k; integer g; begin g = good; wait (good >= g + k + 1); end endtask

    initial begin
        repeat (20) @(posedge clk);
        wait_frames(1);
        bad = 0;                                    // the first frame is sent before the power-up reset (X in simulation only)
        check(last[2] == 1 && last[3] == 0 && last[4] == 0 && last[6] == 4 && last[7] == 4, "initial frame");

        // Roll until a 1 or 6 lets red unlock, then preview and move token 1.
        hold_btn(0);
        while (dut.dice != 1 && dut.dice != 6) begin
            wait (dut.dice == 0);                   // no-move pause ends, next player
            repeat (tries) @(posedge clk);          // vary press timing so the dice varies
            tries = tries + 1;
            hold_btn(0);
        end
        p = dut.cur;
        wait_frames(1);
        check(last[3] == p && last[4] == dut.dice && last[5] == 4'b1111 && last[2] == 2, "roll frame");
        hold_btn(1);
        wait_frames(1);
        check(last[6] == 0, "preview frame");
        hold_btn(1);
        wait_frames(1);
        check(last[8 + 4*p] == 1 && last[6] == 4 && last[4] == 0, "move frame");

        // Reset from the PC.
        gid = last[1];
        pc_data <= "R"; pc_start <= 1; @(posedge clk); pc_start <= 0;
        repeat (30 * CPB) @(posedge clk);
        wait_frames(1);
        check(last[1] != gid && last[8 + 4*p] == 0 && last[3] == 0, "reset byte starts a new game");
        check(bad == 0, "no bad checksums");

        $fclose(fd);
        if (errors == 0) $display("tb_ludo_top: all checks passed (%0d frames)", good);
        else             $display("tb_ludo_top: %0d checks FAILED", errors);
        $finish;
    end
endmodule
