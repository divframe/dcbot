const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { timeoutMember } = require('../moderation');
const { okEmbed, errorEmbed, parseDuration, formatDuration } = require('../utils');
const { resolveMember } = require('../args');

module.exports = {
  category: 'Moderation',
  data: new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Time out a member (1s to 28d)')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption((o) => o.setName('user').setDescription('Member to time out').setRequired(true))
    .addStringOption((o) => o.setName('duration').setDescription('Duration, e.g. 10m, 2h, 1d (max 28d)').setRequired(true))
    .addStringOption((o) => o.setName('reason').setDescription('Reason').setMaxLength(400)),
  async execute(interaction) {
    const target = interaction.options.getMember('user');
    const durationInput = interaction.options.getString('duration');
    const reason = interaction.options.getString('reason') || undefined;
    const ms = parseDuration(durationInput);
    if (!ms) {
      return interaction.reply({ embeds: [errorEmbed('Invalid duration. Use a number and unit like 10m, 2h or 7d (max 28d).')], flags: 64 });
    }
    const result = await timeoutMember({ guild: interaction.guild, moderator: interaction.member, target, durationMs: ms, reason });
    return interaction.reply({
      embeds: [result.ok ? okEmbed(target.toString() + ' is timed out for ' + formatDuration(ms) + (reason ? ' — ' + reason : '')) : errorEmbed(result.reason)],
      flags: 64,
    });
  },
  prefix: {
    name: 'mute',
    usage: 'mute @user 10m [reason]',
    async execute(message, args) {
      const target = await resolveMember(message, args[0]);
      const ms = parseDuration(args[1]);
      if (!ms) {
        return message.reply({ embeds: [errorEmbed('Usage: `mute @user <duration>` (e.g. 10m, 2h, 1d).')] });
      }
      const reason = args.slice(2).join(' ') || undefined;
      const result = await timeoutMember({ guild: message.guild, moderator: message.member, target, durationMs: ms, reason });
      return message.reply({
        embeds: [result.ok ? okEmbed(target.toString() + ' is timed out for ' + formatDuration(ms)) : errorEmbed(result.reason)],
      });
    },
  },
};
