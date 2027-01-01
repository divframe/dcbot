const test = require('node:test');
const assert = require('node:assert/strict');
const kickCommand = require('../src/commands/kick');
const banCommand = require('../src/commands/ban');
const muteCommand = require('../src/commands/mute');
const purgeCommand = require('../src/commands/purge');
const { kickMember, banMember, timeoutMember, purgeMessages } = require('../src/moderation');
const { P, makeRole, makeMember, makeGuild, makeTextChannel, makeInteraction } = require('./helpers/mocks');

function scene({ modPerms = [P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageMessages], botPerms = [P.KickMembers, P.BanMembers, P.ModerateMembers, P.ManageMessages, P.ReadMessageHistory], targetPos = 1 } = {}) {
  const guild = makeGuild({ id: 'g1', ownerId: 'owner1' });
  const me = makeMember({ id: 'bot1', roles: [makeRole('botrole', 10)], perms: botPerms, guild });
  guild.members.me = me;
  const moderator = makeMember({ id: 'mod1', roles: [makeRole('modrole', 5)], perms: modPerms, guild });
  const target = makeMember({ id: 'user1', username: 'bad', roles: [makeRole('targetrole', targetPos)], guild });
  return { guild, me, moderator, target };
}

test('/kick kicks when permissions and hierarchy allow', async () => {
  const { guild, moderator, target } = scene();
  const interaction = makeInteraction({ commandName: 'kick', member: moderator, guild, options: { user: target, reason: 'spam' } });
  await kickCommand.execute(interaction);
  assert.deepEqual(target.calls[0], ['kick', 'spam']);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Kicked/);
});

test('/kick rejects missing permission, missing target, self, owner and higher role', async () => {
  const { guild, moderator, target } = scene({ modPerms: [] });
  let interaction = makeInteraction({ commandName: 'kick', member: moderator, guild, options: { user: target } });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /permission/i);
  assert.equal(target.calls.length, 0);

  const s = scene();
  interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: {} });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /could not be found/);

  interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: { user: s.moderator } });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /yourself/);

  const owner = makeMember({ id: 'owner1', roles: [], guild: s.guild });
  interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: { user: owner } });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /owner/);
  assert.equal(owner.calls.length, 0);

  const higher = makeMember({ id: 'boss', roles: [makeRole('bossrole', 7)], guild: s.guild });
  interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: { user: higher } });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /higher/);
  assert.equal(higher.calls.length, 0);
});

test('/kick rejects when the bot lacks permission or its role is lower', async () => {
  let s = scene({ botPerms: [] });
  let interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: { user: s.target } });
  await kickCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /missing/i);
  assert.equal(s.target.calls.length, 0);

  s = scene({ targetPos: 20 });
  interaction = makeInteraction({ commandName: 'kick', member: s.moderator, guild: s.guild, options: { user: s.target } });
  await kickCommand.execute(interaction);
  assert.equal(s.target.calls.length, 0);
  assert.match(interaction.replies[0].payload.embeds[0].description, /higher|not higher/);
});

test('/kick surfaces Discord API failures', async () => {
  const { guild, moderator, target } = scene();
  target.kick = async () => { throw new Error('Missing Permissions'); };
  const result = await kickMember({ guild, moderator, target, reason: 'x' });
  assert.equal(result.ok, false);
  assert.match(result.reason, /Missing Permissions/);
});

test('/ban bans with delete seconds and rejects hierarchy/permission problems', async () => {
  const { guild, moderator, target } = scene();
  const interaction = makeInteraction({ commandName: 'ban', member: moderator, guild, options: { user: target, reason: 'raid', days: 2 } });
  await banCommand.execute(interaction);
  assert.equal(target.calls[0][0], 'ban');
  assert.equal(target.calls[0][1].deleteMessageSeconds, 2 * 86400);
  assert.equal(target.calls[0][1].reason, 'raid');

  const s = scene({ modPerms: [P.KickMembers] });
  const res = await banMember({ guild: s.guild, moderator: s.moderator, target: s.target, reason: 'x', days: 0 });
  assert.equal(res.ok, false);
  assert.equal(s.target.calls.length, 0);
});

test('/ban clamps days to 0..7', async () => {
  const { guild, moderator, target } = scene();
  await banMember({ guild, moderator, target, reason: 'x', days: 99 });
  assert.equal(target.calls[0][1].deleteMessageSeconds, 7 * 86400);
});

test('/mute validates duration and applies timeout', async () => {
  const { guild, moderator, target } = scene();
  let interaction = makeInteraction({ commandName: 'mute', member: moderator, guild, options: { user: target, duration: 'abc' } });
  await muteCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Invalid duration/);
  assert.equal(target.calls.length, 0);

  interaction = makeInteraction({ commandName: 'mute', member: moderator, guild, options: { user: target, duration: '29d' } });
  await muteCommand.execute(interaction);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Invalid duration/);

  interaction = makeInteraction({ commandName: 'mute', member: moderator, guild, options: { user: target, duration: '10m', reason: 'cool off' } });
  await muteCommand.execute(interaction);
  assert.deepEqual(target.calls[0], ['timeout', 600000, 'cool off']);
  assert.match(interaction.replies[0].payload.embeds[0].description, /10m/);
});

test('/mute enforces permissions and hierarchy', async () => {
  const s = scene({ modPerms: [P.KickMembers] });
  const res = await timeoutMember({ guild: s.guild, moderator: s.moderator, target: s.target, durationMs: 60000, reason: 'x' });
  assert.equal(res.ok, false);
  assert.equal(s.target.calls.length, 0);
  const s2 = scene({ botPerms: [] });
  const res2 = await timeoutMember({ guild: s2.guild, moderator: s2.moderator, target: s2.target, durationMs: 60000 });
  assert.equal(res2.ok, false);
});

function makePurgeChannel(messages) {
  const channel = makeTextChannel({ id: 'c1' });
  channel.deleted = [];
  channel.messages.fetch = async ({ limit }) => {
    const map = new Map();
    for (const m of messages.slice(0, limit)) map.set(m.id, m);
    return map;
  };
  channel.bulkDelete = async (list) => {
    channel.deleted.push(...list.map((m) => m.id));
    return new Map(list.map((m) => [m.id, m]));
  };
  return channel;
}

test('/purge deletes recent messages, filtering by user and age', async () => {
  const { guild, moderator } = scene();
  const now = Date.now();
  const messages = [
    { id: '1', author: { id: 'a' }, createdTimestamp: now - 1000 },
    { id: '2', author: { id: 'b' }, createdTimestamp: now - 2000 },
    { id: '3', author: { id: 'a' }, createdTimestamp: now - 20 * 86400000 },
  ];
  const channel = makePurgeChannel(messages);
  const interaction = makeInteraction({ commandName: 'purge', member: moderator, guild, channel, options: { count: 50, user: { id: 'a' } } });
  await purgeCommand.execute(interaction);
  assert.deepEqual(channel.deleted, ['1']);
  assert.match(interaction.replies[0].payload.embeds[0].description, /Deleted 1 message/);

  const channelAll = makePurgeChannel(messages);
  const all = await purgeMessages({ guild, moderator, channel: channelAll, count: 50 });
  assert.equal(all.ok, true);
  assert.deepEqual(channelAll.deleted, ['1', '2']);
});

test('/purge rejects missing permission, missing bot permission and API errors', async () => {
  const { guild, moderator } = scene({ modPerms: [] });
  const channel = makePurgeChannel([]);
  const res = await purgeMessages({ guild, moderator, channel, count: 10 });
  assert.equal(res.ok, false);
  assert.match(res.reason, /Manage Messages/);

  const s = scene({ botPerms: [] });
  const res2 = await purgeMessages({ guild: s.guild, moderator: s.moderator, channel, count: 10 });
  assert.equal(res2.ok, false);
  assert.match(res2.reason, /Manage Messages/);

  const s3 = scene();
  const failing = makePurgeChannel([{ id: '1', author: { id: 'a' }, createdTimestamp: Date.now() }]);
  failing.bulkDelete = async () => { throw new Error('Unknown Message'); };
  const res3 = await purgeMessages({ guild: s3.guild, moderator: s3.moderator, channel: failing, count: 10 });
  assert.equal(res3.ok, false);
  assert.match(res3.reason, /Unknown Message/);

  const empty = makePurgeChannel([{ id: '9', author: { id: 'a' }, createdTimestamp: Date.now() - 30 * 86400000 }]);
  const res4 = await purgeMessages({ guild: s3.guild, moderator: s3.moderator, channel: empty, count: 10 });
  assert.equal(res4.ok, true);
  assert.match(res4.message, /No deletable/);
});
