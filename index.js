require('dotenv').config();
const { 
  Client, 
  GatewayIntentBits, 
  ActivityType, 
  PermissionFlagsBits, 
  ModalBuilder, 
  TextInputBuilder, 
  ActionRowBuilder, 
  TextInputStyle,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags
} = require('discord.js');
const fs = require('fs');
const path = require('path');

// Validação rigorosa das variáveis de ambiente necessárias
const {
  DISCORD_TOKEN,
  DISCORD_CHANNEL_ID,
  TWITCH_CLIENT_ID,
  TWITCH_CLIENT_SECRET,
  TWITCH_STREAMER_NAME
} = process.env;

if (!DISCORD_TOKEN || !DISCORD_CHANNEL_ID || !TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET || !TWITCH_STREAMER_NAME) {
  console.error('[ERRO] Variáveis de ambiente faltando! Verifique seu arquivo .env ou o painel da Discloud.');
  process.exit(1);
}

// Arquivo para persistir o estado da stream localmente e evitar alertas duplicados em reinicializações
const STATE_FILE = path.join(__dirname, 'state.json');
let streamState = { isLive: false };

function loadState() {
  try {
    if (fs.existsSync(STATE_FILE)) {
      const data = fs.readFileSync(STATE_FILE, 'utf8');
      streamState = JSON.parse(data);
      console.log(`[Estado] Estado anterior carregado com sucesso. Streamer estava ao vivo? ${streamState.isLive}`);
    }
  } catch (error) {
    console.warn('[Estado] Erro ao ler state.json, usando estado em memória:', error.message);
  }
}

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(streamState), 'utf8');
  } catch (error) {
    console.error('[Estado] Erro ao salvar state.json:', error.message);
  }
}

// Arquivo de configuração de comandos livres
const CONFIG_FILE = path.join(__dirname, 'config.json');

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      const config = JSON.parse(data);

      // Migração de dados de rolesSetup antigo (objeto único) para o novo array rolesSetups (múltiplos embeds)
      if (config.rolesSetup && !config.rolesSetups) {
        config.rolesSetups = [config.rolesSetup];
        delete config.rolesSetup;
        saveConfig(config);
      }

      // Garante que a chave de múltiplos painéis exista
      if (!config.rolesSetups) {
        config.rolesSetups = [];
      }

      // Garante que a chave de comandos customizados exista
      if (!config.customCommands) {
        config.customCommands = [];
      }

      return config;
    }
  } catch (error) {
    console.warn('[Config] Erro ao ler config.json, usando padrão:', error.message);
  }
  // Valores padrão para evitar erros no bot se o config.json não existir
  const defaultConfig = {
    live: 'Ainda não configurado. Use o comando /config para configurar!',
    discord: 'Ainda não configurado. Use o comando /config para configurar!',
    youtube: 'Ainda não configurado. Use o comando /config para configurar!',
    social: 'Ainda não configurado. Use o comando /config para configurar!',
    horario: 'Ainda não configurado. Use o comando /config para configurar!',
    sobre: 'Ainda não configurado. Use o comando /config para configurar!',
    livepix: 'Ainda não configurado. Use o comando /config para configurar!',
    live_alert_msg: '',
    live_alert_title: '',
    live_alert_desc: '',
    live_alert_image: '',
    rolesSetups: [],
    customCommands: []
  };
  saveConfig(defaultConfig);
  return defaultConfig;
}

function saveConfig(config) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch (error) {
    console.error('[Config] Erro ao salvar config.json:', error.message);
  }
}

// Verifica e reconstrói o Embed com os Botões de Cargo. Suporta sincronizar todos no boot ou apenas um título específico.
async function verifyRolesEmbed(targetTitle = null) {
  const config = loadConfig();
  if (!config.rolesSetups || config.rolesSetups.length === 0) return;

  // Filtra painéis a serem sincronizados
  const setupsToSync = targetTitle
    ? config.rolesSetups.filter(s => s.title.toLowerCase().trim() === targetTitle.toLowerCase().trim())
    : config.rolesSetups;

  for (const setup of setupsToSync) {
    if (!setup.channelId) continue;
    try {
      const channel = await client.channels.fetch(setup.channelId).catch(() => null);
      if (!channel) {
        console.warn(`[Cargos] Canal ${setup.channelId} não encontrado para o painel "${setup.title}".`);
        continue;
      }

      const embed = {
        color: 0x5865F2, // Blurple do Discord
        title: setup.title,
        description: setup.description,
      };
      if (setup.imageUrl && setup.imageUrl.trim().startsWith('http')) {
        embed.image = { url: setup.imageUrl.trim() };
      }

      const rows = [];
      let currentRow = new ActionRowBuilder();
      let addedButtons = 0;

      // Filtra IDs duplicados para evitar erros de componente no Discord
      const seenRoleIds = new Set();
      const uniqueRoles = [];
      setup.roles.forEach((r) => {
        if (!seenRoleIds.has(r.roleId)) {
          seenRoleIds.add(r.roleId);
          uniqueRoles.push(r);
        }
      });

      uniqueRoles.forEach((roleInfo) => {
        // O Discord limita a 5 botões por linha (ActionRow) e máximo de 5 ActionRows
        if (addedButtons > 0 && addedButtons % 5 === 0) {
          rows.push(currentRow);
          currentRow = new ActionRowBuilder();
        }

        const btn = new ButtonBuilder()
          .setCustomId(`role_btn_${roleInfo.roleId}`)
          .setLabel(roleInfo.name)
          .setStyle(ButtonStyle.Primary);

        if (roleInfo.emoji && roleInfo.emoji.trim()) {
          btn.setEmoji(roleInfo.emoji.trim());
        }

        currentRow.addComponents(btn);
        addedButtons++;
      });

      if (currentRow.components.length > 0) {
        rows.push(currentRow);
      }

      let message = null;
      if (setup.messageId) {
        message = await channel.messages.fetch(setup.messageId).catch(() => null);
      }

      if (message) {
        console.log(`[Cargos] Painel "${setup.title}" encontrado. Atualizando mensagem existente...`);
        await message.edit({ embeds: [embed], components: rows });
      } else {
        console.log(`[Cargos] Painel "${setup.title}" não encontrado. Enviando nova mensagem...`);
        const newMsg = await channel.send({ embeds: [embed], components: rows });
        setup.messageId = newMsg.id;
      }
    } catch (error) {
      console.error(`[Cargos Erro] Erro ao sincronizar o painel "${setup.title}":`, error.message);
    }
  }

  // Grava as configurações atualizadas no config.json (com os novos messageIds obtidos no envio)
  saveConfig(config);
}

// Inicialização do Discord Client com intents mínimos e configurações otimizadas para baixo consumo de RAM
const client = new Client({
  intents: [GatewayIntentBits.Guilds]
});

// Cache e controle do token de acesso da Twitch
let twitchAccessToken = null;
let tokenExpiresAt = 0;

// Função para obter ou renovar o App Access Token da Twitch Helix
async function getTwitchToken() {
  const now = Date.now();
  // Se o token existe e ainda é válido (com margem de segurança de 60 segundos), reutiliza ele
  if (twitchAccessToken && now < tokenExpiresAt - 60000) {
    return twitchAccessToken;
  }

  console.log('[Twitch API] Obtendo novo App Access Token...');
  try {
    const response = await fetch('https://id.twitch.tv/oauth2/token', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: new URLSearchParams({
        client_id: TWITCH_CLIENT_ID,
        client_secret: TWITCH_CLIENT_SECRET,
        grant_type: 'client_credentials'
      })
    });

    if (!response.ok) {
      throw new Error(`Erro de resposta: ${response.status} ${response.statusText}`);
    }

    const data = await response.json();
    twitchAccessToken = data.access_token;
    // O tempo expira em (data.expires_in) segundos
    tokenExpiresAt = now + (data.expires_in * 1000);
    console.log('[Twitch API] Token obtido com sucesso!');
    return twitchAccessToken;
  } catch (error) {
    console.error('[Twitch API Erro] Falha ao gerar o token de acesso:', error.message);
    return null;
  }
}

// Função de checagem do status do canal da Twitch
async function checkStreamStatus() {
  const token = await getTwitchToken();
  if (!token) return;

  const streamer = TWITCH_STREAMER_NAME.toLowerCase().trim();

  try {
    const response = await fetch(`https://api.twitch.tv/helix/streams?user_login=${streamer}`, {
      method: 'GET',
      headers: {
        'Client-ID': TWITCH_CLIENT_ID,
        'Authorization': `Bearer ${token}`
      }
    });

    // Se o token foi revogado ou invalidado remotamente, resetamos ele para forçar nova geração no próximo loop
    if (response.status === 401) {
      console.warn('[Twitch API] Token retornado como não autorizado (401). Forçando renovação no próximo loop.');
      twitchAccessToken = null;
      return;
    }

    if (!response.ok) {
      throw new Error(`Resposta HTTP inválida: ${response.status}`);
    }

    const result = await response.json();
    // Se o array de data contiver dados, o streamer está online
    const isNowLive = result.data && result.data.length > 0;

    if (isNowLive) {
      const streamData = result.data[0];
      const gameName = streamData.game_name || 'Desconhecido';

      if (!streamState.isLive) {
        console.log(`[Twitch] ${streamer} acabou de entrar AO VIVO! Enviando alerta...`);
        streamState.isLive = true;
        saveState();
        
        await sendDiscordAlert(streamData);
      } else {
        // Apenas atualiza a atividade se já estava live, reduzindo processamento
        client.user.setActivity(streamer, { type: ActivityType.Watching });
      }
    } else {
      if (streamState.isLive) {
        console.log(`[Twitch] ${streamer} está offline.`);
        streamState.isLive = false;
        saveState();
        
        // Remove o status de "assistindo"
        client.user.setPresence({ activities: [], status: 'online' });
      }
    }
  } catch (error) {
    console.error('[Twitch Check Erro] Ocorreu um erro ao verificar o status da live:', error.message);
  }
}

// Substitui dinamicamente as variáveis de alerta pelos dados reais da Twitch
function formatLiveAlertText(template, streamData, streamerUrl) {
  if (!template || !template.trim()) return null;
  return template
    .replace(/{streamer}/g, streamData.user_name || TWITCH_STREAMER_NAME)
    .replace(/{user_name}/g, streamData.user_name || TWITCH_STREAMER_NAME)
    .replace(/{title}/g, streamData.title || 'Live Iniciada!')
    .replace(/{game}/g, streamData.game_name || 'Conversando')
    .replace(/{game_name}/g, streamData.game_name || 'Conversando')
    .replace(/{url}/g, streamerUrl)
    .replace(/\\n/g, '\n');
}

// Função responsável por construir e enviar a mensagem de alerta no Discord
async function sendDiscordAlert(streamData) {
  try {
    const channel = await client.channels.fetch(DISCORD_CHANNEL_ID);
    if (!channel) {
      console.error(`[Discord Erro] Canal ${DISCORD_CHANNEL_ID} não pôde ser encontrado.`);
      return;
    }

    if (!channel.isTextBased()) {
      console.error('[Discord Erro] O canal fornecido não aceita mensagens de texto.');
      return;
    }

    const config = loadConfig();
    const streamerUrl = `https://twitch.tv/${TWITCH_STREAMER_NAME}`;
    
    // Mensagem principal fora do embed
    const defaultContent = `@everyone \n **${streamData.user_name}** em live agora! ❤️`;
    const contentText = formatLiveAlertText(config.live_alert_msg, streamData, streamerUrl) || defaultContent;

    // Título do embed
    const embedTitle = formatLiveAlertText(config.live_alert_title, streamData, streamerUrl) || streamData.title || 'Live Iniciada!';

    // Descrição do embed (opcional)
    const embedDesc = config.live_alert_desc ? formatLiveAlertText(config.live_alert_desc, streamData, streamerUrl) : undefined;

    // Determina a imagem do embed (se houver link personalizado usa ele, caso contrário usa a thumb da live)
    let embedImageUrl = null;
    if (config.live_alert_image && config.live_alert_image.trim().startsWith('http')) {
      embedImageUrl = config.live_alert_image.trim();
    } else if (streamData.thumbnail_url) {
      embedImageUrl = streamData.thumbnail_url.replace('{width}', '1280').replace('{height}', '720');
    }

    // Embed elegante da live
    const embed = {
      color: 0x9146FF, // Roxo característico da Twitch
      title: embedTitle,
      url: streamerUrl,
      fields: [
        {
          name: '🐸 Categoria',
          value: streamData.game_name || 'Conversando',
          inline: false
        }, {
          name: '🟣 Venha assistir ',
          value: streamerUrl,
          inline: false
        }
      ],
      image: {
        url: embedImageUrl
      },
      timestamp: new Date(streamData.started_at).toISOString(),
    };

    if (embedDesc) {
      embed.description = embedDesc;
    }

    // Alerta contendo menção e o embed
    await channel.send({
      content: contentText,
      embeds: [embed]
    });

    console.log('[Discord] Mensagem de alerta enviada com sucesso!');
  } catch (error) {
    console.error('[Discord Erro] Não foi possível enviar a mensagem no canal:', error.message);
  }
}

// Registra e faz o deploy de todos os comandos Slash (Nativos e Dinâmicos)
async function registerSlashCommands() {
  const config = loadConfig();
  const customCommands = config.customCommands || [];

  const commandsList = [
    { name: 'live', description: 'Mostra informações sobre a live' },
    { name: 'discord', description: 'Mostra o link do servidor do Discord' },
    { name: 'youtube', description: 'Mostra o link do canal do YouTube' },
    { name: 'social', description: 'Mostra as redes sociais' },
    { name: 'horario', description: 'Mostra o horário das transmissões' },
    { name: 'sobre', description: 'Mostra informações sobre o canal' },
    { name: 'livepix', description: 'Mostra o link para o Livepix' },
    {
      name: 'config',
      description: 'Configura o texto dos comandos livres (Apenas Administradores)',
      default_member_permissions: PermissionFlagsBits.Administrator.toString(),
      options: [
        {
          name: 'comando',
          description: 'O comando que você deseja configurar',
          type: 3, // String
          required: true,
          choices: [
            { name: 'Live: Alerta Automático', value: 'alert_live' },
            { name: '/live', value: 'live' },
            { name: '/discord', value: 'discord' },
            { name: '/youtube', value: 'youtube' },
            { name: '/social', value: 'social' },
            { name: '/horario', value: 'horario' },
            { name: '/sobre', value: 'sobre' },
            { name: '/livepix', value: 'livepix' }
          ]
        }
      ]
    },
    {
      name: 'config_roles',
      description: 'Gerencia os painéis de cargos do servidor (Apenas Administradores)',
      default_member_permissions: PermissionFlagsBits.Administrator.toString(),
      options: [
        {
          name: 'setup',
          description: 'Abre o formulário para configurar ou editar um painel de cargos',
          type: 1
        },
        {
          name: 'delete',
          description: 'Deleta um painel de cargos com base no título',
          type: 1,
          options: [
            {
              name: 'titulo',
              description: 'O título exato do embed que você quer deletar',
              type: 3,
              required: true
            }
          ]
        }
      ]
    },
    {
      name: 'alert',
      description: 'Envia uma mensagem personalizada em um canal específico (Apenas Administradores)',
      default_member_permissions: PermissionFlagsBits.Administrator.toString(),
      options: [
        {
          name: 'msg',
          description: 'A mensagem que o bot irá enviar',
          type: 3,
          required: true
        },
        {
          name: 'channel',
          description: 'O canal onde o bot irá enviar o alerta',
          type: 7, // Channel
          required: true,
          channel_types: [0] // GuildText
        }
      ]
    },
    {
      name: 'config_cmd',
      description: 'Gerencia comandos personalizados do bot (Apenas Administradores)',
      default_member_permissions: PermissionFlagsBits.Administrator.toString(),
      options: [
        {
          name: 'create',
          description: 'Cria ou edita um comando personalizado do bot',
          type: 1,
          options: [
            {
              name: 'admin',
              description: 'O comando que será criado é de uso restrito de Admin? (Padrão: Não)',
              type: 5, // Boolean
              required: false
            }
          ]
        },
        {
          name: 'delete',
          description: 'Remove um comando personalizado do bot',
          type: 1,
          options: [
            {
              name: 'nome',
              description: 'O nome do comando customizado (sem a barra)',
              type: 3,
              required: true
            }
          ]
        }
      ]
    }
  ];

  // Adiciona os comandos dinâmicos criados pelos administradores ao deploy
  customCommands.forEach(cmd => {
    const apiCommand = {
      name: cmd.name.toLowerCase().trim(),
      description: cmd.description
    };
    
    // Se for exclusivo de administrador, define a permissão correspondente
    if (cmd.isAdminOnly) {
      apiCommand.default_member_permissions = PermissionFlagsBits.Administrator.toString();
    }
    commandsList.push(apiCommand);
  });

  try {
    console.log('[Discord] Registrando comandos Slash (Nativos + Customizados)...');
    await client.application.commands.set(commandsList);
    console.log('[Discord] Todos os comandos Slash foram registrados com sucesso!');
  } catch (error) {
    console.error('[Discord Erro] Falha ao registrar comandos Slash:', error.message);
  }
}

// Evento disparado quando o Discord Client está conectado e pronto
client.once('ready', async () => {
  console.log(`[Discord] Bot logado com sucesso como: ${client.user.tag}`);
  
  // Registrar comandos Slash (Nativos e Dinâmicos)
  await registerSlashCommands();

  // Carrega o último estado registrado
  loadState();

  // Verifica e atualiza/re-envia o painel de cargos no boot
  await verifyRolesEmbed();

  // Executa uma checagem inicial imediata para não ter que esperar o intervalo
  checkStreamStatus();

  // Intervalo de verificação de status (3 minutos = 180000ms)
  // Intervalo seguro de API da Twitch e excelente economia de recursos de CPU/RAM
  setInterval(checkStreamStatus, 180000);
});

// Handler de interações (Slash Commands, Modais e Botões)
client.on('interactionCreate', async interaction => {
  // 1. Processar Comandos Slash
  if (interaction.isChatInputCommand()) {
    const { commandName } = interaction;
    const freeCommands = ['live', 'discord', 'youtube', 'social', 'horario', 'sobre', 'livepix'];

    // Lida com os comandos livres estáticos
    if (freeCommands.includes(commandName)) {
      const config = loadConfig();
      const responseText = config[commandName] || 'Comando não configurado. Peça para um Admin configurar com /config!';
      
      // Responde com o texto configurado
      return interaction.reply({ content: responseText });
    }

    // Lida com o comando /config (exclusivo para administradores)
    if (commandName === 'config') {
      const targetCmd = interaction.options.getString('comando');
      const config = loadConfig();

      if (targetCmd === 'alert_live') {
        // Abre o modal unificado de Alerta de Live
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

        // Exibe o modal
        await interaction.showModal(modal);
      } else {
        const currentText = config[targetCmd] || '';

        // Criação do Modal para outros comandos livres
        const modal = new ModalBuilder()
          .setCustomId(`config_modal_${targetCmd}`)
          .setTitle(`Configurar Comando /${targetCmd}`);

        // Campo de entrada de texto
        const textInput = new TextInputBuilder()
          .setCustomId('response_text')
          .setLabel(`Texto de retorno para /${targetCmd}`)
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Escreva a mensagem que o comando irá responder...')
          .setValue(currentText)
          .setRequired(true)
          .setMaxLength(2000);

        const actionRow = new ActionRowBuilder().addComponents(textInput);
        modal.addComponents(actionRow);

        // Exibe o modal
        await interaction.showModal(modal);
      }
    }

    // Lida com o comando /config_roles (exclusivo para administradores)
    if (commandName === 'config_roles') {
      const subcommand = interaction.options.getSubcommand();

      if (subcommand === 'setup') {
        // Criação do Modal de Configuração de Cargos
        const modal = new ModalBuilder()
          .setCustomId('config_modal_roles')
          .setTitle('Painel de Cargos');

        const titleInput = new TextInputBuilder()
          .setCustomId('embed_title')
          .setLabel('Título do Embed')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: Cargos do Servidor')
          .setRequired(true);

        const descInput = new TextInputBuilder()
          .setCustomId('embed_desc')
          .setLabel('Descrição do Embed')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Ex: Clique nos botões abaixo para obter cargos.')
          .setRequired(true);

        const imageInput = new TextInputBuilder()
          .setCustomId('embed_image')
          .setLabel('URL da Imagem do Embed (Opcional)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: https://site.com/imagem.png')
          .setRequired(false);

        const channelInput = new TextInputBuilder()
          .setCustomId('embed_channel')
          .setLabel('ID do Canal do Discord')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 1521565678098714736')
          .setRequired(true);

        const rolesInput = new TextInputBuilder()
          .setCustomId('embed_roles_data')
          .setLabel('Cargos (Formato: NOME, ID_CARGO, EMOJI)')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Uma linha por cargo. Ex:\nVIP, 1234567890, ⭐\nNotificações, 9876543210, 🔔')
          .setRequired(true);

        modal.addComponents(
          new ActionRowBuilder().addComponents(titleInput),
          new ActionRowBuilder().addComponents(descInput),
          new ActionRowBuilder().addComponents(imageInput),
          new ActionRowBuilder().addComponents(channelInput),
          new ActionRowBuilder().addComponents(rolesInput)
        );

        // Exibe o modal para o administrador
        await interaction.showModal(modal);
      }

      if (subcommand === 'delete') {
        const targetTitle = interaction.options.getString('titulo');
        const config = loadConfig();
        if (!config.rolesSetups) config.rolesSetups = [];

        const index = config.rolesSetups.findIndex(
          s => s.title.toLowerCase().trim() === targetTitle.toLowerCase().trim()
        );

        if (index === -1) {
          return interaction.reply({
            content: `❌ O painel de cargos com o título **"${targetTitle}"** não foi encontrado nas configurações do bot.`,
            flags: [MessageFlags.Ephemeral]
          });
        }

        const setup = config.rolesSetups[index];

        // Tenta apagar a mensagem no canal do Discord
        try {
          const channel = await client.channels.fetch(setup.channelId).catch(() => null);
          if (channel && setup.messageId) {
            const msg = await channel.messages.fetch(setup.messageId).catch(() => null);
            if (msg) {
              await msg.delete();
              console.log(`[Cargos] Mensagem ${setup.messageId} apagada com sucesso no Discord.`);
            }
          }
        } catch (err) {
          console.warn(`[Cargos] Não foi possível apagar a mensagem correspondente no Discord:`, err.message);
        }

        // Remove do array de configurações e salva
        config.rolesSetups.splice(index, 1);
        saveConfig(config);

        return interaction.reply({
          content: `✅ O painel de cargos **"${setup.title}"** foi excluído com sucesso e a mensagem correspondente foi apagada do canal do Discord!`,
          flags: [MessageFlags.Ephemeral]
        });
      }
    }

    // Lida com o comando /alert (exclusivo para administradores)
    if (commandName === 'alert') {
      const msgText = interaction.options.getString('msg');
      const targetChannel = interaction.options.getChannel('channel');

      if (!targetChannel.isTextBased()) {
        return interaction.reply({
          content: '❌ O canal selecionado não aceita mensagens de texto.',
          flags: [MessageFlags.Ephemeral]
        });
      }

      try {
        // Converte a string de texto \n digitada no comando em quebras de linha reais
        const formattedMsg = msgText.replace(/\\n/g, '\n');

        // Envia a mensagem formatada no canal especificado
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

    // Lida com o comando /config_cmd (exclusivo para administradores)
    if (commandName === 'config_cmd') {
      const subcommand = interaction.options.getSubcommand();

      if (subcommand === 'create') {
        const isAdmin = interaction.options.getBoolean('admin') ?? false;

        // Modal de criação de comando customizado
        const modal = new ModalBuilder()
          .setCustomId(`config_modal_cmd_create:${isAdmin}`)
          .setTitle('Criar Comando Customizado');

        const nameInput = new TextInputBuilder()
          .setCustomId('cmd_name')
          .setLabel('Nome do Comando (sem barra, minúsculo)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: site')
          .setRequired(true)
          .setMaxLength(32);

        const descInput = new TextInputBuilder()
          .setCustomId('cmd_desc')
          .setLabel('Descrição do Comando')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: Envia o link do nosso site oficial')
          .setRequired(true)
          .setMaxLength(100);

        const msgInput = new TextInputBuilder()
          .setCustomId('cmd_msg')
          .setLabel('Mensagem Principal (Obrigatório)')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Mensagem de resposta rápida do comando...')
          .setRequired(true);

        const roleInput = new TextInputBuilder()
          .setCustomId('cmd_role')
          .setLabel('ID do Cargo (Toggle - Opcional)')
          .setStyle(TextInputStyle.Short)
          .setPlaceholder('Ex: 1521574970726023168')
          .setRequired(false);

        const extraInput = new TextInputBuilder()
          .setCustomId('cmd_extra')
          .setLabel('Mensagem Extra [Opcional] (Formato: ID, Msg)')
          .setStyle(TextInputStyle.Paragraph)
          .setPlaceholder('Ex: 1521565678, Algum texto... ou apenas: Algum texto para enviar aqui!')
          .setRequired(false);

        modal.addComponents(
          new ActionRowBuilder().addComponents(nameInput),
          new ActionRowBuilder().addComponents(descInput),
          new ActionRowBuilder().addComponents(msgInput),
          new ActionRowBuilder().addComponents(roleInput),
          new ActionRowBuilder().addComponents(extraInput)
        );

        await interaction.showModal(modal);
      }

      if (subcommand === 'delete') {
        const targetCmdName = interaction.options.getString('nome').toLowerCase().trim();
        const config = loadConfig();
        if (!config.customCommands) config.customCommands = [];

        const index = config.customCommands.findIndex(c => c.name === targetCmdName);

        if (index === -1) {
          return interaction.reply({
            content: `❌ O comando customizado **/${targetCmdName}** não foi encontrado nas configurações do bot.`,
            flags: [MessageFlags.Ephemeral]
          });
        }

        // Remove do config
        config.customCommands.splice(index, 1);
        saveConfig(config);

        // Faz o deploy atualizado no Discord
        await registerSlashCommands();

        return interaction.reply({
          content: `✅ O comando **/${targetCmdName}** foi removido com sucesso e excluído do Discord!`,
          flags: [MessageFlags.Ephemeral]
        });
      }
    }

    // Se não for comando nativo, verifica se é um comando customizado/dinâmico
    const nativeCommands = ['config', 'config_roles', 'alert', 'config_cmd'];
    if (!nativeCommands.includes(commandName)) {
      const config = loadConfig();
      const customCmd = config.customCommands?.find(c => c.name.toLowerCase() === commandName);
      
      if (customCmd) {
        // Validação de permissões para Admin
        if (customCmd.isAdminOnly && !interaction.member.permissions.has(PermissionFlagsBits.Administrator)) {
          return interaction.reply({
            content: '❌ Este comando é exclusivo para administradores do servidor.',
            flags: [MessageFlags.Ephemeral]
          });
        }

        // 1. Mensagem principal (obrigatória)
        const formattedMsg = customCmd.message.replace(/\\n/g, '\n');
        let roleFeedback = '';

        // 2. Cargo ID (Toggle - opcional)
        if (customCmd.roleId) {
          try {
            const role = interaction.guild.roles.cache.get(customCmd.roleId);
            if (role) {
              const botMember = interaction.guild.members.me;
              if (role.position < botMember.roles.highest.position) {
                const member = interaction.member;
                if (member.roles.cache.has(customCmd.roleId)) {
                  await member.roles.remove(customCmd.roleId);
                  roleFeedback = `\n*(Cargo **${role.name}** removido)*`;
                } else {
                  await member.roles.add(customCmd.roleId);
                  roleFeedback = `\n*(Cargo **${role.name}** adicionado)*`;
                }
              } else {
                roleFeedback = `\n*(⚠️ Não foi possível alterar seu cargo: cargo **${role.name}** está acima do bot)*`;
              }
            } else {
              roleFeedback = `\n*(⚠️ Cargo configurado não encontrado no servidor)*`;
            }
          } catch (err) {
            console.error('[Cmd Custom Cargo Erro] Falha ao alterar cargo:', err.message);
            roleFeedback = `\n*(⚠️ Erro ao tentar gerenciar cargo: sem permissões)*`;
          }
        }

        // Responde a interação com a mensagem principal e o status do cargo (se houver)
        await interaction.reply({ content: formattedMsg + roleFeedback });

        // 3. Mensagem extra (opcional)
        if (customCmd.extraMessage) {
          const formattedExtra = customCmd.extraMessage.replace(/\\n/g, '\n');

          // Se tiver canal extra configurado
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
          } else {
            // Envia no mesmo canal onde o comando foi usado
            try {
              await interaction.channel.send({ content: formattedExtra });
            } catch (err) {
              console.error('[Cmd Custom Extra Erro] Falha ao enviar mensagem extra no canal atual:', err.message);
            }
          }
        }
      }
    }
  }

  // 2. Processar Resposta de Modais
  if (interaction.isModalSubmit()) {
    // Modal de painel de cargos
    if (interaction.customId === 'config_modal_roles') {
      await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

      const title = interaction.fields.getTextInputValue('embed_title');
      const description = interaction.fields.getTextInputValue('embed_desc');
      const imageUrl = interaction.fields.getTextInputValue('embed_image');
      const channelId = interaction.fields.getTextInputValue('embed_channel');
      const rolesRaw = interaction.fields.getTextInputValue('embed_roles_data');

      // Fazer o parse dos cargos digitados
      const rolesList = [];
      const lines = rolesRaw.split('\n');
      const seenRoleIdsInInput = new Set();
      
      for (const line of lines) {
        if (!line.trim()) continue;
        const parts = line.split(',');
        if (parts.length >= 2) {
          const name = parts[0].trim();
          const roleId = parts[1].trim();
          const emoji = parts[2] ? parts[2].trim() : null;

          // Se o ID for numérico e ainda não tiver sido adicionado (evita duplicatas de ID)
          if (/^\d+$/.test(roleId)) {
            if (!seenRoleIdsInInput.has(roleId)) {
              seenRoleIdsInInput.add(roleId);
              rolesList.push({ name, roleId, emoji });
            }
          }
        }
      }

      if (rolesList.length === 0) {
        return interaction.editReply({
          content: '❌ Nenhum cargo válido foi inserido. Certifique-se de usar o formato correto: `Nome, ID_Do_Cargo, Emoji`.'
        });
      }

      // Salvar as configurações no config.json
      const config = loadConfig();
      if (!config.rolesSetups) config.rolesSetups = [];

      // Procura painel existente pelo título (case-insensitive)
      const existingSetupIndex = config.rolesSetups.findIndex(
        s => s.title.toLowerCase().trim() === title.toLowerCase().trim()
      );

      const panelData = {
        title: title.trim(),
        description,
        imageUrl: imageUrl || null,
        channelId,
        messageId: existingSetupIndex !== -1 ? config.rolesSetups[existingSetupIndex].messageId : null,
        roles: rolesList
      };

      if (existingSetupIndex !== -1) {
        // Atualiza painel existente
        config.rolesSetups[existingSetupIndex] = panelData;
      } else {
        // Adiciona novo painel
        config.rolesSetups.push(panelData);
      }
      
      saveConfig(config);

      // Sincronizar o painel enviando ou editando a mensagem
      try {
        await verifyRolesEmbed(panelData.title);
        await interaction.editReply({
          content: `✅ Painel de cargos **"${panelData.title}"** configurado e enviado com sucesso no canal <#${channelId}>!`
        });
      } catch (err) {
        console.error('[Cargos Erro] Erro ao disparar sincronização pelo modal:', err.message);
        await interaction.editReply({
          content: `❌ O painel foi salvo, mas ocorreu um erro ao enviar para o canal. Verifique se o ID <#${channelId}> está correto e se o bot tem permissão de escrita nele.`
        });
      }
    }
    // Modal de criação de comando customizado
    else if (interaction.customId.startsWith('config_modal_cmd_create:')) {
      await interaction.deferReply({ flags: [MessageFlags.Ephemeral] });

      const isAdminOnly = interaction.customId.split(':')[1] === 'true';

      const name = interaction.fields.getTextInputValue('cmd_name').toLowerCase().trim();
      const description = interaction.fields.getTextInputValue('cmd_desc');
      const message = interaction.fields.getTextInputValue('cmd_msg');
      const roleId = interaction.fields.getTextInputValue('cmd_role')?.trim() || '';
      const extraRaw = interaction.fields.getTextInputValue('cmd_extra')?.trim() || '';

      // Validação do nome
      if (!/^[a-z0-9-_]+$/.test(name)) {
        return interaction.editReply({
          content: '❌ O nome do comando deve conter apenas letras minúsculas, números, hifens (-) e sublinhados (_), e não ter espaços.'
        });
      }

      // Validação do cargo se preenchido
      if (roleId && !/^\d+$/.test(roleId)) {
        return interaction.editReply({
          content: '❌ O ID do Cargo deve conter apenas números. Deixe o campo em branco se não quiser usar cargo.'
        });
      }

      // Parser do cmd_extra
      let extraMessage = '';
      let extraChannelId = '';
      if (extraRaw) {
        const commaIndex = extraRaw.indexOf(',');
        if (commaIndex !== -1) {
          const firstPart = extraRaw.substring(0, commaIndex).trim();
          const secondPart = extraRaw.substring(commaIndex + 1).trim();
          // Se o que vem antes da primeira vírgula for apenas números, tratamos como ID do canal
          if (/^\d+$/.test(firstPart)) {
            extraChannelId = firstPart;
            extraMessage = secondPart;
          } else {
            extraMessage = extraRaw;
          }
        } else {
          extraMessage = extraRaw;
        }
      }

      // Carregar e atualizar/criar comando
      const config = loadConfig();
      if (!config.customCommands) config.customCommands = [];

      const existingIndex = config.customCommands.findIndex(c => c.name === name);
      const newCmd = {
        name,
        description,
        message,
        roleId,
        extraMessage,
        extraChannelId,
        isAdminOnly
      };

      if (existingIndex !== -1) {
        config.customCommands[existingIndex] = newCmd;
      } else {
        config.customCommands.push(newCmd);
      }

      saveConfig(config);

      // Fazer redeploy dos comandos para o comando aparecer/atualizar no Discord
      try {
        await registerSlashCommands();
        await interaction.editReply({
          content: `✅ Comando **/${name}** criado/atualizado com sucesso no Discord!\n\n**Restrito a Admin:** ${isAdminOnly ? 'Sim' : 'Não'}\n**Cargo Toggle:** ${roleId ? `<@&${roleId}>` : '*Nenhum*'}\n**Msg Extra:** ${extraMessage ? `"${extraMessage}"` : '*Nenhuma*'}\n**Canal Extra:** ${extraChannelId ? `<#${extraChannelId}>` : '*Mesmo canal onde for usado*'}`
        });
      } catch (err) {
        console.error('[Deploy Erro] Erro ao registrar comandos pelo modal:', err.message);
        await interaction.editReply({
          content: '❌ O comando foi salvo localmente, mas ocorreu um erro de deploy na API do Discord. Reinicie o bot.'
        });
      }
    }
    // Modal de configuração de Alerta de Live
    else if (interaction.customId === 'config_modal_live_alert') {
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
    // Modal de texto de comandos livres
    else if (interaction.customId.startsWith('config_modal_')) {
      const targetCmd = interaction.customId.replace('config_modal_', '');
      const responseText = interaction.fields.getTextInputValue('response_text');

      // Salva o texto no config.json
      const config = loadConfig();
      config[targetCmd] = responseText;
      saveConfig(config);

      await interaction.reply({
        content: `✅ O comando **/${targetCmd}** foi configurado com sucesso!\n\n**Novo retorno:**\n${responseText}`,
        flags: [MessageFlags.Ephemeral]
      });
    }
  }

  // 3. Processar cliques nos botões de cargo
  if (interaction.isButton()) {
    if (interaction.customId.startsWith('role_btn_')) {
      const roleId = interaction.customId.replace('role_btn_', '');

      try {
        const role = interaction.guild.roles.cache.get(roleId);
        if (!role) {
          return interaction.reply({
            content: '❌ Este cargo não existe mais no servidor.',
            flags: [MessageFlags.Ephemeral]
          });
        }

        // Valida hierarquia de cargo
        const botMember = interaction.guild.members.me;
        if (role.position >= botMember.roles.highest.position) {
          return interaction.reply({
            content: `❌ Eu não posso gerenciar o cargo **${role.name}** porque ele está acima do meu cargo na hierarquia. Peça para um Administrador colocar o cargo do bot acima dele nas configurações do servidor.`,
            flags: [MessageFlags.Ephemeral]
          });
        }

        const member = interaction.member;
        if (member.roles.cache.has(roleId)) {
          await member.roles.remove(roleId);
          await interaction.reply({
            content: `✅ Cargo **${role.name}** removido com sucesso!`,
            flags: [MessageFlags.Ephemeral]
          });
        } else {
          await member.roles.add(roleId);
          await interaction.reply({
            content: `✅ Cargo **${role.name}** adicionado com sucesso!`,
            flags: [MessageFlags.Ephemeral]
          });
        }
      } catch (err) {
        console.error('[Botão Cargo Erro] Erro ao atribuir cargo:', err.message);
        await interaction.reply({
          content: '❌ Ocorreu um erro interno ao tentar atribuir o cargo. Verifique se o bot possui a permissão de "Gerenciar Cargos".',
          flags: [MessageFlags.Ephemeral]
        });
      }
    }
  }
});

// Captura de erros globais para evitar que o bot caia por completo (Essencial no plano gratuito da Discloud)
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Erro Crítico] Rejeição de Promessa não tratada em:', promise, 'motivo:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Erro Crítico] Exceção não tratada:', error);
});

// Login do Bot
client.login(DISCORD_TOKEN).catch(err => {
  console.error('[Discord Login Erro] Falha ao logar no Discord:', err.message);
  process.exit(1);
});
