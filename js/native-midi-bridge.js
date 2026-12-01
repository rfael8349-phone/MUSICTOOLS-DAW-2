// Stable native MIDI adapter contract. Native shell injects window.MUSICTOOLNativeMIDI.
export function getNativeMidiBridge(){const b=globalThis.MUSICTOOLNativeMIDI;return b&&typeof b.connect==='function'&&typeof b.disconnect==='function'?b:null;}
export function hasNativeMidiBridge(){return !!getNativeMidiBridge();}
export async function connectNativeMidi(handlers={}){const b=getNativeMidiBridge();if(!b)throw new Error('Native MIDI bridge not installed');return (await b.connect({onMessage:m=>handlers.onMessage?.(m),onStateChange:s=>handlers.onStateChange?.(s)}))||{inputs:[]};}
export async function disconnectNativeMidi(){const b=getNativeMidiBridge();if(b)await b.disconnect();}
export async function listNativeMidiInputs(){const b=getNativeMidiBridge();return b&&typeof b.listInputs==='function'?(await b.listInputs()):[];}
