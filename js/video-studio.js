// Video Studio — synchronized camera + backing track + external USB audio input.
import { toast } from './transport.js';

const $ = (id) => document.getElementById(id);
let host, cameraStream, inputStream, audioContext, inputGain, trackGain, mixDestination, inputDestination, trackDestination;
let recorders = {}, recordingParts = {}, currentTrackUrl = null, audioSource = null, recordingUrl = null, recordingStartedAt = 0;
let tracks = [], selectedTrack = -1, facing = 'environment', isRecording = false;

const make = (tag, cls, text) => { const n=document.createElement(tag); if(cls)n.className=cls; if(text!==undefined)n.textContent=text; return n; };
const stopStream = (s) => { if(s) s.getTracks().forEach(t=>t.stop()); };
const fmt = (n) => { if(!Number.isFinite(n))return '00:00'; const m=Math.floor(n/60),s=Math.floor(n%60); return String(m).padStart(2,'0')+':'+String(s).padStart(2,'0'); };

function buildUI(){
  if(!host)return;
  const root=make('section','video-studio');
  const head=make('header','video-studio-head');
  const back=make('button','vs-btn vs-workspace-back','← VOLVER AL ESTUDIO');back.type='button';back.addEventListener('click',()=>document.querySelector('.nav-btn[data-target="playlist"]')?.click());
  head.append(back,make('span','video-studio-kicker','MUSICTOOL · VIDEO STUDIO'),make('h2','','GRABACIÓN MUSICAL'),make('p','','Cámara + pista instrumental + entrada de guitarra o micrófono en una sola toma.'));
  const status=make('div','vs-status','●  PREPARADO · ACTIVA LA CÁMARA');status.id='vs-status';
  const layout=make('div','vs-layout');
  const previewCard=make('section','vs-card vs-preview-card');
  const previewWrap=make('div','vs-preview-wrap');previewWrap.id='vs-preview-wrap';
  const preview=make('video','vs-preview');preview.id='vs-preview';preview.autoplay=true;preview.muted=true;preview.playsInline=true;
  const recBadge=make('span','vs-rec-badge','● REC');recBadge.id='vs-rec-badge';recBadge.hidden=true;
  const empty=make('div','vs-preview-empty');empty.id='vs-preview-empty';empty.append(make('span','','◉'),make('strong','','VISTA DE CÁMARA'),make('small','','Activa la cámara para encuadrarte'));
  previewWrap.append(preview,empty,recBadge);
  const camActions=make('div','vs-actions');
  const cameraBtn=make('button','vs-btn vs-primary','◉ ACTIVAR CÁMARA');cameraBtn.id='vs-camera';
  const flipBtn=make('button','vs-btn','⇄ CAMBIAR CÁMARA');flipBtn.id='vs-flip';flipBtn.disabled=true;
  camActions.append(cameraBtn,flipBtn);
  previewCard.append(previewWrap,camActions);
  // Camera controls: only expose hardware features reported by this browser/device.
  const cameraSettings=make('details','vs-camera-settings');cameraSettings.open=false;
  cameraSettings.append(make('summary','','⚙ AJUSTES DE CÁMARA'));
  const cameraField=(label,id,options)=>{const wrap=make('label','vs-field');wrap.append(make('span','',label));const sel=make('select','vs-select');sel.id=id;options.forEach(([v,t])=>{const o=make('option','',t);o.value=v;sel.append(o);});wrap.append(sel);cameraSettings.append(wrap);return sel;};
  const lensSelect=cameraField('CÁMARA / LENTE','vs-lens',[['','Automática / cámara predeterminada']]);
  const ratioSelect=cameraField('ENCUADRE','vs-ratio',[['16:9','Horizontal · 16:9'],['9:16','Vertical · 9:16'],['4:3','Clásico · 4:3'],['1:1','Cuadrado · 1:1']]);
  const resolutionSelect=cameraField('RESOLUCIÓN','vs-resolution',[['1280x720','HD · 720p'],['1920x1080','Full HD · 1080p'],['3840x2160','4K · si el dispositivo lo permite']]);
  const fpsSelect=cameraField('FOTOGRAMAS','vs-fps',[['24','24 fps · cinematográfico'],['30','30 fps · estándar'],['60','60 fps · movimiento fluido']]);
  const zoomWrap=make('label','vs-range-label');zoomWrap.append(make('span','','ZOOM / DISTANCIA'));const zoom=make('input');zoom.type='range';zoom.id='vs-zoom';zoom.min='1';zoom.max='1';zoom.step='.1';zoom.value='1';zoom.disabled=true;const zoomOut=make('output','','1.0×');zoomOut.id='vs-zoom-out';zoomWrap.append(zoom,zoomOut);cameraSettings.append(zoomWrap);
  const focusSelect=cameraField('ENFOQUE','vs-focus',[['auto','Automático']]);
  const exposureSelect=cameraField('EXPOSICIÓN','vs-exposure',[['auto','Automática']]);
  const whiteSelect=cameraField('BALANCE DE BLANCOS','vs-white',[['auto','Automático']]);
  const cameraToggles=make('div','vs-camera-toggles');
  const torchLabel=make('label','vs-check');const torch=make('input');torch.type='checkbox';torch.id='vs-torch';torch.disabled=true;torchLabel.append(torch,make('span','','Luz / flash continuo'));
  const mirrorLabel=make('label','vs-check');const mirror=make('input');mirror.type='checkbox';mirror.id='vs-mirror';mirror.checked=true;mirrorLabel.append(mirror,make('span','','Espejo frontal'));
  const gridLabel=make('label','vs-check');const grid=make('input');grid.type='checkbox';grid.id='vs-grid';grid.checked=true;gridLabel.append(grid,make('span','','Guías de encuadre'));
  cameraToggles.append(torchLabel,mirrorLabel,gridLabel);cameraSettings.append(cameraToggles);
  const capabilitiesNote=make('p','vs-note','Las opciones dependen del hardware y de lo que iOS/Android permita al navegador. Si una función no aparece, no está disponible para esta cámara en el navegador.');
  cameraSettings.append(capabilitiesNote);
  previewCard.append(cameraSettings);
  const gridOverlay=make('div','vs-grid-overlay');gridOverlay.id='vs-grid-overlay';previewWrap.append(gridOverlay);

  const controls=make('section','vs-card vs-controls');
  controls.append(make('h3','','01 · ENTRADA DE INSTRUMENTO / VOZ'));
  const backingTitle=make('h3','vs-lane-heading','02 · BACKING TRACK / INSTRUMENTAL');
  const fileLabel=make('label','vs-file-label','＋ AÑADIR MP3 / WAV / M4A');fileLabel.htmlFor='vs-files';
  const files=make('input');files.type='file';files.id='vs-files';files.accept='audio/*,.mp3,.wav,.m4a,.aac,.ogg';files.multiple=true;files.hidden=true;
  const playlist=make('div','vs-playlist');playlist.id='vs-playlist';
  const player=make('audio','vs-audio');player.id='vs-audio';player.preload='metadata';player.controls=true;
  const trackVol=make('label','vs-range-label');trackVol.append(make('span','','VOLUMEN DE PISTA'));const trackRange=make('input');trackRange.type='range';trackRange.min='0';trackRange.max='1.5';trackRange.step='.01';trackRange.value='1';trackRange.id='vs-track-volume';const trackOut=make('output','','100%');trackOut.id='vs-track-out';trackVol.append(trackRange,trackOut);
  controls.append(fileLabel,files,playlist,player,trackVol,make('div','vs-separator'));
  const inputSelect=make('select','vs-select');inputSelect.id='vs-input';const defaultInput=make('option','','Micrófono / entrada predeterminada');defaultInput.value='';inputSelect.append(defaultInput);
  const inputLabel=make('label','vs-field');inputLabel.append(make('span','','INTERFAZ USB / MOOER M1'),inputSelect);
  const inputActions=make('div','vs-actions');const connectBtn=make('button','vs-btn','↗ CONECTAR ENTRADA');connectBtn.id='vs-connect';const refreshBtn=make('button','vs-btn','↻ DETECTAR');refreshBtn.id='vs-refresh';inputActions.append(connectBtn,refreshBtn);
  const inputVol=make('label','vs-range-label');inputVol.append(make('span','','NIVEL DE GUITARRA / MICRÓFONO'));const inputRange=make('input');inputRange.type='range';inputRange.min='0';inputRange.max='2';inputRange.step='.01';inputRange.value='1';inputRange.id='vs-input-volume';const inputOut=make('output','','100%');inputOut.id='vs-input-out';inputVol.append(inputRange,inputOut);
  const note=make('p','vs-note','En iPhone, la entrada MOOER solo aparecerá si iOS la expone como dispositivo de audio USB. La web no puede forzar el reconocimiento del adaptador.');
  controls.append(inputLabel,inputActions,inputVol,note,make('div','vs-separator'),backingTitle);
  controls.insertBefore(inputLabel,fileLabel);
  controls.insertBefore(inputActions,fileLabel);
  controls.insertBefore(inputVol,fileLabel);
  controls.insertBefore(note,fileLabel);
  controls.insertBefore(backingTitle,fileLabel);
  const devicePanel=make('details','vs-device-manager');devicePanel.id='vs-device-manager';devicePanel.open=false;
  devicePanel.append(make('summary','vs-device-head','DEVICE MANAGER · UNIVERSAL'));
  const deviceSummary=make('div','vs-device-summary');deviceSummary.id='vs-device-summary';devicePanel.append(deviceSummary);
  const deviceRefresh=make('button','vs-btn','↻ ESCANEAR DISPOSITIVOS');deviceRefresh.type='button';deviceRefresh.addEventListener('click',refreshInputs);devicePanel.append(deviceRefresh);
  controls.append(devicePanel);
  const recordCard=make('section','vs-card vs-record-card');recordCard.append(make('h3','','03 · GRABACIÓN FINAL'));
  const formatRow=make('div','vs-format-row');const formatLabel=make('label','vs-field');formatLabel.append(make('span','','FORMATO DE VÍDEO'));const format=make('select','vs-select');format.id='vs-format';[['auto','Automático (recomendado)'],['mp4','MP4 si el navegador lo admite'],['webm','WebM']].forEach(([v,t])=>{const o=make('option','',t);o.value=v;format.append(o);});formatLabel.append(format);const qualityLabel=make('label','vs-field');qualityLabel.append(make('span','','CALIDAD / TAMAÑO DE ARCHIVO'));const quality=make('select','vs-select');quality.id='vs-quality';[['high','Alta · 8 Mbps'],['standard','Equilibrada · 6 Mbps'],['compact','Compacta · 3 Mbps']].forEach(([v,t])=>{const o=make('option','',t);o.value=v;quality.append(o);});qualityLabel.append(quality);formatRow.append(formatLabel,qualityLabel);
  const recordActions=make('div','vs-record-actions');const rec=make('button','vs-record','●  GRABAR VÍDEO');rec.id='vs-record';const stop=make('button','vs-btn vs-stop','■  DETENER');stop.id='vs-stop';stop.disabled=true;recordActions.append(rec,stop);
  const result=make('div','vs-result');result.id='vs-result';
  recordCard.append(formatRow,recordActions,result);
  layout.append(previewCard,controls);root.append(head,status,layout,recordCard);host.append(root);
  files.addEventListener('change',()=>addFiles(files.files));
  cameraBtn.addEventListener('click',()=>cameraStream?stopCamera():startCamera());
  flipBtn.addEventListener('click',()=>{facing=facing==='environment'?'user':'environment';lensSelect.value='';startCamera();});
  lensSelect.addEventListener('change',()=>startCamera());
  ratioSelect.addEventListener('change',()=>{previewWrap.style.aspectRatio=ratioSelect.value.replace(':',' / ');});
  resolutionSelect.addEventListener('change',()=>{if(cameraStream)startCamera();});
  fpsSelect.addEventListener('change',()=>{if(cameraStream)startCamera();});
  zoom.addEventListener('input',()=>applyCameraSetting('zoom',Number(zoom.value),zoomOut));
  focusSelect.addEventListener('change',()=>applyCameraMode('focusMode',focusSelect.value));
  exposureSelect.addEventListener('change',()=>applyCameraMode('exposureMode',exposureSelect.value));
  whiteSelect.addEventListener('change',()=>applyCameraMode('whiteBalanceMode',whiteSelect.value));
  torch.addEventListener('change',()=>applyCameraMode('torch',torch.checked));
  mirror.addEventListener('change',()=>preview.style.transform=mirror.checked&&facing==='user'?'scaleX(-1)':'');
  grid.addEventListener('change',()=>gridOverlay.hidden=!grid.checked);
  refreshBtn.addEventListener('click',refreshInputs);
  connectBtn.addEventListener('click',connectInput);
  trackRange.addEventListener('input',()=>{trackOut.textContent=Math.round(Number(trackRange.value)*100)+'%';if(trackGain)trackGain.gain.value=Number(trackRange.value);});
  inputRange.addEventListener('input',()=>{inputOut.textContent=Math.round(Number(inputRange.value)*100)+'%';if(inputGain)inputGain.gain.value=Number(inputRange.value);});
  rec.addEventListener('click',startVideoRecording);stop.addEventListener('click',stopVideoRecording);
  player.addEventListener('timeupdate',()=>{const row=playlist.querySelector('.vs-track.active');if(row){const time=row.querySelector('small');if(time)time.textContent=fmt(player.currentTime)+' / '+fmt(player.duration);}});
  refreshInputs();
  refreshCameraChoices();
  renderPlaylist();
}

async function ensureAudio(){
  if(!audioContext){audioContext=new (window.AudioContext||window.webkitAudioContext)();mixDestination=audioContext.createMediaStreamDestination();trackDestination=audioContext.createMediaStreamDestination();inputDestination=audioContext.createMediaStreamDestination();}
  if(audioContext.state==='suspended')await audioContext.resume();
  if(!audioSource){audioSource=audioContext.createMediaElementSource($('vs-audio'));trackGain=audioContext.createGain();trackGain.gain.value=Number($('vs-track-volume')?.value||1);audioSource.connect(trackGain);trackGain.connect(trackDestination);trackGain.connect(mixDestination);trackGain.connect(audioContext.destination);}
}
async function startCamera(){
  try{
    stopStream(cameraStream);cameraStream=null;
    const [w,h]=($('vs-resolution')?.value||'1920x1080').split('x').map(Number);
    const ratio=($('vs-ratio')?.value||'16:9').split(':').map(Number);
    const lensId=$('vs-lens')?.value||'';
    const video={facingMode:{ideal:facing},width:{ideal:w},height:{ideal:h},frameRate:{ideal:Number($('vs-fps')?.value||30)}};
    video.aspectRatio={ideal:ratio[0]/ratio[1]};
    if(lensId)video.deviceId={exact:lensId};
    cameraStream=await navigator.mediaDevices.getUserMedia({video,audio:false});
    $('vs-preview').srcObject=cameraStream;await $('vs-preview').play().catch(()=>{});
    $('vs-preview-empty').hidden=true;$('vs-camera').textContent='▣ APAGAR CÁMARA';$('vs-flip').disabled=false;
    $('vs-preview-wrap')?.style.setProperty('aspect-ratio',ratio[0]+' / '+ratio[1]);
    $('vs-preview').style.transform=$('vs-mirror')?.checked&&facing==='user'?'scaleX(-1)':'';
    $('vs-status').textContent='●  CÁMARA ACTIVA · '+(facing==='user'?'FRONTAL':'TRASERA');
    refreshCameraCapabilities();
    refreshCameraChoices();
  }catch(e){$('vs-status').textContent='NO SE PUDO ACTIVAR LA CÁMARA';toast(e.message||'Permite el acceso a la cámara');}
}

async function refreshCameraChoices(){
  try{
    const devices=await navigator.mediaDevices.enumerateDevices();
    const select=$('vs-lens');if(!select)return;const current=select.value;
    select.replaceChildren();const auto=make('option','','Automática / cámara predeterminada');auto.value='';select.append(auto);
    devices.filter(d=>d.kind==='videoinput').forEach((d,i)=>{const o=make('option','',d.label||'Cámara '+(i+1));o.value=d.deviceId;select.append(o);});
    if(current&&Array.from(select.options).some(o=>o.value===current))select.value=current;
  }catch(e){console.warn('No se pudieron enumerar cámaras',e);}
}
function refreshCameraCapabilities(){
  const track=cameraStream?.getVideoTracks?.()[0];if(!track)return;
  let caps={};try{caps=track.getCapabilities?.()||{};}catch{}
  const zoom=$('vs-zoom'),out=$('vs-zoom-out');
  if(caps.zoom){zoom.min=String(caps.zoom.min??1);zoom.max=String(caps.zoom.max??1);zoom.step=String(caps.zoom.step||.1);zoom.value=String(Math.max(Number(zoom.min),Math.min(Number(zoom.max),1)));zoom.disabled=Number(zoom.max)<=Number(zoom.min);out.textContent=Number(zoom.value).toFixed(1)+'×';}
  else{zoom.min='1';zoom.max='1';zoom.value='1';zoom.disabled=true;out.textContent='No disponible';}
  populateMode('vs-focus',caps.focusMode,['none','manual','single-shot','continuous'],'focusMode');
  populateMode('vs-exposure',caps.exposureMode,['none','manual','single-shot','continuous'],'exposureMode');
  populateMode('vs-white',caps.whiteBalanceMode,['none','manual','single-shot','continuous'],'whiteBalanceMode');
  const torch=$('vs-torch');torch.disabled=!caps.torch;torch.checked=false;
}
function populateMode(id,capsValues,fallback,kind){
  const sel=$(id);if(!sel)return;const values=Array.isArray(capsValues)?capsValues:fallback;
  sel.replaceChildren();const auto=make('option','','Automático');auto.value='auto';sel.append(auto);
  values.filter(v=>v!=='none'&&v!=='auto').forEach(v=>{const o=make('option','',({continuous:'Continuo',manual:'Manual','single-shot':'Un solo enfoque'}[v]||v));o.value=v;sel.append(o);});
  sel.disabled=!Array.isArray(capsValues)||!capsValues.length;
}
async function applyCameraSetting(name,value,out){
  const track=cameraStream?.getVideoTracks?.()[0];if(!track)return;
  try{await track.applyConstraints({advanced:[{[name]:value}]});if(out)out.textContent=value.toFixed(1)+'×';}
  catch(e){toast('Este control no está disponible en esta cámara');}
}
async function applyCameraMode(name,value){
  const track=cameraStream?.getVideoTracks?.()[0];if(!track)return;
  try{await track.applyConstraints({advanced:[{[name]:value}]});}
  catch(e){toast('La cámara no admite ese ajuste');}
}
function stopCamera(){if(isRecording){toast('Detén la grabación antes de apagar la cámara');return;}stopStream(cameraStream);cameraStream=null;$('vs-preview').srcObject=null;$('vs-preview-empty').hidden=false;$('vs-camera').textContent='◉ ACTIVAR CÁMARA';$('vs-flip').disabled=true;$('vs-status').textContent='●  CÁMARA APAGADA';}
async function refreshInputs(){
  const select=$('vs-input');if(!select)return;
  try{
    const devices=await navigator.mediaDevices.enumerateDevices();const inputs=devices.filter(d=>d.kind==='audioinput');select.replaceChildren();
    const d=make('option','','Micrófono / entrada predeterminada');d.value='';select.append(d);
    inputs.forEach((dev,i)=>{const o=make('option','',dev.label||'Entrada de audio '+(i+1));o.value=dev.deviceId;select.append(o);});
    $('vs-status').textContent=inputs.length?'●  '+inputs.length+' ENTRADA(S) DISPONIBLE(S) · CÁMARA '+(cameraStream?'ACTIVA':'PENDIENTE'):'●  ACTIVA LA CÁMARA Y CONECTA UNA ENTRADA';
    renderDeviceManager(devices);
  }catch(e){console.warn('enumerateDevices',e);}
}

function renderDeviceManager(devices){
  const panel=$('vs-device-summary');if(!panel)return;panel.replaceChildren();
  const inputs=devices.filter(d=>d.kind==='audioinput'),outputs=devices.filter(d=>d.kind==='audiooutput');
  const named=inputs.map(d=>d.label).filter(Boolean);
  const label=named[0]||'Dispositivo de audio · nombre no expuesto por el navegador';
  const low=label.toLowerCase();
  const type=/pedal|guitar|amp|multi.?fx|processor/.test(low)?'PROCESADOR / PEDALERA':/mixer|console|mesa/.test(low)?'MESA DE MEZCLAS':/interface|usb|audio.?codec|scarlett|behringer|focusrite/.test(low)?'INTERFAZ DE AUDIO':/microphone|micrófono|mic/.test(low)?'MICRÓFONO':'DISPOSITIVO DE AUDIO';
  const chassis=make('div','vs-device-chassis');
  const top=make('div','vs-device-top');top.append(make('strong','',type),make('span','',inputs.length?'ENTRADA DISPONIBLE':'SIN ENTRADAS'));chassis.append(top);
  const name=make('div','vs-device-name',label);chassis.append(name);
  const ports=make('div','vs-device-ports');
  const inputPort=make('div','vs-device-port');inputPort.append(make('b','','INPUT'),make('span','',inputs.length+' canal(es) de entrada'));
  const outputPort=make('div','vs-device-port');outputPort.append(make('b','','OUTPUT'),make('span','',outputs.length+' salida(s) expuesta(s)'));
  ports.append(inputPort,outputPort);chassis.append(ports);
  const note=make('small','vs-device-foot','Perfil visual genérico. La marca/modelo solo se mostrará si el sistema operativo entrega un nombre identificable. La detección no implica control MIDI del hardware.');
  panel.append(chassis,note);
}
async function connectInput(){
  try{
    await ensureAudio();stopStream(inputStream);
    const id=$('vs-input').value;
    inputStream=await navigator.mediaDevices.getUserMedia({audio:{...(id?{deviceId:{exact:id}}:{}),echoCancellation:false,noiseSuppression:false,autoGainControl:false,channelCount:1},video:false});
    const source=audioContext.createMediaStreamSource(inputStream);inputGain=audioContext.createGain();inputGain.gain.value=Number($('vs-input-volume').value);source.connect(inputGain);inputGain.connect(inputDestination);inputGain.connect(mixDestination);inputGain.connect(audioContext.destination);
    await refreshInputs();$('vs-status').textContent='●  ENTRADA CONECTADA · '+(inputStream.getAudioTracks()[0]?.label||'AUDIO USB / MICRÓFONO');
    toast('Entrada de audio conectada');
  }catch(e){$('vs-status').textContent='NO SE PUDO CONECTAR LA ENTRADA';toast(e.message||'No se pudo acceder a la entrada de audio');}
}
function addFiles(fileList){
  for(const file of Array.from(fileList||[])){if(!file.type.startsWith('audio/')&&!/\.(mp3|wav|m4a|aac|ogg)$/i.test(file.name))continue;tracks.push({name:file.name,file,url:URL.createObjectURL(file)});}
  renderPlaylist();if(selectedTrack<0&&tracks.length)selectTrack(0);
}
function renderPlaylist(){
  const list=$('vs-playlist');if(!list)return;list.replaceChildren();
  if(!tracks.length){list.append(make('p','vs-empty','Tu lista está vacía. Importa una pista instrumental.'));return;}
  tracks.forEach((t,i)=>{const row=make('button','vs-track'+(i===selectedTrack?' active':''));row.type='button';const icon=make('span','vs-track-icon','♫');const meta=make('span','vs-track-meta');meta.append(make('strong','',t.name),make('small','',i===selectedTrack?'SELECCIONADA':'EN LISTA'));row.append(icon,meta);row.addEventListener('click',()=>selectTrack(i));list.append(row);});
}
function selectTrack(i){
  selectedTrack=i;const t=tracks[i];if(!t)return;
  const player=$('vs-audio');player.pause();currentTrackUrl=t.url;player.src=t.url;player.load();
  renderPlaylist();ensureAudio().catch(console.warn);
}
function createPartRecorder(key,stream,mimeCandidates,options={}){
  if(!stream?.getTracks?.().some(track=>track.readyState==='live'))return null;
  const mime=mimeCandidates.find(type=>MediaRecorder.isTypeSupported(type));
  if(!mime)throw new Error('Formato de grabación no compatible para '+key+'.');
  const chunks=[];
  const recorder=new MediaRecorder(stream,{mimeType:mime,...options});
  recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
  recorder.onstop=()=>{recordingParts[key]={blob:new Blob(chunks,{type:mime}),mime,startedAt:recorder.__startedAt||recordingStartedAt};finishWhenAllPartsStopped();};
  recorder.__startedAt=performance.now();
  recorder.start(500);
  return recorder;
}
function finishWhenAllPartsStopped(){
  if(Object.values(recorders).some(recorder=>recorder&&recorder.state!=='inactive'))return;
  const parts=Object.entries(recordingParts);
  if(!parts.length)return;
  finishRecording();
}
async function startVideoRecording(){
  if(isRecording)return;
  if(!cameraStream){toast('Activa primero la cámara');return;}
  if(!tracks.length){toast('Importa una pista instrumental');return;}
  if(!inputStream){toast('Conecta primero la entrada de instrumento o micrófono');return;}
  try{
    await ensureAudio();
    const audio=$('vs-audio');if(!audio.src&&selectedTrack>=0)selectTrack(selectedTrack);
    if(!audio.src){toast('Selecciona una pista de acompañamiento');return;}
    if(!window.MediaRecorder)throw new Error('Este navegador no ofrece grabación multimedia.');
    const videoMime=$('vs-format').value==='mp4'?['video/mp4;codecs=h264','video/mp4']: $('vs-format').value==='webm'?['video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm']:['video/mp4;codecs=h264','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'];
    const audioMime=['audio/mp4;codecs=mp4a.40.2','audio/mp4','audio/webm;codecs=opus','audio/webm'];
    const qualityBitrate={high:8000000,standard:6000000,compact:3000000}[$('vs-quality').value]||6000000;
    await audioContext.resume();
    audio.currentTime=0;
    recordingParts={};recorders={};
    recordingStartedAt=performance.now();
    recorders.video=createPartRecorder('video',new MediaStream(cameraStream.getVideoTracks()),videoMime,{videoBitsPerSecond:qualityBitrate});
    recorders.instrument=createPartRecorder('instrument',inputDestination.stream,audioMime,{audioBitsPerSecond:192000});
    recorders.backing=createPartRecorder('backing',trackDestination.stream,audioMime,{audioBitsPerSecond:192000});
    if(!recorders.video)throw new Error('No se pudo iniciar la captura de vídeo.');
    isRecording=true;
    $('vs-rec').disabled=true;$('vs-stop').disabled=false;$('vs-rec-badge').hidden=false;
    $('vs-status').textContent='●  GRABANDO · VÍDEO + INSTRUMENTO + BACKING EN ARCHIVOS SEPARADOS';
    await audio.play();
  }catch(e){
    Object.values(recorders).forEach(recorder=>{if(recorder&&recorder.state!=='inactive')recorder.stop();});
    isRecording=false;$('vs-rec').disabled=false;$('vs-stop').disabled=true;$('vs-rec-badge').hidden=true;
    toast(e.message||'No se pudo iniciar la grabación');
  }
}
function stopVideoRecording(){
  Object.values(recorders).forEach(recorder=>{if(recorder&&recorder.state!=='inactive')recorder.stop();});
  if($('vs-audio'))$('vs-audio').pause();
  isRecording=false;$('vs-rec').disabled=false;$('vs-stop').disabled=true;$('vs-rec-badge').hidden=true;
  $('vs-status').textContent='●  FINALIZANDO PISTAS…';
}

function renderSyncedTimeline(result,parts,stamp){
  const lanes=['video','instrument','backing'].filter(key=>parts[key]?.blob?.size);
  if(!lanes.length)return;
  const panel=make('section','vs-timeline-editor');
  panel.append(make('h3','','04 · EDICIÓN MULTIPISTA SINCRONIZADA'));
  panel.append(make('p','vs-timeline-help','Un solo cabezal controla las tres pistas. Marca entrada y salida para crear una decisión de corte común o desactiva una pista para editarla por separado. Los originales se conservan.'));
  const media={},urls={},enabled={video:true,instrument:true,backing:true},durations={},offsets={};
  const videoWrap=make('div','vs-timeline-video-wrap');
  const transport=make('div','vs-timeline-transport');
  const play=make('button','vs-btn vs-timeline-play','▶ REPRODUCIR TODO');play.type='button';
  const stop=make('button','vs-btn','■ DETENER');stop.type='button';
  const time=make('output','vs-timeline-time','00:00.000');
  transport.append(play,stop,time);
  const ruler=make('div','vs-timeline-ruler');
  const seek=make('input','vs-timeline-seek');seek.type='range';seek.min='0';seek.max='1';seek.step='.01';seek.value='0';seek.setAttribute('aria-label','Cabezal de reproducción compartido');
  ruler.append(seek);
  const rangeBar=make('div','vs-timeline-range');
  const inBtn=make('button','vs-btn','⌜ MARCAR IN');inBtn.type='button';
  const outBtn=make('button','vs-btn','MARCAR OUT ⌟');outBtn.type='button';
  const cutBtn=make('button','vs-btn vs-primary','✂ AÑADIR CORTE A LISTA');cutBtn.type='button';
  const exportBtn=make('button','vs-btn','↓ EXPORTAR EDICIÓN JSON');exportBtn.type='button';
  const renderBtn=make('button','vs-btn vs-primary','▶ RENDERIZAR VÍDEO + AUDIO');renderBtn.type='button';
  const inOut=make('output','vs-timeline-selection','Selección: —');
  rangeBar.append(inBtn,outBtn,cutBtn,renderBtn,exportBtn,inOut);
  const laneList=make('div','vs-timeline-lanes');
  const editDecisions=[];
  const renderStatus=make('output','vs-timeline-selection','El render final se genera en WebM si el navegador lo admite.');
  let renderAudioContext=null,renderAudioSources={};
  const renderEditedMix=async()=>{
    if(!window.MediaRecorder||!HTMLCanvasElement.prototype.captureStream){toast('Este navegador no permite renderizar vídeo desde el estudio.');return;}
    if(renderBtn.disabled)return;
    renderBtn.disabled=true;play.disabled=true;
    const linkedRaw=editDecisions.filter(e=>e.type==='remove-range'&&e.linked&&lanes.every(k=>e.tracks.includes(k))).sort((a,b)=>a.startSec-b.startSec);
    const linkedCuts=[];
    for(const cut of linkedRaw){const prev=linkedCuts[linkedCuts.length-1];if(prev&&cut.startSec<=prev.endSec)prev.endSec=Math.max(prev.endSec,cut.endSec);else linkedCuts.push({...cut});}
    const partialCuts=editDecisions.filter(e=>e.type==='remove-range'&&!(e.linked&&lanes.every(k=>e.tracks.includes(k))));
    const totalRemoved=linkedCuts.reduce((sum,e)=>sum+Math.max(0,e.endSec-e.startSec),0);
    const outputDuration=Math.max(.05,duration-totalRemoved);
    const toSourceTime=(outTime)=>{
      let sourceCursor=0,outputCursor=0;
      for(const cut of linkedCuts){
        const kept=Math.max(0,cut.startSec-sourceCursor);
        if(outTime<outputCursor+kept)return sourceCursor+(outTime-outputCursor);
        outputCursor+=kept;sourceCursor=Math.max(sourceCursor,cut.endSec);
      }
      return sourceCursor+(outTime-outputCursor);
    };
    const canvas=make('canvas','vs-render-canvas');
    const sourceVideo=media.video;
    canvas.width=Math.max(640,Math.min(1920,sourceVideo?.videoWidth||1280));
    canvas.height=Math.max(360,Math.min(1080,sourceVideo?.videoHeight||720));
    const ctx=canvas.getContext('2d',{alpha:false});
    const paint=(sourceTime)=>{
      ctx.fillStyle='#080b10';ctx.fillRect(0,0,canvas.width,canvas.height);
      const videoCut=partialCuts.some(e=>e.tracks.includes('video')&&sourceTime>=e.startSec&&sourceTime<e.endSec);
      if(sourceVideo&&!videoCut&&sourceVideo.readyState>=2&&sourceVideo.videoWidth){
        const scale=Math.max(canvas.width/sourceVideo.videoWidth,canvas.height/sourceVideo.videoHeight);
        const w=sourceVideo.videoWidth*scale,h=sourceVideo.videoHeight*scale;
        ctx.drawImage(sourceVideo,(canvas.width-w)/2,(canvas.height-h)/2,w,h);
      }
    };
    let audioDestination=null,gains={},outputStream=null,frame=0,recorderRef=null;
    try{
      if(!renderAudioContext)renderAudioContext=new (window.AudioContext||window.webkitAudioContext)();
      const exportContext=renderAudioContext;
      audioDestination=exportContext.createMediaStreamDestination();
      for(const key of lanes.filter(k=>k!=='video')){
        if(!renderAudioSources[key]){const node=exportContext.createMediaElementSource(media[key]);const gain=exportContext.createGain();gain.gain.value=1;node.connect(gain);renderAudioSources[key]={node,gain};}
        const gain=renderAudioSources[key].gain;gain.disconnect();gain.connect(audioDestination);gains[key]=gain;
      }
      syncTo(0);
      await Promise.all(lanes.map(k=>media[k]?.play?.().catch(()=>null)));
      lanes.forEach(k=>media[k]?.pause());
      await exportContext.resume();
      outputStream=canvas.captureStream(30);
      audioDestination.stream.getAudioTracks().forEach(t=>outputStream.addTrack(t));
      const mime=['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'].find(t=>MediaRecorder.isTypeSupported(t))||'';
      const recorder=new MediaRecorder(outputStream,mime?{mimeType:mime,videoBitsPerSecond:6000000,audioBitsPerSecond:192000}:undefined);
      const chunks=[];
      const stopped=new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        recorder.onerror=e=>reject(e.error||new Error('Falló la codificación del vídeo.'));
        recorder.onstop=()=>resolve(new Blob(chunks,{type:recorder.mimeType||'video/webm'}));
      });
      recorderRef=recorder;
      const started=performance.now();
      let done=false;
      const tickRender=()=>{
        if(done)return;
        const outTime=Math.min(outputDuration,(performance.now()-started)/1000);
        const sourceTime=toSourceTime(outTime);
        paint(sourceTime);
        for(const key of lanes){
          if(key==='video')continue;
          const el=media[key],gain=gains[key];if(!el||!gain)continue;
          const local=sourceTime-(offsets[key]||0);
          const cut=partialCuts.some(e=>e.tracks.includes(key)&&sourceTime>=e.startSec&&sourceTime<e.endSec);
          const active=local>=0&&local<Math.max(0,(durations[key]||0)-.02)&&!cut;
          gain.gain.setTargetAtTime(active?1:0,exportContext.currentTime,.008);
          if(active){
            if(el.paused)el.play().catch(()=>{});
            if(Math.abs(el.currentTime-local)>.16)try{el.currentTime=Math.max(0,local);}catch{}
          }else if(!el.paused)el.pause();
        }
        if(sourceVideo){
          const local=sourceTime-(offsets.video||0);
          if(local>=0&&local<Math.max(0,(durations.video||0)-.02)){
            if(sourceVideo.paused)sourceVideo.play().catch(()=>{});
            if(Math.abs(sourceVideo.currentTime-local)>.16)try{sourceVideo.currentTime=Math.max(0,local);}catch{}
          }else if(!sourceVideo.paused)sourceVideo.pause();
        }
        renderStatus.textContent='RENDERIZANDO · '+Math.min(100,Math.round(outTime/outputDuration*100))+'%';
        if(outTime>=outputDuration){done=true;cancelAnimationFrame(frame);lanes.forEach(k=>media[k]?.pause());recorder.stop();return;}
        frame=requestAnimationFrame(tickRender);
      };
      renderStatus.textContent='PREPARANDO RENDER…';
      paint(0);recorder.start(250);tickRender();
      const blob=await stopped;
      if(!blob.size)throw new Error('El navegador no generó un archivo de vídeo.');
      const url=URL.createObjectURL(blob);
      const link=make('a','vs-download','↓ DESCARGAR VÍDEO EDITADO · WEBM');
      link.href=url;link.download='MUSICTOOL-render-'+stamp+'.webm';panel.insertBefore(link,exportBtn);
      renderStatus.textContent='RENDER COMPLETADO · '+(blob.size/1024/1024).toFixed(1)+' MB · WEBM';
      toast('Vídeo y mezcla renderizados correctamente');
      outputStream.getTracks().forEach(t=>t.stop());
    }catch(error){
      renderStatus.textContent='NO SE PUDO COMPLETAR EL RENDER';
      toast(error.message||'Error durante la exportación');
      if(frame)cancelAnimationFrame(frame);
      try{if(recorderRef&&recorderRef.state!=='inactive')recorderRef.stop();}catch{}
      outputStream?.getTracks?.().forEach(t=>t.stop());
    }finally{
      renderBtn.disabled=false;play.disabled=false;
      lanes.forEach(k=>{if(media[k]){try{media[k].pause();}catch{}}});
    }
  };
  renderBtn.addEventListener('click',renderEditedMix);
  let playhead=0,rangeIn=null,rangeOut=null,raf=0,duration=1,playing=false,clockStart=0,clockOffset=0;
  const fmtTime=value=>{const n=Math.max(0,Number(value)||0),m=Math.floor(n/60),sec=Math.floor(n%60),ms=Math.floor((n-Math.floor(n))*1000);return String(m).padStart(2,'0')+':'+String(sec).padStart(2,'0')+'.'+String(ms).padStart(3,'0');};
  const refreshRange=()=>{inOut.textContent=rangeIn===null||rangeOut===null?'Selección: —':'Selección: '+fmtTime(Math.min(rangeIn,rangeOut))+' → '+fmtTime(Math.max(rangeIn,rangeOut));};
  const updateTime=()=>{time.textContent=fmtTime(playhead);seek.value=String(playhead);};
  const stopAll=()=>{playing=false;if(raf)cancelAnimationFrame(raf);raf=0;Object.values(media).forEach(el=>{try{el.pause();}catch{}});play.textContent='▶ REPRODUCIR TODO';};
  const syncTo=value=>{playhead=Math.max(0,Math.min(duration,Number(value)||0));for(const key of lanes){const el=media[key];if(!el||!Number.isFinite(el.duration))continue;const localTime=playhead-(offsets[key]||0);if(localTime<0){el.pause();if(el.currentTime!==0)try{el.currentTime=0;}catch{}continue;}const target=Math.min(localTime,Math.max(0,el.duration-.03));if(Math.abs(el.currentTime-target)>.04){try{el.currentTime=target;}catch{}}}updateTime();};
  const tick=()=>{if(!playing)return;playhead=clockOffset+(performance.now()-clockStart)/1000;for(const key of lanes){const el=media[key];if(!el||!enabled[key]||!Number.isFinite(el.duration))continue;const localTime=playhead-(offsets[key]||0);if(localTime<0){if(!el.paused)el.pause();continue;}if(el.paused&&!el.ended)el.play().catch(()=>{});const target=Math.min(localTime,Math.max(0,el.duration-.03));if(Math.abs(el.currentTime-target)>.14){try{el.currentTime=target;}catch{}}}updateTime();if(playhead>=duration-.04){stopAll();return;}raf=requestAnimationFrame(tick);};
  const startAll=async()=>{if(playing){stopAll();return;}syncTo(playhead);const tasks=lanes.filter(key=>enabled[key]&&playhead>=(offsets[key]||0)).map(key=>{const el=media[key];if(!el)return Promise.resolve();try{return el.play();}catch(error){return Promise.reject(error);}});try{await Promise.all(tasks);playing=true;clockOffset=playhead;clockStart=performance.now();play.textContent='Ⅱ PAUSAR';raf=requestAnimationFrame(tick);}catch(error){stopAll();toast('No se pudieron reproducir todas las pistas en sincronía.');}};
  play.onclick=startAll;stop.onclick=()=>stopAll();seek.addEventListener('input',()=>{stopAll();syncTo(seek.value);});
  inBtn.onclick=()=>{rangeIn=playhead;refreshRange();};
  outBtn.onclick=()=>{rangeOut=playhead;refreshRange();};
  cutBtn.onclick=()=>{
    if(rangeIn===null||rangeOut===null||Math.abs(rangeOut-rangeIn)<.01){toast('Marca IN y OUT para definir el corte');return;}
    const start=Math.min(rangeIn,rangeOut),end=Math.max(rangeIn,rangeOut);
    const selected=lanes.filter(key=>enabled[key]);
    if(!selected.length){toast('Activa al menos una pista');return;}
    editDecisions.push({type:'remove-range',startSec:Number(start.toFixed(3)),endSec:Number(end.toFixed(3)),tracks:selected.slice(),linked:selected.length===lanes.length});
    const marker=make('div','vs-edit-decision','CORTE '+fmtTime(start)+'–'+fmtTime(end)+' · '+selected.join(' + '));
    panel.insertBefore(marker,laneList);
    toast('Corte añadido a la lista de edición · originales intactos');
  };
  exportBtn.onclick=()=>{
    const project={application:'MUSICTOOL',type:'synchronized-edit-decision-list',version:1,sourceRecording:stamp,timebase:'seconds',durationSec:duration,tracks:lanes.map(key=>({id:key,source:'MUSICTOOL-'+key+'-'+stamp+'.'+(parts[key].mime?.includes('mp4')?(key==='video'?'mp4':'m4a'):'webm'),offsetMs:Math.round((parts[key].startedAt||recordingStartedAt)-recordingStartedAt)})),edits:editDecisions};
    const url=URL.createObjectURL(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}));
    const a=make('a','vs-download','DESCARGAR MUSICTOOL EDIT JSON');a.href=url;a.download='MUSICTOOL-edit-'+stamp+'.json';panel.append(a);
  };
  for(const key of lanes){
    const row=make('div','vs-timeline-lane');
    const header=make('div','vs-timeline-lane-head');
    const toggle=make('input');toggle.type='checkbox';toggle.checked=true;toggle.setAttribute('aria-label','Incluir '+key+' en edición vinculada');
    toggle.addEventListener('change',()=>{enabled[key]=toggle.checked;if(!enabled[key])media[key]?.pause();});
    header.append(toggle,make('strong','',key==='video'?'VÍDEO':key==='instrument'?'INSTRUMENTO / VOZ':'BACKING TRACK'));
    const laneInfo=make('small','','CARGANDO DURACIÓN…');header.append(laneInfo);
    row.append(header);
    const blob=parts[key].blob;urls[key]=URL.createObjectURL(blob);
    const el=make(key==='video'?'video':'audio','vs-timeline-media');el.src=urls[key];el.preload='metadata';el.playsInline=true;el.controls=false;el.muted=key==='video';
    if(key==='video'){videoWrap.append(el);row.append(videoWrap);}else{
      const volume=make('input');volume.type='range';volume.min='0';volume.max='1';volume.step='.01';volume.value='1';volume.setAttribute('aria-label','Volumen '+key);volume.addEventListener('input',()=>{el.volume=Number(volume.value);});
      const wave=make('div','vs-timeline-audio-bar');wave.append(make('span','',key==='instrument'?'◖ INPUT STEM':'♫ BACKING STEM'));
      row.append(wave,volume);
    }
    el.addEventListener('loadedmetadata',()=>{durations[key]=Number.isFinite(el.duration)?el.duration:0;offsets[key]=Math.max(0,((parts[key].startedAt||recordingStartedAt)-recordingStartedAt)/1000);laneInfo.textContent=fmtTime(durations[key]);duration=Math.max(1,...lanes.map(name=>(durations[name]||0)+(offsets[name]||0)));seek.max=String(duration);syncTo(playhead);});
    el.addEventListener('ended',()=>{if(playing){const remaining=lanes.some(name=>enabled[name]&&media[name]&&!media[name].ended&&!media[name].paused);if(!remaining)stopAll();}});
    media[key]=el;laneList.append(row);
  }
  panel.append(transport,ruler,rangeBar,renderStatus,laneList);
  result.append(panel);
}
function finishRecording(){
  const result=$('vs-result');result.replaceChildren();
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  const manifest={application:'MUSICTOOL',formatVersion:1,clock:'performance.now',recordingStartedAt,parts:{}};
  const addPart=(key,label,extension)=>{
    const part=recordingParts[key];if(!part?.blob?.size)return;
    const url=URL.createObjectURL(part.blob);
    manifest.parts[key]={file:'MUSICTOOL-'+key+'-'+stamp+'.'+extension,mime:part.mime,bytes:part.blob.size,offsetMs:Math.round(part.startedAt-recordingStartedAt)};
    const link=make('a','vs-download','↓ GUARDAR '+label);
    link.href=url;link.download=manifest.parts[key].file;result.append(link);
    if(key==='video'){
      if(recordingUrl)URL.revokeObjectURL(recordingUrl);recordingUrl=url;
      const preview=make('video','vs-result-video');preview.src=url;preview.controls=true;preview.playsInline=true;result.prepend(preview);
    }
  };
  addPart('video','VÍDEO',recordingParts.video?.mime?.includes('mp4')?'mp4':'webm');
  addPart('instrument','INSTRUMENTO',recordingParts.instrument?.mime?.includes('mp4')?'m4a':'webm');
  addPart('backing','BACKING',recordingParts.backing?.mime?.includes('mp4')?'m4a':'webm');
  const manifestBlob=new Blob([JSON.stringify(manifest,null,2)],{type:'application/json'});
  const manifestUrl=URL.createObjectURL(manifestBlob);
  const manifestLink=make('a','vs-download','↓ GUARDAR MAPA DE SINCRONÍA');
  manifestLink.href=manifestUrl;manifestLink.download='MUSICTOOL-sync-'+stamp+'.json';result.append(manifestLink);
  renderSyncedTimeline(result,recordingParts,stamp);
  const title=make('strong','','TOMA MULTIPISTA · '+Object.keys(manifest.parts).length+' ARCHIVOS');
  result.prepend(title);
  $('vs-status').textContent='●  PISTAS SEPARADAS · DESCÁRGALAS JUNTO CON EL MAPA DE SINCRONÍA';
  $('vs-rec').disabled=false;$('vs-stop').disabled=true;toast('Toma multipista preparada · archivos separados');
  recorders={};recordingParts={};
}
export function mountVideoStudio(target){
  host=target||$('recording-studio-host');if(!host)return;
  const old=host.querySelector('.video-studio');if(old)old.remove();
  buildUI();
}
