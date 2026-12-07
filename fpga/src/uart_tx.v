// 8N1 UART transmitter. Pulse `start` for one clock while !busy; `data` is read on that clock.
module uart_tx #(
    parameter CLKS_PER_BIT = 868                    // 100 MHz / 115200 baud
)(
    input  wire       clk,
    input  wire       start,
    input  wire [7:0] data,
    output wire       tx,
    output wire       busy
);
    reg [9:0]  shift = 10'h3FF;                     // idles high
    reg [3:0]  bits  = 0;
    reg [15:0] cnt   = 0;

    assign tx   = shift[0];
    assign busy = bits != 0;

    always @(posedge clk)
        if (!busy) begin
            if (start) begin
                shift <= {1'b1, data, 1'b0};          // stop, data LSB first, start
                bits  <= 10;
                cnt   <= 0;
            end
        end else if (cnt == CLKS_PER_BIT - 1) begin
            cnt   <= 0;
            shift <= {1'b1, shift[9:1]};
            bits  <= bits - 1;
        end else
            cnt <= cnt + 1;
endmodule
