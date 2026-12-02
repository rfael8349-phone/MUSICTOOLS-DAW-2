// MUSICTOOL HARDWARE LINK — capability-first device integration.
const STORE = 'musicttool.hardware.profiles.v1';
const $ = (root, selector) => root.querySelector(selector);
const escapeHTML = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const readProfiles = () => { try { const value=JSON.parse(localStorage.getItem(STORE)||'[]'); return Array.isArray(value)?value:[]; } catch { return []; } };
const writeProfiles = (items) => localStorage.setItem(STORE, JSON.stringify(items));

function capabilities(){
  return {
    midi: typeof navigator.requestMIDIAccess === 'function',
    usb: !!navigator.usb,
    serial: !!navigator.serial,
    bluetooth: !!navigator.bluetooth,
    audio: !!(navigator.mediaDevices?.getUserMedia && navigator.mediaDevices?.enumerateDevices),
    secure: window.isSecureContext
  };
}

export function mountHardwareLink(host){
  if(!host) return;
  if(host.dataset.hardwareMounted==='true') return;
  host.dataset.hardwareMounted='true';
  host.innerHTML = `
    <section class="hw-shell" aria-label="Hardware Link y Reborn Hardware">
      <header class="hw-header">
        <div><span class="hw-eyebrow">MUSICTOOL ECOSYSTEM</span><h2>HARDWARE LINK</h2><p>Conecta, recupera y controla el equipo que ya tienes.</p></div>
        <span class="hw-status" id="hw-secure-status">COMPROBANDO ENTORNO</span>
      </header>
      <div class="hw-grid">
        <article class="hw-card hw-primary">
          <div class="hw-card-top"><span class="hw-icon">⌁</span><span class="hw-kicker">01 · DISCOVERY</span></div>
          <h3>Detectar dispositivos</h3><p>Comprueba las conexiones que este navegador y dispositivo pueden ofrecer. Cada conexión requiere autorización.</p>
          <div class="hw-actions">
            <button type="button" class="hw-button" data-action="midi">CONECTAR MIDI</button>
            <button type="button" class="hw-button" data-action="usb">BUSCAR USB</button>
            <button type="button" class="hw-button" data-action="audio">ENTRADAS DE AUDIO</button>
          </div>
          <div class="hw-device-list" id="hw-device-list" aria-live="polite"><div class="hw-empty">Todavía no hay dispositivos examinados.</div></div>
        </article>
        <article class="hw-card">
          <div class="hw-card-top"><span class="hw-icon">▤</span><span class="hw-kicker">02 · REBORN</span></div>
          <h3>Archivo de hardware</h3><p>Registra equipos antiguos, sus conexiones, adaptadores y notas de recuperación.</p>
          <form id="hw-profile-form" class="hw-form">
            <label>Nombre del equipo<input name="name" maxlength="70" required placeholder="Ej. Yamaha PSR, mesa analógica…"></label>
            <label>Fabricante / modelo<input name="model" maxlength="100" placeholder="Marca y modelo si lo conoces"></label>
            <label>Tipo de equipo<select name="type"><option>Consola / mezclador</option><option>Tocadiscos</option><option>Sintetizador / teclado</option><option>Caja de ritmos</option><option>Controlador MIDI</option><option>Interfaz de audio</option><option>Procesador analógico</option><option>Otro equipo</option></select></label>
            <label>Conexiones disponibles<input name="connections" maxlength="160" placeholder="RCA, PHONO, MIDI DIN, jack, USB…"></label>
            <label>Notas / adaptadores<textarea name="notes" rows="2" maxlength="500" placeholder="Qué necesita para conectarse o recuperarse"></textarea></label>
            <button class="hw-button hw-button-accent" type="submit">＋ GUARDAR PERFIL</button>
          </form>
          <div id="hw-profile-list" class="hw-profile-list"></div>
          <div class="hw-actions"><button type="button" class="hw-button hw-button-quiet" data-action="export">EXPORTAR PERFILES</button><button type="button" class="hw-button hw-button-quiet" data-action="import">IMPORTAR PERFILES</button><input id="hw-import-file" type="file" accept="application/json,.json" hidden></div>
        </article>
      </div>
      <article class="hw-card hw-compat">
        <div class="hw-card-top"><span class="hw-kicker">03 · COMPATIBILITY MATRIX</span><span class="hw-kicker">WEB + FUTURO PUENTE NATIVO</span></div>
        <div class="hw-compat-grid">
          <div><b>USB / MIDI</b><span id="hw-cap-midi">Comprobando…</span></div>
          <div><b>USB genérico</b><span id="hw-cap-usb">Comprobando…</span></div>
          <div><b>Audio</b><span id="hw-cap-audio">Comprobando…</span></div>
          <div><b>Bluetooth</b><span id="hw-cap-bt">Comprobando…</span></div>
          <div><b>Serie / adaptadores</b><span id="hw-cap-serial">Comprobando…</span></div>
          <div><b>Entorno seguro</b><span id="hw-cap-secure">Comprobando…</span></div>
        </div>
        <p class="hw-footnote">La detección de una conexión no garantiza control total ni audio multicanal. Algunos equipos necesitan drivers, adaptadores, protocolos del fabricante o el futuro puente nativo de MUSICTOOL. Bluetooth genérico no permite descubrir ni controlar cualquier aparato automáticamente.</p>
      </article>
      <article class="hw-card hw-reborn-note">
        <span class="hw-kicker">REBORN HARDWARE · PRINCIPIO DEL PROYECTO</span>
        <h3>Lo que ya tienes merece una segunda vida.</h3>
        <p>Un tocadiscos puede entrar por PHONO con preamplificación RIAA; una mesa analógica puede enviar audio a una interfaz; un sintetizador puede enviar MIDI y audio por separado. MUSICTOOL documentará la ruta correcta sin prometer compatibilidad imposible.</p>
      </article>
    </section>
  `;

  const list=$('#hw-device-list',host), profileList=$('#hw-profile-list',host);
  const caps=capabilities();
  const setText=(id,value)=>{const node=$('#'+id,host);if(node)node.textContent=value;};
  setText('hw-secure-status',caps.secure?'ENTORNO SEGURO':'SE REQUIERE HTTPS');
  setText('hw-cap-midi',caps.midi?'Disponible en este navegador':'No expuesto por este navegador');
  setText('hw-cap-usb',caps.usb?'API disponible · permiso requerido':'No disponible aquí');
  setText('hw-cap-audio',caps.audio?'API disponible · permiso requerido':'No disponible aquí');
  setText('hw-cap-bt',caps.bluetooth?'API disponible · compatibilidad limitada':'No disponible aquí');
  setText('hw-cap-serial',caps.serial?'API disponible · permiso requerido':'No disponible aquí');
  setText('hw-cap-secure',caps.secure?'Sí':'No');

  const addDevice=(title,detail)=>{
    const row=document.createElement('div');row.className='hw-device-row';
    row.innerHTML='<b>'+escapeHTML(title)+'</b><span>'+escapeHTML(detail)+'</span>';list.prepend(row);
  };
  const showError=(label,error)=>addDevice(label,error?.message||'No se pudo completar la conexión.');
  const renderProfiles=()=>{
    const profiles=readProfiles();
    profileList.innerHTML=profiles.length?profiles.map((p,i)=>'<div class="hw-profile-row"><div><b>'+escapeHTML(p.name)+'</b><span>'+escapeHTML([p.model,p.type,p.connections].filter(Boolean).join(' · '))+'</span></div><button type="button" data-remove-profile="'+i+'" aria-label="Eliminar perfil">×</button></div>').join(''):'<div class="hw-empty">Tu archivo todavía está vacío. Guarda aquí los equipos que quieras recuperar.</div>';
  };
  renderProfiles();

  host.addEventListener('click',async(event)=>{
    const button=event.target.closest('[data-action],[data-remove-profile]');
    if(!button||!host.contains(button))return;
    if(button.dataset.removeProfile!==undefined){
      const profiles=readProfiles();profiles.splice(Number(button.dataset.removeProfile),1);writeProfiles(profiles);renderProfiles();return;
    }
    const action=button.dataset.action;button.disabled=true;
    try{
      if(action==='midi'){
        if(!caps.midi)throw new Error('Este navegador no expone Web MIDI. En iPhone puede ser necesario el puente nativo o un equipo compatible con la app.');
        const access=await navigator.requestMIDIAccess({sysex:false});
        const inputs=[...access.inputs.values()],outputs=[...access.outputs.values()];
        inputs.forEach(p=>addDevice('MIDI IN · '+p.name,[p.manufacturer,p.state].filter(Boolean).join(' · ')||'Entrada detectada'));
        outputs.forEach(p=>addDevice('MIDI OUT · '+p.name,[p.manufacturer,p.state].filter(Boolean).join(' · ')||'Salida detectada'));
        if(!inputs.length&&!outputs.length)addDevice('MIDI','Permiso concedido, pero no se encontraron puertos MIDI.');
        access.onstatechange=()=>{list.querySelectorAll('.hw-device-row').forEach(n=>n.remove());[...access.inputs.values()].forEach(p=>addDevice('MIDI IN · '+p.name,p.state));[...access.outputs.values()].forEach(p=>addDevice('MIDI OUT · '+p.name,p.state));};
      }else if(action==='usb'){
        if(!caps.usb)throw new Error('WebUSB no está disponible en este navegador o dispositivo.');
        const device=await navigator.usb.requestDevice({filters:[]}).catch(async()=>navigator.usb.requestDevice({acceptAllDevices:true}));
        addDevice(device.productName||'Dispositivo USB',[device.manufacturerName,device.serialNumber?'N.º de serie disponible':''].filter(Boolean).join(' · ')||'Dispositivo autorizado. Aún requiere controlador compatible.');
      }else if(action==='audio'){
        if(!caps.audio)throw new Error('La API de audio no está disponible.');
        const stream=await navigator.mediaDevices.getUserMedia({audio:true});
        stream.getTracks().forEach(track=>track.stop());
        const devices=await navigator.mediaDevices.enumerateDevices();
        const inputs=devices.filter(d=>d.kind==='audioinput');
        inputs.forEach((d,i)=>addDevice('AUDIO IN '+(i+1),d.label||'Entrada detectada · nombre oculto por privacidad'));
        if(!inputs.length)addDevice('AUDIO','Permiso concedido, pero no se detectaron entradas.');
      }else if(action==='export'){
        const blob=new Blob([JSON.stringify(readProfiles(),null,2)],{type:'application/json'});
        const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='musictool-hardware-profiles.json';a.click();URL.revokeObjectURL(url);
      }else if(action==='import')$('#hw-import-file',host).click();
    }catch(error){showError(action.toUpperCase(),error);}
    finally{button.disabled=false;}
  });
  $('#hw-profile-form',host).addEventListener('submit',event=>{
    event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget).entries());
    const profiles=readProfiles();profiles.push({...data,id:crypto.randomUUID?.()||String(Date.now()),createdAt:new Date().toISOString()});writeProfiles(profiles);event.currentTarget.reset();renderProfiles();
  });
  $('#hw-import-file',host).addEventListener('change',async(event)=>{
    const file=event.target.files?.[0];if(!file)return;
    try{const parsed=JSON.parse(await file.text());if(!Array.isArray(parsed))throw new Error('El archivo no contiene una lista de perfiles.');
      const clean=parsed.filter(p=>p&&typeof p.name==='string').map(p=>({name:p.name,model:String(p.model||''),type:String(p.type||'Otro equipo'),connections:String(p.connections||''),notes:String(p.notes||''),id:p.id||String(Date.now()+Math.random()),createdAt:p.createdAt||new Date().toISOString()}));
      writeProfiles([...readProfiles(),...clean]);renderProfiles();addDevice('ARCHIVO IMPORTADO',clean.length+' perfil(es) añadidos.');
    }catch(error){showError('IMPORTACIÓN',error);}finally{event.target.value='';}
  });
}
