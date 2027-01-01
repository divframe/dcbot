const { ActionRowBuilder, ButtonBuilder, ButtonStyle, ChannelType, MessageFlags, PermissionFlagsBits } = require('discord.js');
const { okEmbed, errorEmbed, infoEmbed } = require('./utils');
const { memberHas, isStaff } = require('./permissions');

const TICKET_IDS = {
  CREATE: 'ticket:create',
  CLOSE: 'ticket:close',
  CONFIRM: 'ticket:close:confirm',
  CANCEL: 'ticket:close:cancel',
};

const MAX_TRANSCRIPT_MESSAGES = 1000;
const MAX_ATTACHMENT_FILES = 10;
const MAX_ATTACHMENT_BYTES = 8 * 1024 * 1024;

function ephemeral(payload) {
  return { ...payload, flags: MessageFlags.Ephemeral };
}

function buildPanelPayload({ title, description } = {}) {
  const button = new ButtonBuilder().setCustomId(TICKET_IDS.CREATE).setLabel('Create Ticket').setStyle(ButtonStyle.Primary).setEmoji('🎫');
  return {
    embeds: [{
      color: 0x5865f2,
      title: title || 'Support Tickets',
      description: description || 'Click the button below to open a private ticket with our staff team.',
    }],
    components: [new ActionRowBuilder().addComponents(button)],
  };
}

function buildClosePromptPayload() {
  return {
    embeds: [infoEmbed('Close this ticket? A transcript will be saved and the thread will be locked and archived.')],
    components: [new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(TICKET_IDS.CONFIRM).setLabel('Close ticket').setStyle(ButtonStyle.Danger),
      new ButtonBuilder().setCustomId(TICKET_IDS.CANCEL).setLabel('Cancel').setStyle(ButtonStyle.Secondary),
    )],
  };
}

async function resolveChannel(guild, channelId) {
  if (!channelId || !guild) return null;
  const cached = guild.channels?.cache?.get?.(channelId);
  if (cached) return cached;
  try {
    return (await guild.channels.fetch(channelId)) || null;
  } catch {
    return null;
  }
}

function slug(text) {
  return String(text || 'user').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 20) || 'user';
}

function canManageTicket(interaction, ticket, settings) {
  const member = interaction.member;
  if (!member) return false;
  if (member.id === ticket.userId) return true;
  if (memberHas(member, PermissionFlagsBits.ManageGuild) || memberHas(member, PermissionFlagsBits.ManageThreads)) return true;
  if (isStaff(member)) return true;
  return (settings.ticketStaffRoles || []).some((id) => member.roles?.cache?.has?.(id));
}

// Creates a private thread under the panel channel and returns it.
async function openTicket({ guild, panelChannel, member, ctx }) {
  const settings = ctx.store.getGuild(guild.id);
  const number = ctx.store.nextTicketNumber(guild.id);
  let thread;
  try {
    thread = await panelChannel.threads.create({
      name: 'ticket-' + number + '-' + slug(member.user.username),
      type: ChannelType.PrivateThread,
      invitable: false,
      reason: 'Ticket opened by ' + member.user.username,
    });
  } catch (err) {
    return { ok: false, reason: 'I could not create the ticket thread (' + (err.message || 'unknown error') + '). I need **Create Private Threads** and **Send Messages** in that channel.' };
  }
  const ticket = ctx.store.createTicket({ guildId: guild.id, channelId: thread.id, userId: member.id, number });
  try {
    await thread.members.add(member.id);
  } catch (err) {
    console.warn('Could not add ticket creator to thread:', err.message);
  }
  for (const roleId of settings.ticketStaffRoles) {
    const role = guild.roles?.cache?.get?.(roleId);
    const roleMembers = role && role.members ? [...role.members.values()] : [];
    for (const staffMember of roleMembers) {
      if (staffMember.id === member.id) continue;
      try {
        await thread.members.add(staffMember.id);
      } catch (err) {
        console.warn('Could not add staff member ' + staffMember.id + ' to ticket:', err.message);
      }
    }
  }
  const staffMentions = settings.ticketStaffRoles.map((id) => '<@&' + id + '>').join(' ');
  const closeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId(TICKET_IDS.CLOSE).setLabel('Close Ticket').setStyle(ButtonStyle.Danger).setEmoji('🔒'),
  );
  try {
    await thread.send({
      content: '<@' + member.id + '>' + (staffMentions ? ' ' + staffMentions : '') + '\nTicket #' + number + ' opened. A staff member will be with you shortly.',
      allowedMentions: { users: [member.id], roles: settings.ticketStaffRoles },
      components: [closeRow],
    });
  } catch (err) {
    console.warn('Could not post the ticket intro message:', err.message);
  }
  return { ok: true, thread, ticket };
}

async function createTicketFromButton(interaction, ctx) {
  const guild = interaction.guild;
  const member = interaction.member;
  if (!guild || !member) {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('Tickets only work inside a server.')] }));
  }
  const existing = ctx.store.getOpenTicketByUser(guild.id, member.id);
  if (existing) {
    const existingChannel = await resolveChannel(guild, existing.channelId);
    if (existingChannel && !existingChannel.archived) {
      return interaction.reply(ephemeral({ embeds: [errorEmbed('You already have an open ticket: <#' + existing.channelId + '>.')] }));
    }
    ctx.store.closeTicket(existing.id);
  }
  const panelChannel = interaction.channel || (await resolveChannel(guild, ctx.store.getGuild(guild.id).ticketPanelChannel));
  if (!panelChannel || typeof panelChannel.threads?.create !== 'function') {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('I cannot create a ticket in this channel.')] }));
  }
  const result = await openTicket({ guild, panelChannel, member, ctx });
  if (!result.ok) {
    return interaction.reply(ephemeral({ embeds: [errorEmbed(result.reason)] }));
  }
  return interaction.reply(ephemeral({ embeds: [okEmbed('Ticket created: <#' + result.thread.id + '>.')] }));
}

async function askToClose(interaction, ctx) {
  const ticket = ctx.store.getTicketByChannel(interaction.channelId || interaction.channel?.id);
  if (!ticket || ticket.status !== 'open') {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('This is not an open ticket.')] }));
  }
  const settings = ctx.store.getGuild(interaction.guild.id);
  if (!canManageTicket(interaction, ticket, settings)) {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('Only the ticket creator or staff can close this ticket.')] }));
  }
  return interaction.reply(ephemeral(buildClosePromptPayload()));
}

async function cancelClose(interaction) {
  return interaction.update({ embeds: [infoEmbed('Close cancelled.')], components: [] });
}

async function fetchAllMessages(channel, limit = MAX_TRANSCRIPT_MESSAGES) {
  const all = new Map();
  let before;
  while (all.size < limit) {
    const batch = await channel.messages.fetch({ limit: Math.min(100, limit - all.size), ...(before ? { before } : {}) });
    const values = [...batch.values()];
    if (!values.length) break;
    for (const msg of values) all.set(msg.id, msg);
    before = values[values.length - 1].id;
    if (values.length < 100) break;
  }
  return [...all.values()].sort((a, b) => (a.createdTimestamp || 0) - (b.createdTimestamp || 0));
}

function buildTranscript({ messages, ticket, guild, closedBy }) {
  const lines = [];
  lines.push('Ticket #' + ticket.number + ' transcript');
  lines.push('Server: ' + (guild ? guild.name + ' (' + guild.id + ')' : 'unknown'));
  lines.push('Opened by: <@' + ticket.userId + '> (' + ticket.userId + ')');
  lines.push('Closed by: ' + (closedBy || 'unknown'));
  lines.push('Messages: ' + messages.length);
  lines.push('');
  for (const msg of messages) {
    const when = msg.createdAt ? msg.createdAt.toISOString() : new Date(msg.createdTimestamp || 0).toISOString();
    const author = msg.author ? (msg.author.username || 'unknown') + ' (' + msg.author.id + ')' : 'unknown';
    lines.push('[' + when + '] ' + author + ':');
    lines.push(msg.content && msg.content.length ? msg.content : '(no text)');
    for (const att of msg.attachments ? [...msg.attachments.values()] : []) {
      lines.push('  [attachment] ' + att.name + ' (' + (att.size ?? '?') + ' bytes) ' + att.url);
    }
    lines.push('');
  }
  return lines.join('\n');
}

async function collectAttachments(messages, { fetchImpl = globalThis.fetch, maxFiles = MAX_ATTACHMENT_FILES, maxBytes = MAX_ATTACHMENT_BYTES } = {}) {
  const files = [];
  for (const msg of messages) {
    for (const att of msg.attachments ? [...msg.attachments.values()] : []) {
      if (files.length >= maxFiles) return files;
      if ((att.size ?? 0) > maxBytes) continue;
      try {
        const res = await fetchImpl(att.url);
        if (!res.ok) continue;
        const buffer = Buffer.from(await res.arrayBuffer());
        if (buffer.length > maxBytes) continue;
        files.push({ attachment: buffer, name: String(att.name || 'attachment').replace(/[\\/:*?"<>|]/g, '_').slice(0, 100) });
      } catch (err) {
        console.warn('Skipping attachment ' + (att.name || '') + ': ' + err.message);
      }
    }
  }
  return files;
}

async function confirmClose(interaction, ctx) {
  const channel = interaction.channel;
  const guild = interaction.guild;
  const ticket = ctx.store.getTicketByChannel(interaction.channelId || channel?.id);
  if (!ticket || ticket.status !== 'open') {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('This is not an open ticket.')] }));
  }
  const settings = ctx.store.getGuild(guild.id);
  if (!canManageTicket(interaction, ticket, settings)) {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('Only the ticket creator or staff can close this ticket.')] }));
  }
  const transcriptChannel = await resolveChannel(guild, settings.transcriptChannel);
  if (!transcriptChannel) {
    return interaction.reply(ephemeral({ embeds: [errorEmbed('No transcript channel is set. An admin must run **/set-transcripts** first. The ticket stays open.')] }));
  }
  await interaction.deferReply({ flags: MessageFlags.Ephemeral });
  let files;
  try {
    const messages = await fetchAllMessages(channel);
    const transcript = buildTranscript({ messages, ticket, guild, closedBy: interaction.user.username + ' (' + interaction.user.id + ')' });
    files = [{ attachment: Buffer.from(transcript, 'utf8'), name: 'ticket-' + ticket.number + '.txt' }, ...(await collectAttachments(messages))];
    await transcriptChannel.send({
      content: 'Transcript for ticket #' + ticket.number + ' (' + (channel.name || channel.id) + ') — opened by <@' + ticket.userId + '>, closed by <@' + interaction.user.id + '>.',
      files,
      allowedMentions: { parse: [] },
    });
  } catch (err) {
    console.error('Transcript upload failed:', err);
    return interaction.editReply({ embeds: [errorEmbed('The transcript upload failed (' + (err.message || 'unknown error') + '). The ticket stays open.')] });
  }
  ctx.store.closeTicket(ticket.id);
  try {
    await channel.send({ content: 'Ticket closed by <@' + interaction.user.id + '>. Transcript saved.', allowedMentions: { parse: [] } });
  } catch (err) {
    console.warn('Could not post the close message:', err.message);
  }
  let archived = true;
  try {
    if (typeof channel.setLocked === 'function') await channel.setLocked(true, 'Ticket closed');
    if (typeof channel.setArchived === 'function') await channel.setArchived(true, 'Ticket closed');
  } catch (err) {
    archived = false;
    console.warn('Could not lock/archive the ticket thread:', err.message);
  }
  return interaction.editReply({
    embeds: [okEmbed('Ticket closed and transcript uploaded.' + (archived ? '' : ' I could not lock/archive the thread automatically — please archive it manually.'))],
  });
}

async function handleTicketButton(interaction, ctx) {
  switch (interaction.customId) {
    case TICKET_IDS.CREATE:
      return createTicketFromButton(interaction, ctx);
    case TICKET_IDS.CLOSE:
      return askToClose(interaction, ctx);
    case TICKET_IDS.CONFIRM:
      return confirmClose(interaction, ctx);
    case TICKET_IDS.CANCEL:
      return cancelClose(interaction);
    default:
      return null;
  }
}

module.exports = {
  TICKET_IDS,
  buildPanelPayload,
  openTicket,
  fetchAllMessages,
  buildTranscript,
  collectAttachments,
  canManageTicket,
  handleTicketButton,
  createTicketFromButton,
  askToClose,
  confirmClose,
};
