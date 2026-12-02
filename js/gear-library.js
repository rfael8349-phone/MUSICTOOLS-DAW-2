// MUSICTOOL original Gear Library — original names, DSP recipes and playable MIDI instruments.
import { state } from './state.js';
import { updateChannel, playInstrumentNote, stopInstrumentNote, resume } from './audio-engine.js';
import { saveProject } from './storage.js';
import { toast } from './transport.js';
import { preloadInstrumentSamples } from './audio-engine.js';
import { mountUserLibrary } from './user-library.js';

const $ = id => document.getElementById(id);
const el = (tag, cls='', value='') => { const n=document.createElement(tag); if(cls)n.className=cls; if(value!==undefined)n.textContent=value; return n; };

const catalog = [
 {id:'amber-combo',name:'Amber 30 Combo',category:'amplifiers',era:'70s warmth',description:'Combo valvular imaginario, compresión suave y medios redondos.',type:'amp-cab',model:'amber',drive:1.7,tone:0.54,mix:0.78,tags:['vintage','blues','rock']},
 {id:'brit-stack',name:'Ironwall Stack',category:'amplifiers',era:'80s rock',description:'Stack de alta ganancia con ataque firme y graves controlados.',type:'amp-cab',model:'stack',drive:4.2,tone:0.68,mix:0.86,tags:['80s','hard rock','metal']},
 {id:'silver-clean',name:'Silver Clean 2x12',category:'amplifiers',era:'clean studio',description:'Limpio amplio, brillo moderado y headroom para pedales.',type:'amp-cab',model:'clean',drive:0.8,tone:0.72,mix:0.72,tags:['clean','chorus','pop']},
 {id:'dust-fuzz',name:'Dust Fuzz',category:'pedals',era:'garage / 60s',description:'Fuzz áspero con saturación densa y sustain.',type:'distortion',model:'fuzz',drive:6.5,tone:0.48,mix:0.5,tags:['fuzz','garage','psychedelic']},
 {id:'warm-drive',name:'Warm Drive',category:'pedals',era:'classic overdrive',description:'Realce armónico moderado para empujar un amplificador.',type:'overdrive',model:'warm',drive:2.4,tone:0.62,mix:0.42,tags:['overdrive','blues','classic']},
 {id:'analog-echo',name:'Analog Echo 280',category:'pedals',era:'70s / 80s',description:'Eco corto con repetición cálida y feedback contenido.',type:'delay',model:'analog',mix:0.28,tags:['echo','dub','post-punk']},
 {id:'spring-room',name:'Spring Tank',category:'pedals',era:'60s surf',description:'Reverb de muelles simulada, brillante y con cola corta.',type:'spring-reverb',model:'spring',mix:0.28,tags:['spring','surf','vintage']},
 {id:'plate-hall',name:'Silver Plate Hall',category:'studio',era:'70s studio',description:'Reverb densa tipo placa para voces, cajas y guitarras.',type:'reverb',model:'plate',mix:0.22,tags:['plate','vocal','snare']},
 {id:'tape-machine',name:'Tape Machine 15',category:'studio',era:'70s / 80s',description:'Saturación de cinta, redondeo de agudos y compresión armónica.',type:'tape',model:'tape15',mix:0.34,tags:['tape','warm','lo-fi']},
 {id:'console-bus',name:'Console Bus A',category:'studio',era:'classic console',description:'Color sutil de bus analógico para cohesionar una mezcla.',type:'console-sat',model:'busA',mix:0.18,tags:['bus','mix','console']},
 {id:'wide-chorus',name:'Wide Chorus',category:'pedals',era:'80s stereo',description:'Modulación lenta y ancha para guitarras, teclas y voces.',type:'chorus',model:'wide',mix:0.3,tags:['80s','stereo','modulation']},
 {id:'cab-4x12',name:'Cabinet 4x12 Dark',category:'cabinets',era:'rock cabinet',description:'Pantalla virtual con recorte de graves y agudos ásperos.',type:'amp-cab',model:'cab-dark',drive:1.0,tone:0.44,mix:0.9,tags:['4x12','dark','rock']},
 {id:'cab-open',name:'Cabinet Open 2x12',category:'cabinets',era:'open back',description:'Pantalla abierta con respuesta más aireada.',type:'amp-cab',model:'cab-open',drive:1.0,tone:0.76,mix:0.9,tags:['2x12','open','clean']},
 {id:'synth-mono',name:'Mono Voltage',category:'synths',instrument:'synth-mono',era:'70s analog',description:'Sintetizador monofónico cálido, ideal para bajos y leads.',tags:['mono','bass','lead']},
 {id:'synth-poly',name:'Glass Poly',category:'synths',instrument:'synth-poly',era:'80s digital',description:'Timbre brillante para pads, campanas y capas retro.',tags:['poly','80s','pad']},
 {id:'piano-grand',name:'Studio Grand',category:'instruments',instrument:'piano',era:'acoustic',description:'Piano muestreado para arreglos, baladas y capas.',tags:['piano','acoustic']},
 {id:'guitar-clean',name:'Electric Clean',category:'instruments',instrument:'guitar',era:'sampled',description:'Guitarra eléctrica limpia muestreada.',tags:['guitar','clean']},
 {id:'steel-acoustic',name:'Steel Acoustic',category:'instruments',instrument:'acoustic',era:'sampled',description:'Guitarra acústica de cuerdas metálicas muestreada.',tags:['acoustic','strum']},
 {id:'electric-bass',name:'Finger Bass',category:'instruments',instrument:'bass',era:'sampled',description:'Bajo eléctrico muestreado para líneas graves.',tags:['bass','finger']},
 {id:'brass-section',name:'Brass Section',category:'winds',instrument:'synth-brass',era:'virtual',description:'Sección de metales sintética para ataques y acordes potentes.',tags:['trumpet','trombone','brass']},
 {id:'woodwind-section',name:'Woodwind Ensemble',category:'winds',instrument:'synth-woodwind',era:'virtual',description:'Color de maderas sintético para melodías y capas suaves.',tags:['flute','clarinet','woodwind']},
 {id:'string-ensemble',name:'String Ensemble',category:'strings',instrument:'synth-strings',era:'virtual',description:'Ensemble de cuerdas sintético para colchones y arreglos.',tags:['strings','ensemble','orchestral']},
 {id:'organ-console',name:'Organ Console',category:'keys',instrument:'synth-organ',era:'virtual',description:'Órgano electrónico armónico para acordes sostenidos.',tags:['organ','keys']},
 {id:'bell-mallets',name:'Bell & Mallets',category:'keys',instrument:'synth-bell',era:'virtual',description:'Campanas sintéticas de ataque brillante y caída larga.',tags:['bell','marimba','mallet']},
 {id:'choir-layer',name:'Choir Layer',category:'voices',instrument:'synth-choir',era:'virtual',description:'Capa coral sintética para texturas y armonías.',tags:['choir','voice','pad']},
 {id:'gm-drum-kit',name:'GM Drum Kit',category:'percussion',instrument:'drum',era:'sampled',description:'Kit de batería MIDI con muestras por nota.',tags:['drums','gm','kit']},
 {id:'octapad-bank',name:'Octapad Bank',category:'percussion',instrument:'pad',era:'sampled',description:'Banco de percusión para pads electrónicos y disparo MIDI.',tags:['octapad','pads','percussion']}
];
const categories=[['all','Todo'],['amplifiers','Amplificadores'],['cabinets','Pantallas'],['pedals','Pedales'],['studio','Estudio'],['synths','Sintetizadores'],['instruments','Cuerdas y piano'],['keys','Teclas'],['winds','Vientos'],['strings','Cuerdas orquestales'],['percussion','Percusión'],['voices','Voces']];
let activeCategory='all', activeInstrument='synth-mono', midiAccess=null, held=new Set(), octave=3;

function selectedTrack(){return state.tracks.find(t=>t.id===state.selectedTrackId)||state.tracks[0]||null;}
function save(track){if(track)updateChannel(track);saveProject().catch(console.error);}
function effectFor(item){return {type:item.type,model:item.model||item.id,enabled:true,mix:item.mix??.3,drive:item.drive??1,tone:item.tone??.6,gearId:item.id};}
function addToTrack(item){
 const track=selectedTrack();if(!track){toast('Crea o selecciona una pista primero');return;}
 track.effects ||= [];
 const existing=track.effects.find(f=>f.gearId===item.id);
 if(existing){existing.enabled=!existing.enabled;toast(item.name+(existing.enabled?' activado':' desactivado'));}
 else {track.effects.push(effectFor(item));toast(item.name+' añadido a '+track.name);}
 save(track);
}
function setInstrument(item){
 if(!item.instrument)return;
 activeInstrument=item.instrument;
 document.querySelectorAll('.gear-instrument-card').forEach(n=>n.classList.toggle('selected',n.dataset.instrument===activeInstrument));
 const label=$('gear-active-instrument');if(label)label.textContent=item.name+' · '+item.description;
}
function renderKeyboard(host){
 host.replaceChildren();
 const label=el('div','gear-keyboard-title','TECLADO VIRTUAL · '+activeInstrument.toUpperCase());
 const row=el('div','gear-octave-controls');
 const down=el('button','gear-small-btn','−');down.onclick=()=>{octave=Math.max(1,octave-1);renderKeyboard(host);};
 const up=el('button','gear-small-btn','+');up.onclick=()=>{octave=Math.min(7,octave+1);renderKeyboard(host);};
 row.append(label,down,el('span','gear-octave-label','OCT '+octave),up);host.append(row);
 const keys=el('div','gear-keys');
 const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
 for(let i=0;i<24;i++){
  const pitch=(octave+1)*12+i,black=[1,3,6,8,10].includes(pitch%12);
  const key=el('button','gear-key'+(black?' black':''),names[pitch%12]);key.type='button';key.setAttribute('aria-label','Nota '+names[pitch%12]);
  const id='touch-'+pitch;
  const on=e=>{e.preventDefault();resume();if(held.has(id))return;held.add(id);playInstrumentNote(activeInstrument,pitch,.78);key.classList.add('pressed');};
  const off=()=>{if(!held.has(id))return;held.delete(id);stopInstrumentNote(pitch,activeInstrument,state.selectedTrackId);key.classList.remove('pressed');};
  key.addEventListener('pointerdown',on);key.addEventListener('pointerup',off);key.addEventListener('pointercancel',off);key.addEventListener('pointerleave',off);
  keys.append(key);
 }
 host.append(keys);
}
async function toggleMidi(button,status){
 if(midiAccess){midiAccess.inputs.forEach(input=>input.onmidimessage=null);midiAccess=null;button.textContent='CONECTAR MIDI';status.textContent='Controlador desconectado.';return;}
 if(!navigator.requestMIDIAccess){status.textContent='Este navegador no ofrece Web MIDI. Puedes tocar con el teclado virtual; el MIDI se habilitará en los contenedores nativos compatibles.';return;}
 try{
  midiAccess=await navigator.requestMIDIAccess();
  const attach=input=>{input.onmidimessage=event=>{const [s,n,v]=event.data,cmd=s&0xf0;if(cmd===0x90&&v>0){resume();playInstrumentNote(activeInstrument,n,v/127);}else if(cmd===0x80||(cmd===0x90&&v===0))stopInstrumentNote(n,activeInstrument,state.selectedTrackId);};};
  midiAccess.inputs.forEach(attach);midiAccess.onstatechange=()=>midiAccess.inputs.forEach(attach);
  button.textContent='DESCONECTAR MIDI';status.textContent='MIDI conectado · '+midiAccess.inputs.size+' entrada(s). Toca tu controlador.';
 }catch(error){status.textContent='No se pudo acceder al MIDI: '+(error.message||'permiso denegado');}
}
function renderCatalog(host){
 const tabs=el('div','gear-category-tabs');
 categories.forEach(([id,label])=>{const b=el('button','gear-category'+(activeCategory===id?' active':''),label);b.type='button';b.onclick=()=>{activeCategory=id;renderCatalog(host);};tabs.append(b);});
 host.append(tabs);
 const grid=el('div','gear-card-grid');
 catalog.filter(item=>activeCategory==='all'||item.category===activeCategory).forEach(item=>{
  const card=el('article','gear-card');
  const top=el('div','gear-card-top');top.append(el('span','gear-category-tag',item.category.toUpperCase()),el('span','gear-era',item.era));
  card.append(top,el('h3','',item.name),el('p','gear-description',item.description));
  const tags=el('div','gear-tags');item.tags.forEach(tag=>tags.append(el('span','',tag)));card.append(tags);
  if(item.instrument){
   const b=el('button','gear-action','USAR INSTRUMENTO');b.type='button';b.dataset.instrument=item.instrument;b.onclick=()=>{setInstrument(item);const keyboard=$('gear-keyboard-host');if(keyboard)renderKeyboard(keyboard);};card.append(b);
  }else{
   const track=selectedTrack();const active=track?.effects?.some(f=>f.gearId===item.id&&f.enabled);
   const b=el('button','gear-action'+(active?' installed':''),active?'DESACTIVAR EN PISTA':'AÑADIR A PISTA');b.type='button';b.onclick=()=>{addToTrack(item);renderCatalog(host);};
   card.append(b);
  }
  grid.append(card);
 });
 host.append(grid);
}
export function mountGearLibrary(){
 const host=$('view-gear');if(!host||host.dataset.mounted)return;host.dataset.mounted='1';
 const shell=el('div','gear-library');
 const hero=el('header','gear-hero');hero.append(el('div','gear-kicker','MUSICTOOL · VIRTUAL HARDWARE'),el('h2','','GEAR LIBRARY'),el('p','','Equipos originales inspirados en técnicas y épocas de estudio. Cada módulo usa procesamiento de audio real; no son réplicas de marcas comerciales.'));
 const libraryActions=el('div','gear-library-actions');
 const downloadBank=el('button','btn accent','⇩ DESCARGAR BANCO BASE');
 downloadBank.type='button';downloadBank.onclick=async()=>{downloadBank.disabled=true;downloadBank.textContent='DESCARGANDO MUESTRAS…';try{const result=await preloadInstrumentSamples();if(result.error||!result.ready){downloadBank.textContent='REINTENTAR DESCARGA';toast('La descarga del banco no se completó');}else{downloadBank.textContent='BANCO DESCARGADO · '+result.ready+'/'+result.total;toast('Banco base preparado para uso sin conexión: '+result.ready+'/'+result.total);}}catch(error){downloadBank.textContent='REINTENTAR DESCARGA';toast('No se pudo descargar el banco de muestras');}finally{downloadBank.disabled=false;}};
 const libraryNote=el('span','gear-midi-status','Descarga manual · se guarda en la caché del dispositivo');
 libraryActions.append(downloadBank,libraryNote);
 const userLibraryHost=el('div','user-library-host');mountUserLibrary(userLibraryHost);
 const trackRow=el('div','gear-track-row');const trackLabel=el('label','gear-track-label','PISTA DE DESTINO');
 const trackSelect=el('select','studio-select');trackSelect.setAttribute('aria-label','Pista donde insertar el equipo');
 const refreshTracks=()=>{trackSelect.replaceChildren();state.tracks.forEach(t=>{const o=el('option','',t.name);o.value=t.id;trackSelect.append(o);});trackSelect.value=state.selectedTrackId||state.tracks[0]?.id||'';};
 refreshTracks();trackSelect.onchange=()=>{state.selectedTrackId=trackSelect.value;};
 trackLabel.append(trackSelect);trackRow.append(trackLabel);
 const hint=el('p','gear-hint','Selecciona un equipo para insertarlo en la cadena de la pista. Los cambios se guardan en el proyecto y se procesan en tiempo real.');
 const instrumentBox=el('section','gear-instrument-box');instrumentBox.append(el('h3','','INSTRUMENTOS TOCABLES'));
 const instrumentGrid=el('div','gear-instrument-grid');
 catalog.filter(x=>x.instrument).forEach(item=>{const b=el('button','gear-instrument-card'+(item.instrument===activeInstrument?' selected':''));b.type='button';b.dataset.instrument=item.instrument;b.append(el('strong','',item.name),el('span','',item.description));b.onclick=()=>{setInstrument(item);renderKeyboard(keyboardHost);};instrumentGrid.append(b);});
 instrumentBox.append(instrumentGrid);
 const active=el('p','gear-active-instrument','Mono Voltage · '+catalog.find(x=>x.instrument===activeInstrument)?.description);active.id='gear-active-instrument';
 const midiRow=el('div','gear-midi-row');const midiButton=el('button','gear-action','CONECTAR MIDI');midiButton.type='button';const midiStatus=el('span','gear-midi-status','Puedes usar el teclado virtual sin controlador externo.');midiButton.onclick=()=>toggleMidi(midiButton,midiStatus);midiRow.append(midiButton,midiStatus);
 const keyboardHost=el('div','gear-keyboard-host');renderKeyboard(keyboardHost);
 instrumentBox.append(active,midiRow,keyboardHost);
 const catalogHost=el('div','gear-catalog-host');renderCatalog(catalogHost);
 shell.append(hero,libraryActions,userLibraryHost,trackRow,hint,instrumentBox,el('h3','gear-section-title','RACK DE EQUIPOS'),catalogHost);host.append(shell);
}
