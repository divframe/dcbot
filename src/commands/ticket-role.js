const { SlashCommandBuilder, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Tickets',
  data: new SlashCommandBuilder()
    .setName('ticket-role')
    .setDescription('Add or remove a staff role that can see and manage tickets')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((s) => s.setName('add').setDescription('Add a ticket staff role').addRoleOption((r) => r.setName('role').setDescription('Role').setRequired(true)))
    .addSubcommand((s) => s.setName('remove').setDescription('Remove a ticket staff role').addRoleOption((r) => r.setName('role').setDescription('Role').setRequired(true))),
  async execute(interaction, ctx) {
    if (!interaction.member.permissions.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Server** permission.')], flags: MessageFlags.Ephemeral });
    }
    const sub = interaction.options.getSubcommand();
    const role = interaction.options.getRole('role');
    if (!role || role.id === interaction.guild.id) {
      return interaction.reply({ embeds: [errorEmbed('Pick a role (not @everyone).')], flags: MessageFlags.Ephemeral });
    }
    const settings = ctx.store.getGuild(interaction.guild.id);
    const roles = new Set(settings.ticketStaffRoles || []);
    if (sub === 'add') {
      if (roles.has(role.id)) {
        return interaction.reply({ embeds: [errorEmbed(role.toString() + ' is already a ticket role.')], flags: MessageFlags.Ephemeral });
      }
      roles.add(role.id);
      ctx.store.updateGuild(interaction.guild.id, { ticketStaffRoles: [...roles] });
      return interaction.reply({ embeds: [okEmbed(role.toString() + ' can now see and manage tickets.')], flags: MessageFlags.Ephemeral });
    }
    if (sub === 'remove') {
      if (!roles.has(role.id)) {
        return interaction.reply({ embeds: [errorEmbed(role.toString() + ' is not a ticket role.')], flags: MessageFlags.Ephemeral });
      }
      roles.delete(role.id);
      ctx.store.updateGuild(interaction.guild.id, { ticketStaffRoles: [...roles] });
      return interaction.reply({ embeds: [okEmbed(role.toString() + ' is no longer a ticket role.')], flags: MessageFlags.Ephemeral });
    }
    return interaction.reply({ embeds: [errorEmbed('Unknown subcommand.')], flags: MessageFlags.Ephemeral });
  },
};
