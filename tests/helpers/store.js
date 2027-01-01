const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openStore } = require('../../src/storage');

function tempStore(opts = { driver: 'json' }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcbot-test-'));
  const store = openStore(path.join(dir, 'bot.sqlite'), opts);
  return {
    store,
    dir,
    cleanup() {
      try { store.close(); } catch {}
      try { fs.rmSync(dir, { recursive: true, force: true }); } catch {}
    },
  };
}

module.exports = { tempStore };
