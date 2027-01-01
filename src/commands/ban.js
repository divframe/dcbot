const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { banMember } = require('../moderation');
const { okEmbed, errorEmbed } = require('../utils');
const { resolveMember } = require('../args');

module.exports = {
  category: 'Moderation',
  data: new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Ban a member')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption((o) => o.setName('user').setDescription('Member to ban').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(400))
    .addIntegerOption((o) => o.setName('days').setDescription('Delete their messages from the last N days (0-7)').setMinValue(0).setMaxValue(7)),
  async execute(interaction) {
    const target = interaction.options.getMember('user');
    const reason = interaction.options.getString('reason') || undefined;
    const days = interaction.options.getInteger('days') || 0;
    const result = await banMember({ guild: interaction.guild, moderator: interaction.member, target, reason, days });
    return interaction.reply({ embeds: [result.ok ? okEmbed(result.message) : errorEmbed(result.reason)], flags: 64 });
  },
  prefix: {
    name: 'ban',
    usage: 'ban @user [reason]',
    async execute(message, args) {
      const target = await resolveMember(message, args[0]);
      const reason = args.slice(1).join(' ') || undefined;
      const result = await banMember({ guild: message.guild, moderator: message.member, target, reason, days: 0 });
      return message.reply({ embeds: [result.ok ? okEmbed(result.message) : errorEmbed(result.reason)] });
    },
  },
};
