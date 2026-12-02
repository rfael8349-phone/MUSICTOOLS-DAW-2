# HARDWARE LINK + REBORN HARDWARE — Architecture V9.1

## Product principle
MUSICTOOL should reuse existing musical equipment wherever a documented connection path exists. Never claim universal plug-and-play compatibility.

## Integration layers
1. **Audio transport** — browser/native audio input and output devices. USB interfaces, analog mixers and turntables need appropriate hardware; PHONO sources require an RIAA preamp unless built in.
2. **Control transport** — MIDI 1.0 (DIN/USB/Bluetooth MIDI where host support exists), OSC, Mackie Control and manufacturer APIs/protocols.
3. **Device discovery** — enumerate only APIs exposed by the current host; ask permission for each device. Discovery is not proof of audio routing or full remote control.
4. **Profiles** — portable JSON descriptions of device identity, ports, control maps, channel labels, connection recipes and notes.
5. **Native bridge** — future iOS/Android/desktop adapter for CoreMIDI/CoreAudio, Android USB host/MIDI/audio, desktop MIDI/USB and manufacturer network protocols.

## Browser constraints
- Web MIDI, WebUSB, Web Serial and Web Bluetooth are not uniformly available across browsers or platforms. Secure context and user permission are required.
- iOS Safari may not expose Web MIDI or WebUSB. The current UI reports capabilities instead of pretending to connect.
- Web Bluetooth does not provide generic discovery/control of every Bluetooth device.
- Audio input enumeration may require microphone permission and does not guarantee independent multichannel routing.
- Browser support for USB device APIs does not automatically provide class-compliant audio streaming or vendor driver support.

## Profile format (v1)
A JSON array of records with:
- id, name, model, type, connections, notes, createdAt
Future schema additions should include vendorId/productId, transport, protocol, input/output ports, control map, channel map, capability flags, calibration, adapter requirements and documentation references.

## Safety and correctness
- Never send SysEx or vendor-specific commands without explicit user action and a matching profile.
- Never assume an analog output is a PHONO input or vice versa.
- Do not silently open audio devices, transmit MIDI, or alter hardware settings.
- Preserve the existing DAW audio engine and project storage.
- Every device profile must distinguish tested functions from theoretical/untested capabilities.

## Delivery stages
- V9.1: capability-aware Hardware Link UI, MIDI/USB/audio permission probes where available, local profile archive and JSON import/export.
- V9.2: shared profile schema and manual MIDI/OSC mapping.
- V9.3: native bridge for iOS/Android/desktop and actual bidirectional control.
- V9.4: device-specific profiles and tested audio routing.
