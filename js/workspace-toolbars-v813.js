// MUSICTOOL V8.13 — contextual workspace toolbars.
const $ = (id) => document.getElementById(id);
const NAV = (target) => document.querySelector('.nav-btn[data-target="'+target+'"]')?.click();

function makeIcon(name){
 const paths={
  arrangement:'<path d="M3 5h18v14H3zM3 10h18M8 5v5M14 10v4M18 10v6"/>',
  mixer:'<path d="M4 4v16M10 4v16M16 4v16M22 4v16M2 9h4M8 15h4M14 7h4M20 12h3"/>',
  midi:'<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  record:'<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none"/>',
  video:'<rect x="3" y="5" width="13" height="14" rx="2"/><path d="m16 10 5-3v10l-5-3z"/>',
  library:'<path d="M4 5h16v14H4zM8 5v14M12 8h5M12 12h5M12 16h5"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  back:'<path d="m14 5-7 7 7 7M7 12h13"/>'
 };
 const s=document.createElement('span');s.className='ws-tool-icon';s.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+(paths[name]||paths.back)+'</svg>';return s;
}
function actionButton(label,icon,run,primary=false){
 const b=document.createElement('button');b.type='button';b.className='ws-tool-action'+(primary?' is-primary':'');b.append(makeIcon(icon));const t=document.createElement('span');t.textContent=label;b.append(t);b.addEventListener('click',run);return b;
}
function createBar({target,title,subtitle,icon,actions=[]}){
 const bar=document.createElement('header');bar.className='workspace-contextbar';bar.dataset.workspaceToolbar=target;
 const identity=document.createElement('div');identity.className='workspace-context-identity';identity.append(makeIcon(icon));
 const copy=document.createElement('div');copy.className='workspace-context-copy';
 const name=document.createElement('strong');name.textContent=title;
 const desc=document.createElement('span');desc.textContent=subtitle;
 copy.append(name,desc);identity.append(copy);bar.append(identity);
 const tools=document.createElement('div');tools.className='workspace-context-actions';actions.forEach(a=>tools.append(actionButton(a.label,a.icon,a.run,a.primary)));bar.append(tools);
 return bar;
}
export function mountWorkspaceToolbars(){
 const configs=[
  {target:'mixer',title:'MEZCLA',subtitle:'Canales · niveles · panorama · procesamiento',icon:'mixer',actions:[
   {label:'AÑADIR PISTA',icon:'plus',primary:true,run:()=>$('#btn-add-audio-track')?.click()},
   {label:'ARREGLO',icon:'arrangement',run:()=>NAV('playlist')}
  ]},
  {target:'pianoroll',title:'COMPOSITOR',subtitle:'Instrumento · interpretación MIDI · edición de notas',icon:'midi',actions:[
   {label:'GRABAR MIDI',icon:'record',primary:true,run:()=>NAV('studio')},
   {label:'BATERÍA',icon:'mixer',run:()=>NAV('drummachine')}
  ]},
  {target:'studio',title:'GRABACIÓN',subtitle:'Entradas de audio · controlador MIDI · tomas',icon:'record',actions:[
   {label:'COMPOSITOR',icon:'midi',run:()=>NAV('pianoroll')},
   {label:'ARREGLO',icon:'arrangement',run:()=>NAV('playlist')}
  ]},
  {target:'video',title:'VÍDEO',subtitle:'Captura audiovisual · sincronización · exportación',icon:'video',actions:[
   {label:'VOLVER AL ARREGLO',icon:'back',primary:true,run:()=>NAV('playlist')}
  ]},
  {target:'gear',title:'BIBLIOTECA',subtitle:'Instrumentos virtuales · procesadores · cadenas',icon:'library',actions:[
   {label:'MEZCLA',icon:'mixer',run:()=>NAV('mixer')},
   {label:'GRABACIÓN',icon:'record',run:()=>NAV('studio')}
  ]}
 ];
 for(const cfg of configs){
  const view=$('view-'+cfg.target);if(!view||view.querySelector('[data-workspace-toolbar]'))continue;
  view.prepend(createBar(cfg));
 }
 // These workspaces already render their own section headings; the contextual bar
 // becomes the single consistent heading while the original heading stays in the DOM.
 document.querySelector('#view-mixer .placeholder-panel>h2')?.setAttribute('hidden','');
 document.querySelector('#view-mixer .placeholder-panel>.muted')?.setAttribute('hidden','');
 document.querySelector('#view-pianoroll .creative-heading')?.setAttribute('hidden','');
 document.querySelector('#view-gear .gear-hero')?.setAttribute('hidden','');
}
