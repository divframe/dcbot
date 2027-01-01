const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { purgeMessages } = require('../moderation');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Moderation',
  data: new SlashCommandBuilder()
    .setName('purge')
    .setDescription('Delete recent messages in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption((o) => o.setName('count').setDescription('How many messages to check (1-100)').setMinValue(1).setMaxValue(100).setRequired(true))
    .addUserOption((o) => o.setName('user').setDescription('Only delete messages from this member')),
  async execute(interaction) {
    const count = interaction.options.getInteger('count');
    const user = interaction.options.getUser('user');
    const result = await purgeMessages({ guild: interaction.guild, moderator: interaction.member, channel: interaction.channel, count, userId: user ? user.id : null });
    return interaction.reply({ embeds: [result.ok ? okEmbed(result.message) : errorEmbed(result.reason)], flags: 64 });
  },
};
