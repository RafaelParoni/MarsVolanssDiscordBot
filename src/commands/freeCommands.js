const { loadConfig } = require('../storage/configStore');

const FREE_COMMANDS = ['live', 'discord', 'youtube', 'social', 'horario', 'sobre', 'livepix'];

async function handleFreeCommand(interaction) {
  const config = loadConfig();
  const responseText = config[interaction.commandName] || 'Comando não configurado. Peça para um Admin configurar com /config!';
  return interaction.reply({ content: responseText });
}

module.exports = {
  FREE_COMMANDS,
  handleFreeCommand
};
