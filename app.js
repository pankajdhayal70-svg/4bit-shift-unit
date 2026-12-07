import {
  MODES,
  MODE_ORDER,
  evaluateShiftUnit,
  getMuxTable,
  formatRadix,
} from './logic.js';

const VERILOG_SOURCE = `// 4-Bit Left, Right & Circular Shift Unit
module shift_unit_4bit (
    input  wire [3:0] A,      // 4-bit data input [A3:A0]
    input  wire [1:0] S,      // 00=SHL, 01=SHR, 10=ROL, 11=ROR
    input  wire [1:0] shamt,  // Shift amount k in 0..3
    input  wire       I_in,   // Serial fill input for SHL/SHR
    output reg  [3:0] Y,      // 4-bit shifted output [Y3:Y0]
    output reg        C_out,  // Shifted-out / wrapped carry flag
    output wire       Z       // Zero flag (Y == 4'b0000)
);
    assign Z = (Y == 4'b0000);

    always @(*) begin
        Y     = A;
        C_out = 1'b0;

        if (shamt != 2'd0) begin
            case (S)
                2'b00: begin // SHL: Logical Left Shift
                    case (shamt)
                        2'd1: begin Y = {A[2:0], I_in};       C_out = A[3]; end
                        2'd2: begin Y = {A[1:0], I_in, I_in}; C_out = A[2]; end
                        2'd3: begin Y = {A[0], {3{I_in}}};    C_out = A[1]; end
                    endcase
                end
                2'b01: begin // SHR: Logical Right Shift
                    case (shamt)
                        2'd1: begin Y = {I_in, A[3:1]};       C_out = A[0]; end
                        2'd2: begin Y = {I_in, I_in, A[3:2]}; C_out = A[1]; end
                        2'd3: begin Y = {{3{I_in}}, A[3]};    C_out = A[2]; end
                    endcase
                end
                2'b10: begin // ROL: Circular Left Shift
                    case (shamt)
                        2'd1: begin Y = {A[2:0], A[3]};       C_out = A[3]; end
                        2'd2: begin Y = {A[1:0], A[3:2]};     C_out = A[2]; end
                        2'd3: begin Y = {A[0], A[3:1]};       C_out = A[1]; end
                    endcase
                end
                2'b11: begin // ROR: Circular Right Shift
                    case (shamt)
                        2'd1: begin Y = {A[0], A[3:1]};       C_out = A[0]; end
                        2'd2: begin Y = {A[1:0], A[3:2]};     C_out = A[1]; end
                        2'd3: begin Y = {A[2:0], A[3]};       C_out = A[2]; end
                    endcase
                end
            endcase
        end
    end
endmodule`;

const state = {
  bits: [1, 0, 1, 0], // [A3, A2, A1, A0]
  mode: 'SHL',
  amount: 1,
  fillBit: 0,
  cycle: 0,
  autoTimer: null,
  hoveredTarget: null,
  trace: [],
};

const el = {
  modeBadgeText: document.getElementById('modeBadgeText'),
  themeToggle: document.getElementById('themeToggle'),
  themeIcon: document.getElementById('themeIcon'),
  themeLabel: document.getElementById('themeLabel'),
  inputRadixSummary: document.getElementById('inputRadixSummary'),
  inputBitGrid: document.getElementById('inputBitGrid'),
  modeHint: document.getElementById('modeHint'),
  modeGrid: document.getElementById('modeGrid'),
  shamtGroup: document.getElementById('shamtGroup'),
  fillGroup: document.getElementById('fillGroup'),
  fillStatusTag: document.getElementById('fillStatusTag'),
  cycleCount: document.getElementById('cycleCount'),
  btnStep: document.getElementById('btnStep'),
  btnAutoClock: document.getElementById('btnAutoClock'),
  btnReset: document.getElementById('btnReset'),
  btnInvert: document.getElementById('btnInvert'),
  btnRandom: document.getElementById('btnRandom'),
  btnZero: document.getElementById('btnZero'),
  opDescription: document.getElementById('opDescription'),
  carryFlagPill: document.getElementById('carryFlagPill'),
  carryFlagVal: document.getElementById('carryFlagVal'),
  zeroFlagPill: document.getElementById('zeroFlagPill'),
  zeroFlagVal: document.getElementById('zeroFlagVal'),
  outputBitGrid: document.getElementById('outputBitGrid'),
  radixCards: document.getElementById('radixCards'),
  schematicSvg: document.getElementById('schematicSvg'),
  schematicInspector: document.getElementById('schematicInspector'),
  modeTruthBody: document.getElementById('modeTruthBody'),
  muxTableBody: document.getElementById('muxTableBody'),
  muxKLabel: document.getElementById('muxKLabel'),
  equationsBox: document.getElementById('equationsBox'),
  traceCount: document.getElementById('traceCount'),
  traceBody: document.getElementById('traceBody'),
  btnClearTrace: document.getElementById('btnClearTrace'),
  verilogCode: document.getElementById('verilogCode'),
  btnCopyVerilog: document.getElementById('btnCopyVerilog'),
};

function renderInputBits() {
  const weights = [8, 4, 2, 1];
  const radix = formatRadix(state.bits);
  el.inputRadixSummary.textContent = `${radix.binary} · ${radix.unsigned} · ${radix.hex}`;

  el.inputBitGrid.innerHTML = state.bits
    .map((bit, idx) => {
      const bitLabel = `A${3 - idx}`;
      return `
        <button
          type="button"
          class="bit-pad ${bit ? 'is-one' : ''}"
          data-bit-idx="${idx}"
          aria-pressed="${bit === 1}"
          title="Toggle ${bitLabel} (Key ${idx + 1})"
        >
          <span class="bit-name">${bitLabel}</span>
          <span class="bit-val">${bit}</span>
          <span class="bit-weight">2^${3 - idx} = ${weights[idx]}</span>
        </button>
      `;
    })
    .join('');
}

function renderModes() {
  const modeIcons = {
    SHL: '←',
    SHR: '→',
    ROL: '↺',
    ROR: '↻',
  };

  el.modeGrid.innerHTML = MODE_ORDER.map((modeKey) => {
    const m = MODES[modeKey];
    const active = state.mode === modeKey;
    return `
      <button
        type="button"
        class="mode-btn ${active ? 'active' : ''} ${m.isCircular ? 'is-circular' : ''}"
        data-mode="${modeKey}"
        role="radio"
        aria-checked="${active}"
      >
        <div class="mode-top">
          <span>S=${m.select}</span>
          <span>${modeIcons[modeKey]} ${m.shortName}</span>
        </div>
        <span class="mode-title">${m.name}</span>
      </button>
    `;
  }).join('');

  const activeMode = MODES[state.mode];
  el.modeHint.textContent = activeMode.isCircular ? 'Circular Wrap' : 'Linear Shift';
  el.modeHint.classList.toggle('is-circular', activeMode.isCircular);
  el.opDescription.textContent =
    state.amount === 0
      ? 'Shift amount k = 0: Pass-through / Hold mode (Y = A, C_out = 0).'
      : activeMode.description;

  el.modeBadgeText.textContent = `S1S0 = ${activeMode.select} · ${activeMode.shortName} (k=${state.amount})`;
}

function renderParamControls() {
  el.shamtGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    const k = Number(btn.dataset.k);
    btn.classList.toggle('active', k === state.amount);
  });

  const isCircular = MODES[state.mode].isCircular || state.amount === 0;
  el.fillStatusTag.textContent = isCircular ? 'Bypassed' : 'Active';
  el.fillGroup.querySelectorAll('.seg-btn').forEach((btn) => {
    const f = Number(btn.dataset.fill);
    btn.classList.toggle('active', f === state.fillBit);
    btn.disabled = isCircular;
  });
}

function renderOutput(evalResult) {
  const { outputBits, carryOut, carrySourceLabel, zeroFlag, routes } = evalResult;
  const outRadix = formatRadix(outputBits);

  el.carryFlagVal.textContent = `${carryOut} (${carrySourceLabel})`;
  el.carryFlagPill.classList.toggle('is-high', carryOut === 1);

  el.zeroFlagVal.textContent = String(zeroFlag);
  el.zeroFlagPill.classList.toggle('is-zero-high', zeroFlag === 1);

  el.outputBitGrid.innerHTML = routes
    .map((r) => {
      const arrow = r.wrapped ? '↻' : '←';
      return `
        <div
          class="output-bit-card ${r.value ? 'is-one' : ''} ${r.wrapped ? 'is-wrapped' : ''}"
          data-hover-target="${r.targetIdx}"
        >
          <span class="bit-name">${r.targetLabel}</span>
          <span class="bit-val">${r.value}</span>
          <span class="bit-src">${arrow} ${r.sourceLabel}</span>
        </div>
      `;
    })
    .join('');

  el.radixCards.innerHTML = `
    <div class="radix-box">
      <span class="r-label">Binary</span>
      <span class="r-val">${outRadix.binary}</span>
    </div>
    <div class="radix-box">
      <span class="r-label">Hexadecimal</span>
      <span class="r-val">${outRadix.hex}</span>
    </div>
    <div class="radix-box">
      <span class="r-label">Unsigned</span>
      <span class="r-val">${outRadix.unsigned}</span>
    </div>
    <div class="radix-box">
      <span class="r-label">Signed (2's)</span>
      <span class="r-val">${outRadix.signed}</span>
    </div>
  `;
}

function renderSchematic(evalResult) {
  const xCols = [130, 270, 410, 550];
  const fillX = 682;
  const inputY = 44;
  const muxTopY = 198;
  const muxBotY = 252;
  const outY = 312;

  const activeMode = MODES[state.mode];
  const svgParts = [];

  svgParts.push(`
    <defs>
      <marker id="arrowAccent" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
      </marker>
      <marker id="arrowAmber" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--amber)" />
      </marker>
      <marker id="arrowZero" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
        <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--wire-zero)" />
      </marker>
    </defs>
  `);

  // Control Select Bus S[1:0] connecting all 4 MUXes
  svgParts.push(`
    <line x1="48" y1="225" x2="590" y2="225" stroke="var(--border-strong)" stroke-width="2" stroke-dasharray="4 3" />
    <rect x="12" y="210" width="76" height="30" rx="6" fill="var(--surface-2)" stroke="var(--border-strong)" />
    <text x="50" y="229" text-anchor="middle" fill="var(--accent)" font-family="var(--mono)" font-size="11" font-weight="700">S=${activeMode.select}</text>
  `);

  // Routing wires from inputs to each MUX
  evalResult.routes.forEach((route, idx) => {
    const startX = route.sourceType === 'fill' ? fillX : xCols[route.sourceIdx];
    const startY = inputY + 22;
    const endX = xCols[idx];
    const endY = muxTopY - 2;

    const isHighlighted = state.hoveredTarget === null || state.hoveredTarget === idx;
    const opacity = isHighlighted ? '1' : '0.22';

    let stroke = route.value === 1 ? 'var(--accent)' : 'var(--wire-zero)';
    let marker = route.value === 1 ? 'url(#arrowAccent)' : 'url(#arrowZero)';
    if (route.wrapped) {
      stroke = 'var(--amber)';
      marker = 'url(#arrowAmber)';
    }

    let d;
    if (route.wrapped) {
      // Smooth wrap arc sweeping cleanly in the routing lane
      const arcY = 128 + idx * 10;
      d = `M ${startX} ${startY} C ${startX} ${arcY}, ${endX} ${arcY}, ${endX} ${endY}`;
    } else {
      const midY = (startY + endY) / 2;
      d = `M ${startX} ${startY} C ${startX} ${midY}, ${endX} ${midY}, ${endX} ${endY}`;
    }

    svgParts.push(`
      <path
        d="${d}"
        fill="none"
        stroke="${stroke}"
        stroke-width="${isHighlighted ? 2.8 : 1.6}"
        opacity="${opacity}"
        marker-end="${marker}"
        class="${route.value === 1 || route.wrapped ? 'wire-animated' : ''}"
      />
    `);
  });

  // Dropped / Carry indicator wire for linear shifts when k > 0
  if (state.amount > 0 && !activeMode.isCircular) {
    const carryX = activeMode.direction === 'left' ? 46 : 714;
    const srcIdx = activeMode.direction === 'left' ? state.amount - 1 : 4 - state.amount;
    const srcX = xCols[srcIdx];
    const srcY = inputY + 22;
    svgParts.push(`
      <path
        d="M ${srcX} ${srcY} Q ${(srcX + carryX) / 2} 95 ${carryX} 145"
        fill="none"
        stroke="var(--amber)"
        stroke-width="2"
        stroke-dasharray="4 4"
        marker-end="url(#arrowAmber)"
      />
      <rect x="${carryX - 30}" y="148" width="60" height="32" rx="7" fill="var(--surface-2)" stroke="var(--amber)" />
      <text x="${carryX}" y="162" text-anchor="middle" fill="var(--amber)" font-family="var(--mono)" font-size="10" font-weight="700">C_out</text>
      <text x="${carryX}" y="174" text-anchor="middle" fill="var(--text)" font-family="var(--mono)" font-size="11" font-weight="700">${evalResult.carryOut}</text>
    `);
  }

  // Top Input Nodes A3..A0
  state.bits.forEach((bit, idx) => {
    const x = xCols[idx];
    const fill = bit ? 'var(--accent-soft)' : 'var(--surface-2)';
    const stroke = bit ? 'var(--accent)' : 'var(--border-strong)';
    const textCol = bit ? 'var(--accent)' : 'var(--text)';
    svgParts.push(`
      <g class="svg-node" data-svg-input="${idx}" style="cursor:pointer;">
        <rect x="${x - 32}" y="${inputY - 22}" width="64" height="44" rx="9" fill="${fill}" stroke="${stroke}" stroke-width="1.6" />
        <text x="${x}" y="${inputY - 5}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--mono)" font-size="10">A${3 - idx}</text>
        <text x="${x}" y="${inputY + 13}" text-anchor="middle" fill="${textCol}" font-family="var(--mono)" font-size="15" font-weight="800">${bit}</text>
      </g>
    `);
  });

  // Serial Fill Node I_in
  const fillActive = !activeMode.isCircular && state.amount > 0;
  svgParts.push(`
    <g opacity="${fillActive ? 1 : 0.42}">
      <rect x="${fillX - 30}" y="${inputY - 22}" width="60" height="44" rx="9" fill="var(--surface-2)" stroke="${fillActive ? 'var(--emerald)' : 'var(--border)'}" stroke-width="1.5" />
      <text x="${fillX}" y="${inputY - 5}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--mono)" font-size="10">I_in</text>
      <text x="${fillX}" y="${inputY + 13}" text-anchor="middle" fill="var(--text)" font-family="var(--mono)" font-size="15" font-weight="800">${state.fillBit}</text>
    </g>
  `);

  // 4:1 MUX Blocks & Output Nodes Y3..Y0
  evalResult.routes.forEach((route, idx) => {
    const x = xCols[idx];
    const muxStroke = route.wrapped
      ? 'var(--amber)'
      : route.value
        ? 'var(--emerald)'
        : 'var(--border-strong)';

    // Trapezoid 4:1 MUX
    svgParts.push(`
      <g class="svg-mux" data-hover-target="${idx}" style="cursor:pointer;">
        <polygon
          points="${x - 42},${muxTopY} ${x + 42},${muxTopY} ${x + 28},${muxBotY} ${x - 28},${muxBotY}"
          fill="var(--surface-2)"
          stroke="${muxStroke}"
          stroke-width="1.8"
        />
        <text x="${x}" y="${muxTopY + 18}" text-anchor="middle" fill="var(--text)" font-family="var(--mono)" font-size="11" font-weight="700">4:1 MUX${3 - idx}</text>
        <text x="${x}" y="${muxTopY + 35}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--mono)" font-size="10">← ${route.sourceLabel}</text>
      </g>
    `);

    // MUX -> Output Wire
    const outWireCol = route.value ? 'var(--emerald)' : 'var(--wire-zero)';
    svgParts.push(`
      <line x1="${x}" y1="${muxBotY}" x2="${x}" y2="${outY - 22}" stroke="${outWireCol}" stroke-width="2.4" />
    `);

    // Output Node Y_i
    const outFill = route.value ? 'var(--emerald-soft)' : 'var(--surface-2)';
    const outStroke = route.value ? 'var(--emerald)' : 'var(--border-strong)';
    const outText = route.value ? 'var(--emerald)' : 'var(--text)';
    svgParts.push(`
      <g class="svg-out" data-hover-target="${idx}" style="cursor:pointer;">
        <rect x="${x - 32}" y="${outY - 22}" width="64" height="44" rx="9" fill="${outFill}" stroke="${outStroke}" stroke-width="1.8" />
        <text x="${x}" y="${outY - 5}" text-anchor="middle" fill="var(--text-muted)" font-family="var(--mono)" font-size="10">${route.targetLabel}</text>
        <text x="${x}" y="${outY + 13}" text-anchor="middle" fill="${outText}" font-family="var(--mono)" font-size="15" font-weight="800">${route.value}</text>
      </g>
    `);
  });

  el.schematicSvg.innerHTML = svgParts.join('');
  updateInspector(evalResult);
}

function updateInspector(evalResult) {
  if (state.hoveredTarget === null) {
    const activeMode = MODES[state.mode];
    el.schematicInspector.textContent =
      `Active Mode: ${activeMode.name} (${activeMode.shortName}, S1S0=${activeMode.select}, k=${state.amount}) — Hover any MUX or Output bit to trace its route.`;
    return;
  }
  const r = evalResult.routes[state.hoveredTarget];
  const wrapNote = r.wrapped ? ' [Circular Wrap-Around]' : r.sourceType === 'fill' ? ' [Serial Fill Input]' : '';
  el.schematicInspector.textContent =
    `${r.targetLabel} = ${r.sourceLabel} = ${r.value} (MUX${3 - r.targetIdx} selected by S1S0=${MODES[state.mode].select}, k=${state.amount})${wrapNote}`;
}

function renderTables(evalResult) {
  const modeRows = [
    ['0', '0', 'SHL', 'Left Shift', 'LSB filled with I_in; C_out = MSB shifted out'],
    ['0', '1', 'SHR', 'Right Shift', 'MSB filled with I_in; C_out = LSB shifted out'],
    ['1', '0', 'ROL', 'Circular Left', 'MSB wraps into LSB; no bits lost'],
    ['1', '1', 'ROR', 'Circular Right', 'LSB wraps into MSB; no bits lost'],
  ];

  el.modeTruthBody.innerHTML = modeRows
    .map(([s1, s0, code, name, rule]) => {
      const isRowActive = state.mode === code;
      return `
        <tr class="${isRowActive ? 'row-active' : ''}">
          <td>${s1}</td>
          <td>${s0}</td>
          <td>${code}</td>
          <td>${name}</td>
          <td>${rule}</td>
        </tr>
      `;
    })
    .join('');

  el.muxKLabel.textContent = `k = ${state.amount}`;
  const muxRows = getMuxTable(state.amount);

  el.muxTableBody.innerHTML = muxRows
    .map((row, idx) => {
      const liveVal = evalResult.outputBits[idx];
      return `
        <tr>
          <td><strong>${row.yLabel}</strong></td>
          <td class="${state.mode === 'SHL' ? 'cell-active' : ''}">${row.pins.SHL}</td>
          <td class="${state.mode === 'SHR' ? 'cell-active' : ''}">${row.pins.SHR}</td>
          <td class="${state.mode === 'ROL' ? 'cell-active' : ''}">${row.pins.ROL}</td>
          <td class="${state.mode === 'ROR' ? 'cell-active' : ''}">${row.pins.ROR}</td>
          <td><strong>${liveVal}</strong></td>
        </tr>
      `;
    })
    .join('');

  const eqs = evalResult.routes
    .map((r) => `${r.targetLabel} = ${r.sourceLabel} (${r.value})`)
    .join('   |   ');
  el.equationsBox.innerHTML = `
    <div><strong>Live Boolean Routing (S1S0 = ${MODES[state.mode].select}, k = ${state.amount}):</strong></div>
    <div>${eqs} &nbsp;&nbsp;|&nbsp;&nbsp; C_out = ${evalResult.carrySourceLabel} (${evalResult.carryOut}) &nbsp;&nbsp;|&nbsp;&nbsp; Z = ${evalResult.zeroFlag}</div>
  `;
}

function renderTrace() {
  el.traceCount.textContent = String(state.trace.length);
  if (state.trace.length === 0) {
    el.traceBody.innerHTML = `
      <tr>
        <td colspan="8" class="empty-cell">No clock steps recorded yet.</td>
      </tr>
    `;
    return;
  }

  el.traceBody.innerHTML = state.trace
    .slice()
    .reverse()
    .map(
      (item) => `
      <tr>
        <td>#${item.cycle}</td>
        <td>${item.inputBin}</td>
        <td>${item.mode} (${item.select})</td>
        <td>${item.amount}</td>
        <td>${item.fill}</td>
        <td><strong>${item.outputBin}</strong></td>
        <td>${item.carryOut}</td>
        <td>${item.zeroFlag}</td>
      </tr>
    `
    )
    .join('');
}

function renderAll() {
  const evalResult = evaluateShiftUnit({
    bits: state.bits,
    mode: state.mode,
    amount: state.amount,
    fillBit: state.fillBit,
  });

  el.cycleCount.textContent = String(state.cycle);
  renderInputBits();
  renderModes();
  renderParamControls();
  renderOutput(evalResult);
  renderSchematic(evalResult);
  renderTables(evalResult);
  renderTrace();
}

function stepClock() {
  const res = evaluateShiftUnit({
    bits: state.bits,
    mode: state.mode,
    amount: state.amount,
    fillBit: state.fillBit,
  });

  state.cycle += 1;
  state.trace.push({
    cycle: state.cycle,
    inputBin: state.bits.join(''),
    mode: state.mode,
    select: MODES[state.mode].select,
    amount: state.amount,
    fill: MODES[state.mode].isCircular ? '—' : state.fillBit,
    outputBin: res.outputBits.join(''),
    carryOut: res.carryOut,
    zeroFlag: res.zeroFlag,
  });

  if (state.trace.length > 50) {
    state.trace.shift();
  }

  state.bits = res.outputBits.slice();
  renderAll();
}

function stopAutoClock() {
  if (state.autoTimer !== null) {
    clearInterval(state.autoTimer);
    state.autoTimer = null;
    el.btnAutoClock.setAttribute('aria-pressed', 'false');
    el.btnAutoClock.innerHTML = '<span>&#8635; Auto</span>';
  }
}

function toggleAutoClock() {
  if (state.autoTimer !== null) {
    stopAutoClock();
    return;
  }
  el.btnAutoClock.setAttribute('aria-pressed', 'true');
  el.btnAutoClock.innerHTML = '<span>&#9724; Stop</span>';
  state.autoTimer = setInterval(stepClock, 900);
}

// Event Wiring
el.inputBitGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-bit-idx]');
  if (!btn) return;
  const idx = Number(btn.dataset.bitIdx);
  state.bits[idx] = state.bits[idx] ? 0 : 1;
  renderAll();
});

el.schematicSvg.addEventListener('click', (e) => {
  const node = e.target.closest('[data-svg-input]');
  if (!node) return;
  const idx = Number(node.dataset.svgInput);
  state.bits[idx] = state.bits[idx] ? 0 : 1;
  renderAll();
});

document.addEventListener('mouseover', (e) => {
  const targetEl = e.target.closest('[data-hover-target]');
  const nextHover = targetEl ? Number(targetEl.dataset.hoverTarget) : null;
  if (nextHover !== state.hoveredTarget) {
    state.hoveredTarget = nextHover;
    const evalResult = evaluateShiftUnit({
      bits: state.bits,
      mode: state.mode,
      amount: state.amount,
      fillBit: state.fillBit,
    });
    renderSchematic(evalResult);
  }
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.bits = btn.dataset.preset.split('').map((c) => Number(c));
    renderAll();
  });
});

el.btnInvert.addEventListener('click', () => {
  state.bits = state.bits.map((b) => (b ? 0 : 1));
  renderAll();
});

el.btnRandom.addEventListener('click', () => {
  state.bits = [0, 1, 2, 3].map(() => (Math.random() < 0.5 ? 0 : 1));
  renderAll();
});

el.btnZero.addEventListener('click', () => {
  state.bits = [0, 0, 0, 0];
  renderAll();
});

el.modeGrid.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-mode]');
  if (!btn) return;
  state.mode = btn.dataset.mode;
  renderAll();
});

el.shamtGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-k]');
  if (!btn) return;
  state.amount = Number(btn.dataset.k);
  renderAll();
});

el.fillGroup.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-fill]');
  if (!btn || btn.disabled) return;
  state.fillBit = Number(btn.dataset.fill);
  renderAll();
});

el.btnStep.addEventListener('click', stepClock);
el.btnAutoClock.addEventListener('click', toggleAutoClock);

el.btnReset.addEventListener('click', () => {
  stopAutoClock();
  state.bits = [1, 0, 1, 0];
  state.mode = 'SHL';
  state.amount = 1;
  state.fillBit = 0;
  state.cycle = 0;
  state.trace = [];
  renderAll();
});

el.btnClearTrace.addEventListener('click', () => {
  state.trace = [];
  renderTrace();
});

// Tabs
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const tabId = btn.dataset.tab;
    document.querySelectorAll('.tab-btn').forEach((b) => {
      const active = b === btn;
      b.classList.toggle('active', active);
      b.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.tab-pane').forEach((pane) => {
      pane.classList.toggle('active', pane.id === `tab-${tabId}`);
    });
  });
});

// Theme Toggle
el.themeToggle.addEventListener('click', () => {
  const root = document.documentElement;
  const isDark = root.getAttribute('data-theme') !== 'light';
  root.setAttribute('data-theme', isDark ? 'light' : 'dark');
  el.themeIcon.innerHTML = isDark ? '&#9790;' : '&#9788;';
  el.themeLabel.textContent = isDark ? 'Dark' : 'Light';
});

// Keyboard Shortcuts
document.addEventListener('keydown', (e) => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
  if (['1', '2', '3', '4'].includes(e.key)) {
    const idx = Number(e.key) - 1;
    state.bits[idx] = state.bits[idx] ? 0 : 1;
    renderAll();
  } else if (e.code === 'Space') {
    e.preventDefault();
    stepClock();
  }
});

// Verilog Display & Copy
el.verilogCode.textContent = VERILOG_SOURCE;
el.btnCopyVerilog.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(VERILOG_SOURCE);
    el.btnCopyVerilog.textContent = 'Copied!';
    setTimeout(() => {
      el.btnCopyVerilog.textContent = 'Copy Verilog';
    }, 1500);
  } catch {
    el.btnCopyVerilog.textContent = 'Copy Failed';
  }
});

renderAll();
