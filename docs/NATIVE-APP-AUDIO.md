# MUSICTOOL native audio integration contract (V8.9)

This document defines the audio boundary for a future native iOS/Android host. It does **not** implement a compiled app, a CoreAudio plugin, or a driver. The browser build continues to use getUserMedia + AudioWorklet where available.

## JavaScript host contract

The native host injects `window.MUSICTOOLNativeAudio` before the DAW boots:

- `requestPermission()` -> permission result; reject with a useful message when denied.
- `enumerateInputs()` -> array of `{ id, name, channels?, sampleRates?, isDefault? }`.
- `getRouteState()` -> optional current route metadata (input/output names, sample rate, channel counts, route type).
- `startCapture({ deviceId, channels, sampleRate, bufferFrames, onAudioChunk, onStateChange, onLevel })` -> start result.
- `stopCapture()` -> stop result after pending audio callbacks have drained.

Audio chunks should be delivered as typed arrays or ArrayBuffers, not JSON number arrays or base64 strings. Preferred chunk shape:
`{ data: Float32Array, sampleRate, channels, timestamp }`.
Samples are interleaved when channels > 1. Timestamp must use a monotonic clock and describe the first frame in the chunk. The web adapter currently downmixes interleaved input to mono for the existing WAV take format; future multichannel recording should preserve channel layout in the clip model.

The host must not call JavaScript for every individual sample. Use bounded chunks (for example 128–512 frames), avoid unbounded queues, and apply back-pressure or drop with an explicit overrun state rather than growing memory indefinitely. The native audio engine should own real-time mixing/playback in the eventual app; the JS bridge is a transition boundary, not a recommendation to shuttle a full DAW audio graph through JSON.

## iOS implementation

- Use AVAudioSession with the appropriate recording/playback category and mode; request microphone permission.
- Enumerate/select routes using AVAudioSession route information and CoreAudio where appropriate.
- Use AVAudioEngine inputNode / tap or an equivalent CoreAudio I/O path for capture.
- Handle route changes, interruptions, media-services resets, sample-rate changes, Bluetooth/USB attach-detach, and app foreground/background transitions.
- USB class-compliant interfaces such as the MOOER can appear only when iOS recognizes and exposes them as an audio route. The app cannot force a device that iOS does not expose.
- Configure preferred I/O buffer duration as a request, then report the actual hardware sample rate and buffer size.

## Android implementation

- Prefer Oboe (AAudio where supported) for low-latency native input; use AudioRecord as a compatibility fallback.
- Handle runtime RECORD_AUDIO permission, device callbacks/hot-plug, input device selection, route changes, stream disconnection and sample-rate negotiation.
- Report actual sample rate, channel count, burst size and latency characteristics rather than assuming requested values were accepted.

## Lifecycle and safety

- Permission denial must not crash or block the DAW; keep browser capture available when appropriate.
- Emit state changes for connecting, ready, capturing, interrupted, disconnected, overrun and error.
- On stop, drain final audio chunks before resolving.
- On device removal or interruption, stop cleanly and finalize only captured audio; never fabricate silence as if it were recorded input.
- Keep audio devices distinct from MIDI devices. A USB audio interface is not automatically a MIDI controller.
- Monitoring is a separate output route and must be opt-in to avoid feedback.
- Never run allocation-heavy work, file encoding, UI updates or JS callbacks on a native real-time audio thread. Copy bounded buffers to a safe bridge queue first.

## Acceptance tests before release

1. iPhone: internal microphone capture, USB interface attach/detach, input selection, route changes, interruption and permission denial.
2. iPhone: confirm the selected USB interface—not the built-in microphone—is the source in the recorded take.
3. Android: built-in mic, USB class-compliant interface, hot-plug and stream-disconnect recovery.
4. Verify 44.1/48 kHz negotiation, mono/stereo handling, timestamps, clipping, no stuck capture, and stop-tail integrity.
5. Measure round-trip/input latency on physical devices; do not infer it from buffer settings.
6. Record a sustained guitar signal and confirm the waveform and playback match the selected hardware input.

Until these tests pass in a native build, this bridge is an integration foundation only and does not change iOS Safari's USB-audio capabilities.
