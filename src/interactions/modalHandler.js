const { MessageFlags } = require('discord.js');
const { loadConfig, saveConfig } = require('../storage/configStore');
const { handleCustomCmdModalSubmit } = require('../commands/configCmdCommand');

async function handleLiveAlertModal(interaction) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const msg = interaction.fields.getTextInputValue('live_msg');
  const title = interaction.fields.getTextInputValue('live_title');
  const desc = interaction.fields.getTextInputValue('live_desc');
  const image = interaction.fields.getTextInputValue('live_image');

  const config = loadConfig();
  config.live_alert_msg = msg;
  config.live_alert_title = title;
  config.live_alert_desc = desc;
  config.live_alert_image = image;
  saveConfig(config);

  await interaction.editReply({
    content: '✅ Configurações do Alerta de Live atualizadas com sucesso!'
  });
}

async function handleFreeCmdConfigModal(interaction) {
  const targetCmd = interaction.customId.replace('config_modal_', '');
  const responseText = interaction.fields.getTextInputValue('response_text');

  const config = loadConfig();
  config[targetCmd] = responseText;
  saveConfig(config);

  await interaction.reply({
    content: `✅ O comando **/${targetCmd}** foi configurado com sucesso!\n\n**Novo retorno:**\n${responseText}`,
    flags: [MessageFlags.Ephemeral]
  });
}

async function handleModalSubmit(interaction, client) {
  if (interaction.customId.startsWith('config_modal_cmd:')) {
    return handleCustomCmdModalSubmit(interaction, client);
  }
  if (interaction.customId === 'config_modal_live_alert') {
    return handleLiveAlertModal(interaction);
  }
  if (interaction.customId.startsWith('config_modal_')) {
    return handleFreeCmdConfigModal(interaction);
  }
}

module.exports = {
  handleModalSubmit
};
