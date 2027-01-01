const test = require('node:test');
const assert = require('node:assert/strict');
const ticketPanel = require('../src/commands/ticket-panel');
const ticketRole = require('../src/commands/ticket-role');
const setTranscripts = require('../src/commands/set-transcripts');
const tickets = require('../src/tickets');
const { TICKET_IDS } = tickets;
const { tempStore } = require('./helpers/store');
const {
  makePanelChannel,
  makeStaffRole,
  makeTicketButtonInteraction,
  makeTicketMessage,
  makeInteraction,
} = require('./helpers/ticketMocks');
const { P, makeRole, makeMember, makeGuild, makeTextChannel, MessageFlags } = require('./helpers/mocks');

function scene(opts = {}) {
  const { store, cleanup, dir } = tempStore();
  const guild = makeGuild({ id: 'g1', name: 'Test Server' });
  const me = makeMember({ id: 'bot1', roles: [makeRole('botrole', 10)], perms: [P.ManageGuild, P.ManageThreads, P.ManageRoles], guild });
  guild.members.me = me;
  const staffRole = makeStaffRole({ id: 'staff', members: opts.staffMembers || [] });
  guild.roles.cache.set('staff', staffRole);
  const panel = makePanelChannel({ id: 'panel1', guild });
  guild.channels.cache.set('panel1', panel);
  const transcripts = makeTextChannel({ id: 'transcripts', name: 'transcripts', guild });
  guild.channels.cache.set('transcripts', transcripts);
  const creator = makeMember({ id: 'u1', username: 'bob', roles: [makeRole('members', 1)], guild });
  const staff = makeMember({ id: 's1', username: 'alice', roles: [makeRole('staff', 5)], guild });
  const mod = makeMember({ id: 'm1', username: 'mod', perms: [P.ManageGuild], roles: [makeRole('mods', 8)], guild });
  guild.channels.fetch = async (id) => {
    for (const created of panel.createdThreads) {
      if (created.thread.id === id) return created.thread;
    }
    return guild.channels.cache.get(id) || null;
  };
  return { store, cleanup, dir, guild, panel, transcripts, creator, staff, staffRole, mod };
}

test('/ticket-panel posts an embed with a Create Ticket button and remembers the channel', async () => {
  const { store, guild, panel, mod, cleanup } = scene();
  const interaction = makeInteraction({ commandName: 'ticket-panel', member: mod, guild, channel: panel, options: { title: 'Help desk' } });
  await ticketPanel.execute(interaction, { store });
  assert.equal(panel.sent.length, 1);
  const payload = panel.sent[0];
  assert.equal(payload.embeds[0].title, 'Help desk');
  const button = payload.components[0].toJSON().components[0];
  assert.equal(button.custom_id, TICKET_IDS.CREATE);
  assert.equal(button.label, 'Create Ticket');
  assert.equal(store.getGuild('g1').ticketPanelChannel, 'panel1');
  assert.equal(interaction.replies[0].payload.flags, MessageFlags.Ephemeral);
  cleanup();
});

test('/ticket-panel rejects non-managers and reports send failures', async () => {
  const { store, guild, panel, creator, mod, cleanup } = scene();
  let interaction = makeInteraction({ commandName: 'ticket-panel', member: creator, guild, channel: panel });
  await ticketPanel.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  assert.equal(panel.sent.length, 0);

  panel.send = async () => { throw new Error('Missing Access'); };
  interaction = makeInteraction({ commandName: 'ticket-panel', member: mod, guild, channel: panel });
  await ticketPanel.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /could not post/);
  cleanup();
});

test('/ticket-role add and remove manage the staff role list', async () => {
  const { store, guild, staffRole, mod, creator, cleanup } = scene();
  let interaction = makeInteraction({ commandName: 'ticket-role', member: mod, guild, options: { role: staffRole }, subcommand: 'add' });
  await ticketRole.execute(interaction, { store });
  assert.deepEqual(store.getGuild('g1').ticketStaffRoles, ['staff']);

  interaction = makeInteraction({ commandName: 'ticket-role', member: mod, guild, options: { role: staffRole }, subcommand: 'add' });
  await ticketRole.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /already/);

  interaction = makeInteraction({ commandName: 'ticket-role', member: creator, guild, options: { role: staffRole }, subcommand: 'add' });
  await ticketRole.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);

  interaction = makeInteraction({ commandName: 'ticket-role', member: mod, guild, options: { role: staffRole }, subcommand: 'remove' });
  await ticketRole.execute(interaction, { store });
  assert.deepEqual(store.getGuild('g1').ticketStaffRoles, []);

  interaction = makeInteraction({ commandName: 'ticket-role', member: mod, guild, options: { role: staffRole }, subcommand: 'remove' });
  await ticketRole.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /not a ticket role/);
  cleanup();
});

test('/set-transcripts stores the channel and enforces permissions', async () => {
  const { store, guild, transcripts, mod, creator, cleanup } = scene();
  let interaction = makeInteraction({ commandName: 'set-transcripts', member: mod, guild, options: { channel: transcripts } });
  await setTranscripts.execute(interaction, { store });
  assert.equal(store.getGuild('g1').transcriptChannel, 'transcripts');
  interaction = makeInteraction({ commandName: 'set-transcripts', member: creator, guild, options: { channel: transcripts } });
  await setTranscripts.execute(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Manage Server/);
  cleanup();
});

test('Create Ticket button opens a private thread, adds creator and staff, stores the ticket', async () => {
  const { store, guild, panel, creator, staff, cleanup } = scene({ staffMembers: [] });
  const staffRole = guild.roles.cache.get('staff');
  staffRole.members.set(staff.id, staff);
  store.updateGuild('g1', { ticketStaffRoles: ['staff'] });
  const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });

  assert.equal(panel.createdThreads.length, 1);
  const { options, thread } = panel.createdThreads[0];
  assert.equal(options.type, 12, 'PrivateThread');
  assert.equal(options.invitable, false);
  assert.match(options.name, /^ticket-1-bob$/);
  assert.deepEqual(thread.addedMembers.sort(), ['s1', 'u1']);
  assert.equal(thread.sent.length, 1);
  assert.match(thread.sent[0].content, /<@u1>/);
  assert.match(thread.sent[0].content, /<@&staff>/);
  assert.equal(thread.sent[0].components[0].toJSON().components[0].custom_id, TICKET_IDS.CLOSE);
  const record = store.getOpenTicketByUser('g1', 'u1');
  assert.equal(record.channelId, thread.id);
  assert.equal(record.number, 1);
  assert.match(interaction.replies[0].payload.embeds[0].description, new RegExp('<' + '#' + thread.id + '>'));
  cleanup();
});

test('One open ticket per user is enforced, and stale tickets are replaced', async () => {
  const { store, guild, panel, creator, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'] });
  let interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });
  const firstThread = panel.createdThreads[0].thread;

  interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });
  assert.equal(panel.createdThreads.length, 1);
  assert.match(interaction.replies[0].payload.embeds[0].description, /already have an open ticket/);

  firstThread.archived = true;
  interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });
  assert.equal(panel.createdThreads.length, 2);
  assert.equal(store.getTicketByChannel(firstThread.id).status, 'closed');
  cleanup();
});

test('Thread creation failures are reported and no ticket is stored', async () => {
  const { store, guild, panel, creator, cleanup } = scene();
  panel.failThreads = true;
  const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /could not create the ticket thread/);
  assert.equal(store.getOpenTicketByUser('g1', 'u1'), null);
  cleanup();
});

test('Ticket buttons keep working after a restart (fresh store instance)', async () => {
  const { store, guild, panel, creator, cleanup, dir } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });
  let interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(interaction, { store });
  const thread = panel.createdThreads[0].thread;
  store.close();

  const { openStore } = require('../src/storage');
  const store2 = openStore(require('node:path').join(dir, 'bot.sqlite'), { driver: 'json' });
  assert.equal(store2.getOpenTicketByUser('g1', 'u1').channelId, thread.id);
  const close = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: creator, guild, channel: thread });
  await tickets.handleTicketButton(close, { store: store2 });
  assert.equal(close.replies.length, 1);
  assert.match(close.replies[0].payload.embeds[0].description, /Close this ticket\?/);
  store2.close();
  cleanup();
});

test('Close is limited to the creator, staff roles and managers', async () => {
  const { store, guild, panel, creator, staff, mod, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });
  const create = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(create, { store });
  const thread = panel.createdThreads[0].thread;

  const stranger = makeMember({ id: 'x1', username: 'stranger', roles: [makeRole('members', 1)], guild });
  let interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: stranger, guild, channel: thread });
  await tickets.handleTicketButton(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Only the ticket creator or staff/);

  interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: staff, guild, channel: thread });
  await tickets.handleTicketButton(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Close this ticket\?/);

  interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: mod, guild, channel: thread });
  await tickets.handleTicketButton(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /Close this ticket\?/);

  const notTicket = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: mod, guild, channel: makeTextChannel({ id: 'other' }) });
  await tickets.handleTicketButton(notTicket, { store });
  assert.match(notTicket.replies[0].payload.embeds[0].description, /not an open ticket/);
  cleanup();
});

function seedThreadMessages(thread, attachments = []) {
  thread.history = [
    makeTicketMessage({ id: '1', userId: 'u1', username: 'bob', content: 'Hi, I need help', createdTimestamp: 1000, attachments }),
    makeTicketMessage({ id: '2', userId: 's1', username: 'alice', content: 'Sure, what is wrong?', createdTimestamp: 2000 }),
  ];
}

test('Confirming close uploads a transcript with attachments, then locks and archives', async () => {
  const { store, guild, panel, transcripts, creator, staff, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });
  const create = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(create, { store });
  const thread = panel.createdThreads[0].thread;
  seedThreadMessages(thread, [{ id: 'a1', name: 'error.png', size: 5, url: 'https://cdn.example/error.png' }]);

  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => ({ ok: true, arrayBuffer: async () => new TextEncoder().encode('PNGDATA').buffer });
  try {
    const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CONFIRM, member: staff, guild, channel: thread });
    await tickets.handleTicketButton(interaction, { store });

    assert.equal(transcripts.sent.length, 1);
    const sent = transcripts.sent[0];
    assert.equal(sent.files.length, 2);
    const txt = sent.files[0].attachment.toString('utf8');
    assert.match(sent.files[0].name, /ticket-1\.txt/);
    assert.match(txt, /Hi, I need help/);
    assert.match(txt, /Sure, what is wrong\?/);
    assert.match(txt, /\[attachment\] error\.png/);
    assert.equal(sent.files[1].name, 'error.png');
    assert.equal(sent.files[1].attachment.toString('utf8'), 'PNGDATA');

    assert.equal(thread.locked, true);
    assert.equal(thread.archived, true);
    assert.equal(store.getTicketByChannel(thread.id).status, 'closed');
    const last = interaction.replies[interaction.replies.length - 1];
    assert.match(last.payload.embeds[0].description, /Ticket closed/);
    assert.ok(thread.sent.some((p) => /Ticket closed by/.test(p.content)));
  } finally {
    globalThis.fetch = originalFetch;
  }
  cleanup();
});

test('Failed transcript upload keeps the ticket open and unlocked', async () => {
  const { store, guild, panel, transcripts, creator, staff, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });
  const create = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(create, { store });
  const thread = panel.createdThreads[0].thread;
  seedThreadMessages(thread);
  transcripts.send = async () => { throw new Error('Request entity too large'); };

  const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CONFIRM, member: creator, guild, channel: thread });
  await tickets.handleTicketButton(interaction, { store });
  const last = interaction.replies[interaction.replies.length - 1];
  assert.match(last.payload.embeds[0].description, /stays open/);
  assert.equal(thread.locked, false);
  assert.equal(thread.archived, false);
  assert.equal(store.getTicketByChannel(thread.id).status, 'open');
  cleanup();
});

test('Closing without a transcript channel keeps the ticket open', async () => {
  const { store, guild, panel, creator, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'] });
  const create = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(create, { store });
  const thread = panel.createdThreads[0].thread;
  const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CONFIRM, member: creator, guild, channel: thread });
  await tickets.handleTicketButton(interaction, { store });
  assert.match(interaction.replies[0].payload.embeds[0].description, /set-transcripts/);
  assert.equal(store.getTicketByChannel(thread.id).status, 'open');
  assert.equal(thread.archived, false);
  cleanup();
});

test('Attachment download failures do not block the transcript; cancel button just updates the message', async () => {
  const { store, guild, panel, transcripts, creator, cleanup } = scene();
  store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });
  const create = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
  await tickets.handleTicketButton(create, { store });
  const thread = panel.createdThreads[0].thread;
  seedThreadMessages(thread, [{ id: 'a1', name: 'big.bin', size: 5, url: 'https://cdn.example/big.bin' }]);
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => { throw new Error('network down'); };
  try {
    const interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CONFIRM, member: creator, guild, channel: thread });
    await tickets.handleTicketButton(interaction, { store });
    assert.equal(transcripts.sent.length, 1);
    assert.equal(transcripts.sent[0].files.length, 1);
    assert.equal(transcripts.sent[0].files[0].name, 'ticket-1.txt');
    assert.equal(thread.archived, true);
  } finally {
    globalThis.fetch = originalFetch;
  }
  const thread2 = panel.createdThreads[0].thread;
  const cancel = makeTicketButtonInteraction({ customId: TICKET_IDS.CANCEL, member: creator, guild, channel: thread2 });
  await tickets.handleTicketButton(cancel, { store });
  assert.equal(cancel.replies[0].kind, 'update');
  cleanup();
});

test('Transcript paginates through more than 100 messages and skips oversized attachments', async () => {
  const messages = [];
  for (let i = 0; i < 130; i++) messages.push(makeTicketMessage({ id: String(i).padStart(3, '0'), content: 'msg ' + i, createdTimestamp: 1000 + i }));
  const channel = {
    messages: {
      calls: 0,
      async fetch({ limit, before }) {
        this.calls++;
        const ordered = [...messages].sort((a, b) => a.id.localeCompare(b.id));
        const end = before ? ordered.findIndex((m) => m.id === before) : ordered.length;
        const slice = ordered.slice(Math.max(0, end - limit), end);
        return new Map(slice.map((m) => [m.id, m]));
      },
    },
  };
  const fetched = await tickets.fetchAllMessages(channel);
  assert.equal(fetched.length, 130);
  assert.equal(fetched[0].id, '000');
  assert.equal(fetched[129].id, '129');

  const withBig = [makeTicketMessage({ id: '1', content: 'x', attachments: [{ name: 'huge.bin', size: 20 * 1024 * 1024, url: 'https://cdn.example/huge.bin' }] })];
  const files = await tickets.collectAttachments(withBig, { fetchImpl: async () => { throw new Error('should not fetch'); } });
  assert.equal(files.length, 0);
});
