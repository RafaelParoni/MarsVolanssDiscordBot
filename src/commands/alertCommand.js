const { MessageFlags } = require('discord.js');

async function handleAlertCommand(interaction) {
  const msgText = interaction.options.getString('msg');
  const targetChannel = interaction.options.getChannel('channel');

  if (!targetChannel.isTextBased()) {
    return interaction.reply({
      content: '❌ O canal selecionado não aceita mensagens de texto.',
      flags: [MessageFlags.Ephemeral]
    });
  }

  try {
    const formattedMsg = msgText.replace(/\\n/g, '\n');
    await targetChannel.send({ content: formattedMsg });

    return interaction.reply({
      content: `✅ Alerta enviado com sucesso no canal <#${targetChannel.id}>!`,
      flags: [MessageFlags.Ephemeral]
    });
  } catch (err) {
    console.error('[Alerta Erro] Não foi possível enviar a mensagem:', err.message);
    return interaction.reply({
      content: `❌ Ocorreu um erro ao tentar enviar o alerta. Certifique-se de que eu tenho permissão de enviar mensagens no canal <#${targetChannel.id}>.`,
      flags: [MessageFlags.Ephemeral]
    });
  }
}

module.exports = {
  handleAlertCommand
};
