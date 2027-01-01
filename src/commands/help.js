const { SlashCommandBuilder } = require('discord.js');
const { COLORS, errorEmbed } = require('../utils');
const { isModerator, staffPermissionsBitfield } = require('../permissions');

function buildHelpEmbed(commands) {
  const groups = new Map();
  for (const command of commands) {
    const category = command.category || 'General';
    if (!groups.has(category)) groups.set(category, []);
    groups.get(category).push(command);
  }
  const fields = [];
  for (const [category, list] of groups) {
    fields.push({
      name: category,
      value: list.map((c) => '**/' + c.data.name + '** — ' + c.data.description + (c.prefix ? ' (also: ' + c.prefix.name + ')' : '')).join('\n'),
    });
  }
  return { color: COLORS.info, title: 'Commands', fields };
}

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('help')
    .setDescription('List the bot commands')
    .setDefaultMemberPermissions(staffPermissionsBitfield()),
  prefix: {
    name: 'help',
    aliases: ['h'],
    async execute(message, args, ctx) {
      if (!isModerator(message.member)) {
        return message.reply({ embeds: [errorEmbed('Only moderators can use bot commands.')] });
      }
      return message.reply({ embeds: [buildHelpEmbed(ctx.commands.list())] });
    },
  },
  buildHelpEmbed,
  async execute(interaction, ctx) {
    return interaction.reply({ embeds: [buildHelpEmbed(ctx.commands.list())], flags: 64 });
  },
};
