const { COLORS, truncate } = require('./utils');

async function resolveChannel(guild, channelId) {
  if (!channelId || !guild) return null;
  const cached = guild.channels?.cache?.get?.(channelId);
  if (cached) return cached;
  try {
    return (await guild.channels.fetch(channelId)) || null;
  } catch {
    return null;
  }
}

async function sendLog(guild, channelId, payload) {
  if (!channelId) return false;
  const channel = await resolveChannel(guild, channelId);
  if (!channel || typeof channel.send !== 'function') {
    console.warn('Log channel ' + channelId + ' is missing or not sendable');
    return false;
  }
  try {
    await channel.send(payload);
    return true;
  } catch (err) {
    console.warn('Failed to send log message:', err.message);
    return false;
  }
}

function relative(timestamp) {
  return timestamp ? '<t:' + Math.floor(timestamp / 1000) + ':R>' : 'unknown';
}

function userLabel(user) {
  if (!user) return 'Unknown';
  return '<@' + user.id + '> (' + (user.username || user.tag || 'unknown') + ')';
}

function joinLogEmbed(member) {
  const guild = member.guild;
  return {
    color: COLORS.ok,
    title: 'Member joined',
    description: userLabel(member.user),
    fields: [
      { name: 'Account created', value: relative(member.user?.createdTimestamp), inline: true },
      { name: 'Members', value: String(guild?.memberCount ?? 'unknown'), inline: true },
    ],
    timestamp: new Date().toISOString(),
  };
}

function leaveLogEmbed(member) {
  const fields = [
    { name: 'Account created', value: relative(member.user?.createdTimestamp), inline: true },
    { name: 'Joined', value: relative(member.joinedTimestamp), inline: true },
    { name: 'Members', value: String(member.guild?.memberCount ?? 'unknown'), inline: true },
  ];
  return {
    color: COLORS.warn,
    title: 'Member left',
    description: userLabel(member.user),
    fields,
    timestamp: new Date().toISOString(),
  };
}

async function onMemberJoinLog(member, ctx) {
  if (!member?.guild || member.user?.bot) return;
  const settings = ctx.store.getGuild(member.guild.id);
  await sendLog(member.guild, settings.logJoined, { embeds: [joinLogEmbed(member)] });
}

async function onMemberLeave(member, ctx) {
  if (!member?.guild) return;
  const settings = ctx.store.getGuild(member.guild.id);
  await sendLog(member.guild, settings.logLeave, { embeds: [leaveLogEmbed(member)] });
}

function messageLink(message) {
  if (!message.guild || !message.channel || !message.id) return undefined;
  return 'https://discord.com/channels/' + message.guild.id + '/' + message.channel.id + '/' + message.id;
}

function deletedLogEmbed(message) {
  const attachments = message.attachments ? [...message.attachments.values()] : [];
  const fields = [
    { name: 'Author', value: userLabel(message.author), inline: true },
    { name: 'Channel', value: message.channel ? '<#' + message.channel.id + '>' : 'unknown', inline: true },
    { name: 'Content', value: truncate(message.content || (message.partial ? '(not cached)' : '(no text)'), 1000) },
  ];
  if (attachments.length) {
    fields.push({ name: 'Attachments', value: truncate(attachments.map((a) => a.name || 'file').join(', '), 500) });
  }
  const link = messageLink(message);
  return {
    color: COLORS.error,
    title: 'Message deleted',
    description: link ? '[Jump to context](' + link + ')' : undefined,
    fields,
    timestamp: new Date().toISOString(),
  };
}

function editedLogEmbed(oldMessage, newMessage) {
  const before = oldMessage?.content;
  const after = newMessage?.content;
  const fields = [
    { name: 'Author', value: userLabel(newMessage.author || oldMessage?.author), inline: true },
    { name: 'Channel', value: newMessage.channel ? '<#' + newMessage.channel.id + '>' : 'unknown', inline: true },
    { name: 'Before', value: truncate(before ?? '(not cached)', 1000) },
    { name: 'After', value: truncate(after ?? '(unknown)', 1000) },
  ];
  const link = messageLink(newMessage);
  return {
    color: COLORS.info,
    title: 'Message edited',
    description: link ? '[Jump to message](' + link + ')' : undefined,
    fields,
    timestamp: new Date().toISOString(),
  };
}

async function onMessageDelete(message, ctx) {
  if (!message?.guild) return;
  if (message.author?.bot) return;
  const settings = ctx.store.getGuild(message.guild.id);
  await sendLog(message.guild, settings.logDeleted, { embeds: [deletedLogEmbed(message)], allowedMentions: { parse: [] } });
}

async function onMessageUpdate(oldMessage, newMessage, ctx) {
  const message = newMessage || oldMessage;
  if (!message?.guild) return;
  if ((newMessage?.author || oldMessage?.author)?.bot) return;
  if (oldMessage?.content != null && newMessage?.content != null && oldMessage.content === newMessage.content) return;
  if (newMessage?.content == null && oldMessage?.content == null) return;
  const settings = ctx.store.getGuild(message.guild.id);
  await sendLog(message.guild, settings.logEdited, { embeds: [editedLogEmbed(oldMessage, newMessage)], allowedMentions: { parse: [] } });
}

module.exports = {
  sendLog,
  resolveChannel,
  joinLogEmbed,
  leaveLogEmbed,
  deletedLogEmbed,
  editedLogEmbed,
  onMemberJoinLog,
  onMemberLeave,
  onMessageDelete,
  onMessageUpdate,
};
