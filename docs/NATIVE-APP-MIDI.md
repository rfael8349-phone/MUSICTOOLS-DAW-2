# MUSICTOOL native app MIDI integration contract

## Goal
Keep MIDI recording, note editing, sound banks and project format shared between web and native iOS/Android. The native shell supplies device access; the DAW owns editing and playback.

## JavaScript bridge
Before DAW modules initialize, inject `window.MUSICTOOLNativeMIDI`:

```ts
type MidiInput = { id: string; name: string; manufacturer?: string; state?: 'connected'|'disconnected' };
type MidiMessage = { inputId: string; inputName?: string; data: number[]; timestamp?: number };
interface MUSICTOOLNativeMIDI {
  connect(handlers: { onMessage(message: MidiMessage): void; onStateChange?(state: { inputs: MidiInput[] }): void }): Promise<{ inputs: MidiInput[] }>;
  listInputs(): Promise<MidiInput[]>;
  disconnect(): Promise<void>;
}
```

- Forward raw MIDI bytes without translating pitch, velocity or channel.
- Preserve note-on/off, velocity-zero note-off, sustain CC64, pitch bend, modulation, aftertouch, program changes and controllers.
- Use one monotonic timestamp source across devices; never use wall-clock time for event ordering.
- Hot-plug changes update inputs and call `onStateChange`.
- Do not request SysEx unless a user explicitly enables a device feature.
- Disconnect must release held notes and close native ports.

## iOS
Use CoreMIDI for USB MIDI, Bluetooth MIDI and network MIDI where supported. Forward MIDIPacketList bytes as raw data. Request Bluetooth permissions only when needed. Audio input is a separate CoreAudio/AVAudioEngine path and must not be represented as MIDI.

## Android
Use Android MIDI API (MidiManager, MidiDevice, MidiInputPort) for USB/Bluetooth MIDI. Handle attach/detach and close ports on disconnect. Keep audio routing separate (AAudio/Oboe/AudioRecord as appropriate).

## Timing and recording
- Timestamp at native receipt, then convert to the DAW monotonic clock.
- Keep simultaneous notes from different inputs/channels independent.
- Record note-on velocity, note-off duration, channel and input identity.
- Handle stuck notes on disconnect, app background, transport stop or permission loss; release held voices and close ports.
- Compatible clip core: `{ pitch, time, duration, velocity, channel, source }`. Add optional controller event arrays without breaking older clips.
- Quantization should be non-destructive by retaining original timing or be an explicit edit operation.

## Sound-bank architecture
MIDI clips describe performance, not sample choice. Track instrument/bank resolves notes to original/CC0 samples or synthesized voices. Changing bank must not rewrite recorded notes. Drum maps should support General MIDI and user-remappable e-drum pads.

## Release acceptance tests
1. USB keyboard, Bluetooth MIDI keyboard and e-drum connect/disconnect.
2. Overlapping chord notes with independent note-offs.
3. Velocity layers, sustain, pitch bend and modulation.
4. Hot-plug during playback/recording with no stuck notes.
5. Recording during transport with accurate timing and count-in.
6. Reopen a project and replay clips with another bank.
7. Test interface audio input separately from MIDI.
8. Test background/foreground, screen lock, interruptions and permission denial.
9. Measure MIDI latency and jitter under multi-track playback.

## Current web fallback
Without the native bridge, MUSICTOOL uses `navigator.requestMIDIAccess` where Web MIDI is supported. Browsers without Web MIDI cannot connect external MIDI controllers through this web interface. This contract is an integration point only: this branch does not contain a compiled app or native CoreMIDI implementation.