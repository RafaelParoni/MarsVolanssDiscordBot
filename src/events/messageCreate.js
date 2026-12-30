const { WELCOME_CHANNEL_ID } = require('../config/env');

const WELCOME_EMOJIS = ['💛', '🐈‍⬛', '😺', '😻', '😸', '😹', '🐟', '🐠', '🐡', '💜'];

async function onMessageCreate(message) {
  if (!WELCOME_CHANNEL_ID) return;
  if (message.channelId !== WELCOME_CHANNEL_ID) return;
  if (message.author?.bot) return;

  const emoji = WELCOME_EMOJIS[Math.floor(Math.random() * WELCOME_EMOJIS.length)];

  try {
    await message.react(emoji);
  } catch (error) {
    console.error('[Boas-vindas Erro] Não foi possível reagir à mensagem:', error.message);
  }
}

module.exports = {
  WELCOME_EMOJIS,
  onMessageCreate
};
