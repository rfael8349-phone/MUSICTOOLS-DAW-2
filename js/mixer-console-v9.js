// MUSICTOOL V9 — vertical hardware-style channel console. Existing engine and project state remain authoritative.
import { state, createTrack } from './state.js';
import { updateChannel, setMasterVolume, getChannelLevel } from './audio-engine.js';
import { requestMic, listAudioInputs } from './recorder.js';
import { saveProject } from './storage.js';
import { toast } from './transport.js';
const $=id=>document.getElementById(id);
const el=(tag,cls='',txt='')=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n;};
let meterTimer=null;
const roles=[['guitar','GUITARRA'],['voice','VOZ'],['bass','BAJO'],['drum-mic','MIC BATERÍA'],['keyboard','TECLADO'],['line','LÍNEA'],['aux','AUX']];
function persist(){saveProject().catch(console.error);}
function vibrate(){try{if(navigator.vibrate)navigator.vibrate(8);}catch{}}
function roleName(track){return roles.find(x=>x[0]===(track.inputRole||'guitar'))?.[1]||'AUDIO';}
function control(label,min,max,step,value,apply,unit=''){
 const wrap=el('label','v9-mix-control');wrap.append(el('span','',label));
 const row=el('div','v9-mix-control-row'),input=el('input');input.type='range';input.min=min;input.max=max;input.step=step;input.value=value;
 const out=el('output','',Number(value).toFixed(step<1?1:0)+unit);
 input.addEventListener('input',()=>{const v=Number(input.value);out.textContent=v.toFixed(step<1?1:0)+unit;apply(v);vibrate();});
 input.addEventListener('change',persist);row.append(input,out);wrap.append(row);return wrap;
}
function makeDrawer(track){
 track.eq ||= {low:0,lowMid:0,mid:0,highMid:0,high:0};track.effects ||= [];track.compressor ||= {enabled:false,threshold:-18,ratio:3};track.inputGainDb ??= 0;track.volume ??= 1;track.pan ??= 0;
 const drawer=el('section','v9-channel-drawer');drawer.setAttribute('aria-label','Configuración de '+track.name);
 const head=el('header','v9-drawer-head');head.append(el('strong','','CONFIGURACIÓN · '+track.name));
 const close=el('button','v9-window-close','×');close.type='button';close.setAttribute('aria-label','Cerrar configuración');close.onclick=()=>drawer.remove();head.append(close);drawer.append(head);
 const grid=el('div','v9-drawer-grid');
 const inputBox=el('section','v9-input-map');inputBox.append(el('strong','','ASIGNACIÓN DE ENTRADA'));
 const device=el('select','v9-role-select');device.setAttribute('aria-label','Entrada física asignada');const defaultOption=el('option','','Entrada predeterminada');defaultOption.value='';device.append(defaultOption);device.value=track.inputDeviceId||'';
 device.onchange=()=>{track.inputDeviceId=device.value||null;persist();};
 const refresh=el('button','v9-kit-button','DETECTAR MICRÓFONOS / ENTRADAS');refresh.type='button';refresh.onclick=async()=>{try{await requestMic(track.inputDeviceId||null);const inputs=await listAudioInputs();device.replaceChildren(defaultOption);inputs.forEach((d,i)=>{const o=el('option','',d.label||('Entrada '+(i+1)));o.value=d.deviceId;device.append(o);});device.value=track.inputDeviceId||'';toast('Entradas disponibles: '+inputs.length);}catch(e){toast(e.message||'No se pudieron consultar las entradas');}};
 inputBox.append(device,refresh);drawer.append(inputBox);
 grid.append(control('GANANCIA DE ENTRADA',-24,24,.5,track.inputGainDb??0,v=>{track.inputGainDb=v;updateChannel(track);},' dB'));
 grid.append(control('PANORÁMICA',-1,1,.01,track.pan??0,v=>{track.pan=v;updateChannel(track);}));
 for(const [key,label] of [['low','GRAVES · 80 Hz'],['lowMid','MEDIOS-GRAVES · 250 Hz'],['mid','MEDIOS · 1 kHz'],['highMid','MEDIOS-AGUDOS · 4 kHz'],['high','AGUDOS · 10 kHz']])grid.append(control(label,-18,18,.5,track.eq?.[key]??0,v=>{track.eq[key]=v;updateChannel(track);},' dB'));
 const comp=el('label','v9-check');const check=el('input');check.type='checkbox';check.checked=!!track.compressor?.enabled;check.onchange=()=>{track.compressor.enabled=check.checked;updateChannel(track);persist();};comp.append(check,el('span','','COMPRESOR'));grid.append(comp);
 drawer.append(grid);return drawer;
}
function makeStrip(track){
 const strip=el('article','v9-channel-strip');strip.dataset.trackId=track.id;
 const top=el('header','v9-strip-head');const title=el('strong','',track.name);const type=el('small','',roleName(track));top.append(title,type);
 const meter=el('div','v9-strip-meter');meter.append(el('i',''));strip.append(top,meter);
 const area=el('div','v9-fader-area'),fader=el('input','v9-vertical-fader');fader.type='range';fader.min='0';fader.max='1.5';fader.step='.01';fader.value=String(track.volume??1);fader.setAttribute('aria-label','Volumen '+track.name);
 const scale=el('div','v9-fader-scale');scale.append(el('span','','+6'),el('span','','0'),el('span','','−∞'));
 const value=el('output','v9-fader-value',Math.round((track.volume??1)*100)+'%');
 fader.addEventListener('input',()=>{track.volume=Number(fader.value);value.textContent=Math.round(track.volume*100)+'%';updateChannel(track);vibrate();});
 fader.addEventListener('change',persist);area.append(scale,fader,value);strip.append(area);
 const buttons=el('div','v9-channel-buttons');
 for(const [key,label] of [['mute','M'],['solo','S'],['armed','REC']]){
  const b=el('button','v9-channel-button'+(track[key]?' active':''),label);b.type='button';b.setAttribute('aria-pressed',String(!!track[key]));
  b.onclick=()=>{track[key]=!track[key];b.classList.toggle('active',track[key]);b.setAttribute('aria-pressed',String(track[key]));if(key==='mute'||key==='solo')updateChannel(track);persist();vibrate();};buttons.append(b);
 }
 const cfg=el('button','v9-channel-config','⚙');cfg.type='button';cfg.title='Configuración del canal';cfg.onclick=()=>{const old=strip.querySelector('.v9-channel-drawer');if(old)old.remove();else strip.append(makeDrawer(track));};buttons.append(cfg);strip.append(buttons);
 const role=el('select','v9-role-select');role.setAttribute('aria-label','Tipo de canal');roles.forEach(([id,label])=>{const o=el('option','',label);o.value=id;role.append(o);});role.value=track.inputRole||((/guitar/i.test(track.name))?'guitar':'line');
 role.onchange=()=>{track.inputRole=role.value;type.textContent=roleName(track);persist();};strip.append(role);
 return strip;
}
function addChannel(role,name){const t=createTrack('audio',name);t.inputRole=role;t.channelType='audio';t.volume=1;t.pan=0;t.mute=false;t.solo=false;t.armed=false;updateChannel(t);renderMixerV9();persist();}
function addAcousticDrumKit(){
 const kit='drumkit_'+Date.now().toString(36);
 ['Bombo · IN','Bombo · OUT','Caja · TOP','Caja · BOTTOM','Tom 1','Tom 2','Tom base','Overhead L','Overhead R','Room'].forEach((name,i)=>{const t=createTrack('audio',name);t.inputRole='drum-mic';t.channelType='microphone';t.inputGroupId=kit;t.inputMapping={mic:name,channel:i+1};});
 renderMixerV9();persist();toast('Consola de batería acústica creada · 10 canales para mapear');
}
export function renderMixerV9(){
 const host=$('mixer-strips');if(!host)return;if(meterTimer)clearInterval(meterTimer);host.replaceChildren();
 const toolbar=el('div','v9-mixer-toolbar');toolbar.append(el('span','v9-mixer-caption','CANALES DE ENTRADA'));
 const add=el('select','v9-add-channel-select');add.setAttribute('aria-label','Añadir tipo de canal');
 add.innerHTML='<option value="">＋ AÑADIR CANAL</option>'+roles.map(([id,label])=>'<option value="'+id+'">'+label+'</option>').join('');
 add.onchange=()=>{if(add.value){const role=add.value;addChannel(role,({guitar:'Guitarra',voice:'Voz',bass:'Bajo','drum-mic':'Micrófono',keyboard:'Teclado',line:'Entrada línea',aux:'Auxiliar'})[role]);add.value='';}};toolbar.append(add);
 const kit=el('button','v9-kit-button','＋ BATERÍA ACÚSTICA · 10 MICRÓFONOS');kit.type='button';kit.onclick=addAcousticDrumKit;toolbar.append(kit);host.append(toolbar);
 const bank=el('div','v9-channel-bank');state.tracks.forEach(track=>{track.eq ||= {low:0,lowMid:0,mid:0,highMid:0,high:0};track.effects ||= [];track.compressor ||= {enabled:false,threshold:-18,ratio:3};track.inputGainDb ??= 0;track.volume ??= 1;track.pan ??= 0;updateChannel(track);bank.append(makeStrip(track));});
 const master=el('article','v9-channel-strip v9-master-strip');master.append(el('header','v9-strip-head','MASTER'));
 master.append(control('SALIDA',0,1.5,.01,state.masterVolume??.9,v=>setMasterVolume(v),''));bank.append(master);host.append(bank);
 meterTimer=setInterval(()=>{bank.querySelectorAll('.v9-channel-strip[data-track-id]').forEach(strip=>{const fill=strip.querySelector('.v9-strip-meter i');if(fill)fill.style.height=(getChannelLevel(strip.dataset.trackId)*100).toFixed(1)+'%';});},70);
}
