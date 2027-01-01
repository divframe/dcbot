const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { okEmbed, errorEmbed } = require('../utils');

module.exports = {
  category: 'Roles & Welcome',
  data: new SlashCommandBuilder()
    .setName('set-autorole')
    .setDescription('Give a role to every new member')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)
    .addRoleOption((o) => o.setName('role').setDescription('Role to give on join').setRequired(true)),
  async execute(interaction, ctx) {
    const member = interaction.member;
    if (!member.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return interaction.reply({ embeds: [errorEmbed('You need the **Manage Roles** permission.')], flags: 64 });
    }
    const role = interaction.options.getRole('role');
    const guild = interaction.guild;
    if (!role || role.id === guild.id) {
      return interaction.reply({ embeds: [errorEmbed('That role cannot be assigned automatically.')], flags: 64 });
    }
    if (role.managed) {
      return interaction.reply({ embeds: [errorEmbed('That role is managed by an integration and cannot be assigned.')], flags: 64 });
    }
    const me = guild.members.me;
    if (me && (me.roles.highest.position <= role.position || !me.permissions.has(PermissionFlagsBits.ManageRoles))) {
      return interaction.reply({ embeds: [errorEmbed('I cannot assign that role: my role must be above it and I need **Manage Roles**.')], flags: 64 });
    }
    ctx.store.updateGuild(guild.id, { autorole: role.id });
    return interaction.reply({ embeds: [okEmbed('New members will now get ' + role.toString() + '.')], flags: 64 });
  },
};
