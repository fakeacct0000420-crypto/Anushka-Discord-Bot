export type CmdCategory =
  | "all"
  | "music"
  | "media"
  | "utility"
  | "fun"
  | "games"
  | "social"
  | "customize"
  | "economy"
  | "info"
  | "action"
  | "family"
  | "giveaway"
  | "management"
  | "moderation"
  | "premium"
  | "staff";

export interface CategoryMeta {
  id: CmdCategory;
  label: string;
  count: number;
}

export const CATEGORIES: CategoryMeta[] = [
  { id: "all", label: "All", count: 485 },
  { id: "music", label: "Music", count: 22 },
  { id: "media", label: "Media", count: 75 },
  { id: "utility", label: "Utility", count: 85 },
  { id: "fun", label: "Fun", count: 27 },
  { id: "games", label: "Games", count: 5 },
  { id: "social", label: "Social", count: 89 },
  { id: "customize", label: "Customize", count: 10 },
  { id: "economy", label: "Economy", count: 111 },
  { id: "info", label: "Info", count: 12 },
  { id: "action", label: "Action", count: 19 },
  { id: "family", label: "Family", count: 13 },
  { id: "giveaway", label: "Giveaway", count: 6 },
  { id: "management", label: "Management", count: 4 },
  { id: "moderation", label: "Moderation", count: 12 },
  { id: "premium", label: "Premium", count: 6 },
  { id: "staff", label: "Staff", count: 23 },
];

export interface CmdDef {
  cmd: string;
  cat: Exclude<CmdCategory, "all">;
  tier?: "PREMIUM" | "STAFF" | "MOD" | "ECO" | "MUSIC";
  desc: string;
  args: string[];
}

export const COMMANDS: CmdDef[] = [
  // 1. Music (Spotify + YouTube + Last.fm)
  { cmd: "/play", cat: "music", tier: "MUSIC", desc: "Stream audio from Spotify or YouTube (URL or search) in VC.", args: ["query"] },
  { cmd: "/skip", cat: "music", tier: "MUSIC", desc: "Skip to the next track in the guild queue.", args: [] },
  { cmd: "/pause", cat: "music", tier: "MUSIC", desc: "Pause current voice playback.", args: [] },
  { cmd: "/resume", cat: "music", tier: "MUSIC", desc: "Resume paused voice playback.", args: [] },
  { cmd: "/stop", cat: "music", tier: "MUSIC", desc: "Stop playback, clear queue, and disconnect.", args: [] },
  { cmd: "/queue", cat: "music", tier: "MUSIC", desc: "Display upcoming tracks in the queue.", args: [] },
  { cmd: "/loop", cat: "music", tier: "MUSIC", desc: "Toggle single-track loop mode.", args: [] },
  { cmd: "/volume", cat: "music", tier: "MUSIC", desc: "Adjust voice stream volume (0–100).", args: ["level"] },
  { cmd: "/spotify search", cat: "music", tier: "MUSIC", desc: "Search Spotify & YouTube tracks and get playable links.", args: ["query"] },
  { cmd: "/spotify cover", cat: "music", tier: "MUSIC", desc: "Fetch high-res cover art from a Spotify track or album URL.", args: ["url"] },
  { cmd: "/spotify album", cat: "music", tier: "MUSIC", desc: "Inspect album metadata and tracklist from Spotify.", args: ["url"] },
  { cmd: "/spotify preview", cat: "music", tier: "MUSIC", desc: "Preview a Spotify track directly in chat.", args: ["query"] },
  { cmd: "/lastfm nowplaying", cat: "music", desc: "Show your currently scrobbling Last.fm track.", args: ["@user?"] },
  { cmd: "/lastfm collage", cat: "music", desc: "Generate a top-albums visual grid collage.", args: ["period"] },
  { cmd: "/lastfm topartists", cat: "music", desc: "List your most-played Last.fm artists.", args: ["period"] },
  { cmd: "/lastfm toptracks", cat: "music", desc: "List your most-played Last.fm tracks.", args: ["period"] },

  // 2. Media
  { cmd: "/generate rip", cat: "media", desc: "Generate a playful RIP tombstone card for a member.", args: ["@member"] },
  { cmd: "/generate achievement", cat: "media", desc: "Generate a Minecraft-style achievement banner.", args: ["title"] },
  { cmd: "/generate quote", cat: "media", desc: "Format a styled quote card for a member.", args: ["@member", "text"] },
  { cmd: "/audio bassboost", cat: "media", desc: "Apply bassboost filter to voice audio.", args: ["level"] },
  { cmd: "/audio nightcore", cat: "media", desc: "Apply nightcore pitch & tempo shift.", args: [] },
  { cmd: "/audio lofi", cat: "media", desc: "Apply warm lo-fi filter to playback.", args: [] },
  { cmd: "/emoji mix", cat: "media", desc: "Combine two emojis into a mashed sticker.", args: ["emoji1", "emoji2"] },
  { cmd: "/media image caption", cat: "media", desc: "Add a top caption bar to an image.", args: ["image", "text"] },

  // 3. Utility
  { cmd: "/base64", cat: "utility", desc: "Encode or decode Base64 text payloads.", args: ["encode|decode", "text"] },
  { cmd: "/color", cat: "utility", desc: "Inspect a hex color with RGB and integer values.", args: ["#hex"] },
  { cmd: "/tags create", cat: "utility", desc: "Create or update a persistent server tag.", args: ["name", "content"] },
  { cmd: "/tags list", cat: "utility", desc: "List all custom tags saved in this server.", args: [] },
  { cmd: "/tags delete", cat: "utility", desc: "Delete a custom server tag.", args: ["name"] },
  { cmd: "/timezone", cat: "utility", desc: "Save or view your UTC timezone offset.", args: ["offset?"] },
  { cmd: "/translate", cat: "utility", desc: "Translate text across languages.", args: ["lang", "text"] },
  { cmd: "/crypto price", cat: "utility", desc: "Check live cryptocurrency market prices.", args: ["symbol"] },

  // 4. Fun
  { cmd: "/8ball", cat: "fun", desc: "Ask the magic 8-ball a yes/no question.", args: ["question"] },
  { cmd: "/coinflip", cat: "fun", desc: "Flip a fair coin.", args: [] },
  { cmd: "/rate", cat: "fun", desc: "Rate anything out of 100.", args: ["thing"] },
  { cmd: "/aura", cat: "fun", desc: "Check a member's deterministic aura score.", args: ["@member?"] },
  { cmd: "/rizz", cat: "fun", desc: "Measure someone's rizz percentage.", args: ["@member?"] },
  { cmd: "/roast", cat: "fun", desc: "Drop a lighthearted roast on a member.", args: ["@member?"] },
  { cmd: "/math", cat: "fun", desc: "Safely evaluate arithmetic expressions.", args: ["expression"] },
  { cmd: "/asciify", cat: "fun", desc: "Render short text inside a monospace banner.", args: ["text"] },

  // 5. Games
  { cmd: "/rps", cat: "games", desc: "Play interactive button-based Rock Paper Scissors.", args: [] },
  { cmd: "/games cookie", cat: "games", desc: "Quick reaction cookie grab mini-game.", args: [] },
  { cmd: "/games snake", cat: "games", desc: "Play mini grid Snake in Discord.", args: [] },
  { cmd: "/games tictactoe", cat: "games", desc: "Challenge a member to Tic-Tac-Toe.", args: ["@opponent"] },
  { cmd: "/blackjack", cat: "games", desc: "Play Blackjack against the dealer.", args: ["bet"] },

  // 6. Social
  { cmd: "/github user", cat: "social", desc: "Fetch a GitHub profile and repo stats.", args: ["username"] },
  { cmd: "/roblox avatar", cat: "social", desc: "View a Roblox user's 3D avatar render.", args: ["username"] },
  { cmd: "/minecraft skin", cat: "social", desc: "Fetch a Minecraft player's skin & UUID.", args: ["username"] },
  { cmd: "/valorant user", cat: "social", desc: "Look up Valorant rank and match stats.", args: ["riot_id"] },
  { cmd: "/twitch live", cat: "social", desc: "Check if a Twitch streamer is live.", args: ["channel"] },

  // 7. Customize
  { cmd: "/settings", cat: "customize", tier: "MOD", desc: "View server role & theme settings in MongoDB.", args: [] },
  { cmd: "/customize", cat: "customize", tier: "PREMIUM", desc: "Set your server's Crimson/custom embed accent.", args: ["#hex"] },
  { cmd: "/serverprofile avatar set", cat: "customize", desc: "Set a per-server avatar override.", args: ["image"] },
  { cmd: "/serverprofile banner set", cat: "customize", desc: "Set a per-server banner override.", args: ["image"] },

  // 8. Economy
  { cmd: "/balance", cat: "economy", tier: "ECO", desc: "View wallet, bank vault, and total net worth.", args: ["@member?"] },
  { cmd: "/daily", cat: "economy", tier: "ECO", desc: "Claim your 24h daily cash reward ($900–$1,500).", args: [] },
  { cmd: "/beg", cat: "economy", tier: "ECO", desc: "Beg for spare change with a 30s cooldown.", args: [] },
  { cmd: "/work", cat: "economy", tier: "ECO", desc: "Work a shift to earn cash into your wallet.", args: [] },
  { cmd: "/deposit", cat: "economy", tier: "ECO", desc: "Deposit wallet cash into your protected bank.", args: ["amount|all"] },
  { cmd: "/withdraw", cat: "economy", tier: "ECO", desc: "Withdraw cash from bank to wallet.", args: ["amount|all"] },
  { cmd: "/pay", cat: "economy", tier: "ECO", desc: "Transfer cash from your wallet to another user.", args: ["@member", "amount"] },
  { cmd: "/rob", cat: "economy", tier: "ECO", desc: "Attempt a heist on another user's wallet.", args: ["@member"] },
  { cmd: "/leaderboard", cat: "economy", tier: "ECO", desc: "View the top 10 richest users across net worth.", args: [] },
  { cmd: "/slots", cat: "economy", tier: "ECO", desc: "Spin the 3-reel slot machine for up to 5x payout.", args: ["bet"] },
  { cmd: "/dice", cat: "economy", tier: "ECO", desc: "Roll dice head-to-head against the house.", args: ["bet"] },
  { cmd: "/ecocoinflip", cat: "economy", tier: "ECO", desc: "Wager cash on heads or tails.", args: ["side", "bet"] },

  // 9. Info
  { cmd: "/about", cat: "info", desc: "View Anushka stats, cogs, and dashboard link.", args: [] },
  { cmd: "/ping", cat: "info", desc: "Check live Discord gateway latency in ms.", args: [] },
  { cmd: "/invite", cat: "info", desc: "Get Anushka's OAuth2 invite link.", args: [] },
  { cmd: "/avatar", cat: "info", desc: "Display a member's full-resolution avatar.", args: ["@member?"] },
  { cmd: "/banner", cat: "info", desc: "Fetch a user's profile banner.", args: ["@member?"] },
  { cmd: "/userinfo", cat: "info", desc: "Show account creation, join date, ID, and top role.", args: ["@member?"] },
  { cmd: "/serverinfo", cat: "info", desc: "Show member, channel, role, and owner info.", args: [] },
  { cmd: "/serveravatar", cat: "info", desc: "View the current server's icon.", args: [] },

  // 10. Action
  { cmd: "/hug", cat: "action", desc: "Send a warm hug embed to a member.", args: ["@member"] },
  { cmd: "/kiss", cat: "action", desc: "Kiss another member.", args: ["@member"] },
  { cmd: "/cuddle", cat: "action", desc: "Cuddle another member.", args: ["@member"] },
  { cmd: "/pat", cat: "action", desc: "Pat another member.", args: ["@member"] },
  { cmd: "/bite", cat: "action", desc: "Playfully bite another member.", args: ["@member"] },
  { cmd: "/highfive", cat: "action", desc: "High-five another member.", args: ["@member"] },
  { cmd: "/handhold", cat: "action", desc: "Hold hands with another member.", args: ["@member"] },
  { cmd: "/baka", cat: "action", desc: "Call a member a baka.", args: ["@member"] },

  // 11. Family
  { cmd: "/marry", cat: "family", desc: "Marry another member (persisted in MongoDB).", args: ["@member"] },
  { cmd: "/divorce", cat: "family", desc: "End your current marriage.", args: [] },
  { cmd: "/adopt", cat: "family", desc: "Adopt a member into your family tree.", args: ["@member"] },
  { cmd: "/family", cat: "family", desc: "Inspect your partner and adopted children.", args: ["@member?"] },

  // 12. Giveaway
  { cmd: "/giveaway start", cat: "giveaway", tier: "MOD", desc: "Launch an interactive button-entry giveaway.", args: ["minutes", "prize"] },
  { cmd: "/giveaway end", cat: "giveaway", tier: "MOD", desc: "Conclude an active giveaway and pick a winner.", args: ["message_id"] },
  { cmd: "/giveaway reroll", cat: "giveaway", tier: "MOD", desc: "Reroll a winner from recorded entries.", args: ["message_id"] },
  { cmd: "/giveaway list", cat: "giveaway", desc: "List all active giveaways in this server.", args: [] },

  // 13. Management
  { cmd: "/pingonjoin setup", cat: "management", tier: "MOD", desc: "Auto-ping and clean up new member joins in a channel.", args: ["#channel"] },
  { cmd: "/pingonjoin remove", cat: "management", tier: "MOD", desc: "Disable ping-on-join for this server.", args: [] },
  { cmd: "/pingonjoin list", cat: "management", tier: "MOD", desc: "View active ping-on-join channel.", args: [] },
  { cmd: "/antinukestatus", cat: "management", tier: "STAFF", desc: "Check 60s AntiNuke shield thresholds & state.", args: [] },

  // 14. Moderation
  { cmd: "/kick", cat: "moderation", tier: "MOD", desc: "Kick a member from the server with audit log reason.", args: ["@member", "reason"] },
  { cmd: "/ban", cat: "moderation", tier: "MOD", desc: "Permanently ban a member and purge recent messages.", args: ["@member", "reason"] },
  { cmd: "/unban", cat: "moderation", tier: "MOD", desc: "Revoke an active ban by user ID.", args: ["user_id"] },
  { cmd: "/timeout", cat: "moderation", tier: "MOD", desc: "Apply a native Discord timeout duration.", args: ["@member", "minutes"] },
  { cmd: "/untimeout", cat: "moderation", tier: "MOD", desc: "Remove an active timeout early.", args: ["@member"] },
  { cmd: "/purge", cat: "moderation", tier: "MOD", desc: "Bulk-delete recent messages in the channel.", args: ["amount"] },
  { cmd: "/warn", cat: "moderation", tier: "MOD", desc: "Issue an encrypted warning and trigger 5-tier escalation.", args: ["@member", "reason"] },
  { cmd: "/strikes", cat: "moderation", tier: "MOD", desc: "Inspect a member's strike count & decrypted history.", args: ["@member"] },
  { cmd: "/clearstrikes", cat: "moderation", tier: "STAFF", desc: "Clear all recorded strikes for a member.", args: ["@member"] },
  { cmd: "/setmodrole", cat: "moderation", tier: "STAFF", desc: "Bind the MongoDB Moderator role for this server.", args: ["@role"] },
  { cmd: "/setmusicrole", cat: "moderation", tier: "STAFF", desc: "Bind the MongoDB DJ / Music role for this server.", args: ["@role"] },

  // 15. Premium
  { cmd: "/premium perks", cat: "premium", tier: "PREMIUM", desc: "View unlocked premium server & AI perks.", args: [] },
  { cmd: "/premium syncrole", cat: "premium", tier: "PREMIUM", desc: "Sync supporter roles across servers.", args: [] },

  // 16. Staff
  { cmd: "/o analytics", cat: "staff", tier: "STAFF", desc: "View global bot telemetry & command usage.", args: [] },
  { cmd: "/o reload", cat: "staff", tier: "STAFF", desc: "Hot-reload a bot cog without downtime.", args: ["cog"] },
  { cmd: "/o blacklist", cat: "staff", tier: "STAFF", desc: "Manage bot blacklist entries.", args: ["target_id"] },
];
