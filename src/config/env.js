require('dotenv').config();

const {
  DISCORD_TOKEN,
  DISCORD_CHANNEL_ID,
  TWITCH_CLIENT_ID,
  TWITCH_CLIENT_SECRET,
  TWITCH_STREAMER_NAME,
  WELCOME_CHANNEL_ID
} = process.env;

if (
  !DISCORD_TOKEN ||
  !DISCORD_CHANNEL_ID ||
  !TWITCH_CLIENT_ID ||
  !TWITCH_CLIENT_SECRET ||
  !TWITCH_STREAMER_NAME
) {
  console.error('[ERRO] Variáveis de ambiente faltando! Verifique seu arquivo .env ou o painel da Discloud.');
  process.exit(1);
}

module.exports = {
  DISCORD_TOKEN,
  DISCORD_CHANNEL_ID,
  TWITCH_CLIENT_ID,
  TWITCH_CLIENT_SECRET,
  TWITCH_STREAMER_NAME,
  WELCOME_CHANNEL_ID: (WELCOME_CHANNEL_ID || '').trim()
};
