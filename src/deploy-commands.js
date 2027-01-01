const { REST, Routes } = require('discord.js');
const { loadConfig, assertReady } = require('./config');
const { createRegistry } = require('./commands');

async function deployCommands(config) {
  const body = createRegistry().list().map((c) => c.data.toJSON());
  const rest = new REST({ version: '10' }).setToken(config.token);
  if (config.guildId) {
    await rest.put(Routes.applicationGuildCommands(config.clientId, config.guildId), { body });
    console.log('Registered ' + body.length + ' commands in guild ' + config.guildId);
  } else {
    await rest.put(Routes.applicationCommands(config.clientId), { body });
    console.log('Registered ' + body.length + ' global commands (may take up to an hour to show)');
  }
  return body.length;
}

async function deploy() {
  const config = loadConfig();
  assertReady(config);
  await deployCommands(config);
}

if (require.main === module) {
  deploy().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { deploy, deployCommands };
