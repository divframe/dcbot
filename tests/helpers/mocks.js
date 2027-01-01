const { PermissionFlagsBits, MessageFlags } = require('discord.js');

function permBag(perms = []) {
  const set = new Set(perms);
  return { has: (p) => set.has(p), toArray: () => [...set] };
}

function makeRole(id, position, name = 'role-' + id) {
  return { id, position, name, toString: () => '<@&' + id + '>' };
}

function makeMember({ id = '1', username = 'member', roles = [], perms = [], bot = false, guild = null } = {}) {
  const calls = [];
  const sorted = [...roles].sort((a, b) => b.position - a.position);
  const highest = sorted[0] || makeRole('0', 0, '@everyone');
  const member = {
    id,
    user: { id, username, bot, tag: username + '#0001', mention: '<@' + id + '>', toString: () => '<@' + id + '>' },
    guild,
    roles: { highest, cache: new Map(roles.map((r) => [r.id, r])) },
    permissions: permBag(perms),
    calls,
    async kick(reason) { calls.push(['kick', reason]); return true; },
    async ban(opts) { calls.push(['ban', opts]); return true; },
    async timeout(ms, reason) { calls.push(['timeout', ms, reason]); return true; },
    toString: () => '<@' + id + '>',
  };
  return member;
}

function makeGuild({ id = 'g1', name = 'Test Server', ownerId = 'owner', memberCount = 10, roles = [], members = {} } = {}) {
  const roleCache = new Map(roles.map((r) => [r.id, r]));
  const guild = {
    id,
    name,
    ownerId,
    memberCount,
    roles: { cache: roleCache },
    members: { me: null, cache: new Map(Object.entries(members)) },
    channels: { cache: new Map() },
    calls: [],
  };
  return guild;
}

function makeTextChannel({ id = 'c1', name = 'general', guild = null, type = 0 } = {}) {
  const sent = [];
  const channel = {
    id,
    name,
    type,
    guild,
    sent,
    messages: { fetch: async () => new Map() },
    async send(payload) { sent.push(payload); return { id: 'msg' + (sent.length), payload, async edit() {}, async delete() {} }; },
    toString: () => '<#' + id + '>',
  };
  return channel;
}

function makeOptions(values = {}) {
  const pick = (name) => (name in values ? values[name] : null);
  return {
    getUser: pick,
    getMember: pick,
    getChannel: pick,
    getRole: pick,
    getString: pick,
    getInteger: pick,
    getBoolean: pick,
    getSubcommand: (name) => (name ? values.__subcommand : undefined),
    getSubcommandGroup: (name) => (name ? values.__group : undefined),
    data: [],
  };
}

function makeInteraction({ commandName = 'test', member, guild, channel, user, options = {}, subcommand } = {}) {
  const replies = [];
  const interaction = {
    commandName,
    guild,
    member,
    channel: channel || makeTextChannel({ guild }),
    user: user || member?.user,
    replies,
    deferred: false,
    replied: false,
    options: makeOptions(subcommand ? { ...options, __subcommand: subcommand } : options),
    isChatInputCommand: () => true,
    isButton: () => false,
    isRepliable: () => true,
    async reply(payload) { replies.push({ kind: 'reply', payload }); this.replied = true; return { id: 'r' + replies.length }; },
    async followUp(payload) { replies.push({ kind: 'followUp', payload }); return { id: 'f' + replies.length }; },
    async deferReply(payload) { replies.push({ kind: 'defer', payload }); this.deferred = true; },
    async editReply(payload) { replies.push({ kind: 'editReply', payload }); return { id: 'e' + replies.length }; },
    async deleteReply() {},
  };
  return interaction;
}

function makeButtonInteraction({ customId, member, guild, channel, user } = {}) {
  const replies = [];
  const interaction = {
    customId,
    guild,
    member,
    channel,
    user: user || member?.user,
    replies,
    deferred: false,
    replied: false,
    isChatInputCommand: () => false,
    isButton: () => true,
    isRepliable: () => true,
    async reply(payload) { replies.push({ kind: 'reply', payload }); this.replied = true; return { id: 'r' + replies.length }; },
    async followUp(payload) { replies.push({ kind: 'followUp', payload }); return { id: 'f' + replies.length }; },
    async deferReply(payload) { replies.push({ kind: 'defer', payload }); this.deferred = true; },
    async editReply(payload) { replies.push({ kind: 'editReply', payload }); return { id: 'e' + replies.length }; },
    async deleteReply() {},
    async update(payload) { replies.push({ kind: 'update', payload }); return payload; },
  };
  return interaction;
}

function makeMessage({ content = '', author, member, guild, channel } = {}) {
  const obj = {
    content,
    author: author || member?.user || { id: 'u1', username: 'user', bot: false },
    member,
    guild,
    channel,
    replies: [],
    deleted: false,
    webhookSend: [],
    async reply(payload) { obj.replies.push(payload); return { id: 'mr' + obj.replies.length, async delete() {} }; },
    async delete() { obj.deleted = true; },
    async createWebhook() { return { send: async (payload) => obj.webhookSend.push(payload) }; },
    client: { user: { id: 'bot1' } },
  };
  return obj;
}

const P = PermissionFlagsBits;

module.exports = { P, MessageFlags, permBag, makeRole, makeMember, makeGuild, makeTextChannel, makeOptions, makeInteraction, makeButtonInteraction, makeMessage };
