const { ModalBuilder, TextInputBuilder, ActionRowBuilder, TextInputStyle } = require('discord.js');
const { loadConfig } = require('../storage/configStore');

async function handleConfigCommand(interaction) {
  const targetCmd = interaction.options.getString('comando');
  const config = loadConfig();

  if (targetCmd === 'alert_live') {
    const modal = new ModalBuilder()
      .setCustomId('config_modal_live_alert')
      .setTitle('Configurar Alerta de Live');

    const msgInput = new TextInputBuilder()
      .setCustomId('live_msg')
      .setLabel('Mensagem do Chat (Obrigatório)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Ex: @everyone {streamer} está em live agora!')
      .setValue(config.live_alert_msg || '')
      .setRequired(true);

    const titleInput = new TextInputBuilder()
      .setCustomId('live_title')
      .setLabel('Título do Embed (Obrigatório)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Ex: {title}')
      .setValue(config.live_alert_title || '')
      .setRequired(true);

    const descInput = new TextInputBuilder()
      .setCustomId('live_desc')
      .setLabel('Descrição do Embed (Opcional)')
      .setStyle(TextInputStyle.Paragraph)
      .setPlaceholder('Ex: Jogo: {game} \\nVenha assistir!')
      .setValue(config.live_alert_desc || '')
      .setRequired(false);

    const imageInput = new TextInputBuilder()
      .setCustomId('live_image')
      .setLabel('Imagem do Embed (Vazio = Thumb Twitch)')
      .setStyle(TextInputStyle.Short)
      .setPlaceholder('Deixe vazio para usar a thumb da live ou coloque um link de imagem...')
      .setValue(config.live_alert_image || '')
      .setRequired(false);

    modal.addComponents(
      new ActionRowBuilder().addComponents(msgInput),
      new ActionRowBuilder().addComponents(titleInput),
      new ActionRowBuilder().addComponents(descInput),
      new ActionRowBuilder().addComponents(imageInput)
    );

    return interaction.showModal(modal);
  }

  const currentText = config[targetCmd] || '';

  const modal = new ModalBuilder()
    .setCustomId(`config_modal_${targetCmd}`)
    .setTitle(`Configurar Comando /${targetCmd}`);

  const textInput = new TextInputBuilder()
    .setCustomId('response_text')
    .setLabel(`Texto de retorno para /${targetCmd}`)
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Escreva a mensagem que o comando irá responder...')
    .setValue(currentText)
    .setRequired(true)
    .setMaxLength(2000);

  modal.addComponents(new ActionRowBuilder().addComponents(textInput));

  return interaction.showModal(modal);
}

module.exports = {
  handleConfigCommand
};
