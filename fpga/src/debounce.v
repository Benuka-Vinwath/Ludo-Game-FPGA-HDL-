// Push-button synchroniser + debouncer. `pressed` is a one-clock pulse per press.
// A new level is accepted only after it has been stable for 2^BITS clocks (2^20 = ~10 ms at 100 MHz).
module debounce #(
    parameter BITS = 20
)(
    input  wire clk,
    input  wire btn,
    output reg  pressed = 0
);
    reg [1:0]      sync   = 0;
    reg            stable = 0;
    reg [BITS-1:0] cnt    = 0;

    always @(posedge clk) begin
        sync    <= {sync[0], btn};
        pressed <= 0;
        if (sync[1] == stable)
            cnt <= 0;
        else if (&cnt) begin
            stable  <= sync[1];
            pressed <= sync[1];
        end else
            cnt <= cnt + 1;
    end
endmodule
