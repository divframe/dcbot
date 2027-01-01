const { PermissionFlagsBits } = require('discord.js');
const { renderTemplate } = require('./utils');

const DEFAULT_WELCOME_MESSAGE = 'Welcome {user} to **{server}**! You are member #{count}.';

async function assignAutoRole(member, settings) {
  if (!settings.autorole) return;
  const guild = member.guild;
  const role = guild.roles.cache.get(settings.autorole);
  if (!role) {
    console.warn('Autorole ' + settings.autorole + ' no longer exists in guild ' + guild.id);
    return;
  }
  const me = guild.members.me;
  if (!me) {
    console.warn('Autorole skipped: bot member not cached in guild ' + guild.id);
    return;
  }
  if (!me.permissions.has(PermissionFlagsBits.ManageRoles) || me.roles.highest.position <= role.position) {
    console.warn('Autorole skipped: my role is not above ' + role.id + ' or I lack Manage Roles');
    return;
  }
  try {
    await member.roles.add(role);
  } catch (err) {
    console.warn('Autorole failed:', err.message);
  }
}

async function sendWelcome(member, settings) {
  if (!settings.welcomeChannel) return;
  const guild = member.guild;
  const channel = guild.channels.cache.get(settings.welcomeChannel);
  if (!channel || typeof channel.send !== 'function') {
    console.warn('Welcome channel ' + settings.welcomeChannel + ' is missing or not sendable');
    return;
  }
  const text = renderTemplate(settings.welcomeMessage || DEFAULT_WELCOME_MESSAGE, { user: member.user, guild });
  try {
    await channel.send({ content: text, allowedMentions: { users: [member.user.id], parse: [] } });
  } catch (err) {
    console.warn('Welcome message failed:', err.message);
  }
}

async function onMemberAdd(member, ctx) {
  if (!member || !member.guild || member.user?.bot) return;
  const settings = ctx.store.getGuild(member.guild.id);
  await assignAutoRole(member, settings);
  await sendWelcome(member, settings);
}

module.exports = { onMemberAdd, assignAutoRole, sendWelcome, DEFAULT_WELCOME_MESSAGE };
