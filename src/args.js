async function resolveMember(message, arg) {
  if (!arg || !message?.guild) return null;
  const match = /^<@!?(\d+)>$/.exec(arg);
  const id = match ? match[1] : /^\d+$/.test(arg) ? arg : null;
  if (!id) return null;
  const fromMentions = message.mentions?.members?.get?.(id);
  if (fromMentions) return fromMentions;
  const cached = message.guild.members?.cache?.get?.(id);
  if (cached) return cached;
  try {
    return (await message.guild.members.fetch(id)) || null;
  } catch {
    return null;
  }
}

module.exports = { resolveMember };
