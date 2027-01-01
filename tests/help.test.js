const test = require('node:test');
const assert = require('node:assert/strict');
const { createRegistry } = require('../src/commands');
const { handleInteraction } = require('../src/dispatch');
const { makeInteraction, makeMember, makeGuild, P, MessageFlags } = require('./helpers/mocks');

// Note: all bot commands are staff-only; these tests use a member with a staff permission.

function ctx() {
  return { commands: createRegistry(), store: null, client: null };
}

test('registry exposes /help', () => {
  const reg = createRegistry();
  const help = reg.get('help');
  assert.ok(help, 'help command should exist');
  assert.equal(help.data.toJSON().name, 'help');
  assert.ok(reg.findPrefix('help'));
  assert.ok(reg.findPrefix('h'));
});

test('/help replies with an ephemeral embed listing commands', async () => {
  const c = ctx();
  const helper = c.commands.get('help');
  const member = makeMember({ id: 'm1', perms: [P.ManageGuild] });
  const guild = makeGuild({});
  const interaction = makeInteraction({ commandName: 'help', member, guild, user: member.user });
  await helper.execute(interaction, c);
  assert.equal(interaction.replies.length, 1);
  const { payload } = interaction.replies[0];
  assert.equal(payload.flags, MessageFlags.Ephemeral);
  assert.equal(payload.embeds[0].title, 'Commands');
  assert.ok(payload.embeds[0].fields.some((f) => f.value.includes('/help')));
});

test('every slash command is hidden from regular members by default permissions', () => {
  for (const command of createRegistry().list()) {
    const json = command.data.toJSON();
    assert.ok(json.default_member_permissions, command.data.name + ' must set default member permissions');
    assert.notEqual(json.default_member_permissions, '0');
  }
});

test('dispatch runs known commands and ignores unknown ones', async () => {
  const c = ctx();
  const member = makeMember({ id: 'm1', perms: [P.ManageGuild] });
  const guild = makeGuild({});
  const known = makeInteraction({ commandName: 'help', member, guild });
  await handleInteraction(known, c);
  assert.equal(known.replies.length, 1);
  const unknown = makeInteraction({ commandName: 'nope', member, guild });
  await handleInteraction(unknown, c);
  assert.equal(unknown.replies.length, 0);
});

test('dispatch blocks non-staff from running any command', async () => {
  const c = ctx();
  const guild = makeGuild({});
  const plain = makeMember({ id: 'u1', perms: [] });
  for (const name of ['help', 'kick', 'ban', 'mute', 'purge', 'set-prefix', 'embed', 'ticket-panel', 'set-welcome']) {
    const interaction = makeInteraction({ commandName: name, member: plain, guild });
    await handleInteraction(interaction, c);
    assert.equal(interaction.replies.length, 1, name + ' should reply to a non-staff member');
    assert.match(interaction.replies[0].payload.embeds[0].description, /Only moderators/);
    assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);
  }
  const dm = makeInteraction({ commandName: 'help', member: null, guild: null });
  await handleInteraction(dm, c);
  assert.equal(dm.replies.length, 1);
  assert.match(dm.replies[0].payload.embeds[0].description, /Only moderators/);
});

test('dispatch catches errors and replies with an error embed', async () => {
  const c = ctx();
  c.commands = { get: () => ({ execute: async () => { throw new Error('boom'); } }) };
  const member = makeMember({ id: 'm1', perms: [P.ManageGuild] });
  const interaction = makeInteraction({ commandName: 'help', member, guild: makeGuild({}) });
  const orig = console.error;
  console.error = () => {};
  try {
    await handleInteraction(interaction, c);
  } finally {
    console.error = orig;
  }
  assert.equal(interaction.replies.length, 1);
  assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);
  assert.match(interaction.replies[0].payload.embeds[0].description, /went wrong/);
});
