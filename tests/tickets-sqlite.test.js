const test = require('node:test');
const assert = require('node:assert/strict');
const tickets = require('../src/tickets');
const { TICKET_IDS } = tickets;
const { makePanelChannel, makeStaffRole, makeTicketButtonInteraction, makeTicketMessage } = require('./helpers/ticketMocks');
const { P, makeRole, makeMember, makeGuild, makeTextChannel } = require('./helpers/mocks');
const { openStore } = require('../src/storage');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

test('ticket lifecycle works on the SQLite driver (one open ticket, close, archive)', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dcbot-sqlite-'));
  const store = openStore(path.join(dir, 'bot.sqlite'), { driver: 'sqlite' });
  assert.equal(store.driver, 'sqlite');
  try {
    const guild = makeGuild({ id: 'g1', name: 'Sqlite Server' });
    guild.members.me = makeMember({ id: 'bot1', roles: [makeRole('botrole', 10)], perms: [P.ManageGuild, P.ManageThreads], guild });
    guild.roles.cache.set('staff', makeStaffRole({ id: 'staff' }));
    const panel = makePanelChannel({ id: 'panel1', guild });
    guild.channels.cache.set('panel1', panel);
    const transcripts = makeTextChannel({ id: 'transcripts', guild });
    guild.channels.cache.set('transcripts', transcripts);
    guild.channels.fetch = async (id) => {
      for (const c of panel.createdThreads) if (c.thread.id === id) return c.thread;
      return guild.channels.cache.get(id) || null;
    };
    const creator = makeMember({ id: 'u1', username: 'bob', guild });
    store.updateGuild('g1', { ticketStaffRoles: ['staff'], transcriptChannel: 'transcripts' });

    let interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
    await tickets.handleTicketButton(interaction, { store });
    const thread = panel.createdThreads[0].thread;
    assert.equal(store.getOpenTicketByUser('g1', 'u1').channelId, thread.id);

    interaction = makeTicketButtonInteraction({ customId: TICKET_IDS.CREATE, member: creator, guild, channel: panel });
    await tickets.handleTicketButton(interaction, { store });
    assert.equal(panel.createdThreads.length, 1);
    assert.match(interaction.replies[0].payload.embeds[0].description, /already have an open ticket/);

    thread.history = [makeTicketMessage({ id: '1', userId: 'u1', content: 'hello from sqlite', createdTimestamp: 1000 })];
    const close = makeTicketButtonInteraction({ customId: TICKET_IDS.CLOSE, member: creator, guild, channel: thread });
    await tickets.handleTicketButton(close, { store });
    assert.match(close.replies[0].payload.embeds[0].description, /Close this ticket\?/);

    const confirm = makeTicketButtonInteraction({ customId: TICKET_IDS.CONFIRM, member: creator, guild, channel: thread });
    await tickets.handleTicketButton(confirm, { store });
    assert.equal(transcripts.sent.length, 1);
    assert.match(transcripts.sent[0].files[0].attachment.toString('utf8'), /hello from sqlite/);
    assert.equal(thread.archived, true);
    assert.equal(thread.locked, true);
    assert.equal(store.getOpenTicketByUser('g1', 'u1'), null);
    assert.equal(store.getTicketByChannel(thread.id).status, 'closed');
  } finally {
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
