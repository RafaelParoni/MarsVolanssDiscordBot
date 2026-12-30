const { FREE_COMMANDS, handleFreeCommand } = require('../commands/freeCommands');
const { handleConfigCommand } = require('../commands/configCommand');
const { handleAlertCommand } = require('../commands/alertCommand');
const { handleLiveOnCommand } = require('../commands/liveOnCommand');
const { handleConfigCmdCommand } = require('../commands/configCmdCommand');
const { handleCustomCommand } = require('../commands/customCommands');
const { handleModalSubmit } = require('../interactions/modalHandler');

async function onInteractionCreate(interaction, client) {
  if (interaction.isChatInputCommand()) {
    const { commandName } = interaction;

    if (FREE_COMMANDS.includes(commandName)) {
      return handleFreeCommand(interaction);
    }

    if (commandName === 'config') {
      return handleConfigCommand(interaction);
    }

    if (commandName === 'alert') {
      return handleAlertCommand(interaction);
    }

    if (commandName === 'live_on') {
      return handleLiveOnCommand(interaction, client);
    }

    if (commandName === 'config_cmd') {
      return handleConfigCmdCommand(interaction, client);
    }

    return handleCustomCommand(interaction, client);
  }

  if (interaction.isModalSubmit()) {
    return handleModalSubmit(interaction, client);
  }
}

module.exports = {
  onInteractionCreate
};
