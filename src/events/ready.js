const { registerSlashCommands } = require('../commands/definitions');
const { loadState } = require('../storage/stateStore');
const { startStreamMonitoring } = require('../services/twitchService');
const { startPresenceRotation } = require('../services/presenceService');

async function onReady(client) {
  console.log(`[Discord] Bot logado com sucesso como: ${client.user.tag}`);

  await registerSlashCommands(client);
  loadState();

  startPresenceRotation(client);
  startStreamMonitoring(client);
}

module.exports = {
  onReady
};
