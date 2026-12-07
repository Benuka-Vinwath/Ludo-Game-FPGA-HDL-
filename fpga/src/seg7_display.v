// Drives the 8-digit 7-segment display (common anode: segments and anodes are active low).
// Each digit is a 4-bit character code; digit 7 is the leftmost.
//   0..9 digits, 10 'P', 11 'U', 12 't', 13 'd', 14 '-', 15 blank
module seg7_display (
    input  wire        clk,
    input  wire [31:0] chars,          // {digit7, ..., digit0}
    input  wire [7:0]  dots,           // decimal point per digit
    input  wire        blank,          // all digits off
    output reg  [6:0]  seg = 7'h7F,    // {g,f,e,d,c,b,a}
    output reg         dp  = 1'b1,
    output reg  [7:0]  an  = 8'hFF
);
    reg  [19:0] refresh = 0;           // each digit lit for 2^17 clocks: ~95 Hz full refresh
    wire [2:0]  d = refresh[19:17];
    reg  [6:0]  pat;

    always @* case (chars[4*d +: 4])
        4'd0:  pat = 7'h3F;  4'd1:  pat = 7'h06;  4'd2:  pat = 7'h5B;  4'd3:  pat = 7'h4F;
        4'd4:  pat = 7'h66;  4'd5:  pat = 7'h6D;  4'd6:  pat = 7'h7D;  4'd7:  pat = 7'h07;
        4'd8:  pat = 7'h7F;  4'd9:  pat = 7'h6F;
        4'd10: pat = 7'h73;  // P
        4'd11: pat = 7'h3E;  // U
        4'd12: pat = 7'h78;  // t
        4'd13: pat = 7'h5E;  // d
        4'd14: pat = 7'h40;  // -
        default: pat = 7'h00;
    endcase

    always @(posedge clk) begin
        refresh <= refresh + 1;
        seg     <= ~pat;
        dp      <= ~dots[d];
        an      <= blank ? 8'hFF : ~(8'b1 << d);
    end
endmodule
