const fs = require('node:fs');
const path = require('node:path');

const DEFAULT_GUILD_SETTINGS = Object.freeze({
  prefix: '!',
  autorole: null,
  welcomeChannel: null,
  welcomeMessage: null,
  logJoined: null,
  logLeave: null,
  logDeleted: null,
  logEdited: null,
  ticketStaffRoles: [],
  ticketPanelChannel: null,
  transcriptChannel: null,
  ticketCounter: 0,
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function withDefaults(data) {
  const merged = Object.assign(clone(DEFAULT_GUILD_SETTINGS), data || {});
  if (!Array.isArray(merged.ticketStaffRoles)) merged.ticketStaffRoles = [];
  return merged;
}

function mapTicketRow(row) {
  if (!row) return null;
  return {
    id: row.id,
    guildId: row.guild_id,
    channelId: row.channel_id,
    userId: row.user_id,
    number: row.number,
    status: row.status,
    createdAt: row.created_at,
    closedAt: row.closed_at,
  };
}

function sqliteDriver(filePath) {
  const Database = require('better-sqlite3');
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const db = new Database(filePath);
  db.pragma('journal_mode = WAL');
  db.exec('CREATE TABLE IF NOT EXISTS guilds (id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  db.exec('CREATE TABLE IF NOT EXISTS tickets (id INTEGER PRIMARY KEY AUTOINCREMENT, guild_id TEXT NOT NULL, channel_id TEXT NOT NULL UNIQUE, user_id TEXT NOT NULL, number INTEGER NOT NULL, status TEXT NOT NULL, created_at INTEGER NOT NULL, closed_at INTEGER)');
  const q = {
    getGuild: db.prepare('SELECT data FROM guilds WHERE id = ?'),
    setGuild: db.prepare('INSERT INTO guilds (id, data) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET data = excluded.data'),
    insertTicket: db.prepare('INSERT INTO tickets (guild_id, channel_id, user_id, number, status, created_at) VALUES (?, ?, ?, ?, ?, ?)'),
    openByUser: db.prepare("SELECT * FROM tickets WHERE guild_id = ? AND user_id = ? AND status = 'open' LIMIT 1"),
    byChannel: db.prepare('SELECT * FROM tickets WHERE channel_id = ? LIMIT 1'),
    byId: db.prepare('SELECT * FROM tickets WHERE id = ? LIMIT 1'),
    closeTicket: db.prepare("UPDATE tickets SET status = 'closed', closed_at = ? WHERE id = ? AND status = 'open'"),
  };
  return {
    name: 'sqlite',
    getGuild(id) {
      const row = q.getGuild.get(id);
      return withDefaults(row ? JSON.parse(row.data) : {});
    },
    setGuild(id, data) {
      q.setGuild.run(id, JSON.stringify(data));
    },
    insertTicket(ticket) {
      const info = q.insertTicket.run(ticket.guildId, ticket.channelId, ticket.userId, ticket.number, 'open', ticket.createdAt);
      return { ...ticket, id: Number(info.lastInsertRowid), status: 'open' };
    },
    getOpenTicketByUser(guildId, userId) {
      return mapTicketRow(q.openByUser.get(guildId, userId));
    },
    getTicketByChannel(channelId) {
      return mapTicketRow(q.byChannel.get(channelId));
    },
    getTicketById(id) {
      return mapTicketRow(q.byId.get(id));
    },
    closeTicket(id) {
      return q.closeTicket.run(Date.now(), id).changes > 0;
    },
    close() {
      db.close();
    },
  };
}

function jsonDriver(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  let state = { guilds: {}, tickets: [], nextTicketId: 1 };
  if (fs.existsSync(filePath)) {
    try {
      state = JSON.parse(fs.readFileSync(filePath, 'utf8'));
      state.guilds ||= {};
      state.tickets ||= [];
      state.nextTicketId ||= state.tickets.reduce((m, t) => Math.max(m, t.id), 0) + 1;
    } catch {
      state = { guilds: {}, tickets: [], nextTicketId: 1 };
    }
  }
  const persist = () => {
    const tmp = filePath + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
    fs.renameSync(tmp, filePath);
  };
  return {
    name: 'json',
    getGuild(id) {
      return withDefaults(state.guilds[id]);
    },
    setGuild(id, data) {
      state.guilds[id] = clone(data);
      persist();
    },
    insertTicket(ticket) {
      const record = { ...ticket, id: state.nextTicketId++, status: 'open', closedAt: null };
      state.tickets.push(record);
      persist();
      return record;
    },
    getOpenTicketByUser(guildId, userId) {
      return state.tickets.find((t) => t.guildId === guildId && t.userId === userId && t.status === 'open') || null;
    },
    getTicketByChannel(channelId) {
      return state.tickets.find((t) => t.channelId === channelId) || null;
    },
    getTicketById(id) {
      return state.tickets.find((t) => t.id === id) || null;
    },
    closeTicket(id) {
      const t = state.tickets.find((x) => x.id === id && x.status === 'open');
      if (!t) return false;
      t.status = 'closed';
      t.closedAt = Date.now();
      persist();
      return true;
    },
    close() {},
  };
}

function openStore(filePath, { driver } = {}) {
  let impl;
  let usedDriver = driver;
  if (!driver || driver === 'sqlite') {
    try {
      impl = sqliteDriver(filePath);
      usedDriver = 'sqlite';
    } catch (err) {
      if (driver === 'sqlite') throw err;
      impl = jsonDriver(filePath.replace(/\.sqlite$/, '') + '.json');
      usedDriver = 'json';
    }
  } else {
    impl = jsonDriver(filePath.replace(/\.sqlite$/, '') + '.json');
  }
  return {
    driver: usedDriver,
    getGuild(guildId) {
      return impl.getGuild(String(guildId));
    },
    updateGuild(guildId, patch) {
      const id = String(guildId);
      const next = Object.assign(impl.getGuild(id), patch);
      impl.setGuild(id, next);
      return next;
    },
    nextTicketNumber(guildId) {
      const id = String(guildId);
      const current = impl.getGuild(id);
      const number = (current.ticketCounter || 0) + 1;
      impl.setGuild(id, Object.assign(current, { ticketCounter: number }));
      return number;
    },
    createTicket({ guildId, channelId, userId, number, createdAt = Date.now() }) {
      return impl.insertTicket({ guildId: String(guildId), channelId: String(channelId), userId: String(userId), number, createdAt });
    },
    getOpenTicketByUser(guildId, userId) {
      return impl.getOpenTicketByUser(String(guildId), String(userId));
    },
    getTicketByChannel(channelId) {
      return impl.getTicketByChannel(String(channelId));
    },
    getTicketById(id) {
      return impl.getTicketById(id);
    },
    closeTicket(id) {
      return impl.closeTicket(id);
    },
    close() {
      impl.close();
    },
  };
}

module.exports = { openStore, DEFAULT_GUILD_SETTINGS };
