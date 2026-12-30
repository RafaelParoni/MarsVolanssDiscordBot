const { PermissionFlagsBits } = require('discord.js');
const { loadConfig } = require('../storage/configStore');

function buildCommandsList() {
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
      description: 'Configura o texto dos comandos livres e do alerta de live (Apenas Administradores)',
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
      name: 'live_on',
      description: 'Envia o alerta de live manualmente e marca a live como online (Apenas Administradores)',
      default_member_permissions: PermissionFlagsBits.Administrator.toString(),
      options: [
        {
          name: 'titulo',
          description: 'Título opcional (se vazio, usa o título atual da Twitch)',
          type: 3, // String
          required: false
        },
        {
          name: 'categoria',
          description: 'Categoria/jogo opcional (se vazio, usa a categoria atual da Twitch)',
          type: 3, // String
          required: false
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
          type: 3, // String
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
          description: 'Cria um novo comando personalizado',
          type: 1, // Subcommand
          options: [
            {
              name: 'nome',
              description: 'Nome do comando (sem /, letras minúsculas, números, - ou _)',
              type: 3, // String
              required: true
            },
            {
              name: 'admin',
              description: 'Restringir uso apenas para Administradores? (Padrão: Não)',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'efemero',
              description: 'Resposta visível apenas para quem usar o comando? (Padrão: Não)',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'embed',
              description: 'Enviar resposta formatada em Embed? (Padrão: Não)',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'cargo',
              description: 'Cargo opcional para adicionar/remover (toggle) ao usar o comando',
              type: 8, // Role
              required: false
            },
            {
              name: 'canal_extra',
              description: 'Canal opcional para enviar a mensagem extra',
              type: 7, // Channel
              required: false,
              channel_types: [0] // GuildText
            }
          ]
        },
        {
          name: 'edit',
          description: 'Edita um comando personalizado existente (já vem preenchido)',
          type: 1, // Subcommand
          options: [
            {
              name: 'nome',
              description: 'Nome do comando existente (sem a barra)',
              type: 3, // String
              required: true
            },
            {
              name: 'admin',
              description: 'Alterar restrição de Admin',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'efemero',
              description: 'Alterar modo efêmero (só quem usou vê)',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'embed',
              description: 'Alterar envio em Embed',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'cargo',
              description: 'Definir ou trocar o cargo toggle',
              type: 8, // Role
              required: false
            },
            {
              name: 'remover_cargo',
              description: 'Marque Sim para remover o cargo toggle deste comando',
              type: 5, // Boolean
              required: false
            },
            {
              name: 'canal_extra',
              description: 'Definir ou trocar o canal da mensagem extra',
              type: 7, // Channel
              required: false,
              channel_types: [0] // GuildText
            },
            {
              name: 'remover_canal_extra',
              description: 'Marque Sim para remover o canal extra deste comando',
              type: 5, // Boolean
              required: false
            }
          ]
        },
        {
          name: 'list',
          description: 'Lista todos os comandos personalizados configurados',
          type: 1 // Subcommand
        },
        {
          name: 'delete',
          description: 'Remove um comando personalizado do bot',
          type: 1, // Subcommand
          options: [
            {
              name: 'nome',
              description: 'O nome do comando customizado (sem a barra)',
              type: 3, // String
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

    if (cmd.isAdminOnly) {
      apiCommand.default_member_permissions = PermissionFlagsBits.Administrator.toString();
    }
    commandsList.push(apiCommand);
  });

  return commandsList;
}

async function registerSlashCommands(client) {
  const commandsList = buildCommandsList();

  try {
    console.log('[Discord] Registrando comandos Slash (Nativos + Customizados)...');
    await client.application.commands.set(commandsList);
    console.log('[Discord] Todos os comandos Slash foram registrados com sucesso!');
  } catch (error) {
    console.error('[Discord Erro] Falha ao registrar comandos Slash:', error.message);
  }
}

module.exports = {
  buildCommandsList,
  registerSlashCommands
};
