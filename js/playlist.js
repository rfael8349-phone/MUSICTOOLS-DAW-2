// Playlist view: renders track headers and clip lanes.
// Handles track creation/deletion/rename/arm, clip placement, playhead.

import { state, createTrack, newId, findTrack, removeTrack, removeClip, addClip, songDuration } from './state.js';
import { fmtTime } from './transport.js';
import { updateChannel, ensureChannel, computePeaks, setMasterVolume } from './audio-engine.js';
import { saveProject } from './storage.js';
import { toast } from './transport.js';
import { openChannelEditor } from './studio.js';
import { renderMixerV9 as renderStudioMixer } from './mixer-console-v9.js';

const PX_PER_SEC = () => state.zoom; // 40..200

let zoomInput, snapBtn;
let clipClipboard = null;
const undoStack = [];
const redoStack = [];
const HISTORY_LIMIT = 40;

function takeSnapshot() {
  return {
    tracks: state.tracks.map(t => ({ ...t, clips: (t.clips || []).map(c => ({ ...c })) })),
    selectedTrackId: state.selectedTrackId,
    selectedClipId: state.selectedClipId,
    playhead: state.playhead,
  };
}
function pushHistory() {
  undoStack.push(takeSnapshot());
  if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
  redoStack.length = 0;
}
function restoreSnapshot(snapshot) {
  state.tracks = snapshot.tracks;
  state.selectedTrackId = snapshot.selectedTrackId;
  state.selectedClipId = snapshot.selectedClipId;
  state.playhead = snapshot.playhead;
  refreshAll();
  saveProject().catch(console.error);
}
export function undoEdit() {
  if (!undoStack.length) return toast('Nothing to undo');
  redoStack.push(takeSnapshot());
  restoreSnapshot(undoStack.pop());
  toast('Undo');
}
export function redoEdit() {
  if (!redoStack.length) return toast('Nothing to redo');
  undoStack.push(takeSnapshot());
  restoreSnapshot(redoStack.pop());
  toast('Redo');
}

export function mount() {
  zoomInput = document.getElementById('playlist-zoom');
  snapBtn = document.getElementById('btn-snap');
  bindEditToolbar();

  zoomInput.addEventListener('input', () => {
    state.zoom = Number(zoomInput.value);
    refreshAll();
  });

  snapBtn.addEventListener('click', () => {
    state.snap = !state.snap;
    snapBtn.dataset.on = state.snap ? '1' : '0';
    toast(state.snap ? 'Snap ON' : 'Snap OFF');
  });

  const addAudioTrack = () => {
    const track = createTrack('audio');
    state.selectedTrackId = track.id;
    refreshAll();
    renderMixer();
    saveProject();
    toast(`Created and selected "${track.name}"`);
  };
  document.getElementById('btn-add-track').addEventListener('click', addAudioTrack);
  document.getElementById('btn-add-audio-track').addEventListener('click', addAudioTrack);
  const addInstrumentButton=document.getElementById('btn-add-instrument-track');
  const instrumentChoice=document.getElementById('new-instrument-type');
  if(addInstrumentButton&&instrumentChoice){
    addInstrumentButton.addEventListener('click',()=>{
      const names={piano:'Piano',guitar:'Guitarra eléctrica',acoustic:'Guitarra acústica',bass:'Bajo',synth:'Sintetizador'};
      const tone=instrumentChoice.value||'piano';
      const track=createTrack('midi',names[tone]||'Instrumento MIDI');
      track.instrumentTone=tone;
      track.instrumentRole='midi';
      state.selectedTrackId=track.id;
      refreshAll();
      renderMixer();
      saveProject();
      toast('Pista MIDI creada · '+(names[tone]||'Instrumento')+' · abre STUDIO para tocar');
    });
  }

  refreshAll();
}

function bindEditToolbar(){
  const actions={
    'edit-undo':()=>undoEdit(),'edit-redo':()=>redoEdit(),
    'edit-cut':()=>{const x=getSelectedClip();if(!x)return toast('Selecciona un clip');pushHistory();clipClipboard={...x.clip};removeClip(x.track.id,x.clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Clip cortado');},
    'edit-copy':()=>{const x=getSelectedClip();if(!x)return toast('Selecciona un clip');clipClipboard={...x.clip};toast('Clip copiado');},
    'edit-paste':()=>pasteClip(findTrack(state.selectedTrackId)),
    'edit-duplicate':()=>{const x=getSelectedClip();if(!x)return toast('Selecciona un clip');pushHistory();const c={...x.clip,id:newId('clip'),startSec:x.clip.startSec+x.clip.lengthSec,name:(x.clip.name||'Audio')+' copy'};x.track.clips.push(c);state.selectedClipId=c.id;refreshAll();saveProject();toast('Clip duplicado');},
    'edit-split':()=>{const x=getSelectedClip();if(!x)return toast('Selecciona un clip');splitClip(x.track,x.clip);},
    'edit-fade-in':()=>setClipFade('fadeInSec'),
    'edit-fade-out':()=>setClipFade('fadeOutSec'),
    'edit-normalize':()=>normalizeSelectedClip(),
    'edit-delete':()=>{const x=getSelectedClip();if(!x)return toast('Selecciona un clip');pushHistory();removeClip(x.track.id,x.clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Clip eliminado');},
    'edit-export-track':()=>exportSelectedTrack()
  };
  for(const [id,fn] of Object.entries(actions)){const b=document.getElementById(id);if(b)b.addEventListener('click',fn);}
  updateEditToolbar();
}
function getSelectedClip(){const track=findTrack(state.selectedTrackId)||state.tracks.find(t=>t.clips?.some(c=>c.id===state.selectedClipId));if(!track)return null;const clip=track.clips.find(c=>c.id===state.selectedClipId);return clip?{track,clip}:null;}
function updateEditToolbar(){const has=!!getSelectedClip();for(const id of ['edit-cut','edit-copy','edit-duplicate','edit-split','edit-fade-in','edit-fade-out','edit-normalize','edit-delete']){const b=document.getElementById(id);if(b)b.disabled=!has;}const paste=document.getElementById('edit-paste');if(paste)paste.disabled=!clipClipboard;const exp=document.getElementById('edit-export-track');if(exp)exp.disabled=!state.tracks.some(t=>t.id===state.selectedTrackId&&t.clips?.some(c=>c.kind==='audio'));}
function setClipFade(key){const x=getSelectedClip();if(!x)return toast('Selecciona un clip');pushHistory();const current=Number(x.clip[key])||0;x.clip[key]=current?0:Math.min(.45,x.clip.lengthSec/2);refreshAll();saveProject();toast(x.clip[key]?'Fundido aplicado':'Fundido quitado');}
function normalizeSelectedClip(){const x=getSelectedClip();if(!x?.clip.audioBuffer)return toast('Selecciona un clip de audio');const c=x.clip,b=c.audioBuffer,offset=Math.max(0,Math.floor((c.sourceOffsetSec||0)*b.sampleRate)),end=Math.min(b.length,offset+Math.ceil(c.lengthSec*b.sampleRate));let peak=0;for(let ch=0;ch<b.numberOfChannels;ch++){const d=b.getChannelData(ch);for(let i=offset;i<end;i+=Math.max(1,Math.floor((end-offset)/250000)))peak=Math.max(peak,Math.abs(d[i]||0));}if(!peak)return toast('El clip está en silencio');pushHistory();c.gainDb=Math.max(-24,Math.min(24,20*Math.log10(.98/peak)));refreshAll();saveProject();toast('Audio normalizado');}

export function renderMixer() { renderStudioMixer(); }

export function refreshAll() {
  renderHeaders();
  renderTimeline();
  updateEditToolbar();
}

function renderHeaders() {
  const host = document.getElementById('track-headers');
  host.innerHTML = '';
  // Keep the track labels aligned with the 24px timeline ruler.
  const rulerSpacer = document.createElement('div');
  rulerSpacer.className = 'track-ruler-spacer';
  rulerSpacer.setAttribute('aria-hidden', 'true');
  host.appendChild(rulerSpacer);
  for (const track of state.tracks) {
    host.appendChild(renderTrackHeader(track));
  }
  // fill remaining space with a "click to deselect" zone
  const filler = document.createElement('div');
  filler.style.cssText = 'height:60px;';
  host.appendChild(filler);
}

function renderTrackHeader(track) {
  const el = document.createElement('div');
  el.className = 'track-header' + (state.selectedTrackId === track.id ? ' selected' : '');
  el.dataset.id = track.id;

  const color = document.createElement('div');
  color.className = 'track-color';
  color.style.background = track.color;
  color.title = 'Change color';
  color.addEventListener('click', (e) => {
    e.stopPropagation();
    cycleColor(track);
  });

  const meta = document.createElement('div');
  meta.className = 'track-meta';

  const name = document.createElement('div');
  name.className = 'track-name';
  name.textContent = track.name;
  name.addEventListener('dblclick', () => renameTrack(track, meta, name));
  // Tap-to-rename on mobile
  name.addEventListener('click', (e) => {
    e.stopPropagation();
    const now = Date.now();
    if (now - (name._t || 0) < 400) {
      renameTrack(track, meta, name);
    } else {
      // A tap on the track name must select the whole lane just like a tap
      // on the rest of its header. Update in place so a second tap can rename.
      state.selectedTrackId = track.id;
      for (const t of state.tracks) t.armed = t.id === track.id;
      document.querySelectorAll('.track-header').forEach(header => {
        const active = header.dataset.id === track.id;
        header.classList.toggle('selected', active);
        const arm = header.querySelector('.track-toggle.rec');
        if (arm) {
          arm.classList.toggle('on', active);
          arm.title = active ? 'Disarm recording on this track' : 'Arm this track for recording';
          arm.setAttribute('aria-label', arm.title);
        }
      });
      saveProject();
    }
    name._t = now;
  });

  const ctr = document.createElement('div');
  ctr.className = 'track-controls';
  const muteBtn = mkToggle('M', 'mute', track.mute);
  muteBtn.onclick = (e) => {
    e.stopPropagation();
    track.mute = !track.mute;
    muteBtn.classList.toggle('on', track.mute);
    updateChannel(track);
    saveProject();
  };
  const soloBtn = mkToggle('S', 'solo', track.solo);
  soloBtn.onclick = (e) => {
    e.stopPropagation();
    track.solo = !track.solo;
    soloBtn.classList.toggle('on', track.solo);
    updateChannel(track);
    saveProject();
  };
  const recBtn = mkToggle('●', 'rec', track.armed);
  recBtn.title = track.armed ? 'Disarm recording on this track' : 'Arm this track for recording';
  recBtn.setAttribute('aria-label', recBtn.title);
  recBtn.onclick = (e) => {
    e.stopPropagation();
    // Toggle this track; never leave several tracks armed simultaneously.
    const shouldArm = !track.armed;
    for (const t of state.tracks) t.armed = false;
    track.armed = shouldArm;
    state.selectedTrackId = track.id;
    refreshAll();
    saveProject();
    toast(shouldArm ? `Recording armed: ${track.name}` : 'Recording disarmed');
  };

  const channelBtn = mkToggle('CH', 'channel', false);
  channelBtn.title = 'Open independent channel studio';
  channelBtn.setAttribute('aria-label', 'Open channel studio for ' + track.name);
  channelBtn.onclick = (e) => { e.stopPropagation(); openChannelEditor(track.id); };
  ctr.append(muteBtn, soloBtn, recBtn, channelBtn);
  meta.append(name, ctr);

  const actions = document.createElement('div');
  actions.className = 'track-actions';
  const del = document.createElement('button');
  del.textContent = '×';
  del.title = 'Delete track';
  del.onclick = (e) => {
    e.stopPropagation();
    if (confirm(`Delete track "${track.name}"?`)) {
      removeTrack(track.id);
      refreshAll();
      saveProject();
    }
  };
  actions.append(del);

  el.addEventListener('click', () => {
    state.selectedTrackId = track.id;
    // Selecting another channel transfers the record-arm target to that channel.
    for (const t of state.tracks) t.armed = t.id === track.id;
    refreshAll();
    saveProject();
  });

  el.append(color, meta, actions);
  return el;
}

function mkToggle(text, cls, on) {
  const b = document.createElement('button');
  b.className = 'track-toggle ' + cls + (on ? ' on' : '');
  b.textContent = text;
  return b;
}

function cycleColor(track) {
  const colors = [
    'var(--track-1)', 'var(--track-2)', 'var(--track-3)', 'var(--track-4)',
    'var(--track-5)', 'var(--track-6)', 'var(--track-7)', 'var(--track-8)'
  ];
  const i = colors.indexOf(track.color);
  track.color = colors[(i + 1) % colors.length];
  refreshAll();
  saveProject();
}

function renameTrack(track, meta, nameEl) {
  const input = document.createElement('input');
  input.className = 'track-name-input';
  input.value = track.name;
  meta.replaceChild(input, nameEl);
  input.focus();
  input.select();
  const commit = () => {
    const v = input.value.trim();
    if (v) track.name = v;
    refreshAll();
    saveProject();
  };
  input.addEventListener('blur', commit);
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
}

function renderTimeline() {
  const host = document.getElementById('timeline');
  host.innerHTML = '';
  const dur = Math.max(songDuration(), 30);
  const widthPx = dur * PX_PER_SEC();
  const secPerBeat = (60 / state.bpm) * (4 / (Number(state.timeSig?.[1]) || 4));
  const beatsPerBar = Math.max(1, Number(state.timeSig?.[0]) || 4);
  const barSec = secPerBeat * beatsPerBar;

  // Beat grid: strong bar lines, lighter beat lines, all sharing one time scale.
  const grid = document.createElement('div');
  grid.className = 'timeline-grid';
  grid.style.width = widthPx + 'px';
  for (let beat = 0; beat <= Math.ceil(dur / secPerBeat); beat++) {
    const line = document.createElement('div');
    line.className = beat % beatsPerBar === 0 ? 'grid-line major' : 'grid-line beat-line';
    line.style.left = (beat * secPerBeat * PX_PER_SEC()) + 'px';
    grid.appendChild(line);
  }
  host.appendChild(grid);
  renderRuler(dur, secPerBeat, beatsPerBar);

  for (const track of state.tracks) {
    const lane = document.createElement('div');
    lane.className = 'track-lane';
    lane.dataset.id = track.id;
    lane.style.width = widthPx + 'px';
    for (const clip of track.clips) lane.appendChild(renderClip(track, clip));
    lane.addEventListener('pointerdown', (e) => {
      if (e.target !== lane) return;
      const rect = lane.getBoundingClientRect();
      setPlayheadFromClick(e.clientX - rect.left);
    });
    host.appendChild(lane);
  }
  host.style.width = widthPx + 'px';
  host.style.minHeight = (state.tracks.length * 56 + 8) + 'px';
}

function renderRuler(dur, secPerBeat, beatsPerBar) {
  const host = document.getElementById('ruler');
  host.innerHTML = '';
  host.style.width = (dur * PX_PER_SEC()) + 'px';
  host.style.position = 'sticky';
  const totalBeats = Math.ceil(dur / secPerBeat);
  for (let beat = 0; beat <= totalBeats; beat++) {
    const bar = Math.floor(beat / beatsPerBar) + 1;
    const beatInBar = (beat % beatsPerBar) + 1;
    const tick = document.createElement('button');
    tick.type = 'button';
    tick.className = beat % beatsPerBar === 0 ? 'ruler-tick bar-tick' : 'ruler-tick';
    tick.textContent = beat % beatsPerBar === 0 ? String(bar) : String(beatInBar);
    tick.title = 'Compás ' + bar + ', pulso ' + beatInBar + ' · ir a este punto';
    tick.style.left = (beat * secPerBeat * PX_PER_SEC()) + 'px';
    tick.addEventListener('click', (e) => {
      e.stopPropagation();
      setPlayheadFromClick(beat * secPerBeat * PX_PER_SEC());
    });
    host.appendChild(tick);
  }
}
function renderClip(track, clip) {
  const el = document.createElement('div');
  el.className = 'clip' + (state.selectedClipId === clip.id ? ' selected' : '');
  el.style.left = (clip.startSec * PX_PER_SEC()) + 'px';
  el.style.width = (clip.lengthSec * PX_PER_SEC()) + 'px';
  el.style.background = `linear-gradient(180deg, ${track.color} 0%, ${shade(track.color, -25)} 100%)`;
  if(clip.fadeInSec)el.classList.add('clip-fade-in');if(clip.fadeOutSec)el.classList.add('clip-fade-out');
  el.dataset.clipId = clip.id;

  const label = document.createElement('div');
  label.className = 'clip-label';
  label.textContent = clip.name || 'Audio';
  el.appendChild(label);

  // Waveform drawing
  if (clip.audioBuffer) {
    if (!clip._peaks) clip._peaks = computePeaks(clip.audioBuffer, 120);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(20, Math.floor(clip.lengthSec * PX_PER_SEC()));
    canvas.height = 28;
    canvas.style.cssText = 'position:absolute;bottom:2px;left:0;right:0;width:100%;height:60%;';
    drawWaveform(canvas, clip._peaks, track.color);
    el.appendChild(canvas);
  }

  // Drag the clip to move it; edge handles trim audio non-destructively.
  const leftEdge=document.createElement('button');
  leftEdge.type='button';leftEdge.className='clip-edge clip-edge-left';
  leftEdge.setAttribute('aria-label','Recortar inicio del clip');leftEdge.title='Arrastrar para recortar inicio';
  const rightEdge=document.createElement('button');
  rightEdge.type='button';rightEdge.className='clip-edge clip-edge-right';
  rightEdge.setAttribute('aria-label','Recortar final del clip');rightEdge.title='Arrastrar para recortar final';
  if(clip.kind==='audio'&&clip.audioBuffer){el.append(leftEdge,rightEdge);}
  let drag=null;
  const beatStep=()=>{const beat=(60/state.bpm)*(4/(Number(state.timeSig?.[1])||4));return beat/4;};
  const snapTime=(value)=>state.snap?Math.round(value/beatStep())*beatStep():value;
  el.addEventListener('pointerdown',(e)=>{
    e.stopPropagation();
    const edge=e.target.closest('.clip-edge');
    const mode=edge?.classList.contains('clip-edge-left')?'trim-left':edge?'trim-right':'move';
    state.selectedClipId=clip.id;state.selectedTrackId=track.id;
    drag={mode,startX:e.clientX,originalStart:clip.startSec,originalLength:clip.lengthSec,originalOffset:Number(clip.sourceOffsetSec)||0,pointerId:e.pointerId,targetTrackId:track.id,moved:false};
    try{el.setPointerCapture(e.pointerId);}catch{}
  });
  el.addEventListener('pointermove',(e)=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const dx=e.clientX-drag.startX;
    if(Math.abs(dx)>4&&!drag.moved){drag.moved=true;pushHistory();el.classList.add('dragging');}
    if(!drag.moved)return;
    let delta=dx/PX_PER_SEC();
    if(drag.mode==='move'){
      let next=snapTime(drag.originalStart+delta);
      clip.startSec=Math.max(0,next);
      el.style.left=(clip.startSec*PX_PER_SEC())+'px';
      const under=document.elementFromPoint(e.clientX,e.clientY)?.closest('.track-lane');
      if(under?.dataset.id)drag.targetTrackId=under.dataset.id;
      return;
    }
    const minLength=.05;
    if(drag.mode==='trim-left'){
      delta=snapTime(drag.originalStart+delta)-drag.originalStart;
      const maxTrim=Math.max(0,drag.originalLength-minLength);
      const trim=Math.max(-drag.originalOffset,Math.min(maxTrim,delta));
      clip.startSec=drag.originalStart+trim;
      clip.sourceOffsetSec=drag.originalOffset+trim;
      clip.lengthSec=drag.originalLength-trim;
    }else{
      const proposed=snapTime(drag.originalStart+drag.originalLength+delta)-drag.originalStart;
      const maxLength=Math.max(minLength,clip.audioBuffer.duration-drag.originalOffset);
      clip.lengthSec=Math.max(minLength,Math.min(maxLength,proposed));
    }
    el.style.left=(clip.startSec*PX_PER_SEC())+'px';
    el.style.width=(clip.lengthSec*PX_PER_SEC())+'px';
  });
  const finishDrag=(e)=>{
    if(!drag||drag.pointerId!==e.pointerId)return;
    const finished=drag;drag=null;el.classList.remove('dragging');
    if(finished.moved){
      if(finished.mode==='move'){
        const destination=findTrack(finished.targetTrackId)||track;
        if(destination.id!==track.id){const source=findTrack(track.id);if(source)source.clips=source.clips.filter(c=>c.id!==clip.id);destination.clips.push(clip);state.selectedTrackId=destination.id;}
      }
      state.selectedClipId=clip.id;
      refreshAll();saveProject().catch(console.error);
      toast(finished.mode==='move'?'Clip movido':finished.mode==='trim-left'?'Inicio recortado':'Final recortado');
    }else{
      state.selectedTrackId=track.id;state.selectedClipId=clip.id;updateEditToolbar();showClipMenu(track,clip);
    }
  };
  el.addEventListener('pointerup',finishDrag);
  el.addEventListener('pointercancel',()=>{if(drag){clip.startSec=drag.originalStart;clip.lengthSec=drag.originalLength;clip.sourceOffsetSec=drag.originalOffset;drag=null;refreshAll();}el.classList.remove('dragging');});

  return el;
}

function showClipMenu(track, clip) {
  document.querySelector('.clip-menu-backdrop')?.remove();
  const backdrop = document.createElement('div');
  backdrop.className = 'clip-menu-backdrop';
  const panel = document.createElement('div');
  panel.className = 'clip-menu';
  const heading = document.createElement('strong');
  heading.textContent = clip.name || 'Audio clip';
  const actions = [
    ['✂','Cortar',()=>{pushHistory();clipClipboard={...clip};removeClip(track.id,clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Clip cortado');}],
    ['⧉','Copiar',()=>{clipClipboard={...clip};updateEditToolbar();toast('Clip copiado');}],
    ['▣','Pegar',()=>pasteClip(track)],
    ['⧠','Duplicar',()=>{pushHistory();const copy={...clip,id:newId('clip'),startSec:clip.startSec+clip.lengthSec,name:(clip.name||'Audio')+' copy'};track.clips.push(copy);state.selectedClipId=copy.id;refreshAll();saveProject();}],
    ['⫶','Dividir',()=>splitClip(track,clip)],
    ['◧','Fundido entrada',()=>setClipFade('fadeInSec')],
    ['◨','Fundido salida',()=>setClipFade('fadeOutSec')],
    ['↗','Normalizar',()=>normalizeSelectedClip()],
    ['⌫','Eliminar',()=>{pushHistory();removeClip(track.id,clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Clip eliminado');}],
    ['×','Cerrar',()=>{}],
  ];
  panel.appendChild(heading);
  const grid = document.createElement('div'); grid.className = 'clip-menu-actions';
  for (const [icon, label, action] of actions) {
    const button = document.createElement('button');
    button.type = 'button'; button.textContent = icon; button.title=label; button.setAttribute('aria-label',label);
    button.addEventListener('click', () => { backdrop.remove(); action(); });
    grid.appendChild(button);
  }
  panel.appendChild(grid);
  backdrop.appendChild(panel);
  backdrop.addEventListener('click', (e) => { if (e.target === backdrop) backdrop.remove(); });
  document.body.appendChild(backdrop);
}

function pasteClip(targetTrack) {
  if (!clipClipboard) return toast('Clipboard is empty');
  const destination = findTrack(state.selectedTrackId) || targetTrack || state.tracks[0];
  if (!destination) return toast('Create a track first');
  pushHistory();
  const copy = { ...clipClipboard, id: newId('clip'), startSec: state.playhead, name: (clipClipboard.name || 'Audio') + ' pasted' };
  destination.clips.push(copy);
  state.selectedTrackId = destination.id;
  state.selectedClipId = copy.id;
  refreshAll(); saveProject(); toast('Clip pasted');
}

function splitClip(track, clip) {
  const splitAt = state.playhead;
  const relative = splitAt - clip.startSec;
  if (relative <= 0.03 || relative >= clip.lengthSec - 0.03) return toast('Move playhead inside the clip');
  pushHistory();
  const originalLength = clip.lengthSec;
  const originalOffset = clip.sourceOffsetSec || 0;
  const right = {
    ...clip,
    id: newId('clip'),
    startSec: splitAt,
    lengthSec: originalLength - relative,
    sourceOffsetSec: originalOffset + relative,
    name: (clip.name || 'Audio') + ' (B)',
  };
  clip.lengthSec = relative;
  clip.name = (clip.name || 'Audio') + ' (A)';
  track.clips.push(right);
  state.selectedClipId = right.id;
  refreshAll(); saveProject(); toast('Clip split');
}

function drawWaveform(canvas, peaks, color) {
  const ctx2 = canvas.getContext('2d');
  const w = canvas.width, h = canvas.height;
  ctx2.clearRect(0, 0, w, h);
  ctx2.fillStyle = 'rgba(0,0,0,0.35)';
  const mid = h / 2;
  const step = w / peaks.length;
  for (let i = 0; i < peaks.length; i++) {
    const amp = peaks[i] * h * 0.9;
    ctx2.fillRect(i * step, mid - amp / 2, Math.max(1, step - 0.5), amp);
  }
}

function shade(color, percent) {
  // color is like "var(--track-1)". Pull from CSS var at runtime.
  try {
    const name = color.match(/--[\w-]+/)[0];
    const hex = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    if (!hex.startsWith('#')) return color;
    const num = parseInt(hex.slice(1), 16);
    let r = (num >> 16) + percent;
    let g = ((num >> 8) & 0xff) + percent;
    let b = (num & 0xff) + percent;
    r = Math.max(0, Math.min(255, r));
    g = Math.max(0, Math.min(255, g));
    b = Math.max(0, Math.min(255, b));
    return `rgb(${r},${g},${b})`;
  } catch { return color; }
}

function setPlayheadFromClick(x) {
  const sec = Math.max(0, x / PX_PER_SEC());
  state.playhead = sec;
  renderPlayhead(sec);
  onTransportTick(sec);
}

export function onTransportTick(sec) {
  renderPlayhead(sec);
  const el = document.getElementById('display-time');
  if (el) el.textContent = fmtTime(sec);
  const indicator = document.getElementById('beat-indicator');
  if (indicator) {
    const beatSec = (60 / state.bpm) * (4 / (Number(state.timeSig?.[1]) || 4));
    const phase = ((Math.max(0, sec) % beatSec) / beatSec);
    indicator.classList.toggle('lit', phase < 0.22);
    indicator.setAttribute('aria-label', 'Pulso ' + (Math.floor(sec / beatSec) + 1));
  }
}

export function renderPlayhead(sec) {
  const ph = document.getElementById('playhead');
  const scroll = document.getElementById('timeline-scroll');
  if (!ph || !scroll) return;
  ph.style.left = (sec * PX_PER_SEC()) + 'px';
  // auto-follow during playback
  if (state.isPlaying) {
    const x = sec * PX_PER_SEC();
    const viewLeft = scroll.scrollLeft;
    const viewRight = viewLeft + scroll.clientWidth;
    if (x < viewLeft + 40 || x > viewRight - 80) {
      scroll.scrollLeft = Math.max(0, x - scroll.clientWidth / 3);
    }
  }
}

export function renderPlayheadLine() { /* legacy alias */ }
export function editSelectedClip(action){
 const x=getSelectedClip();
 if(action==='paste'){pasteClip(findTrack(state.selectedTrackId));return;}
 if(!x)return toast('Selecciona una toma primero');
 const {track,clip}=x;
 if(action==='copy'){clipClipboard={...clip};updateEditToolbar();toast('Toma copiada');return;}
 if(action==='cut'){pushHistory();clipClipboard={...clip};removeClip(track.id,clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Toma cortada');return;}
 if(action==='duplicate'){pushHistory();const copy={...clip,id:newId('clip'),startSec:clip.startSec+clip.lengthSec,name:(clip.name||'Audio')+' copy'};track.clips.push(copy);state.selectedClipId=copy.id;refreshAll();saveProject();toast('Toma duplicada');return;}
 if(action==='split'){splitClip(track,clip);return;}
 if(action==='delete'){pushHistory();removeClip(track.id,clip.id);state.selectedClipId=null;refreshAll();saveProject();toast('Toma eliminada');return;}
 if(action==='fade-in'){setClipFade('fadeInSec');return;}
 if(action==='fade-out'){setClipFade('fadeOutSec');return;}
 if(action==='normalize'){normalizeSelectedClip();return;}
}
export async function exportSelectedTrack(){
 const track=findTrack(state.selectedTrackId);if(!track)return toast('Selecciona una pista');
 return exportTrack(track);
}
export async function exportTrack(track){
 const clips=(track.clips||[]).filter(c=>c.kind==='audio'&&c.audioBuffer);if(!clips.length)return toast('Esta pista no contiene audio exportable');
 try{
  const duration=Math.max(...clips.map(c=>c.startSec+c.lengthSec));const rate=clips[0].audioBuffer.sampleRate||44100;const length=Math.max(1,Math.ceil(duration*rate));
  const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;if(!Offline)throw new Error('Exportación offline no disponible en este navegador');
  const ctx=new Offline(2,length,rate);
  for(const clip of clips){const offset=Math.max(0,clip.sourceOffsetSec||0),playLength=Math.min(clip.lengthSec,clip.audioBuffer.duration-offset);if(playLength<=0)continue;const src=ctx.createBufferSource();src.buffer=clip.audioBuffer;const gain=ctx.createGain();const base=Math.pow(10,(Number(clip.gainDb)||0)/20)*Math.max(0,Math.min(2,Number(track.volume)||1));const fi=Math.min(Number(clip.fadeInSec)||0,playLength/2),fo=Math.min(Number(clip.fadeOutSec)||0,playLength/2);gain.gain.setValueAtTime(fi?0:base,clip.startSec);if(fi)gain.gain.linearRampToValueAtTime(base,clip.startSec+fi);if(fo){gain.gain.setValueAtTime(base,clip.startSec+playLength-fo);gain.gain.linearRampToValueAtTime(0,clip.startSec+playLength);}src.connect(gain);if(ctx.createStereoPanner){const pan=ctx.createStereoPanner();pan.pan.value=Math.max(-1,Math.min(1,Number(track.pan)||0));gain.connect(pan);pan.connect(ctx.destination);}else gain.connect(ctx.destination);src.start(clip.startSec,offset,playLength);}
  const rendered=await ctx.startRendering();const blob=encodeStereoWav(rendered);const safe=(track.name||'Track').replace(/[^a-z0-9_-]+/gi,'-').replace(/^-|-$/g,'')||'Track';const fileName='MUSICTOOL-'+safe+'.wav';await deliverAudioFile(blob,fileName);toast('Pista exportada · '+fileName);return true;
 }catch(e){console.error('Track export:',e);toast(e.message||'No se pudo exportar la pista');return false;}
}
function encodeStereoWav(buffer){
 const left=buffer.getChannelData(0),right=buffer.numberOfChannels>1?buffer.getChannelData(1):left;const out=new ArrayBuffer(44+left.length*4),v=new DataView(out);const str=(o,s)=>{for(let i=0;i<s.length;i++)v.setUint8(o+i,s.charCodeAt(i));};
 str(0,'RIFF');v.setUint32(4,36+left.length*4,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,2,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*4,true);v.setUint16(32,4,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,left.length*4,true);
 let o=44;for(let i=0;i<left.length;i++){for(const s of [left[i],right[i]]){const n=Math.max(-1,Math.min(1,s));v.setInt16(o,n<0?n*32768:n*32767,true);o+=2;}}return new Blob([out],{type:'audio/wav'});
}
async function deliverAudioFile(blob,name){
 const file=new File([blob],name,{type:'audio/wav'});if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:name});return;}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.style.display='none';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
