const test = require('node:test');
const assert = require('node:assert/strict');
const { createRegistry } = require('../src/commands');
const { handleInteraction } = require('../src/dispatch');
const { makeInteraction, makeMember, makeGuild, P, MessageFlags } = require('./helpers/mocks');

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
  const member = makeMember({ id: 'm1' });
  const guild = makeGuild({});
  const interaction = makeInteraction({ commandName: 'help', member, guild, user: member.user });
  await helper.execute(interaction, c);
  assert.equal(interaction.replies.length, 1);
  const { payload } = interaction.replies[0];
  assert.equal(payload.flags, MessageFlags.Ephemeral);
  assert.equal(payload.embeds[0].title, 'Commands');
  assert.ok(payload.embeds[0].fields.some((f) => f.value.includes('/help')));
});

test('dispatch runs known commands and ignores unknown ones', async () => {
  const c = ctx();
  const member = makeMember({ id: 'm1' });
  const guild = makeGuild({});
  const known = makeInteraction({ commandName: 'help', member, guild });
  await handleInteraction(known, c);
  assert.equal(known.replies.length, 1);
  const unknown = makeInteraction({ commandName: 'nope', member, guild });
  await handleInteraction(unknown, c);
  assert.equal(unknown.replies.length, 0);
});

test('dispatch catches errors and replies with an error embed', async () => {
  const c = ctx();
  c.commands = { get: () => ({ execute: async () => { throw new Error('boom'); } }) };
  const member = makeMember({ id: 'm1' });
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
