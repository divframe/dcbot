const test = require('node:test');
const assert = require('node:assert/strict');
const setLogJoined = require('../src/commands/set-log-joined');
const setLogLeave = require('../src/commands/set-log-leave');
const logs = require('../src/logs');
const { tempStore } = require('./helpers/store');
const { P, makeRole, makeMember, makeGuild, makeTextChannel, makeInteraction, makeMessage, MessageFlags } = require('./helpers/mocks');

function scene() {
  const { store, cleanup } = tempStore();
  const guild = makeGuild({ id: 'g1', name: 'Test Server', memberCount: 12 });
  const joinChannel = makeTextChannel({ id: 'joinlog', guild });
  const leaveChannel = makeTextChannel({ id: 'leavelog', guild });
  const deletedChannel = makeTextChannel({ id: 'dellog', guild });
  const editedChannel = makeTextChannel({ id: 'editlog', guild });
  guild.channels.cache.set('joinlog', joinChannel);
  guild.channels.cache.set('leavelog', leaveChannel);
  guild.channels.cache.set('dellog', deletedChannel);
  guild.channels.cache.set('editlog', editedChannel);
  const mod = makeMember({ id: 'm1', perms: [P.ManageGuild], roles: [makeRole('mod', 5)], guild });
  return { store, cleanup, guild, joinChannel, leaveChannel, deletedChannel, editedChannel, mod };
}

test('/set-log-joined and /set-log-leave store channels and enforce permissions', async () => {
  const { store, guild, joinChannel, leaveChannel, mod, cleanup } = scene();
  let interaction = makeInteraction({ commandName: 'set-log-joined', member: mod, guild, options: { channel: joinChannel } });
  await setLogJoined.execute(interaction, { store });
  assert.equal(store.getGuild('g1').logJoined, 'joinlog');
  interaction = makeInteraction({ commandName: 'set-log-leave', member: mod, guild, options: { channel: leaveChannel } });
  await setLogLeave.execute(interaction, { store });
  assert.equal(store.getGuild('g1').logLeave, 'leavelog');
  assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);

  const plain = makeMember({ id: 'u1', guild });
  interaction = makeInteraction({ commandName: 'set-log-joined', member: plain, guild, options: { channel: joinChannel } });
  await setLogJoined.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  interaction = makeInteraction({ commandName: 'set-log-leave', member: plain, guild, options: { channel: leaveChannel } });
  await setLogLeave.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  cleanup();
});

test('join and leave logs are posted to their channels', async () => {
  const { store, guild, joinChannel, leaveChannel, cleanup } = scene();
  store.updateGuild('g1', { logJoined: 'joinlog', logLeave: 'leavelog' });
  const member = makeMember({ id: 'u2', username: 'newbie', guild });
  member.user.createdTimestamp = Date.now() - 86400000;
  member.joinedTimestamp = Date.now() - 1000;
  await logs.onMemberJoinLog(member, { store });
  await logs.onMemberLeave(member, { store });
  assert.equal(joinChannel.sent.length, 1);
  assert.equal(leaveChannel.sent.length, 1);
  const joinEmbed = joinChannel.sent[0].embeds[0];
  assert.equal(joinEmbed.title, 'Member joined');
  assert.match(joinEmbed.description, /newbie/);
  assert.ok(joinEmbed.fields.some((f) => f.value === '12'));
  const leaveEmbed = leaveChannel.sent[0].embeds[0];
  assert.equal(leaveEmbed.title, 'Member left');
  assert.ok(leaveEmbed.fields.some((f) => f.name === 'Joined'));
  cleanup();
});

test('join logs skip bots and missing channels without throwing', async () => {
  const { store, guild, joinChannel, cleanup } = scene();
  store.updateGuild('g1', { logJoined: 'missing-channel' });
  const member = makeMember({ id: 'u2', guild });
  await logs.onMemberJoinLog(member, { store });
  assert.equal(joinChannel.sent.length, 0);

  store.updateGuild('g1', { logJoined: 'joinlog' });
  const bot = makeMember({ id: 'b1', bot: true, guild });
  await logs.onMemberJoinLog(bot, { store });
  assert.equal(joinChannel.sent.length, 0);

  const failing = makeTextChannel({ id: 'fail', guild });
  failing.send = async () => { throw new Error('Missing Access'); };
  guild.channels.cache.set('fail', failing);
  store.updateGuild('g1', { logJoined: 'fail' });
  const orig = console.warn;
  console.warn = () => {};
  try {
    await logs.onMemberJoinLog(member, { store });
  } finally {
    console.warn = orig;
  }
  cleanup();
});

test('deleted and edited message logs include author, channel and content', async () => {
  const { store, guild, deletedChannel, editedChannel, cleanup } = scene();
  store.updateGuild('g1', { logDeleted: 'dellog', logEdited: 'editlog' });
  const channel = makeTextChannel({ id: 'chat', guild });
  const msg = makeMessage({ content: 'bad word',author: { id: 'u1', username: 'bob', bot: false }, guild, channel });
  msg.id = '9001';
  msg.attachments = new Map([['a1', { name: 'shot.png' }]]);
  await logs.onMessageDelete(msg, { store });
  assert.equal(deletedChannel.sent.length, 1);
  const del = deletedChannel.sent[0].embeds[0];
  assert.equal(del.title, 'Message deleted');
  assert.ok(del.fields.some((f) => f.value === 'bad word'));
  assert.ok(del.fields.some((f) => f.name === 'Attachments' && /shot\.png/.test(f.value)));
  assert.match(del.description, /discord\.com\/channels\/g1\/chat\/9001/);

  const oldMsg = { content: 'before', author: { id: 'u1', username: 'bob' }, guild, channel };
  const newMsg = { id: '9002', content: 'after', author: { id: 'u1', username: 'bob' }, guild, channel };
  await logs.onMessageUpdate(oldMsg, newMsg, { store });
  assert.equal(editedChannel.sent.length, 1);
  const edit = editedChannel.sent[0].embeds[0];
  assert.equal(edit.title, 'Message edited');
  assert.ok(edit.fields.some((f) => f.name === 'Before' && f.value === 'before'));
  assert.ok(edit.fields.some((f) => f.name === 'After' && f.value === 'after'));
  cleanup();
});

test('message logs ignore bots, unchanged edits and uncached content hash-only updates', async () => {
  const { store, guild, deletedChannel, editedChannel, cleanup } = scene();
  store.updateGuild('g1', { logDeleted: 'dellog', logEdited: 'editlog' });
  const channel = makeTextChannel({ id: 'chat', guild });
  await logs.onMessageDelete(makeMessage({ content: 'x', author: { id: 'b1', bot: true }, guild, channel }), { store });
  assert.equal(deletedChannel.sent.length, 0);
  const msg = { content: 'same', author: { id: 'u1' }, guild, channel };
  await logs.onMessageUpdate(msg, { ...msg }, { store });
  assert.equal(editedChannel.sent.length, 0);
  await logs.onMessageUpdate({ content: 'old', author: { id: 'u1' }, guild, channel }, { content: 'new', author: { id: 'u1' }, guild, channel }, { store });
  assert.equal(editedChannel.sent.length, 1);
  cleanup();
});
