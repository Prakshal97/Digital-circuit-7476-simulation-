// IC 7476 Interactive Simulation
// Author: ChatGPT (provided code)
// Save as script.js and open index.html in browser.

let mode = "JK";
let inputs = { J: 0, K: 0, D: 0, T: 0, CLK: 0, PRE: 1, CLR: 1 };
let Q = 0;
let lastEvent = "init";

let autoClockInterval = null;
let autoClockRunning = false;
let waveformEnabled = false;
const sampleWindow = 320; // samples for drawing

// waveform buffers
let samples = { clk: [], q: [] };

// DOM refs
const status = (s) => document.getElementById("statusConsole").innerText = s;
const setText = (id, txt) => { const el = document.getElementById(id); if (el) el.innerText = txt; }

function initUI(){
  setMode("JK");
  updateAllUI();
  attachTooltips();
  drawWaveform(); // initial blank
}
window.onload = initUI;

// ---------- Mode & UI ----------

function setMode(m){
  mode = m;
  // toggle active class on buttons
  document.querySelectorAll(".mode-btn").forEach(b=>b.classList.remove("active"));
  const btn = document.getElementById("mode" + m);
  if(btn) btn.classList.add("active");

  // hide/show controls: JK shows J/K, T shows T, D shows D
  document.getElementById('sw-J').style.display = (m === 'JK') ? 'flex' : 'none';
  document.getElementById('sw-K').style.display = (m === 'JK') ? 'flex' : 'none';
  document.getElementById('sw-T').style.display = (m === 'T') ? 'flex' : 'none';
  document.getElementById('sw-D').style.display = (m === 'D') ? 'flex' : 'none';

  lastEvent = `Mode changed to ${m}`;
  updateStatus();
  updateAllUI();
  resetWaveformBuffers();
}

// ---------- Input toggles ----------

function toggleInput(key){
  // PRE & CLR are active-low; UI shows numeric value (1=inactive, 0=asserted)
  inputs[key] = inputs[key] ? 0 : 1;
  updateAllUI();

  // Asynchronous: PRE/CLR override immediately
  if(key === 'PRE' && inputs.PRE === 0){ Q = 1; lastEvent = 'PRE asserted (async)'; updateAllUI(); recordSample(); return; }
  if(key === 'CLR' && inputs.CLR === 0){ Q = 0; lastEvent = 'CLR asserted (async)'; updateAllUI(); recordSample(); return; }

  lastEvent = `${key} toggled to ${inputs[key]}`;
  updateStatus();
  recordSample();
}

// ---------- Clock handling ----------

function toggleClock(){
  // manual toggle
  let prev = inputs.CLK;
  inputs.CLK = inputs.CLK ? 0 : 1;
  // update UI LED and text
  updateClockUI();

  // falling edge triggers simulate
  if(prev === 1 && inputs.CLK === 0){
    simulate('falling-edge (manual)');
  } else {
    lastEvent = `CLK=${inputs.CLK}`;
    updateStatus();
  }
  recordSample();
}

function pulseClockSingle(){
  // generate a short 200ms pulse: 0 -> 1 -> 0 (or if current 0, go 1 then 0)
  const cur = inputs.CLK;
  const up = cur ? 0 : 1;
  inputs.CLK = up; updateClockUI(); recordSample();
  setTimeout(()=>{
    const prev = inputs.CLK;
    inputs.CLK = prev ? 0 : 1; updateClockUI();
    // if this produces falling edge, simulate
    if(prev === 1 && inputs.CLK === 0) simulate('pulse single');
    recordSample();
  }, 220);
}

function toggleAutoClock(){
  autoClockRunning = !autoClockRunning;
  const knob = document.querySelector("#sw-AUTO .sw-knob");
  knob.innerText = autoClockRunning ? "ON" : "OFF";
  if(autoClockRunning){
    startAutoClock();
  } else {
    stopAutoClock();
  }
}

function startAutoClock(){
  const rate = Number(document.getElementById('autoRate').value) || 500;
  if(autoClockInterval) clearInterval(autoClockInterval);
  // produce a square wave: toggle CLK every rate/2 ms
  autoClockInterval = setInterval(()=>{
    let prev = inputs.CLK;
    inputs.CLK = inputs.CLK ? 0 : 1;
    updateClockUI();
    // on falling edge
    if(prev === 1 && inputs.CLK === 0) simulate('auto clock');
    recordSample();
  }, rate/2);
  lastEvent = `Auto clock started (${rate} ms period)`;
  updateStatus();
}

function stopAutoClock(){
  if(autoClockInterval) clearInterval(autoClockInterval);
  autoClockInterval = null;
  lastEvent = 'Auto clock stopped';
  updateStatus();
}

// pulse with quick "press" (small helper)
function pulseClockSingleFast(){
  const prev = inputs.CLK;
  inputs.CLK = prev ? 0 : 1; updateClockUI(); recordSample();
  setTimeout(()=>{ const prev2 = inputs.CLK; inputs.CLK = prev2 ? 0 : 1; updateClockUI(); if(prev2===1 && inputs.CLK===0) simulate('fast pulse'); recordSample(); }, 80);
}

// ---------- Simulation ----------

function simulate(trigger = 'manual'){
  // async overrides first
  if(inputs.PRE === 0){ Q = 1; lastEvent = `PRE asserted (async) on ${trigger}`; updateAllUI(); recordSample(); return; }
  if(inputs.CLR === 0){ Q = 0; lastEvent = `CLR asserted (async) on ${trigger}`; updateAllUI(); recordSample(); return; }

  let newQ = Q;
  if(mode === 'JK'){
    const J = inputs.J, K = inputs.K;
    if(J === 0 && K === 0) newQ = Q;         // hold
    else if(J === 0 && K === 1) newQ = 0;    // reset
    else if(J === 1 && K === 0) newQ = 1;    // set
    else if(J === 1 && K === 1) newQ = Q ? 0 : 1; // toggle
  } else if(mode === 'T'){
    if(inputs.T === 1) newQ = Q ? 0 : 1;
  } else if(mode === 'D'){
    newQ = inputs.D ? 1 : 0;
  }

  const changed = (newQ !== Q);
  Q = newQ;
  lastEvent = `${trigger} -> Q became ${Q}${changed ? ' (changed)' : ''}`;
  updateAllUI();
  recordSample();
}

// ---------- UI updates ----------

function updateAllUI(){
  // switches knob text
  setKnob('sw-J', inputs.J);
  setKnob('sw-K', inputs.K);
  setKnob('sw-D', inputs.D);
  setKnob('sw-T', inputs.T);
  setKnob('sw-PRE', inputs.PRE);
  setKnob('sw-CLR', inputs.CLR);
  setKnob('sw-CLK', inputs.CLK);
  const autoKnob = document.querySelector('#sw-AUTO .sw-knob');
  if(autoKnob) autoKnob.innerText = autoClockRunning ? 'ON' : 'OFF';

  // LEDs
  const ledQ = document.getElementById('ledQ'), ledQbar = document.getElementById('ledQbar'), ledCLK = document.getElementById('ledCLK');
  if(Q){ ledQ.classList.add('on'); ledQ.classList.remove('off') } else { ledQ.classList.remove('on'); ledQ.classList.add('off') }
  if(!Q){ ledQbar.classList.add('on'); ledQbar.classList.remove('off') } else { ledQbar.classList.remove('on'); ledQbar.classList.add('off') }
  if(inputs.CLK){ ledCLK.classList.add('on'); ledCLK.classList.remove('off') } else { ledCLK.classList.remove('on'); ledCLK.classList.add('off') }

  // text fields
  setText('txtQ', Q ? '1' : '0');
  setText('txtQbar', Q ? '0' : '1');
  setText('txtCLK', inputs.CLK ? '1' : '0');

  updateStatus();
}

function updateClockUI(){
  const el = document.getElementById('sw-CLK');
  const knob = el.querySelector('.sw-knob');
  knob.innerText = inputs.CLK ? '1' : '0';
}

function setKnob(id, value){
  const el = document.getElementById(id);
  if(!el) return;
  const knob = el.querySelector('.sw-knob');
  if(!knob) return;
  knob.innerText = value;
  if(value === 1){
    knob.classList.add('on'); knob.classList.remove('off');
  } else {
    knob.classList.remove('on'); knob.classList.add('off');
  }
}

function updateStatus(){
  const s = `Mode: ${mode} | Inputs: J=${inputs.J} K=${inputs.K} D=${inputs.D} T=${inputs.T} PRE=${inputs.PRE} CLR=${inputs.CLR} | CLK=${inputs.CLK} | State: Q=${Q} Q̅=${Q?0:1} | Last: ${lastEvent}`;
  status(s);
}

// ---------- Tooltips (simple) ----------

function attachTooltips(){
  // simple title hover is used for basic tooltips;
  // we also copy data-tip to title for each switch
  document.querySelectorAll('.switch').forEach(s=>{
    const tip = s.getAttribute('data-tip');
    if(tip) s.setAttribute('title', tip);
  });
}

// ---------- Waveform handling ----------

function toggleWaveform(on){
  waveformEnabled = !!on;
  const card = document.getElementById('waveCard');
  if(waveformEnabled){
    card.style.display = 'block';
    resetWaveformBuffers();
    // start a small draw loop
    if(!waveDrawLoop) waveDrawLoop = setInterval(drawWaveform, 120);
  } else {
    card.style.display = 'none';
    if(waveDrawLoop){ clearInterval(waveDrawLoop); waveDrawLoop = null; }
  }
}
let waveDrawLoop = null;

function resetWaveformBuffers(){
  samples.clk = Array(sampleWindow).fill(0);
  samples.q = Array(sampleWindow).fill(0);
  drawWaveform();
}

function recordSample(){
  // push current clk and q
  samples.clk.push(inputs.CLK ? 1 : 0);
  samples.q.push(Q ? 1 : 0);
  // keep window size
  if(samples.clk.length > sampleWindow) samples.clk.shift();
  if(samples.q.length > sampleWindow) samples.q.shift();
  if(waveformEnabled) drawWaveform();
}

function drawWaveform(){
  const canvas = document.getElementById('waveCanvas');
  if(!canvas) return;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0,0,canvas.width,canvas.height);
  // background
  ctx.fillStyle = '#050814';
  ctx.fillRect(0,0,canvas.width,canvas.height);

  // draw grid
  ctx.strokeStyle = '#0b2030';
  for(let x=0;x<canvas.width;x+=40){ ctx.beginPath(); ctx.moveTo(x,0); ctx.lineTo(x,canvas.height); ctx.stroke(); }

  // draw clock (top)
  drawSignal(ctx, samples.clk, 12, 28, '#4ea1ff');
  // draw q (lower)
  drawSignal(ctx, samples.q, 78, 28, '#60ff9e');

  // labels
  ctx.fillStyle = '#9fb3c9';
  ctx.font = '12px Arial';
  ctx.fillText('CLK', 6, 20);
  ctx.fillText('Q', 6, 86);
}

function drawSignal(ctx, arr, y, height, color){
  const w = ctx.canvas.width;
  const n = arr.length;
  const step = w / (n-1 || 1);
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for(let i=0;i<n;i++){
    const x = Math.round(i * step);
    // map value 0-> low baseline, 1-> high baseline
    const val = arr[i] ? (y) : (y + height);
    if(i===0) ctx.moveTo(x,val); else ctx.lineTo(x,val);
  }
  ctx.stroke();

  // draw filled transitions as thick polyline
  ctx.lineWidth = 6;
  ctx.strokeStyle = color;
  ctx.beginPath();
  for(let i=0;i<n;i++){
    const x = Math.round(i * step);
    const val = arr[i] ? (y) : (y + height);
    if(i===0) ctx.moveTo(x,val); else ctx.lineTo(x,val);
  }
  ctx.stroke();
}

// ---------- misc helpers ----------

// expose some functions for easy console testing
window.toggleInput = toggleInput;
window.toggleClock = toggleClock;
window.setMode = setMode;
window.pulseClockSingle = pulseClockSingle;
window.toggleAutoClock = toggleAutoClock;
window.toggleWaveform = toggleWaveform;
window.pulseClockSingleFast = pulseClockSingleFast;
