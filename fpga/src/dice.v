// Random dice: counts 1..6 every clock (100 MHz). The roll button samples it, so the value
// depends on when, to the 10 ns, the player pressed — unpredictable and evenly spread over 1..6.
module dice (
    input  wire       clk,
    output reg  [2:0] value = 3'd1
);
    always @(posedge clk) value <= (value == 3'd6) ? 3'd1 : value + 3'd1;
endmodule
