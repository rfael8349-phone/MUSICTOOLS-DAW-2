// V8.8 MIDI performance desk: record any Web MIDI controller into a reusable MIDI clip.
import { state, createTrack } from './state.js';
import { playInstrumentNote, stopInstrumentNote, resume } from './audio-engine.js';
import { saveProject } from './storage.js';
import { refreshAll } from './playlist.js';
import { toast } from './transport.js';
import { refreshMidiEditor } from './creative.js';
import { getNativeMidiBridge, connectNativeMidi, disconnectNativeMidi } from './native-midi-bridge.js';

const $=id=>document.getElementById(id);
const el=(tag,cls='',text='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text)n.textContent=text;return n;};
const banks=[
 ['piano','TECLAS · Piano de cola · sampleado'],['guitar','CUERDAS · Guitarra eléctrica · sampleada'],['acoustic','CUERDAS · Guitarra acústica · sampleada'],
 ['bass','CUERDAS · Bajo eléctrico · sampleado'],['synth','SINTES · Mono analógico'],['synth-poly','SINTES · Polifónico digital'],
 ['synth-brass','VIENTOS · Metales sintéticos'],['synth-woodwind','VIENTOS · Maderas sintéticas'],['synth-strings','CUERDAS · Ensemble sintético'],['synth-organ','TECLAS · Órgano electrónico'],['synth-bell','MALLET · Campanas y marimba'],['synth-choir','VOCES · Coro sintético'],
 ['drum','PERCUSIÓN · Batería GM'],['pad','OCTAPAD · Pads de percusión']
];
let access=null,nativeMode=false,host=null,recording=null,bank='piano',selectedInput='all',attached=new Map(),active=new Map(),lastClip=null,keyboardOctave=4,heldKeys=new Map();
const keyOf=(input,channel,pitch)=>input+':'+channel+':'+pitch;
function setStatus(message,good=false){const s=host?.querySelector('[data-midi-status]');if(s){s.textContent=message;s.classList.toggle('is-ready',good);}}
function midiInputs(){return nativeMode?[...attached.values()]:access?[...access.inputs.values()]:[];}
function detach(){for(const input of midiInputs())input.onmidimessage=null;attached.clear();}
function attachInputs(){
 if(!access&&!nativeMode)return;
 if(access){detach();for(const input of [...access.inputs.values()]){
  if(selectedInput!=='all'&&input.id!==selectedInput)continue;
  input.onmidimessage=event=>handleMessage(input,event);
  attached.set(input.id,input);
 }}else if(nativeMode&&selectedInput!=='all'){for(const [id,input] of [...attached])if(id!==selectedInput)attached.delete(id);}

 const count=attached.size;
 setStatus(count?count+' ENTRADA(S) MIDI LISTA(S)':'NO HAY CONTROLADORES MIDI DISPONIBLES',count>0);
 const select=host?.querySelector('[data-midi-input]');
 if(select){const old=select.value;select.replaceChildren();const all=el('option','','Todas las entradas');all.value='all';select.append(all);
  midiInputs().forEach((input,i)=>{const o=el('option','',input.name||input.manufacturer||('Controlador '+(i+1)));o.value=input.id;select.append(o);});
  select.value=[...select.options].some(o=>o.value===old)?old:selectedInput;
 }
}
function handleMessage(input,event){
 const data=event.data||event.detail?.data;if(!data||data.length<2)return;
 if(selectedInput!=='all'&&input.id!==selectedInput)return;
 const status=data[0],command=status&0xf0,channel=status&0x0f,pitch=data[1]&0x7f,value=(data[2]||0)&0x7f;
 const key=keyOf(input.id,channel,pitch);
 if(command===0x90&&value>0){
  resume();const velocity=value/127;
  const voiceBank=bank;playInstrumentNote(voiceBank,pitch,velocity);
  if(recording)active.set(key,{pitch,time:Math.max(0,(performance.now()-recording.started)/1000),velocity,channel,source:input.name||input.id,instrument:voiceBank});
 }else if(command===0x80||(command===0x90&&value===0)){
  const note=active.get(key);if(note?.instrument)stopInstrumentNote(pitch,note.instrument);else stopInstrumentNote(pitch,bank);
  if(note&&recording){note.duration=Math.max(.035,(performance.now()-recording.started)/1000-note.time);recording.notes.push(note);}
  active.delete(key);
 }else if(command===0xb0&&pitch===64){
  // Sustain pedal is respected by the source instrument when available; note timing stays MIDI note-on/off based.
 }
}
function renderTouchInstrument(){
 const area=host?.querySelector('[data-touch-instrument]');if(!area)return;area.replaceChildren();
 const heading=el('div','midi-touch-heading');heading.append(el('strong','','INSTRUMENTO VIRTUAL'),el('span','',bank.toUpperCase()));area.append(heading);
 const controls=el('div','midi-octave-controls');
 const down=el('button','btn','−');down.type='button';down.onclick=()=>{keyboardOctave=Math.max(1,keyboardOctave-1);renderTouchInstrument();};
 const label=el('span','','OCTAVA '+keyboardOctave);
 const up=el('button','btn','＋');up.type='button';up.onclick=()=>{keyboardOctave=Math.min(7,keyboardOctave+1);renderTouchInstrument();};
 controls.append(down,label,up);area.append(controls);
 const grid=el('div',bank==='drum'||bank==='pad'?'midi-touch-pads':'midi-touch-keys');
 const names=['DO','DO♯','RE','RE♯','MI','FA','FA♯','SOL','SOL♯','LA','LA♯','SI'];
 const count=bank==='drum'||bank==='pad'?16:24;
 for(let i=0;i<count;i++){
  const pitch=bank==='drum'||bank==='pad'?36+i:(keyboardOctave+1)*12+i;
  const black=!(bank==='drum'||bank==='pad')&&[1,3,6,8,10].includes(pitch%12);
  const key=el('button',bank==='drum'||bank==='pad'?'midi-touch-pad':'midi-touch-key'+(black?' black':''),bank==='drum'||bank==='pad'?['KICK','SNARE','CLOSED HH','OPEN HH','TOM 1','TOM 2','TOM 3','CRASH','RIDE','CLAP','PERC 1','PERC 2','PERC 3','PERC 4','PERC 5','PERC 6'][i]:names[pitch%12]);
  key.type='button';key.setAttribute('aria-label',(bank==='drum'||bank==='pad'?'Pad ':'Nota ')+pitch);
  const token='touch:'+pitch;
  const on=e=>{e.preventDefault();if(heldKeys.has(token))return;resume();heldKeys.set(token,key);key.classList.add('pressed');const velocity=(bank==='drum'||bank==='pad') ? .88 : .76;playInstrumentNote(bank,pitch,velocity);if(recording)active.set(token,{pitch,time:Math.max(0,(performance.now()-recording.started)/1000),velocity,channel:0,source:'Touch',instrument:bank});};
  const off=e=>{if(e)e.preventDefault();if(!heldKeys.has(token))return;heldKeys.delete(token);key.classList.remove('pressed');stopInstrumentNote(pitch,bank,state.selectedTrackId);const note=active.get(token);if(note&&recording){note.duration=Math.max(.035,(performance.now()-recording.started)/1000-note.time);recording.notes.push(note);}active.delete(token);};
  key.addEventListener('pointerdown',on);key.addEventListener('pointerup',off);key.addEventListener('pointercancel',off);key.addEventListener('lostpointercapture',off);
  key.addEventListener('pointerdown',e=>{try{key.setPointerCapture(e.pointerId);}catch{}});
  grid.append(key);
 }
 area.append(grid);
}
function makeTrack(){
 let track=state.tracks.find(t=>t.id===state.selectedTrackId&&t.kind==='midi');
 if(!track)track=createTrack('midi',bank==='drum'?'Batería MIDI':'Instrumento MIDI');
 track.instrumentRole=bank==='drum'||bank==='pad'?'drums':'instrument';track.instrument=bank;
 state.selectedTrackId=track.id;
 return track;
}
async function stopRecording(){
 if(!recording)return;
 const capture=recording;recording=null;
 for(const [key,note] of active){note.duration=Math.max(.06,(performance.now()-capture.started)/1000-note.time);capture.notes.push(note);}
 active.clear();
 if(!capture.notes.length){setStatus('NO SE CAPTURARON NOTAS');toast('No se recibieron notas MIDI');return;}
 const end=Math.max(.1,...capture.notes.map(n=>n.time+(n.duration||.1)));
 const clip={id:'midi_'+Date.now().toString(36),kind:'midi',startSec:capture.startSec,lengthSec:Math.max(.25,end),name:'Interpretación MIDI · '+bank,instrument:bank,notes:capture.notes};
 const track=state.tracks.find(t=>t.id===capture.trackId);
 if(!track){toast('No se encontró la pista MIDI');return;}
 track.clips.push(clip);lastClip=clip;await saveProject();refreshAll();refreshMidiEditor();
 setStatus('INTERPRETACIÓN GUARDADA · '+capture.notes.length+' NOTAS',true);
 toast('Interpretación MIDI guardada · '+capture.notes.length+' notas');
}
export function mountMidiPerformanceDesk(target){
 host=target;if(!host)return;host.replaceChildren();
 const card=el('section','recording-card midi-performance-card');
 const heading=el('div','midi-desk-heading');heading.append(el('span','recording-eyebrow','MUSICTOOL · MIDI PERFORMANCE'),el('h3','','02 · INTERPRETACIÓN MIDI'));
 const status=el('div','midi-device-status','WEB MIDI SIN CONECTAR');status.dataset.midiStatus='';heading.append(status);card.append(heading);
 const controls=el('div','midi-desk-controls');
 const inputWrap=el('label','recording-field');inputWrap.append(el('span','','CONTROLADOR MIDI'));
 const input=el('select','studio-select');input.dataset.midiInput='';const all=el('option','','Todas las entradas');all.value='all';input.append(all);input.onchange=()=>{selectedInput=input.value;attachInputs();};inputWrap.append(input);
 const bankWrap=el('label','recording-field');bankWrap.append(el('span','','INSTRUMENTO / FAMILIA'));
 const bankSelect=el('select','studio-select');banks.forEach(([v,label])=>{const o=el('option','',label);o.value=v;bankSelect.append(o);});bankSelect.value=bank;
 bankSelect.onchange=()=>{for(const token of heldKeys.keys()){const pitch=Number(token.split(':')[1]);stopInstrumentNote(pitch,bank,state.selectedTrackId);const note=active.get(token);if(note&&recording){note.duration=Math.max(.035,(performance.now()-recording.started)/1000-note.time);recording.notes.push(note);}active.delete(token);}heldKeys.clear();bank=bankSelect.value;const t=state.tracks.find(x=>x.id===state.selectedTrackId&&x.kind==='midi');if(t){t.instrumentRole=bank==='drum'||bank==='pad'?'drums':'instrument';t.instrument=bank;}renderTouchInstrument();};
 bankWrap.append(bankSelect);controls.append(inputWrap,bankWrap);card.append(controls);
 const actions=el('div','midi-desk-actions');
 const connect=el('button','btn accent','↗ CONECTAR MIDI');connect.type='button';connect.onclick=async()=>{
  if(access||nativeMode){detach();if(nativeMode)await disconnectNativeMidi().catch(()=>{});nativeMode=false;access=null;connect.textContent='↗ CONECTAR MIDI';setStatus('MIDI DESCONECTADO');return;}
  const nativeBridge=getNativeMidiBridge();
  if(nativeBridge){try{const result=await connectNativeMidi({onMessage:message=>{const input={id:message.inputId||'native-midi',name:message.inputName||'Native MIDI'};handleMessage(input,{data:message.data});},onStateChange:change=>{attached=new Map((change.inputs||[]).map(input=>[input.id,input]));attachInputs();}});nativeMode=true;attached=new Map((result.inputs||[]).map(input=>[input.id,input]));attachInputs();connect.textContent='DESCONECTAR MIDI';toast('MIDI nativo conectado');return;}catch(error){setStatus('ERROR EN MIDI NATIVO');toast(error.message||'No se pudo conectar MIDI nativo');return;}}
  if(!navigator.requestMIDIAccess){setStatus('ESTE NAVEGADOR NO OFRECE WEB MIDI');toast('Web MIDI no está disponible aquí. En iPhone Safari puede requerirse una app nativa o un navegador compatible.');return;}
  try{access=await navigator.requestMIDIAccess({sysex:false});access.onstatechange=()=>attachInputs();attachInputs();connect.textContent='DESconectar MIDI';toast('Sistema MIDI preparado');}
  catch(error){setStatus('PERMISO MIDI DENEGADO');toast(error.message||'No se pudo acceder a MIDI');}
 };
 const rec=el('button','record-main-button','●  GRABAR INTERPRETACIÓN');rec.type='button';rec.onclick=async()=>{
  if(recording){await stopRecording();rec.textContent='●  GRABAR INTERPRETACIÓN';rec.classList.remove('is-recording');return;}
  const track=makeTrack();recording={trackId:track.id,started:performance.now(),startSec:Math.max(0,state.playhead),notes:[]};active.clear();
  rec.textContent='■  FINALIZAR MIDI';rec.classList.add('is-recording');setStatus(attached.size?'GRABANDO MIDI · '+track.name:'GRABANDO TECLADO TÁCTIL · '+track.name,true);toast(attached.size?'Grabación MIDI iniciada · toca tu controlador':'Grabación MIDI táctil iniciada · toca el instrumento virtual');
 };
 const stop=el('button','btn','■ DETENER');stop.type='button';stop.onclick=async()=>{if(recording){await stopRecording();rec.textContent='●  GRABAR INTERPRETACIÓN';rec.classList.remove('is-recording');}};
 actions.append(connect,rec,stop);card.append(actions);
 const note=el('p','recording-note','La entrada MIDI conserva cada nota, canal, velocidad y duración. Los acordes y arpegios se capturan nota por nota; después puedes cambiar el banco sin repetir la interpretación. Las e-drums que transmiten MIDI se pueden grabar con el banco de batería GM.');
 card.append(note);
 const touch=el('section','midi-touch-instrument');touch.dataset.touchInstrument='';card.append(touch);
 const footer=el('div','midi-desk-footer');footer.append(el('span','','MIDI IN · NOTE ON/OFF · VELOCITY · MULTICANAL'),el('span','','AUDIO USB ≠ MIDI'));card.append(footer);
 host.append(card);renderTouchInstrument();
}
