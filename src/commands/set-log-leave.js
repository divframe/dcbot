const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Logs',
  data: new SlashCommandBuilder()
    .setName('set-log-leave')
    .setDescription('Set the channel that logs when members leave')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Leave log channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: MessageFlags.Ephemeral });
    }
    const channel = interaction.options.getChannel('channel');
    if (!channel) {
      return interaction.reply({ embeds: [errorEmbed('Pick a text channel.')], flags: MessageFlags.Ephemeral });
    }
    ctx.store.updateGuild(interaction.guild.id, { logLeave: channel.id });
    return interaction.reply({ embeds: [okEmbed('Leave logs will be sent to ' + channel.toString() + '.')], flags: MessageFlags.Ephemeral });
  },
};
