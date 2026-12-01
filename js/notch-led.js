import { state } from './state.js';
import { getMasterLevel } from './audio-engine.js';

export function mountNotchLed(){
  const strip=document.getElementById('notch-led-strip');
  const fill=document.getElementById('notch-led-fill');
  if(!strip||!fill||strip.dataset.mounted==='1')return;
  strip.dataset.mounted='1';
  let beatTimer=null;
  let frame=0;

  const onBeat=(event)=>{
    const detail=event.detail||{};
    strip.dataset.mode='beat';
    strip.dataset.accent=detail.accent?'true':'false';
    strip.dataset.beat=String(detail.beat||1);
    strip.classList.add('is-beat');
    fill.style.transform='scaleX(1)';
    if(beatTimer)clearTimeout(beatTimer);
    beatTimer=setTimeout(()=>{
      strip.classList.remove('is-beat');
      strip.dataset.mode=(state.isPlaying||state.isRecording)?'meter':'idle';
      strip.dataset.accent='false';
    },145);
  };
  window.addEventListener('musictool:beat',onBeat);

  const draw=()=>{
    const active=state.isPlaying||state.isRecording;
    if(active){
      const level=Math.max(0,Math.min(1,getMasterLevel()*2.8));
      strip.dataset.mode=strip.classList.contains('is-beat')?'beat':'meter';
      if(!strip.classList.contains('is-beat'))fill.style.transform='scaleX('+Math.max(.012,level).toFixed(3)+')';
      strip.setAttribute('aria-label','Medidor de salida '+Math.round(level*100)+' por ciento');
    }else if(!strip.classList.contains('is-beat')){
      strip.dataset.mode='idle';
      fill.style.transform='scaleX(.012)';
      strip.setAttribute('aria-label','Indicador de metrónomo y nivel de audio');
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
