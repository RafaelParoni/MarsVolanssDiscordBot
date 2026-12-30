const crypto = require('crypto');
const {
  ModalBuilder,
  TextInputBuilder,
  ActionRowBuilder,
  TextInputStyle,
  MessageFlags
} = require('discord.js');
const { loadConfig, saveConfig } = require('../storage/configStore');
const { registerSlashCommands } = require('./definitions');
const { FREE_COMMANDS } = require('./freeCommands');

const RESERVED_COMMANDS = new Set([...FREE_COMMANDS, 'config', 'alert', 'live_on', 'config_cmd']);
const MODAL_TTL_MS = 15 * 60 * 1000; // 15 minutos
const pendingModalSessions = new Map();

function savePendingSession(data) {
  const now = Date.now();
  for (const [key, entry] of pendingModalSessions.entries()) {
    if (now - entry.createdAt > MODAL_TTL_MS) {
      pendingModalSessions.delete(key);
    }
  }

  const token = crypto.randomBytes(6).toString('hex');
  pendingModalSessions.set(token, { ...data, createdAt: now });
  return token;
}

function buildCommandModal({ token, mode, name, initialValues = {} }) {
  const modalTitle = mode === 'edit' ? `Editar /${name}` : `Criar /${name}`;

  const modal = new ModalBuilder()
    .setCustomId(`config_modal_cmd:${token}`)
    .setTitle(modalTitle.slice(0, 45));

  const descInput = new TextInputBuilder()
    .setCustomId('cmd_desc')
    .setLabel('Descrição do comando (aparece no Discord)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Ex: Envia o link do nosso site oficial')
    .setValue(initialValues.description || '')
    .setRequired(true)
    .setMaxLength(100);

  const embedTitleInput = new TextInputBuilder()
    .setCustomId('cmd_embed_title')
    .setLabel('Título do Embed (opcional, se embed=Sim)')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('Ex: Nosso Site Oficial')
    .setValue(initialValues.embedTitle || '')
    .setRequired(false)
    .setMaxLength(256);

  const msgInput = new TextInputBuilder()
    .setCustomId('cmd_msg')
    .setLabel('Mensagem Principal (use {user}, {server}, \\n)')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Ex: Olá {user}! Bem-vindo ao {server}.')
    .setValue(initialValues.message || '')
    .setRequired(true)
    .setMaxLength(2000);

  const extraInput = new TextInputBuilder()
    .setCustomId('cmd_extra')
    .setLabel('Mensagem Extra (opcional, enviada no canal)')
    .setStyle(TextInputStyle.Paragraph)
    .setPlaceholder('Texto adicional enviado no canal extra ou no canal atual...')
    .setValue(initialValues.extraMessage || '')
    .setRequired(false)
    .setMaxLength(2000);

  modal.addComponents(
    new ActionRowBuilder().addComponents(descInput),
    new ActionRowBuilder().addComponents(embedTitleInput),
    new ActionRowBuilder().addComponents(msgInput),
    new ActionRowBuilder().addComponents(extraInput)
  );

  return modal;
}

async function handleCreateSubcommand(interaction) {
  const name = interaction.options.getString('nome').toLowerCase().trim();

  if (!/^[a-z0-9-_]{1,32}$/.test(name)) {
    return interaction.reply({
      content: '❌ Nome inválido. Use apenas letras minúsculas, números, `-` ou `_` (sem espaços e sem `/`, até 32 caracteres).',
      flags: [MessageFlags.Ephemeral]
    });
  }

  if (RESERVED_COMMANDS.has(name)) {
    return interaction.reply({
      content: `❌ O nome **/${name}** é reservado por um comando nativo do bot. Escolha outro nome.`,
      flags: [MessageFlags.Ephemeral]
    });
  }

  const config = loadConfig();
  const exists = config.customCommands.some(c => c.name === name);
  if (exists) {
    return interaction.reply({
      content: `❌ Já existe um comando customizado chamado **/${name}**. Use \`/config_cmd edit nome:${name}\` para editá-lo.`,
      flags: [MessageFlags.Ephemeral]
    });
  }

  const role = interaction.options.getRole('cargo');
  const extraChannel = interaction.options.getChannel('canal_extra');

  const token = savePendingSession({
    mode: 'create',
    name,
    isAdminOnly: interaction.options.getBoolean('admin') ?? false,
    ephemeral: interaction.options.getBoolean('efemero') ?? false,
    useEmbed: interaction.options.getBoolean('embed') ?? false,
    roleId: role ? role.id : '',
    extraChannelId: extraChannel ? extraChannel.id : ''
  });

  const modal = buildCommandModal({ token, mode: 'create', name });
  return interaction.showModal(modal);
}

async function handleEditSubcommand(interaction) {
  const name = interaction.options.getString('nome').toLowerCase().trim();
  const config = loadConfig();
  const existing = config.customCommands.find(c => c.name === name);

  if (!existing) {
    return interaction.reply({
      content: `❌ O comando **/${name}** não foi encontrado. Use \`/config_cmd list\` para ver os comandos existentes.`,
      flags: [MessageFlags.Ephemeral]
    });
  }

  const newRole = interaction.options.getRole('cargo');
  const clearRole = interaction.options.getBoolean('remover_cargo') ?? false;
  const newChannel = interaction.options.getChannel('canal_extra');
  const clearChannel = interaction.options.getBoolean('remover_canal_extra') ?? false;

  const token = savePendingSession({
    mode: 'edit',
    name,
    isAdminOnly: interaction.options.getBoolean('admin') ?? existing.isAdminOnly ?? false,
    ephemeral: interaction.options.getBoolean('efemero') ?? existing.ephemeral ?? false,
    useEmbed: interaction.options.getBoolean('embed') ?? existing.useEmbed ?? false,
    roleId: clearRole ? '' : (newRole ? newRole.id : (existing.roleId || '')),
    extraChannelId: clearChannel ? '' : (newChannel ? newChannel.id : (existing.extraChannelId || ''))
  });

  const modal = buildCommandModal({
    token,
    mode: 'edit',
    name,
    initialValues: existing
  });

  return interaction.showModal(modal);
}

async function handleListSubcommand(interaction) {
  const config = loadConfig();
  const commands = config.customCommands || [];

  if (commands.length === 0) {
    return interaction.reply({
      content: '📭 Nenhum comando personalizado foi criado ainda. Use `/config_cmd create` para criar o primeiro!',
      flags: [MessageFlags.Ephemeral]
    });
  }

  const fields = commands.slice(0, 25).map(cmd => {
    const details = [
      cmd.description,
      `• Acesso: **${cmd.isAdminOnly ? 'Apenas Admin' : 'Público'}** | Formato: **${cmd.useEmbed ? 'Embed' : 'Texto'}**${cmd.ephemeral ? ' | **Efêmero**' : ''}`,
      cmd.roleId ? `• Cargo (toggle): <@&${cmd.roleId}>` : null,
      cmd.extraMessage
        ? `• Msg extra: ${cmd.extraChannelId ? `<#${cmd.extraChannelId}>` : 'Mesmo canal'}`
        : null
    ].filter(Boolean);

    return {
      name: `/${cmd.name}`,
      value: details.join('\n'),
      inline: false
    };
  });

  const embed = {
    color: 0x5865F2,
    title: `Comandos Personalizados (${commands.length})`,
    fields,
    footer: {
      text: 'Use /config_cmd edit ou /config_cmd delete para gerenciar.'
    }
  };

  return interaction.reply({
    embeds: [embed],
    flags: [MessageFlags.Ephemeral]
  });
}

async function handleDeleteSubcommand(interaction, client) {
  const targetCmdName = interaction.options.getString('nome').toLowerCase().trim();
  const config = loadConfig();

  const index = config.customCommands.findIndex(c => c.name === targetCmdName);
  if (index === -1) {
    return interaction.reply({
      content: `❌ O comando customizado **/${targetCmdName}** não foi encontrado. Use \`/config_cmd list\` para ver os disponíveis.`,
      flags: [MessageFlags.Ephemeral]
    });
  }

  config.customCommands.splice(index, 1);
  saveConfig(config);

  await registerSlashCommands(client);

  return interaction.reply({
    content: `✅ O comando **/${targetCmdName}** foi removido com sucesso e excluído do Discord!`,
    flags: [MessageFlags.Ephemeral]
  });
}

async function handleConfigCmdCommand(interaction, client) {
  const subcommand = interaction.options.getSubcommand();

  if (subcommand === 'create') return handleCreateSubcommand(interaction);
  if (subcommand === 'edit') return handleEditSubcommand(interaction);
  if (subcommand === 'list') return handleListSubcommand(interaction);
  if (subcommand === 'delete') return handleDeleteSubcommand(interaction, client);
}

async function handleCustomCmdModalSubmit(interaction, client) {
  await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

  const token = interaction.customId.replace('config_modal_cmd:', '');
  const session = pendingModalSessions.get(token);
  pendingModalSessions.delete(token);

  if (!session) {
    return interaction.editReply({
      content: '❌ Esta sessão de edição expirou. Execute `/config_cmd create` ou `/config_cmd edit` novamente.'
    });
  }

  const description = interaction.fields.getTextInputValue('cmd_desc').trim();
  const embedTitle = interaction.fields.getTextInputValue('cmd_embed_title')?.trim() || '';
  const message = interaction.fields.getTextInputValue('cmd_msg');
  const extraMessage = interaction.fields.getTextInputValue('cmd_extra')?.trim() || '';

  const config = loadConfig();
  const cmdData = {
    name: session.name,
    description,
    message,
    useEmbed: session.useEmbed,
    embedTitle,
    ephemeral: session.ephemeral,
    roleId: session.roleId,
    extraMessage,
    extraChannelId: session.extraChannelId,
    isAdminOnly: session.isAdminOnly
  };

  const existingIndex = config.customCommands.findIndex(c => c.name === session.name);
  if (existingIndex !== -1) {
    config.customCommands[existingIndex] = cmdData;
  } else {
    config.customCommands.push(cmdData);
  }

  saveConfig(config);

  try {
    await registerSlashCommands(client);
    const actionLabel = session.mode === 'edit' ? 'atualizado' : 'criado';
    await interaction.editReply({
      content: [
        `✅ Comando **/${cmdData.name}** ${actionLabel} com sucesso!`,
        '',
        `**Acesso:** ${cmdData.isAdminOnly ? 'Apenas Admin' : 'Público'}`,
        `**Formato:** ${cmdData.useEmbed ? 'Embed' : 'Texto'}${cmdData.ephemeral ? ' (Efêmero)' : ''}`,
        `**Cargo Toggle:** ${cmdData.roleId ? `<@&${cmdData.roleId}>` : '*Nenhum*'}`,
        `**Msg Extra:** ${cmdData.extraMessage ? 'Configurada' : '*Nenhuma*'}${cmdData.extraMessage ? ` (${cmdData.extraChannelId ? `<#${cmdData.extraChannelId}>` : 'Mesmo canal'})` : ''}`
      ].join('\n')
    });
  } catch (err) {
    console.error('[Deploy Erro] Erro ao registrar comandos pelo modal:', err.message);
    await interaction.editReply({
      content: '❌ O comando foi salvo localmente, mas ocorreu um erro ao sincronizar com o Discord. Reinicie o bot.'
    });
  }
}

module.exports = {
  handleConfigCmdCommand,
  handleCustomCmdModalSubmit
};
