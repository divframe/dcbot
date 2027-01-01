const { SlashCommandBuilder, PermissionFlagsBits, ChannelType, MessageFlags } = require('discord.js');
const { buildPanelPayload } = require('../tickets');
const { okEmbed, errorEmbed, truncate } = require('../utils');

module.exports = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-panel')
    .setDescription('Post the ticket panel with a Create Ticket button')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) => o.setName('channel').setDescription('Where to post the panel (defaults to this channel)').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement))
    .addStringOption((o) => o.setName('title').setDescription('Panel title').setMaxLength(200))
    .addStringOption((o) => o.setName('description').setDescription('Panel description').setMaxLength(1000)),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: MessageFlags.Ephemeral });
    }
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    if (!channel || typeof channel.send !== 'function') {
      return interaction.reply({ embeds: [errorEmbed('Pick a text channel for the panel.')], flags: MessageFlags.Ephemeral });
    }
    const title = interaction.options.getString('title');
    const description = interaction.options.getString('description');
    try {
      await channel.send(buildPanelPayload({ title: title ? truncate(title, 200) : undefined, description: description ? truncate(description, 1000) : undefined }));
    } catch (err) {
      return interaction.reply({ embeds: [errorEmbed('I could not post the panel in ' + channel.toString() + ': ' + (err.message || 'unknown error'))], flags: MessageFlags.Ephemeral });
    }
    ctx.store.updateGuild(interaction.guild.id, { ticketPanelChannel: channel.id });
    return interaction.reply({ embeds: [okEmbed('Ticket panel posted in ' + channel.toString() + '.')], flags: MessageFlags.Ephemeral });
  },
};
