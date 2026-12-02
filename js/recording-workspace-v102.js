// V10.2 — dedicated physical-input and recording workspace controls.
import { state, createTrack } from './state.js';
import { requestMic, listAudioInputs, getInputPeakDb } from './recorder.js';
import { saveProject } from './storage.js';
import { refreshAll } from './playlist.js';
import { toast } from './transport.js';

const byId = id => document.getElementById(id);
const roleNames = {
  voice:'Voz / Micrófono', guitar:'Guitarra', bass:'Bajo',
  keyboard:'Teclado', 'drum-mic':'Micrófono batería', line:'Entrada de línea'
};
let meterFrame = null;

function selectedAudioTrack() {
  return state.tracks.find(track => track.id === state.selectedTrackId && track.kind === 'audio') || null;
}
function renderTarget() {
  const track = selectedAudioTrack();
  const name = byId('recording-target-name');
  const arm = byId('workspace-arm-track');
  const device = byId('workspace-input-device');
  const status = byId('workspace-record-state');
  if (name) name.textContent = track ? track.name + (track.armed ? ' · ARMADA' : '') : 'Selecciona una pista de audio';
  if (arm) {
    arm.disabled = !track;
    arm.classList.toggle('is-armed', !!track?.armed);
    arm.textContent = track?.armed ? 'PISTA ARMADA' : 'ARMAR PISTA';
  }
  if (device && track && device.value !== (track.inputDeviceId || '')) device.value = track.inputDeviceId || '';
  if (status) {
    status.textContent = state.isRecording ? 'GRABANDO' : state.isPlaying ? 'REPRODUCIENDO' : 'LISTO';
    status.classList.toggle('is-recording', !!state.isRecording);
  }
}
async function detectInputs() {
  const button = byId('workspace-detect-inputs');
  const select = byId('workspace-input-device');
  const track = selectedAudioTrack();
  if (!select) return;
  if (button) { button.disabled = true; button.textContent = 'SOLICITANDO PERMISO…'; }
  try {
    await requestMic(track?.inputDeviceId || null);
    const inputs = await listAudioInputs();
    const previous = track?.inputDeviceId || select.value;
    select.replaceChildren(new Option('Entrada predeterminada', ''));
    inputs.forEach((input, index) => {
      const option = new Option(input.label || ('Entrada de audio ' + (index + 1)), input.deviceId);
      select.append(option);
    });
    select.value = inputs.some(input => input.deviceId === previous) ? previous : '';
    if (track) {
      track.inputDeviceId = select.value || null;
      await saveProject();
    }
    toast(inputs.length ? inputs.length + ' entrada(s) disponibles' : 'No se detectaron entradas adicionales; se usará la predeterminada');
  } catch (error) {
    toast(error?.message || 'No se pudo acceder a las entradas de audio');
  } finally {
    if (button) { button.disabled = false; button.textContent = 'DETECTAR ENTRADAS'; }
    renderTarget();
  }
}
export function mountRecordingWorkspace() {
  const detect = byId('workspace-detect-inputs');
  const device = byId('workspace-input-device');
  const monitor = byId('workspace-monitor');
  const arm = byId('workspace-arm-track');
  const add = byId('workspace-add-audio-track');
  if (!detect || !device || !monitor || !arm || !add) return;

  monitor.checked = !!state.inputMonitor;
  monitor.addEventListener('change', async () => {
    state.inputMonitor = monitor.checked;
    await saveProject();
    toast(monitor.checked ? 'Monitorización activada · usa auriculares para evitar acoples' : 'Monitorización desactivada');
  });
  detect.addEventListener('click', detectInputs);
  device.addEventListener('change', async () => {
    const track = selectedAudioTrack();
    if (!track) { toast('Selecciona una pista de audio primero'); device.value = ''; return; }
    track.inputDeviceId = device.value || null;
    await saveProject();
    toast('Entrada asignada a ' + track.name);
  });
  arm.addEventListener('click', async () => {
    const track = selectedAudioTrack();
    if (!track) return toast('Selecciona una pista de audio');
    state.tracks.forEach(item => { item.armed = item.id === track.id; });
    await saveProject();
    refreshAll();
    renderTarget();
    toast('Pista preparada para grabar: ' + track.name);
  });
  add.addEventListener('click', async () => {
    const role = byId('workspace-track-role')?.value || 'voice';
    const track = createTrack('audio', roleNames[role] || 'Audio');
    track.inputRole = role;
    track.channelType = 'audio';
    track.armed = true;
    state.tracks.forEach(item => { if (item.id !== track.id) item.armed = false; });
    state.selectedTrackId = track.id;
    await saveProject();
    refreshAll();
    renderTarget();
    toast('Pista creada y armada · ' + track.name);
  });

  // Keep the dock synchronized with track selection and transport without
  // rebuilding the controls or interrupting an active recording.
  const sync = () => {
    renderTarget();
    const db = state.isRecording ? getInputPeakDb() : -60;
    const normalized = Math.max(0, Math.min(1, (db + 60) / 60));
    const fill = byId('workspace-input-meter');
    const output = byId('workspace-input-db');
    const meter = fill?.parentElement;
    if (fill) fill.style.width = (normalized * 100).toFixed(1) + '%';
    if (output) output.textContent = db <= -59.5 ? '−∞ dB' : db.toFixed(1) + ' dB';
    if (meter) meter.setAttribute('aria-valuenow', String(Math.round(db)));
    meterFrame = setTimeout(sync, 80);
  };
  sync();
}
