/**
 * 4-Bit Left, Right & Circular Shift Unit — Core Digital Logic Engine
 *
 * Bit ordering convention:
 *   bits = [A3, A2, A1, A0] where index 0 is MSB (A3) and index 3 is LSB (A0),
 *   matching standard binary display order left-to-right (A3 A2 A1 A0).
 *
 * Control Select S1 S0:
 *   00 -> SHL (Logical Left Shift)
 *   01 -> SHR (Logical Right Shift)
 *   10 -> ROL (Circular Left Shift / Rotate Left)
 *   11 -> ROR (Circular Right Shift / Rotate Right)
 */

export const MODES = Object.freeze({
  SHL: {
    id: 'SHL',
    select: '00',
    s1: 0,
    s0: 0,
    name: 'Left Shift',
    shortName: 'SHL',
    description: 'Shifts all bits toward MSB (left); vacated LSB positions are filled with I_in.',
    isCircular: false,
    direction: 'left',
  },
  SHR: {
    id: 'SHR',
    select: '01',
    s1: 0,
    s0: 1,
    name: 'Right Shift',
    shortName: 'SHR',
    description: 'Shifts all bits toward LSB (right); vacated MSB positions are filled with I_in.',
    isCircular: false,
    direction: 'right',
  },
  ROL: {
    id: 'ROL',
    select: '10',
    s1: 1,
    s0: 0,
    name: 'Circular Left',
    shortName: 'ROL',
    description: 'Rotates bits left; bits shifted out of MSB wrap around into LSB.',
    isCircular: true,
    direction: 'left',
  },
  ROR: {
    id: 'ROR',
    select: '11',
    s1: 1,
    s0: 1,
    name: 'Circular Right',
    shortName: 'ROR',
    description: 'Rotates bits right; bits shifted out of LSB wrap around into MSB.',
    isCircular: true,
    direction: 'right',
  },
});

export const MODE_ORDER = ['SHL', 'SHR', 'ROL', 'ROR'];

/**
 * Clamp and normalize a 4-bit array [A3, A2, A1, A0] to 0/1 integers.
 * @param {number[]} bits
 * @returns {number[]}
 */
export function normalizeBits(bits) {
  if (!Array.isArray(bits) || bits.length !== 4) {
    throw new Error('Expected a 4-element bit array [A3, A2, A1, A0].');
  }
  return bits.map((b) => (b ? 1 : 0));
}

/**
 * Compute the 4-bit shift unit output, carry/wrap flag, zero flag,
 * and per-bit routing metadata for visualization.
 *
 * @param {Object} params
 * @param {number[]} params.bits - [A3, A2, A1, A0] (MSB at index 0, LSB at index 3)
 * @param {'SHL'|'SHR'|'ROL'|'ROR'} params.mode
 * @param {number} [params.amount=1] - Shift amount k in {0, 1, 2, 3}
 * @param {number} [params.fillBit=0] - Serial fill bit I_in in {0, 1} for SHL/SHR
 * @returns {{
 *   inputBits: number[],
 *   outputBits: number[],
 *   carryOut: number,
 *   carrySourceLabel: string,
 *   zeroFlag: number,
 *   routes: Array<{
 *     targetIdx: number,
 *     targetLabel: string,
 *     sourceType: 'bit'|'fill',
 *     sourceIdx: number|null,
 *     sourceLabel: string,
 *     value: number,
 *     wrapped: boolean
 *   }>,
 *   droppedBits: Array<{ sourceIdx: number, sourceLabel: string, value: number }>
 * }}
 */
export function evaluateShiftUnit({ bits, mode, amount = 1, fillBit = 0 }) {
  const inputBits = normalizeBits(bits);
  if (!MODES[mode]) {
    throw new Error(`Unsupported mode: ${mode}`);
  }
  const k = Math.max(0, Math.min(3, Number(amount) | 0));
  const fill = fillBit ? 1 : 0;

  const outputBits = [0, 0, 0, 0];
  const routes = [];
  const droppedBits = [];

  // Bit labels: index 0 -> A3/Y3, index 1 -> A2/Y2, index 2 -> A1/Y1, index 3 -> A0/Y0
  const bitName = (prefix, idx) => `${prefix}${3 - idx}`;

  for (let i = 0; i < 4; i++) {
    let sourceType = 'bit';
    let sourceIdx = i;
    let wrapped = false;
    let value = inputBits[i];

    if (k === 0) {
      sourceIdx = i;
      value = inputBits[i];
    } else if (mode === 'SHL') {
      const src = i + k;
      if (src < 4) {
        sourceIdx = src;
        value = inputBits[src];
      } else {
        sourceType = 'fill';
        sourceIdx = null;
        value = fill;
      }
    } else if (mode === 'SHR') {
      const src = i - k;
      if (src >= 0) {
        sourceIdx = src;
        value = inputBits[src];
      } else {
        sourceType = 'fill';
        sourceIdx = null;
        value = fill;
      }
    } else if (mode === 'ROL') {
      const src = (i + k) % 4;
      sourceIdx = src;
      value = inputBits[src];
      wrapped = i + k >= 4;
    } else if (mode === 'ROR') {
      const src = (i - k + 4) % 4;
      sourceIdx = src;
      value = inputBits[src];
      wrapped = i - k < 0;
    }

    outputBits[i] = value;
    routes.push({
      targetIdx: i,
      targetLabel: bitName('Y', i),
      sourceType,
      sourceIdx,
      sourceLabel: sourceType === 'fill' ? 'I_in' : bitName('A', sourceIdx),
      value,
      wrapped,
    });
  }

  let carryOut = 0;
  let carrySourceLabel = '0';

  if (k > 0) {
    if (mode === 'SHL' || mode === 'ROL') {
      // Last bit shifted out past MSB (A3) is index (k - 1)
      const cIdx = k - 1;
      carryOut = inputBits[cIdx];
      carrySourceLabel = bitName('A', cIdx);
      if (mode === 'SHL') {
        for (let d = 0; d < k; d++) {
          droppedBits.push({
            sourceIdx: d,
            sourceLabel: bitName('A', d),
            value: inputBits[d],
          });
        }
      }
    } else {
      // SHR or ROR: last bit shifted out past LSB (A0) is index (4 - k)
      const cIdx = 4 - k;
      carryOut = inputBits[cIdx];
      carrySourceLabel = bitName('A', cIdx);
      if (mode === 'SHR') {
        for (let d = 4 - k; d < 4; d++) {
          droppedBits.push({
            sourceIdx: d,
            sourceLabel: bitName('A', d),
            value: inputBits[d],
          });
        }
      }
    }
  }

  const zeroFlag = outputBits.every((b) => b === 0) ? 1 : 0;

  return {
    inputBits,
    outputBits,
    carryOut,
    carrySourceLabel,
    zeroFlag,
    routes,
    droppedBits,
  };
}

/**
 * Return the 4:1 MUX input table for k = 1 (standard 4-bit shift unit schematic).
 * Each MUX M_bitNum has 4 data pins corresponding to S1S0 = 00, 01, 10, 11.
 */
export function getMuxTable(k = 1, fillLabel = 'I_in') {
  const shift = Math.max(0, Math.min(3, Number(k) | 0));
  const bitName = (idx) => `A${3 - idx}`;

  return [0, 1, 2, 3].map((i) => {
    const yLabel = `Y${3 - i}`;
    if (shift === 0) {
      return {
        targetIdx: i,
        yLabel,
        muxLabel: `MUX${3 - i}`,
        pins: {
          SHL: bitName(i),
          SHR: bitName(i),
          ROL: bitName(i),
          ROR: bitName(i),
        },
      };
    }

    const shlPin = i + shift < 4 ? bitName(i + shift) : fillLabel;
    const shrPin = i - shift >= 0 ? bitName(i - shift) : fillLabel;
    const rolPin = bitName((i + shift) % 4);
    const rorPin = bitName((i - shift + 4) % 4);

    return {
      targetIdx: i,
      yLabel,
      muxLabel: `MUX${3 - i}`,
      pins: {
        SHL: shlPin,
        SHR: shrPin,
        ROL: rolPin,
        ROR: rorPin,
      },
    };
  });
}

/**
 * Format 4-bit array [b3, b2, b1, b0] into unsigned decimal, signed 2's complement, hex, and binary string.
 * @param {number[]} bits
 */
export function formatRadix(bits) {
  const b = normalizeBits(bits);
  const unsigned = (b[0] << 3) | (b[1] << 2) | (b[2] << 1) | b[3];
  const signed = b[0] === 1 ? unsigned - 16 : unsigned;
  const hex = `0x${unsigned.toString(16).toUpperCase()}`;
  const binary = b.join('');
  return { unsigned, signed, hex, binary };
}
