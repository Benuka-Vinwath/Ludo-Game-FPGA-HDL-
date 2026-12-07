// 8N1 UART receiver. `valid` pulses for one clock with `data` when a byte with a good stop bit arrives.
module uart_rx #(
    parameter CLKS_PER_BIT = 868                    // 100 MHz / 115200 baud
)(
    input  wire       clk,
    input  wire       rx,
    output reg        valid = 0,
    output reg  [7:0] data  = 0
);
    reg [1:0]  sync  = 2'b11;
    reg        busy  = 0;
    reg [3:0]  bit_i = 0;                           // 0 start, 1..8 data, 9 stop
    reg [15:0] cnt   = 0;

    always @(posedge clk) begin
        sync  <= {sync[0], rx};
        valid <= 0;
        if (!busy) begin
            if (!sync[1]) begin busy <= 1; bit_i <= 0; cnt <= 0; end
        end else if (cnt == ((bit_i == 0) ? CLKS_PER_BIT/2 : CLKS_PER_BIT) - 1) begin
            cnt   <= 0;                             // sampling in the middle of each bit
            bit_i <= bit_i + 1;
            if (bit_i == 0 && sync[1])  busy <= 0;  // glitch, not a start bit
            else if (bit_i == 9) begin busy <= 0; valid <= sync[1]; end
            else if (bit_i != 0) data <= {sync[1], data[7:1]};
        end else
            cnt <= cnt + 1;
    end
endmodule
