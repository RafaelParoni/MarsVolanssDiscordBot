const { registerSlashCommands } = require('../commands/definitions');
const { loadState } = require('../storage/stateStore');
const { startStreamMonitoring } = require('../services/twitchService');

async function onReady(client) {
  console.log(`[Discord] Bot logado com sucesso como: ${client.user.tag}`);

  await registerSlashCommands(client);
  loadState();

  startStreamMonitoring(client);
}

module.exports = {
  onReady
};
