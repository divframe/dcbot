const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'General',
  data: new SlashCommandBuilder()
    .setName('set-prefix')
    .setDescription('Change the prefix used for help and moderation text commands')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) => o.setName('prefix').setDescription('New prefix (1-5 characters, no spaces)').setRequired(true).setMinLength(1).setMaxLength(5)),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: MessageFlags.Ephemeral });
    }
    const value = interaction.options.getString('prefix');
    if (!value || /\s/.test(value) || value.length > 5) {
      return interaction.reply({ embeds: [errorEmbed('Prefix must be 1-5 characters with no spaces.')], flags: MessageFlags.Ephemeral });
    }
    ctx.store.updateGuild(interaction.guild.id, { prefix: value });
    return interaction.reply({ embeds: [okEmbed('Prefix changed to `' + value + '`. Try `' + value + 'help`.')], flags: MessageFlags.Ephemeral });
  },
};
