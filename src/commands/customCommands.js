const { PermissionFlagsBits, MessageFlags } = require('discord.js');
const { loadConfig } = require('../storage/configStore');

function formatCustomText(template, interaction) {
  if (!template) return '';
  const displayName = interaction.member?.displayName || interaction.user.username;
  const serverName = interaction.guild?.name || 'Servidor';

  return template
    .replace(/{user}/g, `<@${interaction.user.id}>`)
    .replace(/{username}/g, displayName)
    .replace(/{server}/g, serverName)
    .replace(/{channel}/g, `<#${interaction.channelId}>`)
    .replace(/\\n/g, '\n');
}

async function toggleCommandRole(interaction, roleId) {
  if (!interaction.inGuild()) {
    return '\n*(⚠️ Alteração de cargo só funciona dentro de um servidor)*';
  }

  try {
    const role = await interaction.guild.roles.fetch(roleId).catch(() => null);
    if (!role) {
      return '\n*(⚠️ Cargo configurado não encontrado no servidor)*';
    }

    const botMember = interaction.guild.members.me;
    if (!botMember.permissions.has(PermissionFlagsBits.ManageRoles)) {
      return '\n*(⚠️ O bot não tem permissão de "Gerenciar Cargos")*';
    }

    if (role.position >= botMember.roles.highest.position) {
      return `\n*(⚠️ Não foi possível alterar seu cargo: **${role.name}** está acima do bot)*`;
    }

    const member = interaction.member;
    if (member.roles.cache.has(roleId)) {
      await member.roles.remove(roleId);
      return `\n*(Cargo **${role.name}** removido)*`;
    }

    await member.roles.add(roleId);
    return `\n*(Cargo **${role.name}** adicionado)*`;
  } catch (err) {
    console.error('[Cmd Custom Cargo Erro] Falha ao alterar cargo:', err.message);
    return '\n*(⚠️ Erro ao tentar gerenciar cargo)*';
  }
}

async function handleCustomCommand(interaction, client) {
  const { commandName } = interaction;
  const config = loadConfig();
  const customCmd = config.customCommands?.find(c => c.name.toLowerCase() === commandName);

  if (!customCmd) return;

  if (
    customCmd.isAdminOnly &&
    !interaction.memberPermissions?.has(PermissionFlagsBits.Administrator)
  ) {
    return interaction.reply({
      content: '❌ Este comando é exclusivo para administradores do servidor.',
      flags: [MessageFlags.Ephemeral]
    });
  }

  const formattedMsg = formatCustomText(customCmd.message, interaction);
  const roleFeedback = customCmd.roleId
    ? await toggleCommandRole(interaction, customCmd.roleId)
    : '';

  const replyOptions = {};
  if (customCmd.ephemeral) {
    replyOptions.flags = [MessageFlags.Ephemeral];
  }

  if (customCmd.useEmbed) {
    const embed = {
      color: 0x9146FF,
      description: formattedMsg + roleFeedback
    };
    if (customCmd.embedTitle) {
      embed.title = formatCustomText(customCmd.embedTitle, interaction);
    }
    replyOptions.embeds = [embed];
  } else {
    replyOptions.content = formattedMsg + roleFeedback;
  }

  await interaction.reply(replyOptions);

  if (customCmd.extraMessage) {
    const formattedExtra = formatCustomText(customCmd.extraMessage, interaction);

    if (customCmd.extraChannelId) {
      try {
        const extraChannel = await client.channels.fetch(customCmd.extraChannelId).catch(() => null);
        if (extraChannel && extraChannel.isTextBased()) {
          await extraChannel.send({ content: formattedExtra });
        } else {
          console.warn('[Cmd Custom Extra Erro] Canal extra inválido ou não aceita texto:', customCmd.extraChannelId);
        }
      } catch (err) {
        console.error('[Cmd Custom Extra Erro] Falha ao enviar mensagem extra no canal:', err.message);
      }
    } else if (interaction.channel?.isTextBased()) {
      try {
        await interaction.channel.send({ content: formattedExtra });
      } catch (err) {
        console.error('[Cmd Custom Extra Erro] Falha ao enviar mensagem extra no canal atual:', err.message);
      }
    }
  }
}

module.exports = {
  handleCustomCommand
};
