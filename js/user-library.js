// MUSICTOOL V9.4 — persistent local asset shelf for user-imported samples and MIDI files.
const DB='musictool-user-library',STORE='assets',VERSION=1;
const categories=['Samples','Percusión','Vientos','Teclas','Sintetizadores','MIDI','Otros'];
function openDB(){return new Promise((resolve,reject)=>{const req=indexedDB.open(DB,VERSION);req.onupgradeneeded=()=>{const db=req.result;if(!db.objectStoreNames.contains(STORE))db.createObjectStore(STORE,{keyPath:'id'});};req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});}
async function request(mode,fn){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,mode),store=tx.objectStore(STORE),req=fn(store);req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);tx.oncomplete=()=>db.close();tx.onerror=()=>{db.close();reject(tx.error);};});}
const id=()=>globalThis.crypto?.randomUUID?.()||('asset-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
const formatSize=n=>n<1048576?(n/1024).toFixed(0)+' KB':(n/1048576).toFixed(1)+' MB';
export async function mountUserLibrary(host){
 if(!host)return;host.replaceChildren();
 const panel=document.createElement('section');panel.className='user-library-panel';
 const head=document.createElement('div');head.className='user-library-head';
 const title=document.createElement('h3');title.textContent='MIS DESCARGAS · BIBLIOTECA LOCAL';
 const tools=document.createElement('div');tools.className='user-library-tools';
 const search=document.createElement('input');search.type='search';search.placeholder='Buscar por nombre o categoría…';search.setAttribute('aria-label','Buscar recursos guardados');
 const importLabel=document.createElement('label');importLabel.className='btn accent';importLabel.textContent='＋ IMPORTAR RECURSOS';
 const picker=document.createElement('input');picker.type='file';picker.multiple=true;picker.accept='audio/*,.wav,.mp3,.m4a,.aiff,.ogg,.flac,.mid,.midi,.sf2,.sfz,.zip';picker.hidden=true;importLabel.append(picker);
 tools.append(search,importLabel);head.append(title,tools);
 const list=document.createElement('div');list.className='user-library-list';panel.append(head,list);host.append(panel);
 let assets=[],urls=[];
 const draw=()=>{
  urls.forEach(URL.revokeObjectURL);urls=[];list.replaceChildren();
  const q=search.value.trim().toLocaleLowerCase();
  const shown=assets.filter(a=>(a.name+' '+a.category).toLocaleLowerCase().includes(q));
  if(!shown.length){const empty=document.createElement('p');empty.className='user-library-empty';empty.textContent=assets.length?'No hay recursos que coincidan con la búsqueda.':'Todavía no hay recursos guardados. Importa muestras, loops, MIDI o archivos de instrumentos para tenerlos organizados en este dispositivo.';list.append(empty);return;}
  shown.forEach(asset=>{
   const card=document.createElement('article');card.className='user-library-item';
   const name=document.createElement('strong');name.textContent=asset.name;
   const meta=document.createElement('small');meta.textContent=formatSize(asset.size)+' · '+new Date(asset.addedAt).toLocaleDateString();
   const category=document.createElement('select');categories.forEach(c=>{const o=document.createElement('option');o.value=c;o.textContent=c;category.append(o);});category.value=categories.includes(asset.category)?asset.category:'Otros';
   category.onchange=async()=>{asset.category=category.value;await request('readwrite',s=>s.put(asset));};
   card.append(name,meta,category);
   if(asset.type.startsWith('audio/')){const audio=document.createElement('audio');const url=URL.createObjectURL(asset.blob);urls.push(url);audio.controls=true;audio.preload='none';audio.src=url;card.append(audio);}
   const actions=document.createElement('div');actions.className='user-library-item-actions';
   const save=document.createElement('button');save.className='btn';save.type='button';save.textContent='DESCARGAR';save.onclick=()=>{const url=URL.createObjectURL(asset.blob),a=document.createElement('a');a.href=url;a.download=asset.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
   const remove=document.createElement('button');remove.className='btn';remove.type='button';remove.textContent='ELIMINAR';remove.onclick=async()=>{if(!confirm('¿Eliminar '+asset.name+' de la biblioteca local?'))return;await request('readwrite',s=>s.delete(asset.id));await refresh();};
   actions.append(save,remove);card.append(actions);list.append(card);
  });
 };
 const refresh=async()=>{try{assets=(await request('readonly',s=>s.getAll())).sort((a,b)=>b.addedAt-a.addedAt);draw();}catch(e){list.textContent='No se pudo abrir la biblioteca local: '+(e.message||e);}};
 search.oninput=draw;
 picker.onchange=async()=>{const files=[...picker.files];for(const file of files){const ext=file.name.split('.').pop().toLowerCase();const category=/^audio\//.test(file.type)?'Samples':['mid','midi'].includes(ext)?'MIDI':ext==='sf2'||ext==='sfz'?'Sintetizadores':ext==='zip'?'Otros':'Otros';const asset={id:id(),name:file.name,size:file.size,type:file.type||'application/octet-stream',category,addedAt:Date.now(),blob:file};await request('readwrite',s=>s.put(asset));}picker.value='';await refresh();};
 await refresh();
}
