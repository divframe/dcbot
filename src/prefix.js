const { errorEmbed } = require('./utils');

function parsePrefixMessage(content, prefix) {
  if (typeof content !== 'string' || !content.startsWith(prefix)) return null;
  const rest = content.slice(prefix.length).trim();
  if (!rest) return null;
  const parts = rest.split(/\s+/);
  const name = parts.shift().toLowerCase();
  return { name, args: parts };
}

async function handleMessage(message, ctx) {
  if (!message || !message.guild || !message.member || message.author?.bot) return;
  try {
    if (!ctx.store || !ctx.commands) return;
    const settings = ctx.store.getGuild(message.guild.id);
    const prefix = settings.prefix || '!';
    const parsed = parsePrefixMessage(message.content, prefix);
    if (!parsed) return;
    const command = ctx.commands.findPrefix(parsed.name);
    if (!command || !command.prefix?.execute) return;
    await command.prefix.execute(message, parsed.args, ctx);
  } catch (err) {
    console.error('Prefix command failed:', err);
    try {
      await message.reply({ embeds: [errorEmbed('Something went wrong while running that command.')] });
    } catch {}
  }
}

module.exports = { handleMessage, parsePrefixMessage };
