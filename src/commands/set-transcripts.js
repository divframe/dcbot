const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('set-transcripts')
    .setDescription('Set the channel where closed ticket transcripts are uploaded')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Transcript channel').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true)),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: MessageFlags.Ephemeral });
    }
    const channel = interaction.options.getChannel('channel');
    if (!channel) {
      return interaction.reply({ embeds: [errorEmbed('Pick a text channel.')], flags: MessageFlags.Ephemeral });
    }
    ctx.store.updateGuild(interaction.guild.id, { transcriptChannel: channel.id });
    return interaction.reply({ embeds: [okEmbed('Ticket transcripts will be uploaded to ' + channel.toString() + '.')], flags: MessageFlags.Ephemeral });
  },
};
