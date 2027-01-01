const { Client, GatewayIntentBits, Partials, Events, Options } = require('discord.js');
const { createRegistry } = require('./commands');
const { handleInteraction } = require('./dispatch');
const { onMemberAdd } = require('./members');
const { handleTicketButton } = require('./tickets');
const { onMemberJoinLog, onMemberLeave, onMessageDelete, onMessageUpdate } = require('./logs');
const { handleMessage } = require('./prefix');

function createClient() {
  return new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
    ],
    partials: [Partials.Message, Partials.Channel, Partials.GuildMember, Partials.User],
    makeCache: Options.cacheWithLimits({
      ...Options.DefaultMakeCacheSettings,
      MessageManager: 50,
      ReactionManager: 0,
      PresenceManager: 0,
    }),
    sweepers: {
      messages: { interval: 300, lifetime: 900 },
      threads: { interval: 3600, lifetime: 1800 },
    },
  });
}

function attachHandlers(client, ctx) {
  const safe = (name, fn) => async (...args) => {
    try {
      await fn(...args);
    } catch (err) {
      console.error('Handler ' + name + ' failed:', err);
    }
  };
  client.on(Events.InteractionCreate, (interaction) => handleInteraction(interaction, ctx));
  client.on(Events.GuildMemberAdd, safe('guildMemberAdd', async (member) => {
    await onMemberAdd(member, ctx);
    await onMemberJoinLog(member, ctx);
  }));
  client.on(Events.GuildMemberRemove, safe('guildMemberRemove', (member) => onMemberLeave(member, ctx)));
  client.on(Events.MessageCreate, safe('messageCreate', (message) => handleMessage(message, ctx)));
  client.on(Events.MessageDelete, safe('messageDelete', (message) => onMessageDelete(message, ctx)));
  client.on(Events.MessageUpdate, safe('messageUpdate', (oldMessage, newMessage) => onMessageUpdate(oldMessage, newMessage, ctx)));
  client.on(Events.Error, (err) => console.error('Client error:', err));
  client.on(Events.Warn, (msg) => console.warn('Client warning:', msg));
}

function createContext(store, client) {
  return {
    store,
    client,
    commands: createRegistry(),
    onButton: (interaction, c) => handleTicketButton(interaction, c),
  };
}

module.exports = { createClient, attachHandlers, createContext };
