// MUSICTOOL low-resource profile manager. Conservative defaults; no hardware capability is fabricated.
const KEY='musictool.performance.mode.v1';
const modes=['auto','eco','balanced','studio'];
const safeRead=()=>{try{const v=localStorage.getItem(KEY);return modes.includes(v)?v:'auto';}catch{return 'auto';}};
const safeWrite=v=>{try{localStorage.setItem(KEY,v);}catch{}};
export function getPerformanceInfo(){
 const cores=Number(navigator.hardwareConcurrency)||0;
 const memory=Number(navigator.deviceMemory)||0;
 const connection=navigator.connection||navigator.mozConnection||navigator.webkitConnection;
 const reducedMotion=!!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 let suggested='balanced';
 if((memory>0&&memory<=2)||(cores>0&&cores<=2))suggested='eco';
 else if(memory>=6&&cores>=6)suggested='studio';
 else if(memory>=4&&cores>=4)suggested='balanced';
 return {cores,memory,connection:connection?.effectiveType||'No informado',saveData:!!connection?.saveData,reducedMotion,suggested,
  features:{audio:!!(window.AudioContext||window.webkitAudioContext),indexedDB:!!window.indexedDB,modules:'noModule'in HTMLScriptElement.prototype,resizeObserver:'ResizeObserver'in window,offscreenCanvas:'OffscreenCanvas'in window,webMidi:!!navigator.requestMIDIAccess}};
}
export function getPerformanceMode(){return safeRead();}
export function getEffectivePerformanceMode(){
 const selected=safeRead();return selected==='auto'?getPerformanceInfo().suggested:selected;
}
export function shouldPreloadSamples(){return getEffectivePerformanceMode()==='studio'&&!getPerformanceInfo().saveData;}
export function applyPerformanceMode(){
 const mode=getEffectivePerformanceMode();document.body.dataset.performance=mode;
 document.documentElement.dataset.performance=mode;
 return mode;
}
export function mountPerformanceCenter(host,preload){
 if(!host||host.dataset.performanceMounted==='true')return;
 host.dataset.performanceMounted='true';
 const info=getPerformanceInfo(),selected=getPerformanceMode();
 host.innerHTML=`
 <section class="performance-shell">
  <header class="performance-head"><div><span class="performance-kicker">MUSICTOOL · LONG LIFE STUDIO</span><h2>RENDIMIENTO Y COMPATIBILIDAD</h2><p>Adapta el estudio al equipo que ya tienes. No necesitas un ordenador nuevo para empezar.</p></div><span class="performance-pill">LOW RESOURCE</span></header>
  <article class="performance-card">
   <h3>Perfil de rendimiento</h3><p>El modo automático elige una configuración prudente según los recursos que el navegador permita conocer.</p>
   <div class="performance-modes">
    <button type="button" data-mode="auto">AUTO <small>Adaptativo</small></button>
    <button type="button" data-mode="eco">ECO <small>Equipos antiguos</small></button>
    <button type="button" data-mode="balanced">EQUILIBRADO <small>Uso diario</small></button>
    <button type="button" data-mode="studio">ESTUDIO <small>Equipos capaces</small></button>
   </div>
   <div class="performance-current" id="performance-current"></div>
  </article>
  <div class="performance-grid">
   <article class="performance-card"><h3>Diagnóstico del dispositivo</h3><div class="performance-specs">
    <div><b>Procesadores lógicos</b><span>${info.cores||'No informado'}</span></div>
    <div><b>Memoria estimada</b><span>${info.memory?info.memory+' GB':'No expuesta por el navegador'}</span></div>
    <div><b>Conexión</b><span>${info.connection}</span></div>
    <div><b>Modo ahorro de datos</b><span>${info.saveData?'Activado':'No detectado'}</span></div>
    <div><b>Audio Web</b><span>${info.features.audio?'Disponible':'No disponible'}</span></div>
    <div><b>Almacenamiento local</b><span>${info.features.indexedDB?'Disponible':'No disponible'}</span></div>
    <div><b>Canvas fuera de pantalla</b><span>${info.features.offscreenCanvas?'Disponible':'No disponible'}</span></div>
    <div><b>MIDI Web</b><span>${info.features.webMidi?'Disponible':'No expuesto'}</span></div>
   </div><p class="performance-note">Los navegadores pueden ocultar datos de memoria y CPU. El diagnóstico es orientativo, no una prueba de potencia ni una garantía de compatibilidad.</p></article>
   <article class="performance-card"><h3>Banco de instrumentos</h3><p>Descargar toda la biblioteca de muestras puede consumir datos, memoria y almacenamiento. En equipos modestos puedes cargarla solo cuando la necesites.</p><button type="button" class="performance-load" id="performance-load">CARGAR BANCO DE SONIDOS AHORA</button><div id="performance-load-status" class="performance-note" aria-live="polite">La carga automática se ajusta al perfil seleccionado.</div></article>
  </div>
  <article class="performance-card"><h3>Compatibilidad de generaciones</h3><div class="performance-tiers">
   <div><b>Android tablets</b><span>Chrome / navegador actualizado que soporte módulos JavaScript, Web Audio e IndexedDB. Equipos antiguos pueden usar ECO si el navegador conserva esas funciones.</span></div>
   <div><b>iPad / iPadOS</b><span>Safari compatible con módulos, Web Audio e IndexedDB. Las generaciones muy antiguas pueden requerir una versión ligera o quedar fuera por límites del sistema.</span></div>
   <div><b>PC económico</b><span>Windows, Linux o macOS con navegador moderno; no se requiere GPU dedicada para la edición de audio básica.</span></div>
  </div><p class="performance-note">No prometemos soporte a cualquier versión histórica: si el navegador no entiende JavaScript moderno o no dispone de Web Audio, la DAW no puede funcionar correctamente sin una adaptación específica. La compatibilidad se ampliará y probará por familias de dispositivos.</p></article>
  <article class="performance-card performance-principle"><span class="performance-kicker">REUSE · REPAIR · CREATE</span><h3>La tecnología que ya tienes también merece crear.</h3><p>La prioridad será conservar proyectos, reducir cargas innecesarias, evitar efectos visuales costosos y ofrecer herramientas de audio escalables antes de exigir hardware nuevo.</p></article>
 </section>`;
 const modeButtons=[...host.querySelectorAll('[data-mode]')],current=host.querySelector('#performance-current');
 const render=()=>{const chosen=getPerformanceMode(),effective=getEffectivePerformanceMode();modeButtons.forEach(b=>b.classList.toggle('active',b.dataset.mode===chosen));current.textContent='Perfil: '+chosen.toUpperCase()+' · Aplicado: '+effective.toUpperCase();};
 modeButtons.forEach(b=>b.addEventListener('click',()=>{safeWrite(b.dataset.mode);const mode=applyPerformanceMode();render();host.dispatchEvent(new CustomEvent('musictool:performancechange',{detail:{mode}}));}));
 render();
 host.querySelector('#performance-load').addEventListener('click',async e=>{const btn=e.currentTarget,status=host.querySelector('#performance-load-status');btn.disabled=true;status.textContent='Preparando descarga de muestras…';try{const result=await preload();status.textContent='Banco disponible: '+result.ready+' de '+result.total+' archivos.';}catch(err){status.textContent='No se pudo completar la carga: '+(err?.message||err);}finally{btn.disabled=false;}});
}
