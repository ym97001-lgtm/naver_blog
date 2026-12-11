// One-shot message shown under the home refresh button after a re-render.
let note = null;
export const setRefreshNote = (text) => { note = text; };
export const takeRefreshNote = () => { const n = note; note = null; return n; };
