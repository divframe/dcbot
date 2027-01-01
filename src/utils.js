const COLORS = { ok: 0x2ecc71, error: 0xe74c3c, info: 0x5865f2, warn: 0xf1c40f };

function okEmbed(description) {
  return { color: COLORS.ok, description };
}

function errorEmbed(description) {
  return { color: COLORS.error, description };
}

function infoEmbed(description) {
  return { color: COLORS.info, description };
}

const MAX_TIMEOUT_MS = 28 * 24 * 60 * 60 * 1000;

function parseDuration(input) {
  if (typeof input !== 'string') return null;
  const match = /^(\d+)\s*([smhd])$/i.exec(input.trim());
  if (!match) return null;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const factor = { s: 1000, m: 60000, h: 3600000, d: 86400000 }[unit];
  if (!value) return null;
  const ms = value * factor;
  if (ms > MAX_TIMEOUT_MS) return null;
  return ms;
}

function formatDuration(ms) {
  const totalSeconds = Math.round(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const parts = [];
  if (days) parts.push(days + 'd');
  if (hours) parts.push(hours + 'h');
  if (minutes) parts.push(minutes + 'm');
  if (seconds) parts.push(seconds + 's');
  return parts.join(' ') || '0s';
}

function parseColor(input) {
  if (!input) return COLORS.info;
  const match = /^#?([0-9a-f]{6})$/i.exec(input.trim());
  return match ? parseInt(match[1], 16) : null;
}

function truncate(text, max) {
  const s = String(text ?? '');
  return s.length <= max ? s : s.slice(0, max - 1) + '…';
}

function mentionUser(user) {
  if (!user) return '';
  if (user.id) return '<@' + user.id + '>';
  return user.mention ?? user.tag ?? '';
}

function renderTemplate(template, { user, guild }) {
  if (!template) return '';
  return String(template)
    .replaceAll('{mention}', mentionUser(user))
    .replaceAll('{user}', mentionUser(user))
    .replaceAll('{username}', user?.username ?? '')
    .replaceAll('{server}', guild?.name ?? '')
    .replaceAll('{count}', String(guild?.memberCount ?? ''));
}

module.exports = { COLORS, okEmbed, errorEmbed, infoEmbed, parseDuration, formatDuration, parseColor, truncate, renderTemplate, MAX_TIMEOUT_MS };
