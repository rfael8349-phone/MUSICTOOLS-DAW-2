const VERSION = 'musicttool-daw-v9.4.0';
const SHELL = ['./css/notch-led-v817.css','./css/workspace-layout-v819.css','./css/workspace-grid-v820.css','./css/edit-toolbar-v821.css','./css/edit-toolbar-v822.css','./css/v9-foundation.css','./css/hardware-link.css','./css/low-resource-mode.css','./css/visual-system-v93.css','./css/instrument-workbench-v94.css','./js/user-library.js','./js/performance-manager.js','./docs/LOW-RESOURCE-COMPATIBILITY.md','./js/hardware-link.js','./docs/HARDWARE-LINK-REBORN.md','./js/mixer-console-v9.js','./js/ui-close-v9.js','./js/notch-led.js','./css/iphone-safe-area-v814.css','./','./index.html','./manifest.webmanifest','./css/main.css','./css/theme.css','./css/adaptive-studio.css','./css/video-studio.css','./css/workspace-redesign.css','./css/gear-library.css','./css/console-hardware.css','./css/workspaces-v86.css','./css/focused-workspaces-v87.css','./js/app.js','./js/gear-library.js','./js/state.js','./js/audio-engine.js','./js/recorder.js','./js/transport.js','./js/playlist.js','./js/storage.js','./js/samples.js','./js/studio.js','./js/creative.js','./js/launchpad.js','./js/tools.js','./js/recording-studio.js','./js/midi-performance.js','./js/user-library.js','./js/native-midi-bridge.js','./js/native-audio-bridge.js','./docs/NATIVE-APP-AUDIO.md','./docs/NATIVE-APP-MIDI.md','./css/midi-performance-v88.css','./css/workspace-separation-v810.css','./css/studio-grade-v811.css','./css/responsive-icon-system-v812.css','./css/contextual-workspace-toolbars-v813.css','./js/workspace-toolbars-v813.js','./js/video-studio.js','./js/adaptive-studio.js','./js/worklets/recorder-processor.js','./assets/mascot.svg'];
self.addEventListener('install', event => { event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('musicttool-daw-') && key !== VERSION).map(key => caches.delete(key)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
 if (event.request.method !== 'GET') return;
 const url = new URL(event.request.url);
 if (url.origin !== self.location.origin) return;
 const isAppShell = event.request.mode === 'navigate' || url.pathname.endsWith('/index.html') || /\/(js|css)\//.test(url.pathname);
 if (isAppShell) {
  event.respondWith(fetch(new Request(event.request, {cache:'reload'})).then(response => {
   if (response.ok) caches.open(VERSION).then(cache => cache.put(event.request, response.clone()));
   return response;
  }).catch(() => caches.open(VERSION).then(cache => cache.match(event.request, {ignoreSearch:true})).then(cached => cached || Response.error())));
  return;
 }
 event.respondWith(caches.open(VERSION).then(cache => cache.match(event.request, {ignoreSearch:true})).then(cached => cached || fetch(event.request).then(response => {
  if (response.ok) caches.open(VERSION).then(cache => cache.put(event.request, response.clone()));
  return response;
 })));
});
