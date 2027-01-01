const { Client, GatewayIntentBits, Partials, Events, Options } = require('discord.js');
const { createRegistry } = require('./commands');
const { handleInteraction } = require('./dispatch');
const { onMemberAdd } = require('./members');
const { handleTicketButton } = require('./tickets');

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
  client.on(Events.InteractionCreate, (interaction) => handleInteraction(interaction, ctx));
  client.on(Events.GuildMemberAdd, (member) => onMemberAdd(member, ctx));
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
