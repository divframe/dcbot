# dcbot

A small, single-process Discord bot built on the latest stable **discord.js v14.29.0** (Node.js 20+). Designed to run comfortably on a tiny host (256 MB RAM, 25% CPU, 512 MB disk).

Features:

- Slash commands with `/help`
- Auto role on join (`/set-autorole`) and welcome messages (`/set-welcome`)
- Moderation: `/kick`, `/ban`, `/mute` (timeout), `/purge` with permission + role-hierarchy checks
- Tickets: `/ticket-panel` (with a **Create Ticket** button), `/ticket-role add|remove`, `/set-transcripts`
- Logs: `/set-log-joined`, `/set-log-leave`, `/set-log-deleted`, `/set-log-edited`
- Custom prefix (`/set-prefix`) for `help` and moderation text commands
- `/embed` (staff only)
- Per-guild settings stored in SQLite (auto-falls back to a JSON file if SQLite cannot be installed)

## Commands

| Command | Permission | Notes |
| --- | --- | --- |
| `/help` | everyone | Lists all commands. Prefix: `!help` / `!h` |
| `/set-autorole role` | Manage Roles | Role given to new members. Bot's role must be above it |
| `/set-welcome channel [message]` | Manage Server | Placeholders: `{mention}` (pings the new member, e.g. `{mention}, Welcome to the server!`) `{user}` `{username}` `{server}` `{count}` |
| `/kick user [reason]` | Kick Members | Prefix: `!kick @user [reason]` |
| `/ban user [reason] [days]` | Ban Members | `days` 0–7 deletes recent messages. Prefix: `!ban @user [reason]` |
| `/mute user duration [reason]` | Timeout Members | `10s`, `10m`, `2h`, `7d` (max 28d). Prefix: `!mute @user 10m [reason]` |
| `/purge count [user]` | Manage Messages | 1–100 messages, only those under 14 days old. Prefix: `!purge 50 [@user]` |
| `/ticket-panel [channel] [title] [description]` | Manage Server | Posts the panel with a **Create Ticket** button |
| `/ticket-role add\|remove role` | Manage Server | Staff roles that can see/close tickets |
| `/set-transcripts channel` | Manage Server | Where closed ticket transcripts are uploaded |
| `/set-log-joined channel` | Manage Server | Join log |
| `/set-log-leave channel` | Manage Server | Leave log |
| `/set-log-deleted channel` | Manage Server | Deleted message log |
| `/set-log-edited channel` | Manage Server | Edited message log |
| `/set-prefix prefix` | Manage Server | 1–5 characters, no spaces |
| `/embed title description [color] [channel]` | Staff (Manage Messages or Manage Server) | Posts an embed; color is hex like `#5865f2` |

All replies are ephemeral (only visible to the person who ran the command).

**Who can use the bot:** every command is hidden from regular members and restricted to staff — members with Manage Server, Manage Roles, Kick Members, Ban Members, Moderate Members or Manage Messages (plus Administrators). Discord does not even show the `/` commands to anyone else, and the bot independently re-checks the member's permissions on every command and prefix command before running it. The only member-facing interaction is the **Create Ticket** button on the ticket panel, which any member may use to open a ticket.

## Discord setup

1. Open <https://discord.com/developers/applications> → **New Application**, give it a name.
2. **Bot** tab → **Reset Token**, copy the token into `.env` as `DISCORD_TOKEN`. This is a bot token; **never use a user account token**.
3. On the same **Bot** tab, under **Privileged Gateway Intents**, enable:
   - **Server Members Intent** (required: joins/leaves, auto role, timeout/ban)
   - **Message Content Intent** (required: prefix commands, deleted/edited message content)
   - Presence intent is **not** used and should stay off.
4. **General Information** → copy **Application ID** into `.env` as `DISCORD_CLIENT_ID`.
5. **OAuth2 → URL Generator**: check `bot` and `applications.commands`, then select these bot permissions:

   | Permission | Why |
   | --- | --- |
   | View Channels | Base access |
   | Send Messages | Bots replies, logs, panel |
   | Send Messages in Threads | Ticket threads |
   | Create Private Threads | Ticket threads |
   | Embed Links | Embeds and panels |
   | Attach Files | Transcript + attachment uploads |
   | Read Message History | Purge, transcripts, message logs |
   | Manage Messages | Purge, deleted-message log |
   | Manage Threads | Lock/archive ticket threads |
   | Manage Roles | Auto role |
   | Kick Members | `/kick` |
   | Ban Members | `/ban` |
   | Moderate Members | `/mute` (timeouts) |
   | Manage Server | Needed for the config commands to be usable by your staff |

   The combined permission integer is `1460557442086`. Use the generated URL to invite the bot.
6. **Role order**: in *Server Settings → Roles*, drag the bot's role **above** every role it must assign or moderate (auto role, kick/ban/mute targets, and above ticket staff roles if the bot needs to add them to threads). The bot cannot act on roles equal to or higher than its own highest role — this is enforced by both Discord and the bot's own checks.

## Configuration

Copy `.env.example` to `.env`:

```env
DISCORD_TOKEN=your-bot-token
DISCORD_CLIENT_ID=your-application-id
DEV_GUILD_ID=optional-guild-id-for-instant-commands
DB_PATH=data/bot.sqlite
```

- `DEV_GUILD_ID`: when set, slash commands are registered in that one server instantly (recommended while testing). Without it, commands are registered globally and can take up to an hour to appear.
- Never commit `.env`, the database (`data/`), or `node_modules/` — all are in `.gitignore`.

## Install and run

```bash
Node 20+ (developed and tested on Node 24)
npm ci
npm run deploy     # register slash commands
npm start          # start the bot
```

### Hosting (small VPS / container)

- **Memory**: idle usage is dominated by Node + discord.js (roughly 60–120 MB RSS). Message cache is capped at 50 messages, reactions and presence caching are disabled, and messages/threads are swept periodically.
- **Storage**: the database is a single SQLite file at `DB_PATH` (default `data/bot.sqlite`), tiny in practice. Back it up by copying the file (or the whole `data/` folder).

systemd unit example (`/etc/systemd/system/dcbot.service`):

```ini
[Unit]
Description=dcbot Discord bot
After=network-online.target

[Service]
WorkingDirectory=/opt/dcbot
ExecStart=/usr/bin/node src/index.js
Restart=always
RestartSec=5
EnvironmentFile=/opt/dcbot/.env
MemoryMax=220M
CPUQuota=25%

[Install]
WantedBy=multi-user.target
```

pm2 alternative: `pm2 start src/index.js --name dcbot --max-memory-restart 220M`.

If `better-sqlite3` cannot be installed on the host (needs a prebuilt binary or a C++ toolchain), the bot **automatically falls back** to a JSON file (`data/bot.json`) and logs `Storage driver: json` on startup.

## Testing

```bash
npm test
```

Tests use Node's built-in test runner with mocked Discord objects (no live Discord connection, no real token). They cover:

- Registry/dispatch: `/help`, unknown command, exceptions turned into error replies
- `/set-autorole` and `/set-welcome`, join handler (auto role + welcome), failures for missing permissions/roles/channels
- Moderation: permission denial, missing target, self/owner/higher-role targets, bot missing permission or lower role, API failures, duration parsing and limits, purge filtering by user and 14-day age, empty result
- Tickets: panel posting, ticket role add/remove, transcript channel config, private-thread creation with creator and staff, one open ticket per user, stale ticket replacement, thread-creation failure, button clicks after a simulated restart, close permission checks (creator/staff/managers), transcript content and attachments, pagination past 100 messages, upload failure keeps ticket open, missing transcript channel, attachment download failures, SQLite driver lifecycle
- Logs: join/leave embeds, deleted/edited message embeds, bots/unchanged edits skipped, missing channels
- Prefix: parsing, custom prefix dispatch, help/moderation via prefix, argument validation, handler crash safety
- `/embed`: staff check, color validation, send failure
- Storage: both SQLite and JSON drivers, persistence across reopen, JSON fallback

Not tested (requires a live Discord server — see checklist below): actual gateway connection, real slash command registration, real permission evaluation by Discord, real thread lock/archive API calls, real attachment downloads, rate limits.

### Known issues and limitations

- The bot adds ticket staff **role members** to the private thread individually when the ticket opens (roles added later aren't auto-added to existing threads). If a server has hundreds of staff, opening a ticket is slower.
- Tickets are created as private threads, so the panel must be posted in a text or announcement channel. Forum channels are not supported.
- Transcript export reading is capped at 1000 messages per ticket (older messages beyond that are not included).
- Attachment uploads: max 10 files per transcript, each up to 8 MB (Discord upload limits apply; larger attachments are skipped).
- `/purge` cannot delete messages older than 14 days (Discord restriction); those are skipped.
- `/embed` only supports title, description and color (no images or fields).
- Prefix commands are only intercepted for `help`, `kick`, `ban`, `mute`, `purge`; everything else is slash-only.
- Edits to messages the bot never saw are logged as `(not cached)` for "Before"; this is a Discord API limitation.

## Manual test checklist

1. Bot starts and logs `Storage driver: sqlite` (or `json`) and `Logged in as …`.
2. `npm run deploy` registers commands; run `/help` and confirm the list appears.
3. `/set-autorole` with a role below the bot → join with an alt account → role is assigned. Try a role above the bot → error message.
4. `/set-welcome #channel message with {user} {server} {count}` → join with alt → welcome posted.
5. `/set-log-joined`, `/set-log-leave` → join/leave → embeds appear.
6. `/kick`, `/ban`, `/mute 10m`, `/purge 5` on a test account → succeed. Try against the owner or a higher role → rejected. Try as a non-moderator → rejected.
7. `/ticket-panel` → click **Create Ticket** → private thread opens with you and staff roles; click again → told you already have an open ticket. Restart the bot and click **Close Ticket** → confirm → transcript with attachments appears in the transcripts channel; thread is locked and archived.
8. `/set-transcripts` unset while closing → error and ticket stays open.
9. `/set-prefix ?` → `?help`, `?kick @user why`, `?mute @user 5m`, `?purge 5` work.
10. `/embed title description #ff0000` as staff → embed posted; as a regular member → rejected.
11. `/set-log-deleted`, `/set-log-edited` → delete/edit a message → log embeds appear.
12. Check the host: `ps`/`pm2 monit` shows memory well under 256 MB and disk usage under a few MB.
