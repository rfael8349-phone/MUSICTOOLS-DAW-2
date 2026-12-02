# Low-resource and legacy-device strategy — V9.2

## Principle
MUSICTOOL must keep useful music workflows available on recycled Android tablets, older iPads and low-cost Windows/Linux/macOS PCs. Avoid requiring a discrete GPU or high-end Apple hardware for basic audio editing.

## Profiles
- Auto: conservative estimate using hardwareConcurrency, deviceMemory (when exposed), Save-Data and browser feature detection.
- Eco: removes expensive decorative effects and animations; recommends on-demand sample loading.
- Balanced: default middle ground.
- Studio: permits automatic sample-bank preloading on devices with stronger reported capabilities and no Save-Data preference.

Browser resource hints are estimates only. deviceMemory and hardwareConcurrency may be missing, rounded or privacy-reduced.

## Performance policies
- Never download the full sample bank automatically on a detected low-resource device.
- Offer explicit user-triggered sample-bank loading.
- Preserve the existing audio engine and project storage.
- Reduce visual effects in Eco mode; do not change audio quality or silently alter project content.
- Future work: lazy-load workspaces, adaptive waveform resolution, audio voice/polyphony budget, smaller sample packs, low-memory project recovery and optional offline asset packs.

## Legacy browser reality
This codebase uses JavaScript modules, modern syntax, Web Audio and IndexedDB. Devices whose browser cannot parse modules or lacks required Web Audio/IndexedDB features cannot be made compatible merely by selecting Eco mode. Such devices need a separately built legacy shell or native wrapper and explicit testing. Target device support must be defined by browser/OS capability, not just device age.

## Initial target matrix
- Android tablets: Chrome or Chromium-based browser with ES modules, Web Audio and IndexedDB.
- iPad: Safari/iPadOS with ES modules, Web Audio and IndexedDB; very old iOS releases may be unsupported.
- Low-cost PCs: current Firefox, Chrome/Chromium or Edge on Windows/Linux/macOS; integrated graphics are sufficient for basic audio UI.

## Acceptance tests
- Launch, restore/save project and edit audio with ECO mode on a 2-core / 2 GB test profile.
- Confirm sample bank is not fetched automatically in ECO/Balanced.
- Verify manual sample preload, offline cached samples, touch targets and landscape/portrait layouts.
- Test real devices by browser/OS version; never infer support from desktop emulation alone.
