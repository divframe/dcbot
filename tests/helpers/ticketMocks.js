const { makeTextChannel, makeInteraction, makeButtonInteraction } = require('./mocks');

function makeThread({ id = 't1', name = 'ticket-1', archived = false, guild = null } = {}) {
  const thread = {
    id,
    name,
    archived,
    locked: false,
    guild,
    addedMembers: [],
    sent: [],
    members: {
      add: async (memberId) => {
        if (thread.failAdd && thread.failAdd.includes(memberId)) throw new Error('Missing Access');
        thread.addedMembers.push(memberId);
      },
    },
    history: [],
    messages: {
      fetch: async ({ limit = 100, before } = {}) => {
        let list = [...thread.history];
        if (before) {
          const idx = list.findIndex((m) => m.id === before);
          list = idx >= 0 ? list.slice(0, idx) : [];
        }
        const map = new Map();
        for (const m of list.slice(-limit)) map.set(m.id, m);
        return map;
      },
    },
    async send(payload) {
      if (thread.failSend) throw new Error('Cannot send');
      thread.sent.push(payload);
      return { id: 'tm' + thread.sent.length, payload };
    },
    async setLocked(value) {
      if (thread.failArchive) throw new Error('Missing Access');
      thread.locked = value;
    },
    async setArchived(value) {
      if (thread.failArchive) throw new Error('Missing Access');
      thread.archived = value;
    },
  };
  return thread;
}

function makePanelChannel({ id = 'panel1', guild = null } = {}) {
  const channel = makeTextChannel({ id, name: 'tickets', guild });
  channel.createdThreads = [];
  channel.threads = {
    create: async (options) => {
      if (channel.failThreads) throw new Error('Missing Permissions');
      const thread = makeThread({ id: 'thread' + (channel.createdThreads.length + 1), name: options.name, guild });
      channel.createdThreads.push({ options, thread });
      return thread;
    },
  };
  return channel;
}

function makeStaffRole({ id = 'staffrole', position = 5, members = [] } = {}) {
  const map = new Map();
  for (const m of members) map.set(m.id, m);
  return { id, position, name: 'staff-' + id, managed: false, members: map, toString: () => '<@&' + id + '>' };
}

function makeTicketButtonInteraction({ customId, member, guild, channel, user }) {
  const interaction = makeButtonInteraction({ customId, member, guild, channel, user });
  interaction.channelId = channel ? channel.id : null;
  return interaction;
}

function makeTicketMessage({ id, userId = 'u1', username = 'bob', content = '', createdTimestamp = Date.now(), attachments = [] } = {}) {
  return {
    id: id || 'm' + Math.random().toString(36).slice(2),
    author: { id: userId, username },
    content,
    createdTimestamp,
    createdAt: new Date(createdTimestamp),
    attachments: new Map(attachments.map((a, i) => [a.id || 'a' + i, a])),
  };
}

module.exports = {
  makeThread,
  makePanelChannel,
  makeStaffRole,
  makeTicketButtonInteraction,
  makeTicketMessage,
  makeInteraction,
};
