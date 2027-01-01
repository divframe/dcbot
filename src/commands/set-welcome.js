const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const { okEmbed, errorEmbed, truncate } = require('../utils');

module.exports = {
  category: 'Roles & Welcome',
  data: new SlashCommandBuilder()
    .setName('set-welcome')
    .setDescription('Set the channel and message for welcoming new members')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addChannelOption((o) =>
      o.setName('channel').setDescription('Channel for welcome messages').addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement).setRequired(true))
    .addStringOption((o) =>
      o.setName('message').setDescription('Welcome text. Placeholders: {mention} {user} {username} {server} {count}').setMaxLength(500)),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: 64 });
    }
    const channel = interaction.options.getChannel('channel');
    const message = interaction.options.getString('message');
    if (!channel) {
      return interaction.reply({ embeds: [errorEmbed('Pick a text channel.')], flags: 64 });
    }
    const patch = { welcomeChannel: channel.id };
    if (message && message.trim()) patch.welcomeMessage = truncate(message.trim(), 500);
    ctx.store.updateGuild(interaction.guild.id, patch);
    const saved = ctx.store.getGuild(interaction.guild.id);
    return interaction.reply({
      embeds: [okEmbed('Welcome messages will be sent to ' + channel.toString() + '.' + (saved.welcomeMessage ? '\nMessage: ' + saved.welcomeMessage : ''))],
      flags: 64,
    });
  },
};
