const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { okEmbed, errorEmbed, parseColor, COLORS } = require('../utils');
const { isStaff } = require('../permissions');

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Post an embed (staff only)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages | PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('title').setDescription('Embed title').setRequired(true).setMaxLength(256))
    .addStringOption((o) => o.setName('description').setDescription('Embed body').setRequired(true).setMaxLength(4000))
    .addStringOption((o) => o.setName('color').setDescription('Hex color like #5865f2'))
    .addChannelOption((o) => o.setName('channel').setDescription('Channel to post in (defaults to this channel)')),
  async execute(interaction) {
    if (!isStaff(interaction.member)) {
      return interaction.reply({ embeds: [errorEmbed('Only staff (Manage Messages or Manage Server) can post embeds.')], flags: MessageFlags.Ephemeral });
    }
    const colorInput = interaction.options.getString('color');
    const color = colorInput ? parseColor(colorInput) : COLORS.info;
    if (color == null) {
      return interaction.reply({ embeds: [errorEmbed('Invalid color. Use a hex value like `#5865f2`.')], flags: MessageFlags.Ephemeral });
    }
    const title = interaction.options.getString('title');
    const description = interaction.options.getString('description');
    if (!title || !description) {
      return interaction.reply({ embeds: [errorEmbed('Title and description are required.')], flags: MessageFlags.Ephemeral });
    }
    const channel = interaction.options.getChannel('channel') || interaction.channel;
    if (!channel || typeof channel.send !== 'function') {
      return interaction.reply({ embeds: [errorEmbed('I cannot post in that channel.')], flags: MessageFlags.Ephemeral });
    }
    try {
      await channel.send({
        embeds: [{ color, title, description, footer: { text: 'Posted by ' + (interaction.user?.username || 'staff') } }],
        allowedMentions: { parse: [] },
      });
    } catch (err) {
      return interaction.reply({ embeds: [errorEmbed('I could not post the embed: ' + (err.message || 'unknown error'))], flags: MessageFlags.Ephemeral });
    }
    return interaction.reply({ embeds: [okEmbed('Embed posted in ' + channel.toString() + '.')], flags: MessageFlags.Ephemeral });
  },
};
