const { Events } = require('discord.js');
const { loadConfig, assertReady } = require('./config');
const { openStore } = require('./storage');
const { createClient, attachHandlers, createContext } = require('./bot');

async function main() {
  const config = loadConfig();
  assertReady(config);
  const store = openStore(config.dbPath);
  console.log('Storage driver:', store.driver);
  const client = createClient();
  const ctx = createContext(store, client);
  attachHandlers(client, ctx);
  client.once(Events.ClientReady, (c) => {
    console.log('Logged in as ' + c.user.tag + ' (' + c.user.id + ')');
  });
  const shutdown = () => {
    try { store.close(); } catch {}
    client.destroy();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  process.on('unhandledRejection', (err) => console.error('Unhandled rejection:', err));
  await client.login(config.token);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
