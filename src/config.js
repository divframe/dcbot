require('dotenv').config();

function loadConfig(env = process.env) {
  return {
    token: (env.DISCORD_TOKEN || '').trim(),
    clientId: (env.DISCORD_CLIENT_ID || '').trim(),
    guildId: (env.DEV_GUILD_ID || '').trim() || null,
    dbPath: (env.DB_PATH || 'data/bot.sqlite').trim(),
  };
}

function assertReady(config) {
  const missing = [];
  if (!config.token) missing.push('DISCORD_TOKEN');
  if (!config.clientId) missing.push('DISCORD_CLIENT_ID');
  if (missing.length) {
    throw new Error('Missing required environment variables: ' + missing.join(', ') + '. Copy .env.example to .env and fill them in.');
  }
}

module.exports = { loadConfig, assertReady };
