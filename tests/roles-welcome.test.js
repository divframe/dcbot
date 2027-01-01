const test = require('node:test');
const assert = require('node:assert/strict');
const setAutorole = require('../src/commands/set-autorole');
const setWelcome = require('../src/commands/set-welcome');
const { onMemberAdd } = require('../src/members');
const { tempStore } = require('./helpers/store');
const { P, makeRole, makeMember, makeGuild, makeTextChannel, makeInteraction, MessageFlags } = require('./helpers/mocks');

function setup(roleOpts = {}) {
  const { store, cleanup } = tempStore();
  const guild = makeGuild({ id: 'g1', name: 'Test Server', memberCount: 42 });
  const role = { id: 'r1', position: 2, managed: false, toString: () => '<@&r1>', ...roleOpts };
  const botRole = makeRole('botrole', 10);
  const me = makeMember({ id: 'bot1', roles: [botRole], perms: [P.ManageRoles, P.ManageGuild], guild });
  guild.members.me = me;
  return { store, guild, role, bot: me, cleanup };
}

test('/set-autorole stores the role', async () => {
  const { store, guild, role, cleanup } = setup();
  const mod = makeMember({ id: 'm1', perms: [P.ManageRoles], roles: [makeRole('mod', 20)], guild });
  const interaction = makeInteraction({ commandName: 'set-autorole', member: mod, guild, options: { role } });
  await setAutorole.execute(interaction, { store });
  assert.equal(store.getGuild('g1').autorole, 'r1');
  assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);
  cleanup();
});

test('/set-autorole rejects members without Manage Roles', async () => {
  const { store, guild, role, cleanup } = setup();
  const mod = makeMember({ id: 'm1', guild });
  const interaction = makeInteraction({ commandName: 'set-autorole', member: mod, guild, options: { role } });
  await setAutorole.execute(interaction, { store });
  assert.equal(store.getGuild('g1').autorole, null);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Roles/);
  cleanup();
});

test('/set-autorole rejects roles above the bot', async () => {
  const { store, guild, cleanup } = setup();
  const highRole = { id: 'r2', position: 50, managed: false, toString: () => '<@&r2>' };
  const mod = makeMember({ id: 'm1', perms: [P.ManageRoles], roles: [makeRole('mod', 20)], guild });
  const interaction = makeInteraction({ commandName: 'set-autorole', member: mod, guild, options: { role: highRole } });
  await setAutorole.execute(interaction, { store });
  assert.equal(store.getGuild('g1').autorole, null);
  assert.match(interaction.replies[0].payload.embeds[0].description, /above/);
  cleanup();
});

test('/set-autorole rejects @everyone and managed roles', async () => {
  const { store, guild, cleanup } = setup();
  const mod = makeMember({ id: 'm1', perms: [P.ManageRoles], roles: [makeRole('mod', 20)], guild });
  const everyone = { id: 'g1', position: 0, managed: false, toString: () => '@everyone' };
  let interaction = makeInteraction({ commandName: 'set-autorole', member: mod, guild, options: { role: everyone } });
  await setAutorole.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /cannot be assigned/);
  const managed = { id: 'r3', position: 1, managed: true, toString: () => '<@&r3>' };
  interaction = makeInteraction({ commandName: 'set-autorole', member: mod, guild, options: { role: managed } });
  await setAutorole.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /managed/);
  assert.equal(store.getGuild('g1').autorole, null);
  cleanup();
});

test('/set-welcome stores channel and message', async () => {
  const { store, guild, cleanup } = setup();
  const channel = makeTextChannel({ id: 'c9', guild });
  const mod = makeMember({ id: 'm1', perms: [P.ManageGuild], roles: [makeRole('mod', 20)], guild });
  const interaction = makeInteraction({ commandName: 'set-welcome', member: mod, guild, options: { channel, message: 'Hi {user} on {server}' } });
  await setWelcome.execute(interaction, { store });
  const settings = store.getGuild('g1');
  assert.equal(settings.welcomeChannel, 'c9');
  assert.equal(settings.welcomeMessage, 'Hi {user} on {server}');
  cleanup();
});

test('/set-welcome requires Manage Server and a channel', async () => {
  const { store, guild, cleanup } = setup();
  const channel = makeTextChannel({ id: 'c9', guild });
  const plain = makeMember({ id: 'm1', guild });
  let interaction = makeInteraction({ commandName: 'set-welcome', member: plain, guild, options: { channel } });
  await setWelcome.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  const mod = makeMember({ id: 'm1', perms: [P.ManageGuild], roles: [makeRole('mod', 20)], guild });
  interaction = makeInteraction({ commandName: 'set-welcome', member: mod, guild, options: {} });
  await setWelcome.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Pick a text channel/);
  assert.equal(store.getGuild('g1').welcomeChannel, null);
  cleanup();
});

test('onMemberAdd assigns autorole and sends welcome', async () => {
  const { store, guild, role, cleanup } = setup();
  const channel = makeTextChannel({ id: 'c9', guild });
  guild.channels.cache.set('c9', channel);
  guild.roles.cache.set('r1', role);
  store.updateGuild('g1', { autorole: 'r1', welcomeChannel: 'c9', welcomeMessage: 'Hey {user}, welcome to {server} (#{count})' });
  const added = [];
  const member = makeMember({ id: 'u5', username: 'newbie', guild });
  member.roles.add = async (r) => { added.push(r.id); };
  await onMemberAdd(member, { store });
  assert.deepEqual(added, ['r1']);
  assert.equal(channel.sent.length, 1);
  assert.match(channel.sent[0].content, /<@u5>/);
  assert.match(channel.sent[0].content, /Test Server/);
  assert.match(channel.sent[0].content, /#42/);
  cleanup();
});

test('{mention} is replaced with a real ping anywhere in the welcome message', async () => {
  const { store, guild, cleanup } = setup();
  const channel = makeTextChannel({ id: 'c9', guild });
  guild.channels.cache.set('c9', channel);
  store.updateGuild('g1', { welcomeChannel: 'c9', welcomeMessage: 'Hello {mention}, welcome to {server}! {mention} please read the rules, {username}.' });
  const member = makeMember({ id: 'u7', username: 'newbie', guild });
  await onMemberAdd(member, { store });
  assert.equal(channel.sent.length, 1);
  const payload = channel.sent[0];
  assert.equal(payload.content, 'Hello <@u7>, welcome to Test Server! <@u7> please read the rules, newbie.');
  assert.deepEqual(payload.allowedMentions, { users: ['u7'], parse: [] });
  cleanup();
});

test('renderTemplate handles {mention} with adjacent punctuation and {user}', () => {
  const { renderTemplate } = require('../src/utils');
  const user = { id: '42', mention: '<@42>', username: 'bob' };
  const guild = { name: 'Srv', memberCount: 5 };
  assert.equal(renderTemplate('{mention}, Welcome to the server!', { user, guild }), '<@42>, Welcome to the server!');
  assert.equal(renderTemplate('{mention}! ({user}) [{mention}] {count}', { user, guild }), '<@42>! (<@42>) [<@42>] 5');
  // Real discord.js User objects have no `mention` property; mention must come from the id.
  const plainUser = { id: '77', username: 'newone', tag: 'newone' };
  assert.equal(renderTemplate('{mention}, Welcome to the server!', { user: plainUser, guild }), '<@77>, Welcome to the server!');
  assert.equal(renderTemplate('Bye {user}', { user: null, guild }), 'Bye ');
});

test('onMemberAdd skips autorole when role is missing or bot cannot assign', async () => {
  const { store, guild, cleanup } = setup();
  store.updateGuild('g1', { autorole: 'gone' });
  const member = makeMember({ id: 'u5', guild });
  let addCalls = 0;
  member.roles.add = async () => { addCalls++; };
  await onMemberAdd(member, { store });
  assert.equal(addCalls, 0);

  guild.roles.cache.set('r1', { id: 'r1', position: 50 });
  store.updateGuild('g1', { autorole: 'r1' });
  await onMemberAdd(member, { store });
  assert.equal(addCalls, 0);

  guild.members.me = null;
  await onMemberAdd(member, { store });
  assert.equal(addCalls, 0);
  cleanup();
});

test('onMemberAdd tolerates role add and welcome send failures, ignores bots', async () => {
  const { store, guild, role, cleanup } = setup();
  guild.roles.cache.set('r1', role);
  store.updateGuild('g1', { autorole: 'r1', welcomeChannel: 'missing' });
  const member = makeMember({ id: 'u5', guild });
  member.roles.add = async () => { throw new Error('Missing Permissions'); };
  const origWarn = console.warn;
  console.warn = () => {};
  try {
    await onMemberAdd(member, { store });
    const bot = makeMember({ id: 'b2', bot: true, guild });
    let botAdd = 0;
    bot.roles.add = async () => { botAdd++; };
    await onMemberAdd(bot, { store });
    assert.equal(botAdd, 0);
  } finally {
    console.warn = origWarn;
  }
  cleanup();
});
