const { MessageFlags } = require('discord.js');
const { errorEmbed } = require('./utils');
const { isModerator } = require('./permissions');

async function safeReply(interaction, payload) {
  try {
    if (interaction.deferred || interaction.replied) return await interaction.followUp(payload);
    return await interaction.reply(payload);
  } catch (err) {
    console.error('Failed to send reply:', err);
    return null;
  }
}

async function handleInteraction(interaction, ctx) {
  if (interaction.isChatInputCommand && interaction.isChatInputCommand()) {
    const command = ctx.commands.get(interaction.commandName);
    if (!command) return;
    if (!isModerator(interaction.member)) {
      return safeReply(interaction, { embeds: [errorEmbed('Only moderators can use bot commands.')], flags: MessageFlags.Ephemeral });
    }
    try {
      await command.execute(interaction, ctx);
    } catch (err) {
      console.error('Command /' + interaction.commandName + ' failed:', err);
      await safeReply(interaction, { embeds: [errorEmbed('Something went wrong while running that command.')], flags: MessageFlags.Ephemeral });
    }
    return;
  }
  if (interaction.isButton && interaction.isButton()) {
    if (typeof ctx.onButton === 'function') {
      try {
        await ctx.onButton(interaction, ctx);
      } catch (err) {
        console.error('Button handler failed:', err);
        await safeReply(interaction, { embeds: [errorEmbed('Something went wrong while handling that button.')], flags: MessageFlags.Ephemeral });
      }
    }
  }
}

module.exports = { handleInteraction, safeReply };
