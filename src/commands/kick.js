const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { kickMember } = require('../moderation');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Moderation',
  data: new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Kick a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption((o) => o.setName('user').setDescription('Member to kick').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(400)),
  async execute(interaction) {
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') || undefined;
    const result = await kickMember({ guild: interaction.guild, moderator: interaction.member, target, reason });
    return interaction.reply({ embeds: [result.ok ? okEmbed(result.message) : errorEmbed(result.reason)], flags: 64 });
  },
};
