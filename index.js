const { Client, GatewayIntentBits } = require('discord.js');
const { DISCORD_TOKEN } = require('./src/config/env');
const { onReady } = require('./src/events/ready');
const { onInteractionCreate } = require('./src/events/interactionCreate');
const { onMessageCreate } = require('./src/events/messageCreate');

// Inicialização do Discord Client com intents mínimos para baixo consumo de RAM
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages
  ]
});

client.once('ready', () => onReady(client));
client.on('interactionCreate', (interaction) => onInteractionCreate(interaction, client));
client.on('messageCreate', onMessageCreate);

// Captura de erros globais para evitar que o bot caia por completo (Essencial no plano gratuito da Discloud)
process.on('unhandledRejection', (reason, promise) => {
  console.error('[Erro Crítico] Rejeição de Promessa não tratada em:', promise, 'motivo:', reason);
});

process.on('uncaughtException', (error) => {
  console.error('[Erro Crítico] Exceção não tratada:', error);
});

// Login do Bot
client.login(DISCORD_TOKEN).catch((err) => {
  console.error('[Discord Login Erro] Falha ao logar no Discord:', err.message);
  process.exit(1);
});
