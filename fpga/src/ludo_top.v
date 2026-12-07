// Top level for the Digilent Nexys A7-100T. Port names match Nexys-A7-100T-Master.xdc.
//
// 7-segment display, left to right:   P 1 . U 3 . t 2 . d 6
//   P<n>  current player (1 red, 2 green, 3 blue, 4 yellow)
//   U<n>  that player's tokens unlocked (out of the yard, finished ones included)
//   t<n>  previewed token, '-' until one is picked
//   d<n>  dice, '-' until rolled (rightmost two digits)
// The whole display blinks when the game is over (the winner is shown as P<n>).
//
// Reset: CPU_RESET button, or the byte 'R' from the PC.
module ludo_top #(
    parameter DEBOUNCE_BITS = 20,
    parameter CLKS_PER_BIT  = 868,                  // 115200 baud
    parameter NOMOVE_TICKS  = 150_000_000
)(
    input  wire       CLK100MHZ,
    input  wire       CPU_RESETN,
    input  wire       BTNC, BTNU, BTND, BTNL, BTNR,
    input  wire       UART_TXD_IN,                  // PC -> FPGA
    output wire       UART_RXD_OUT,                 // FPGA -> PC
    output wire       CA, CB, CC, CD, CE, CF, CG, DP,
    output wire [7:0] AN
);
    wire clk = CLK100MHZ;

    // Reset: synchronised button; the zero initial value also gives a reset at power-up.
    reg  [1:0] rstn_sync = 2'b00;
    wire       rx_valid;
    wire [7:0] rx_data;
    always @(posedge clk) rstn_sync <= {rstn_sync[0], CPU_RESETN};
    wire rst = !rstn_sync[1] || (rx_valid && rx_data == "R");

    reg [6:0] game_id = 0;
    reg       rst_d   = 0;
    always @(posedge clk) begin
        rst_d <= rst;
        if (rst && !rst_d) game_id <= game_id + 1;
    end

    // Buttons.
    wire roll, up, right, down, left;
    debounce #(DEBOUNCE_BITS) db_c (.clk(clk), .btn(BTNC), .pressed(roll));
    debounce #(DEBOUNCE_BITS) db_u (.clk(clk), .btn(BTNU), .pressed(up));
    debounce #(DEBOUNCE_BITS) db_r (.clk(clk), .btn(BTNR), .pressed(right));
    debounce #(DEBOUNCE_BITS) db_d (.clk(clk), .btn(BTND), .pressed(down));
    debounce #(DEBOUNCE_BITS) db_l (.clk(clk), .btn(BTNL), .pressed(left));

    // Game.
    wire [2:0]  dice_value, dice, sel, winner, unlocked;
    wire [1:0]  status, cur;
    wire [3:0]  valid;
    wire [95:0] pos;
    dice u_dice (.clk(clk), .value(dice_value));
    ludo_fsm #(.NOMOVE_TICKS(NOMOVE_TICKS)) u_game (
        .clk(clk), .rst(rst), .roll(roll),
        .pick_up(up), .pick_right(right), .pick_down(down), .pick_left(left),
        .dice_value(dice_value),
        .status(status), .cur(cur), .dice(dice), .valid(valid), .sel(sel),
        .winner(winner), .pos(pos), .unlocked(unlocked)
    );

    // Display.
    localparam C_P = 4'd10, C_U = 4'd11, C_T = 4'd12, C_D = 4'd13, C_DASH = 4'd14;
    wire [31:0] chars = {
        C_P, {2'b00, cur} + 4'd1,
        C_U, {1'b0, unlocked},
        C_T, (sel == 3'd4) ? C_DASH : {1'b0, sel} + 4'd1,
        C_D, (dice == 3'd0) ? C_DASH : {1'b0, dice}
    };
    reg [25:0] blink = 0;
    always @(posedge clk) blink <= blink + 1;
    seg7_display u_seg (
        .clk(clk), .chars(chars), .dots(8'b0101_0100),   // dots after P1, U3, t2: the "||" dividers
        .blank(status == 2'd3 && blink[25]),
        .seg({CG, CF, CE, CD, CC, CB, CA}), .dp(DP), .an(AN)
    );

    // PC link.
    uart_rx #(.CLKS_PER_BIT(CLKS_PER_BIT)) u_rx (.clk(clk), .rx(UART_TXD_IN), .valid(rx_valid), .data(rx_data));
    frame_tx #(.CLKS_PER_BIT(CLKS_PER_BIT)) u_frames (
        .clk(clk), .game_id(game_id), .status(status), .cur(cur), .dice(dice), .valid(valid),
        .sel(sel), .winner(winner), .pos(pos), .tx(UART_RXD_OUT)
    );
endmodule
