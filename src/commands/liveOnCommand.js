const { ActivityType, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { TWITCH_STREAMER_NAME } = require('../config/env');
const { setStreamLive } = require('../storage/stateStore');
const { fetchCurrentStreamData, sendDiscordAlert, scheduleNextCheck } = require('../services/twitchService');

async function handleLiveOnCommand(interaction, client) {
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)) {
    return interaction.reply({
      content: '❌ Este comando é exclusivo para administradores do servidor.',
      flags: [MessageFlags.Ephemeral]
    });
  }

  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const customTitle = interaction.options.getString('titulo')?.trim();
  const customCategory = interaction.options.getString('categoria')?.trim();

  // Tenta pegar dados reais da Twitch; se ainda não estiver constando online, usa fallback
  const { streamData: liveData } = await fetchCurrentStreamData();

  const streamData = {
    user_name: liveData?.user_name || TWITCH_STREAMER_NAME,
    title: customTitle || liveData?.title || 'Live Iniciada!',
    game_name: customCategory || liveData?.game_name || 'Conversando',
    thumbnail_url: liveData?.thumbnail_url || null,
    started_at: liveData?.started_at || new Date().toISOString()
  };

  const sent = await sendDiscordAlert(client, streamData);
  if (!sent) {
    return interaction.editReply({
      content: '❌ Não foi possível enviar a mensagem de alerta no canal configurado. Verifique o `DISCORD_CHANNEL_ID` e as permissões do bot.'
    });
  }

  setStreamLive(true);
  scheduleNextCheck(client);
  client.user.setActivity(TWITCH_STREAMER_NAME.toLowerCase().trim(), {
    type: ActivityType.Watching
  });

  return interaction.editReply({
    content: '✅ Mensagem de live enviada e status da live alterado para **online (`isLive: true`)**! A próxima checagem será em 5 minutos.'
  });
}

module.exports = {
  handleLiveOnCommand
};
