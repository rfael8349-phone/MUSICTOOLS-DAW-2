import { state } from './state.js';
import { getMasterPeakDb } from './audio-engine.js';
import { getInputPeakDb } from './recorder.js';

export function mountNotchLed(){
  const strip=document.getElementById('notch-led-strip');
  const fill=document.getElementById('notch-led-fill');
  const landscapeFill=document.getElementById('notch-led-fill-landscape');
  if(!strip||!fill||strip.dataset.mounted==='1')return;
  const fills=[fill,landscapeFill].filter(Boolean);
  const probe=document.createElement('div');
  probe.style.cssText='position:fixed;visibility:hidden;pointer-events:none;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
  document.body.appendChild(probe);
  const readInsets=()=>{const c=getComputedStyle(probe);return {top:parseFloat(c.paddingTop)||0,right:parseFloat(c.paddingRight)||0,bottom:parseFloat(c.paddingBottom)||0,left:parseFloat(c.paddingLeft)||0};};
  const isPhone=/iPhone|iPod/.test(navigator.userAgent);
  const updateDeviceLayout=()=>{
    const landscape=window.matchMedia('(orientation: landscape)').matches;
    const inset=readInsets();
    strip.dataset.orientation=landscape?'landscape':'portrait';
    strip.dataset.deviceNotch=isPhone?'iphone':(Math.max(inset.top,inset.left,inset.right)>0?'safe-area':'generic');
    strip.dataset.notchSide=landscape?(inset.right>inset.left?'right':'left'):'top';
    strip.style.setProperty('--notch-safe-top',inset.top+'px');
    strip.style.setProperty('--notch-safe-left',inset.left+'px');
    strip.style.setProperty('--notch-safe-right',inset.right+'px');
  };
  updateDeviceLayout();
  window.addEventListener('resize',updateDeviceLayout,{passive:true});
  window.addEventListener('orientationchange',()=>requestAnimationFrame(updateDeviceLayout),{passive:true});
  window.visualViewport?.addEventListener('resize',updateDeviceLayout,{passive:true});
  strip.dataset.mounted='1';
  let beatTimer=null;
  let frame=0;
  let lastDb=-60;

  const setSignalState=(db)=>{
    lastDb=db;
    // Keep a useful headroom warning: amber from -6 dBFS, red from -3 dBFS.
    strip.dataset.alert=db>=-3?'clip':db>=-6?'warning':'safe';
    const visible=Math.max(0,Math.min(1,(db+36)/36));
    const offset=String(1000-(Math.max(.012,visible)*1000));fills.forEach(path=>path.style.strokeDashoffset=offset);
    strip.setAttribute('aria-label',db>=-3
      ? 'Nivel crítico: reduce la ganancia o el volumen. Pico '+db.toFixed(1)+' dBFS'
      : db>=-6
        ? 'Nivel alto: deja más margen bajando la ganancia. Pico '+db.toFixed(1)+' dBFS'
        : 'Nivel de señal correcto. Pico '+db.toFixed(1)+' dBFS');
  };

  const onBeat=(event)=>{
    const detail=event.detail||{};
    strip.dataset.mode='beat';
    strip.dataset.accent=detail.accent?'true':'false';
    strip.dataset.beat=String(detail.beat||1);
    strip.classList.add('is-beat');
    fills.forEach(path=>path.style.strokeDashoffset='0');
    if(beatTimer)clearTimeout(beatTimer);
    beatTimer=setTimeout(()=>{
      strip.classList.remove('is-beat');
      strip.dataset.mode=(state.isPlaying||state.isRecording)?'meter':'idle';
      strip.dataset.accent='false';
      if(state.isPlaying||state.isRecording)setSignalState(lastDb);
    },145);
  };
  window.addEventListener('musictool:beat',onBeat);

  const draw=()=>{
    const active=state.isPlaying||state.isRecording;
    if(active){
      const db=state.isRecording?getInputPeakDb():getMasterPeakDb();
      strip.dataset.mode=strip.classList.contains('is-beat')?'beat':'meter';
      if(!strip.classList.contains('is-beat'))setSignalState(db);
    }else if(!strip.classList.contains('is-beat')){
      strip.dataset.mode='idle';
      strip.dataset.alert='safe';
      fills.forEach(path=>path.style.strokeDashoffset='860');
      strip.setAttribute('aria-label','Metrónomo visual y medidor de nivel listos');
    }
    frame=requestAnimationFrame(draw);
  };
  frame=requestAnimationFrame(draw);
  return ()=>{
    cancelAnimationFrame(frame);
    if(beatTimer)clearTimeout(beatTimer);
    window.removeEventListener('musictool:beat',onBeat);
    strip.dataset.mounted='0';probe.remove();window.removeEventListener('resize',updateDeviceLayout);window.visualViewport?.removeEventListener('resize',updateDeviceLayout);
  };
}
