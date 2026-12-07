// ============================================================================
// 4-Bit Left, Right & Circular Shift Unit (Universal Combinational Shifter)
// ============================================================================
// Mode Select (S = {S1, S0}):
//   2'b00 : SHL - Logical Left Shift  (vacated LSB filled with I_in)
//   2'b01 : SHR - Logical Right Shift (vacated MSB filled with I_in)
//   2'b10 : ROL - Circular Left Shift (MSB wraps into LSB)
//   2'b11 : ROR - Circular Right Shift (LSB wraps into MSB)
// ============================================================================

module shift_unit_4bit (
    input  wire [3:0] A,      // 4-bit data input [A3:A0]
    input  wire [1:0] S,      // Operation select: 00=SHL, 01=SHR, 10=ROL, 11=ROR
    input  wire [1:0] shamt,  // Shift amount k in 0..3
    input  wire       I_in,   // Serial fill input for linear SHL/SHR
    output reg  [3:0] Y,      // 4-bit shifted output [Y3:Y0]
    output reg        C_out,  // Shifted-out / wrapped carry flag
    output wire       Z       // Zero flag (1 when Y == 4'b0000)
);

    assign Z = (Y == 4'b0000);

    always @(*) begin
        Y     = A;
        C_out = 1'b0;

        if (shamt != 2'd0) begin
            case (S)
                2'b00: begin // SHL: Logical Left Shift
                    case (shamt)
                        2'd1: begin Y = {A[2:0], I_in};         C_out = A[3]; end
                        2'd2: begin Y = {A[1:0], I_in, I_in};   C_out = A[2]; end
                        2'd3: begin Y = {A[0], {3{I_in}}};      C_out = A[1]; end
                        default: begin Y = A;                   C_out = 1'b0; end
                    endcase
                end

                2'b01: begin // SHR: Logical Right Shift
                    case (shamt)
                        2'd1: begin Y = {I_in, A[3:1]};         C_out = A[0]; end
                        2'd2: begin Y = {I_in, I_in, A[3:2]};   C_out = A[1]; end
                        2'd3: begin Y = {{3{I_in}}, A[3]};      C_out = A[2]; end
                        default: begin Y = A;                   C_out = 1'b0; end
                    endcase
                end

                2'b10: begin // ROL: Circular Left Shift
                    case (shamt)
                        2'd1: begin Y = {A[2:0], A[3]};         C_out = A[3]; end
                        2'd2: begin Y = {A[1:0], A[3:2]};       C_out = A[2]; end
                        2'd3: begin Y = {A[0], A[3:1]};         C_out = A[1]; end
                        default: begin Y = A;                   C_out = 1'b0; end
                    endcase
                end

                2'b11: begin // ROR: Circular Right Shift
                    case (shamt)
                        2'd1: begin Y = {A[0], A[3:1]};         C_out = A[0]; end
                        2'd2: begin Y = {A[1:0], A[3:2]};       C_out = A[1]; end
                        2'd3: begin Y = {A[2:0], A[3]};         C_out = A[2]; end
                        default: begin Y = A;                   C_out = 1'b0; end
                    endcase
                end
            endcase
        end
    end

endmodule
