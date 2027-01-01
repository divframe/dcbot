const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { openStore, DEFAULT_GUILD_SETTINGS } = require('../src/storage');

function tmpDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dcbot-storage-'));
}

for (const driver of ['json', 'sqlite']) {
  test('[' + driver + '] settings default, update and persist across restarts', () => {
    const dir = tmpDir();
    const file = path.join(dir, 'bot.sqlite');
    let store = openStore(file, { driver });
    assert.equal(store.driver, driver);
    const initial = store.getGuild('g1');
    assert.equal(initial.prefix, DEFAULT_GUILD_SETTINGS.prefix);
    assert.deepEqual(initial.ticketStaffRoles, []);
    store.updateGuild('g1', { prefix: '?', ticketStaffRoles: ['r1'] });
    store.updateGuild('g2', { welcomeChannel: 'c2' });
    store.close();

    store = openStore(file, { driver });
    assert.equal(store.getGuild('g1').prefix, '?');
    assert.deepEqual(store.getGuild('g1').ticketStaffRoles, ['r1']);
    assert.equal(store.getGuild('g2').welcomeChannel, 'c2');
    assert.notEqual(store.getGuild('g3').prefix, undefined);
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });

  test('[' + driver + '] tickets: one open per user, lookup by channel, close', () => {
    const dir = tmpDir();
    const store = openStore(path.join(dir, 'bot.sqlite'), { driver });
    const n1 = store.nextTicketNumber('g1');
    const n2 = store.nextTicketNumber('g1');
    assert.equal(n1, 1);
    assert.equal(n2, 2);
    const t1 = store.createTicket({ guildId: 'g1', channelId: 'ch1', userId: 'u1', number: n1 });
    assert.equal(t1.status, 'open');
    const open = store.getOpenTicketByUser('g1', 'u1');
    assert.equal(open.id, t1.id);
    assert.equal(open.channelId, 'ch1');
    assert.equal(open.userId, 'u1');
    assert.equal(open.number, 1);
    assert.equal(store.getTicketByChannel('ch1').userId, 'u1');
    assert.equal(store.getTicketByChannel('nope'), null);
    assert.equal(store.getOpenTicketByUser('g2', 'u1'), null);

    assert.equal(store.closeTicket(t1.id), true);
    assert.equal(store.closeTicket(t1.id), false);
    assert.equal(store.getOpenTicketByUser('g1', 'u1'), null);
    assert.equal(store.getTicketByChannel('ch1').status, 'closed');
    const t2 = store.createTicket({ guildId: 'g1', channelId: 'ch2', userId: 'u1', number: n2 });
    assert.equal(store.getOpenTicketByUser('g1', 'u1').id, t2.id);
    assert.equal(store.getTicketById(t2.id).channelId, 'ch2');
    store.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
}

test('sqlite fallback to JSON when better-sqlite3 cannot be used', () => {
  const dir = tmpDir();
  const { openStore: freshOpen } = require('../src/storage');
  const brokenSqlite = path.join(dir, 'broken');
  fs.mkdirSync(brokenSqlite);
  const store = freshOpen(brokenSqlite, {});
  assert.equal(store.driver, 'json');
  store.updateGuild('g1', { prefix: '!' });
  assert.equal(store.getGuild('g1').prefix, '!');
  store.close();
  fs.rmSync(dir, { recursive: true, force: true });
});
