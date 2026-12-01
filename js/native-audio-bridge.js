// Native audio adapter contract for a future iOS/Android shell.
// The shell injects window.MUSICTOOLNativeAudio. Browser capture remains the fallback.
export function getNativeAudioBridge(){
  const b=globalThis.MUSICTOOLNativeAudio;
  return b && typeof b.startCapture==='function' && typeof b.stopCapture==='function' ? b : null;
}
export function hasNativeAudioBridge(){ return !!getNativeAudioBridge(); }
export async function requestNativeAudioPermission(){
  const b=getNativeAudioBridge();
  if(!b) throw new Error('Native audio bridge not installed');
  if(typeof b.requestPermission==='function') return b.requestPermission();
  return {granted:true};
}
export async function listNativeAudioInputs(){
  const b=getNativeAudioBridge();
  if(!b || typeof b.enumerateInputs!=='function') return [];
  const result=await b.enumerateInputs();
  return Array.isArray(result) ? result : (result?.inputs || []);
}
export async function getNativeAudioRoute(){
  const b=getNativeAudioBridge();
  if(!b || typeof b.getRouteState!=='function') return null;
  return b.getRouteState();
}
export async function startNativeAudioCapture(options={}){
  const b=getNativeAudioBridge();
  if(!b) throw new Error('Native audio bridge not installed');
  return b.startCapture({
    deviceId:options.deviceId || null,
    channels:options.channels || 1,
    sampleRate:options.sampleRate || 48000,
    bufferFrames:options.bufferFrames || 256,
    onAudioChunk:chunk=>options.onAudioChunk?.(chunk),
    onStateChange:state=>options.onStateChange?.(state),
    onLevel:level=>options.onLevel?.(level)
  });
}
export async function stopNativeAudioCapture(){
  const b=getNativeAudioBridge();
  if(b) return b.stopCapture();
  return null;
}
