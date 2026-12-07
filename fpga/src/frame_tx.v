// Streams the whole game state to the PC as 25-byte snapshots, back to back (~460 per second).
// The UI decodes them in src/services/fpgaProtocol.js; keep the two in step.
//   [0]      0xA5 sync (every other byte is < 0x80)
//   [1]      game id, changes on every reset
//   [2]      status   [3] current player   [4] dice (0 = not rolled)
//   [5]      valid-move mask   [6] previewed token (4 = none)   [7] winner (4 = none)
//   [8..23]  16 token positions q, player-major
//   [24]     XOR of bytes 1..23
module frame_tx #(
    parameter CLKS_PER_BIT = 868
)(
    input  wire        clk,
    input  wire [6:0]  game_id,
    input  wire [1:0]  status,
    input  wire [1:0]  cur,
    input  wire [2:0]  dice,
    input  wire [3:0]  valid,
    input  wire [2:0]  sel,
    input  wire [2:0]  winner,
    input  wire [95:0] pos,
    output wire        tx
);
    reg [183:0] snap;                               // bytes 1..23
    reg [7:0]   chk;
    integer     k;
    always @* begin
        snap[183:128] = {1'b0, game_id, 6'b0, status, 6'b0, cur, 5'b0, dice,
                         4'b0, valid, 5'b0, sel, 5'b0, winner};
        for (k = 0; k < 16; k = k + 1) snap[8*(15-k) +: 8] = {2'b00, pos[6*k +: 6]};
        chk = 0;
        for (k = 0; k < 23; k = k + 1) chk = chk ^ snap[8*k +: 8];
    end

    reg [191:0] frame = 0;                          // bytes 1..24, latched once per frame
    reg [4:0]   idx   = 0;
    reg [7:0]   data  = 0;
    reg         start = 0;
    wire        busy;

    always @(posedge clk) begin
        start <= 0;
        if (!busy && !start) begin
            if (idx == 0) begin
                frame <= {snap, chk};               // one consistent snapshot per frame
                data  <= 8'hA5;
            end else
                data  <= frame[8*(24-idx) +: 8];
            start <= 1;
            idx   <= (idx == 24) ? 0 : idx + 1;
        end
    end

    uart_tx #(.CLKS_PER_BIT(CLKS_PER_BIT)) u_tx (
        .clk(clk), .start(start), .data(data), .tx(tx), .busy(busy)
    );
endmodule
