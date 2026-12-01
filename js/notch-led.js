import { state } from './state.js';
import { getMasterPeakDb } from './audio-engine.js';\nimport { getInputPeakDb } from './recorder.js';

export function mountNotchLed(){
  const strip=document.getElementById('notch-led-strip');
  const fill=document.getElementById('notch-led-fill');
  if(!strip||!fill||strip.dataset.mounted==='1')return;
  strip.dataset.mounted='1';
  let beatTimer=null;
  let frame=0;
  let lastDb=-60;

  const setSignalState=(db)=>{
    lastDb=db;
    // Keep a useful headroom warning: amber from -6 dBFS, red from -3 dBFS.
    strip.dataset.alert=db>=-3?'clip':db>=-6?'warning':'safe';
    const visible=Math.max(0,Math.min(1,(db+36)/36));
    fill.style.strokeDashoffset=String(1000-(Math.max(.012,visible)*1000));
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
    fill.style.strokeDashoffset='0';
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
      fill.style.strokeDashoffset='1000';
      strip.setAttribute('aria-label','Metrónomo visual y medidor de nivel listos');
    }
    frame=requestAnimationFrame(draw);
  };
  frame=requestAnimationFrame(draw);
  return ()=>{
    cancelAnimationFrame(frame);
    if(beatTimer)clearTimeout(beatTimer);
    window.removeEventListener('musictool:beat',onBeat);
    strip.dataset.mounted='0';
  };
}
