const test = require('node:test');
const assert = require('node:assert/strict');
const { createRegistry } = require('../src/commands');
const setPrefix = require('../src/commands/set-prefix');
const embedCommand = require('../src/commands/embed');
const setLogDeleted = require('../src/commands/set-log-deleted');
const setLogEdited = require('../src/commands/set-log-edited');
const { handleMessage, parsePrefixMessage } = require('../src/prefix');
const { tempStore } = require('./helpers/store');
const { P, makeRole, makeMember, makeGuild, makeTextChannel, makeInteraction, makeMessage, MessageFlags } = require('./helpers/mocks');

function scene({ prefix } = {}) {
  const { store, cleanup } = tempStore();
  const guild = makeGuild({ id: 'g1', ownerId: 'owner1' });
  const me = makeMember({ id: 'bot1', roles: [makeRole('botrole', 10)], perms: [P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageMessages, P.ReadMessageHistory], guild });
  guild.members.me = me;
  const channel = makeTextChannel({ id: 'chat', guild });
  guild.channels.cache.set('chat', channel);
  const mod = makeMember({ id: 'mod1', roles: [makeRole('modrole', 5)], perms: [P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageMessages, P.ManageGuild], guild });
  const target = makeMember({ id: '900001', username: 'bad', roles: [makeRole('members', 1)], guild });
  guild.members.cache.set('900001', target);
  const ctx = { store, commands: createRegistry(), client: null };
  if (prefix) store.updateGuild('g1', { prefix });
  return { store, cleanup, guild, channel, mod, target, ctx };
}

test('parsePrefixMessage splits prefix, name and args', () => {
  assert.deepEqual(parsePrefixMessage('!kick <@123> spam here', '!'), { name: 'kick', args: ['<@123>', 'spam', 'here'] });
  assert.equal(parsePrefixMessage('!', '!'), null);
  assert.equal(parsePrefixMessage('hello', '!'), null);
  assert.deepEqual(parsePrefixMessage('?HELP', '?'), { name: 'help', args: [] });
});

test('/set-prefix validates and stores the prefix', async () => {
  const { store, guild, mod, cleanup } = scene();
  let interaction = makeInteraction({ commandName: 'set-prefix', member: mod, guild, options: { prefix: '?' } });
  await setPrefix.execute(interaction, { store });
  assert.equal(store.getGuild('g1').prefix, '?');

  interaction = makeInteraction({ commandName: 'set-prefix', member: mod, guild, options: { prefix: 'a b' } });
  await setPrefix.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /no spaces/);
  assert.equal(store.getGuild('g1').prefix, '?');

  const plain = makeMember({ id: 'x', guild });
  interaction = makeInteraction({ commandName: 'set-prefix', member: plain, guild, options: { prefix: '!' } });
  await setPrefix.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  cleanup();
});

test('prefix help works with default and custom prefix', async () => {
  let s = scene();
  const msg = makeMessage({ content: '!help', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.equal(msg.replies.length, 1);
  assert.equal(msg.replies[0].embeds[0].title, 'Commands');
  s.cleanup();

  s = scene({ prefix: '?' });
  const ignored = makeMessage({ content: '!help', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(ignored, s.ctx);
  assert.equal(ignored.replies.length, 0);
  const custom = makeMessage({ content: '?h', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(custom, s.ctx);
  assert.equal(custom.replies.length, 1);
  s.cleanup();
});

test('prefix help is denied to regular members', async () => {
  const s = scene();
  const plain = makeMember({ id: 'u1', roles: [makeRole('members', 1)], guild: s.guild });
  const msg = makeMessage({ content: '!help', member: plain, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.equal(msg.replies.length, 1);
  assert.match(msg.replies[0].embeds[0].description, /Only moderators/);
  s.cleanup();
});

test('prefix moderation commands reuse permission and hierarchy checks', async () => {
  const s = scene();
  const msg = makeMessage({ content: '!kick <@900001> spam', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.deepEqual(s.target.calls[0], ['kick', 'spam']);
  assert.match(msg.replies[0].embeds[0].description, /Kicked/);

  const plain = makeMember({ id: 'u1', roles: [makeRole('members', 1)], guild: s.guild });
  const denied = makeMessage({ content: '!ban <@900001>', member: plain, guild: s.guild, channel: s.channel });
  await handleMessage(denied, s.ctx);
  assert.match(denied.replies[0].embeds[0].description, /permission/i);
  assert.equal(s.target.calls.length, 1);

  const higher = makeMember({ id: '800002', roles: [makeRole('boss', 20)], guild: s.guild });
  s.guild.members.cache.set('800002', higher);
  const hierarchy = makeMessage({ content: '!mute <@800002> 5m', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(hierarchy, s.ctx);
  assert.match(hierarchy.replies[0].embeds[0].description, /higher/);
  assert.equal(higher.calls.length, 0);
  s.cleanup();
});

test('prefix mute and purge validate arguments', async () => {
  const s = scene();
  let msg = makeMessage({ content: '!mute <@900001> soon', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.match(msg.replies[0].embeds[0].description, /Usage/);
  msg = makeMessage({ content: '!mute <@900001> 15m', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.equal(s.target.calls[0][0], 'timeout');
  assert.equal(s.target.calls[0][1], 900000);

  s.channel.messages.fetch = async () => new Map([['1', { id: '1', author: { id: '900001' }, createdTimestamp: Date.now() }]]);
  s.channel.bulkDelete = async (list) => new Map(list.map((m) => [m.id, m]));
  msg = makeMessage({ content: '!purge 500', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.match(msg.replies[0].embeds[0].description, /Usage/);
  msg = makeMessage({ content: '!purge 10 <@900001>', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(msg, s.ctx);
  assert.match(msg.replies[0].embeds[0].description, /Deleted 1 message/);
  s.cleanup();
});

test('prefix handler ignores bots, DMs and unknown commands, and reports handler crashes', async () => {
  const s = scene();
  const bot = makeMessage({ content: '!help', member: makeMember({ id: 'b2', bot: true, guild: s.guild }), guild: s.guild, channel: s.channel });
  bot.author.bot = true;
  await handleMessage(bot, s.ctx);
  assert.equal(bot.replies.length, 0);

  const dm = makeMessage({ content: '!help', guild: null, channel: s.channel });
  await handleMessage(dm, s.ctx);
  assert.equal(dm.replies.length, 0);

  const unknown = makeMessage({ content: '!nope', member: s.mod, guild: s.guild, channel: s.channel });
  await handleMessage(unknown, s.ctx);
  assert.equal(unknown.replies.length, 0);

  s.ctx.commands = { findPrefix: () => ({ prefix: { execute: async () => { throw new Error('boom'); } } }) };
  const orig = console.error;
  console.error = () => {};
  try {
    const crash = makeMessage({ content: '!boom', member: s.mod, guild: s.guild, channel: s.channel });
    await handleMessage(crash, s.ctx);
    assert.equal(crash.replies.length, 1);
    assert.match(crash.replies[0].embeds[0].description, /went wrong/);
  } finally {
    console.error = orig;
  }
  s.cleanup();
});

test('/embed posts for staff and rejects everyone else', async () => {
  const s = scene();
  let interaction = makeInteraction({
    commandName: 'embed', member: s.mod, guild: s.guild, channel: s.channel,
    options: { title: 'News', description: 'Hello world', color: '#ff0000' },
  });
  await embedCommand.execute(interaction);
  assert.equal(s.channel.sent.length, 1);
  const embed = s.channel.sent[0].embeds[0];
  assert.equal(embed.title, 'News');
  assert.equal(embed.color, 0xff0000);
  assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);

  const plain = makeMember({ id: 'u1', roles: [makeRole('members', 1)], guild: s.guild });
  interaction = makeInteraction({ commandName: 'embed', member: plain, guild: s.guild, channel: s.channel, options: { title: 'x', description: 'y' } });
  await embedCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /staff/i);
  assert.equal(s.channel.sent.length, 1);
  s.cleanup();
});

test('/embed validates color and reports send failures', async () => {
  const s = scene();
  let interaction = makeInteraction({ commandName: 'embed', member: s.mod, guild: s.guild, channel: s.channel, options: { title: 'x', description: 'y', color: 'notacolor' } });
  await embedCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Invalid color/);

  const failing = makeTextChannel({ id: 'nope', guild: s.guild });
  failing.send = async () => { throw new Error('Missing Access'); };
  interaction = makeInteraction({ commandName: 'embed', member: s.mod, guild: s.guild, channel: s.channel, options: { title: 'x', description: 'y', channel: failing } });
  await embedCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /could not post/);
  s.cleanup();
});

test('/set-log-deleted and /set-log-edited store channels and check permissions', async () => {
  const s = scene();
  let interaction = makeInteraction({ commandName: 'set-log-deleted', member: s.mod, guild: s.guild, options: { channel: s.channel } });
  await setLogDeleted.execute(interaction, { store: s.store });
  assert.equal(s.store.getGuild('g1').logDeleted, 'chat');
  interaction = makeInteraction({ commandName: 'set-log-edited', member: s.mod, guild: s.guild, options: { channel: s.channel } });
  await setLogEdited.execute(interaction, { store: s.store });
  assert.equal(s.store.getGuild('g1').logEdited, 'chat');

  const plain = makeMember({ id: 'u1', guild: s.guild });
  interaction = makeInteraction({ commandName: 'set-log-deleted', member: plain, guild: s.guild, options: { channel: s.channel } });
  await setLogDeleted.execute(interaction, { store: s.store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  interaction = makeInteraction({ commandName: 'set-log-edited', member: plain, guild: s.guild, options: { channel: s.channel } });
  await setLogEdited.execute(interaction, { store: s.store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  s.cleanup();
});
