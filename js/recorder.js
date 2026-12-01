// Microphone capture using getUserMedia + AudioWorklet (fallback ScriptProcessor).
// Records into an array of Float32Array chunks and, on stop, produces a Blob
// (WAV) plus a decoded AudioBuffer for the audio engine.

import { getContext, decodeAudio } from './audio-engine.js';
import { hasNativeAudioBridge, requestNativeAudioPermission, listNativeAudioInputs, startNativeAudioCapture, stopNativeAudioCapture } from './native-audio-bridge.js';

let stream = null;
let sourceNode = null;
let workletNode = null;
let scriptNode = null;
let monitorGain = null;
let captureGain = null;
let workletSilent = null;
let chunks = [];
let recording = false;
let acceptingChunks = false;
let workletStopResolver = null;
let sampleRate = 48000;
let activeDeviceId = null;
let nativePermissionGranted = false;
let nativeCaptureActive = false;
let nativeInputGain = 1;
let inputPeakDb = -60;
let inputPeakAt = 0;
function measureInputPeak(samples){let peak=0;for(let i=0;i<samples.length;i++)peak=Math.max(peak,Math.abs(samples[i]));if(peak>0){const db=20*Math.log10(peak);if(db>inputPeakDb||performance.now()-inputPeakAt>350)inputPeakDb=db;inputPeakAt=performance.now();}}
export function getInputPeakDb(){const age=performance.now()-inputPeakAt;if(age>80)inputPeakDb=Math.max(-60,inputPeakDb-Math.min(24,(age-80)*.035));return inputPeakDb;}

const WORKLET_URL = new URL('./worklets/recorder-processor.js', import.meta.url);
let workletReady = false;

export async function requestMic(deviceId = null) {
  if (hasNativeAudioBridge()) {
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }
    if (nativePermissionGranted && (deviceId || null) === activeDeviceId) return { native: true };
    const permission = await requestNativeAudioPermission();
    if (permission === false || permission?.granted === false) throw new Error('Microphone permission denied');
    const inputs = await listNativeAudioInputs();
    if (deviceId && inputs.length && !inputs.some(input => input.id === deviceId)) throw new Error('Selected audio input is no longer available');
    nativePermissionGranted = true;
    activeDeviceId = deviceId || null;
    return { native: true, inputs };
  }
  if (stream && (deviceId || null) === activeDeviceId) return stream;
  if (stream && (deviceId || null) !== activeDeviceId) {
    stream.getTracks().forEach(track => track.stop());
    stream = null;
  }
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error('getUserMedia not supported on this browser');
  }
  stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
      channelCount: 1,
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    },
    video: false,
  });
  activeDeviceId = deviceId || null;
  return stream;
}

export function hasMic() { return !!stream || nativePermissionGranted; }
export function getStream() { return stream; }
export async function listAudioInputs() {
  if (hasNativeAudioBridge()) return (await listNativeAudioInputs()).map(input => ({
    deviceId: input.id, label: input.name || 'Entrada de audio', kind: 'audioinput', native: true,
    channels: input.channels || null, sampleRates: input.sampleRates || []
  }));
  if (!navigator.mediaDevices?.enumerateDevices) return [];
  return (await navigator.mediaDevices.enumerateDevices()).filter(device => device.kind === 'audioinput');
}

export async function startRecording({ monitor = true, inputGainDb = 0, inputDeviceId = null } = {}) {
  inputPeakDb = -60; inputPeakAt = performance.now();
  if (hasNativeAudioBridge()) {
    await requestMic(inputDeviceId);
    chunks = [];
    recording = true;
    acceptingChunks = true;
    nativeCaptureActive = true;
    nativeInputGain = Math.pow(10, Math.max(-12, Math.min(12, Number(inputGainDb) || 0)) / 20);
    try {
      const result = await startNativeAudioCapture({
        deviceId: inputDeviceId,
        channels: 1,
        sampleRate: 48000,
        bufferFrames: 256,
        onStateChange: state => {
          const status = String(state?.state || state?.type || state || '').toLowerCase();
          if (status.includes('disconnect') || status.includes('interrupt') || status.includes('error')) {
            console.warn('Native audio route state:', state);
          }
        },
        onAudioChunk: chunk => {
          if (!acceptingChunks) return;
          const payload = chunk?.data ?? chunk;
          if (chunk?.sampleRate) sampleRate = Number(chunk.sampleRate) || sampleRate;
          if (payload instanceof Float32Array) appendNativeSamples(payload, chunk?.channels || 1);
          else if (payload instanceof ArrayBuffer) appendNativeSamples(new Float32Array(payload), chunk?.channels || 1);
          else if (ArrayBuffer.isView(payload)) {
            const view = new Float32Array(payload.buffer, payload.byteOffset, Math.floor(payload.byteLength / 4));
            appendNativeSamples(view, chunk?.channels || 1);
          }
        }
      });
      sampleRate = Number(result?.sampleRate || result?.actualSampleRate) || sampleRate;
      return { mode: 'native', sampleRate, channels: result?.channels || 1 };
    } catch (error) {
      nativeCaptureActive = false;
      recording = false;
      acceptingChunks = false;
      chunks = [];
      throw error;
    }
  }
  const ctx = getContext();
  await ctx.resume();
  await requestMic(inputDeviceId);
  sampleRate = ctx.sampleRate;
  chunks = [];
  recording = true;
  acceptingChunks = true;

  sourceNode = ctx.createMediaStreamSource(stream);

  // monitoring path (optional; user can hear themselves)
  monitorGain = ctx.createGain();
  monitorGain.gain.value = monitor ? 0.5 : 0;
  sourceNode.connect(monitorGain);
  monitorGain.connect(ctx.destination);

  // Dedicated input gain affects the recorded signal, not the monitor volume.
  captureGain = ctx.createGain();
  captureGain.gain.value = Math.pow(10, Math.max(-12, Math.min(12, Number(inputGainDb) || 0)) / 20);
  sourceNode.connect(captureGain);

  // capture path
  if (ctx.audioWorklet) {
    try {
      if (!workletReady) {
        await ctx.audioWorklet.addModule(WORKLET_URL);
        workletReady = true;
      }
      workletNode = new AudioWorkletNode(ctx, 'recorder-processor', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1 });
      workletSilent = ctx.createGain();
      workletSilent.gain.value = 0;
      workletNode.connect(workletSilent);
      workletSilent.connect(ctx.destination);
      workletNode.port.onmessage = (e) => {
        if (e.data instanceof Float32Array && acceptingChunks) { measureInputPeak(e.data); chunks.push(e.data); }
        if (e.data && e.data.type === 'stopped' && workletStopResolver) workletStopResolver();
      };
      captureGain.connect(workletNode);
      return { mode: 'worklet' };
    } catch (err) {
      console.warn('AudioWorklet unavailable, falling back', err);
    }
  }

  // Fallback: ScriptProcessor
  const bufSize = 4096;
  scriptNode = ctx.createScriptProcessor(bufSize, 1, 1);
  scriptNode.onaudioprocess = (ev) => {
    if (!recording) return;
    const inp = ev.inputBuffer.getChannelData(0);
    measureInputPeak(inp);
    const copy = new Float32Array(inp.length);
    copy.set(inp);
    chunks.push(copy);
  };
  captureGain.connect(scriptNode);
  const silent = ctx.createGain(); silent.gain.value = 0;
  scriptNode.connect(silent); silent.connect(ctx.destination);
  return { mode: 'scriptprocessor' };
}

function appendNativeSamples(input, channels = 1) {
  if (!(input instanceof Float32Array) || !input.length) return;
  if (channels <= 1) {
    const copy = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) copy[i] = input[i] * nativeInputGain;
    measureInputPeak(copy);
    chunks.push(copy);
    return;
  }
  const frames = Math.floor(input.length / channels);
  const mono = new Float32Array(frames);
  for (let frame = 0; frame < frames; frame++) {
    let sum = 0;
    for (let channel = 0; channel < channels; channel++) sum += input[frame * channels + channel] || 0;
    mono[frame] = (sum / channels) * nativeInputGain;
  }
  measureInputPeak(mono);
  chunks.push(mono);
}

export function setMonitor(on) {
  if (monitorGain) monitorGain.gain.value = on ? 0.5 : 0;
}

export async function stopRecording() {
  recording = false;
  if (nativeCaptureActive) {
    try { await stopNativeAudioCapture(); }
    finally { nativeCaptureActive = false; }
  }
  if (workletNode) {
    // Drain audio-thread messages before closing the port; otherwise the final blocks can be lost.
    await new Promise((resolve) => {
      const timeout = setTimeout(() => { workletStopResolver = null; resolve(); }, 300);
      workletStopResolver = () => { clearTimeout(timeout); workletStopResolver = null; resolve(); };
      try { workletNode.port.postMessage({ cmd: 'stop' }); } catch { clearTimeout(timeout); workletStopResolver = null; resolve(); }
    });
    acceptingChunks = false;
    try { workletNode.disconnect(); } catch {}
    workletNode = null;
    if (workletSilent) { try { workletSilent.disconnect(); } catch {} workletSilent = null; }
  }
  acceptingChunks = false;
  if (scriptNode) {
    try { scriptNode.disconnect(); } catch {}
    scriptNode = null;
  }
  if (sourceNode) {
    try { sourceNode.disconnect(); } catch {}
    sourceNode = null;
  }
  if (captureGain) {
    try { captureGain.disconnect(); } catch {}
    captureGain = null;
  }
  if (monitorGain) {
    try { monitorGain.disconnect(); } catch {}
    monitorGain = null;
  }

  if (chunks.length === 0) {
    return { wavBlob: null, audioBuffer: null, peaks: null };
  }

  const totalLen = chunks.reduce((n, c) => n + c.length, 0);
  const merged = new Float32Array(totalLen);
  let off = 0;
  for (const c of chunks) { merged.set(c, off); off += c.length; }
  chunks = [];

  const wavBlob = encodeWav(merged, sampleRate);
  const arrayBuffer = await wavBlob.arrayBuffer();
  let audioBuffer = null;
  try {
    audioBuffer = await decodeAudio(arrayBuffer);
  } catch (e) {
    console.error('decode failed', e);
  }

  return { wavBlob, audioBuffer, peaks: null, duration: totalLen / sampleRate };
}

export function encodeWav(samples, sr) {
  const numSamples = samples.length;
  const buf = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buf);
  writeStr(view, 0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(view, 8, 'WAVE');
  writeStr(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sr, true);
  view.setUint32(28, sr * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(view, 36, 'data');
  view.setUint32(40, numSamples * 2, true);
  let peak = 0;
  for (let i = 0; i < numSamples; i++) peak = Math.max(peak, Math.abs(samples[i]));
  // Preserve headroom if digital input gain produces samples outside full scale.
  const scale = peak > 0.98 ? 0.98 / peak : 1;
  let off = 44;
  for (let i = 0; i < numSamples; i++) {
    const s = Math.max(-1, Math.min(1, samples[i] * scale));
    view.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
    off += 2;
  }
  return new Blob([view], { type: 'audio/wav' });
}

function writeStr(view, off, s) {
  for (let i = 0; i < s.length; i++) view.setUint8(off + i, s.charCodeAt(i));
}