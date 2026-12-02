// V9 explicit close controls for open panels and drawers.
function attachClose(details){
 if(details.dataset.v9CloseReady)return;details.dataset.v9CloseReady='1';
 const add=()=>{if(!details.open)return;let panel=details.querySelector('.edit-tools-panel,.toolbar-more-menu,.workspace-more-menu,.midi-roll-host');if(!panel)panel=details;
  if(panel.querySelector(':scope > .v9-window-close'))return;
  const b=document.createElement('button');b.type='button';b.className='v9-window-close';b.textContent='×';b.setAttribute('aria-label','Cerrar ventana');
  b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();details.open=false;});
  panel.prepend(b);
 };
 details.addEventListener('toggle',add);if(details.open)add();
}
function initCloseControls(){
 document.querySelectorAll('details').forEach(attachClose);
 const observer=new MutationObserver(records=>records.forEach(record=>record.addedNodes.forEach(node=>{if(node.nodeType!==1)return;if(node.matches?.('details'))attachClose(node);node.querySelectorAll?.('details').forEach(attachClose);} )));
 observer.observe(document.body,{childList:true,subtree:true});
 document.addEventListener('keydown',e=>{if(e.key==='Escape')document.querySelectorAll('details[open]').forEach(d=>d.open=false);});
 document.addEventListener('pointerdown',e=>{document.querySelectorAll('details[open]').forEach(d=>{if(!d.contains(e.target))d.open=false;});});
}
export {initCloseControls};
