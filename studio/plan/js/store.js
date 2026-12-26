// Inside the studio, homes are kept by the page around this one (js/studio.js), not in the browser.
const host = parent !== window && parent.planHost;
export const store = {
  async list() { return []; }, async get() { return null; }, async del() { return true; },
  async put(h) { if (host?.mode !== 'edit') return true; try { host.keep(h, window.app.file(), window.app.open()); return true; } catch (e) { console.error(e); return false; } },
};
