const { PermissionFlagsBits } = require('discord.js');

const PERMISSION_NAMES = {
  KickMembers: 'Kick Members',
  BanMembers: 'Ban Members',
  ModerateMembers: 'Timeout Members',
  ManageMessages: 'Manage Messages',
  ManageChannels: 'Manage Channels',
  ManageRoles: 'Manage Roles',
  ManageGuild: 'Manage Server',
  ManageThreads: 'Manage Threads',
  SendMessages: 'Send Messages',
  EmbedLinks: 'Embed Links',
  ReadMessageHistory: 'Read Message History',
};

function permissionName(perm) {
  for (const [key, value] of Object.entries(PermissionFlagsBits)) {
    if (value === perm) return PERMISSION_NAMES[key] || key;
  }
  return 'required';
}

function memberHas(member, perm) {
  return Boolean(member && member.permissions && typeof member.permissions.has === 'function' && member.permissions.has(perm));
}

// Checks that the actor and the bot may act on the target member given the role hierarchy.
// Returns { ok: true } or { ok: false, reason }.
function validateModeration({ actor, target, guild, perm, botPerm, botMember }) {
  if (!memberHas(actor, perm)) {
    return { ok: false, reason: 'You need the **' + permissionName(perm) + '** permission to do that.' };
  }
  if (!target) {
    return { ok: false, reason: 'That member could not be found.' };
  }
  const me = botMember || (guild && guild.members && guild.members.me);
  if (target.id === actor.id) {
    return { ok: false, reason: 'You cannot use that on yourself.' };
  }
  if (me && target.id === me.id) {
    return { ok: false, reason: 'I cannot use that on myself.' };
  }
  if (guild && target.id === guild.ownerId) {
    return { ok: false, reason: 'The server owner cannot be moderated.' };
  }
  if (guild && actor.id !== guild.ownerId && target.roles.highest.position >= actor.roles.highest.position) {
    return { ok: false, reason: 'That member has a role equal to or higher than yours.' };
  }
  if (me && botPerm && !memberHas(me, botPerm)) {
    return { ok: false, reason: 'I am missing the **' + permissionName(botPerm) + '** permission.' };
  }
  if (me && guild && me.id !== guild.ownerId && target.roles.highest.position >= me.roles.highest.position) {
    return { ok: false, reason: 'My role is not higher than that member\'s highest role.' };
  }
  return { ok: true };
}

// Whether a member is considered staff (for tickets / embed).
function isStaff(member) {
  return memberHas(member, PermissionFlagsBits.ManageGuild) || memberHas(member, PermissionFlagsBits.ManageMessages);
}

// Permissions that make a member "staff" for using the bot's commands at all.
const STAFF_PERMISSIONS = [
  PermissionFlagsBits.ManageGuild,
  PermissionFlagsBits.ManageRoles,
  PermissionFlagsBits.KickMembers,
  PermissionFlagsBits.BanMembers,
  PermissionFlagsBits.ModerateMembers,
  PermissionFlagsBits.ManageMessages,
];

function isModerator(member) {
  if (!member) return false;
  return STAFF_PERMISSIONS.some((perm) => memberHas(member, perm));
}

function staffPermissionsBitfield() {
  return STAFF_PERMISSIONS.reduce((acc, perm) => acc | perm, 0n);
}

module.exports = { validateModeration, memberHas, permissionName, isStaff, isModerator, staffPermissionsBitfield, STAFF_PERMISSIONS, PERMISSION_NAMES };
