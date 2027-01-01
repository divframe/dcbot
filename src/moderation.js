const { PermissionFlagsBits } = require('discord.js');
const { validateModeration, memberHas, permissionName } = require('./permissions');

const FOURTEEN_DAYS = 14 * 24 * 60 * 60 * 1000;

async function kickMember({ guild, moderator, target, reason }) {
  const check = validateModeration({ actor: moderator, target, guild, perm: PermissionFlagsBits.KickMembers, botPerm: PermissionFlagsBits.KickMembers });
  if (!check.ok) return check;
  try {
    await target.kick(reason);
  } catch (err) {
    return { ok: false, reason: 'I could not kick that member: ' + (err.message || 'unknown error') };
  }
  return { ok: true, message: 'Kicked ' + target.toString() + (reason ? ' — ' + reason : '') };
}

async function banMember({ guild, moderator, target, reason, days = 0 }) {
  const check = validateModeration({ actor: moderator, target, guild, perm: PermissionFlagsBits.BanMembers, botPerm: PermissionFlagsBits.BanMembers });
  if (!check.ok) return check;
  try {
    await target.ban({ reason, deleteMessageSeconds: Math.max(0, Math.min(7, days)) * 86400 });
  } catch (err) {
    return { ok: false, reason: 'I could not ban that member: ' + (err.message || 'unknown error') };
  }
  return { ok: true, message: 'Banned ' + target.toString() + (reason ? ' — ' + reason : '') };
}

async function timeoutMember({ guild, moderator, target, durationMs, reason }) {
  const check = validateModeration({ actor: moderator, target, guild, perm: PermissionFlagsBits.ModerateMembers, botPerm: PermissionFlagsBits.ModerateMembers });
  if (!check.ok) return check;
  try {
    await target.timeout(durationMs, reason);
  } catch (err) {
    return { ok: false, reason: 'I could not time out that member: ' + (err.message || 'unknown error') };
  }
  return { ok: true, message: target.toString() + ' is timed out.' };
}

async function purgeMessages({ guild, moderator, channel, count, userId }) {
  if (!memberHas(moderator, PermissionFlagsBits.ManageMessages)) {
    return { ok: false, reason: 'You need the **' + permissionName(PermissionFlagsBits.ManageMessages) + '** permission to do that.' };
  }
  const me = guild.members.me;
  if (me && (!memberHas(me, PermissionFlagsBits.ManageMessages) || !memberHas(me, PermissionFlagsBits.ReadMessageHistory))) {
    return { ok: false, reason: 'I need **Manage Messages** and **Read Message History** to purge.' };
  }
  if (!channel || typeof channel.messages?.fetch !== 'function') {
    return { ok: false, reason: 'I cannot read messages in this channel.' };
  }
  let fetched;
  try {
    fetched = await channel.messages.fetch({ limit: count });
  } catch (err) {
    return { ok: false, reason: 'I could not fetch messages: ' + (err.message || 'unknown error') };
  }
  const now = Date.now();
  const candidates = [...fetched.values()].filter((msg) => {
    if (userId && msg.author?.id !== userId) return false;
    const created = msg.createdTimestamp ?? now;
    return now - created < FOURTEEN_DAYS - 60000;
  });
  if (!candidates.length) {
    return { ok: true, message: 'No deletable messages found.' };
  }
  try {
    const deleted = await channel.bulkDelete(candidates, true);
    const n = typeof deleted?.size === 'number' ? deleted.size : candidates.length;
    return { ok: true, message: 'Deleted ' + n + ' message' + (n === 1 ? '' : 's') + '.' };
  } catch (err) {
    return { ok: false, reason: 'I could not delete those messages: ' + (err.message || 'unknown error') };
  }
}

module.exports = { kickMember, banMember, timeoutMember, purgeMessages };
