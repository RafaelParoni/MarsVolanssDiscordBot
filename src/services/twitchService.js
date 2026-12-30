const { ActivityType } = require('discord.js');
const {
  DISCORD_CHANNEL_ID,
  TWITCH_CLIENT_ID,
  TWITCH_CLIENT_SECRET,
  TWITCH_STREAMER_NAME
} = require('../config/env');
const { loadConfig } = require('../storage/configStore');
const { getStreamState, setStreamLive } = require('../storage/stateStore');

const TIMEZONE = 'America/Sao_Paulo';
const ONE_MIN_MS = 60 * 1000;
const THREE_MIN_MS = 3 * 60 * 1000;
const FIVE_MIN_MS = 5 * 60 * 1000;

// Cache e controle do token de acesso da Twitch
let twitchAccessToken = null;
let tokenExpiresAt = 0;

// Obtém ou renova o App Access Token da Twitch Helix
async function getTwitchToken() {
  const now = Date.now();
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
    tokenExpiresAt = now + (data.expires_in * 1000);
    console.log('[Twitch API] Token obtido com sucesso!');
    return twitchAccessToken;
  } catch (error) {
    console.error('[Twitch API Erro] Falha ao gerar o token de acesso:', error.message);
    return null;
  }
}

// Busca os dados atuais da stream na Twitch (retorna null se offline ou se falhar)
async function fetchCurrentStreamData() {
  const token = await getTwitchToken();
  if (!token) return { ok: false, streamData: null };

  const streamer = TWITCH_STREAMER_NAME.toLowerCase().trim();

  try {
    const response = await fetch(`https://api.twitch.tv/helix/streams?user_login=${streamer}`, {
      method: 'GET',
      headers: {
        'Client-ID': TWITCH_CLIENT_ID,
        'Authorization': `Bearer ${token}`
      }
    });

    if (response.status === 401) {
      console.warn('[Twitch API] Token retornado como não autorizado (401). Forçando renovação no próximo loop.');
      twitchAccessToken = null;
      return { ok: false, streamData: null };
    }

    if (!response.ok) {
      throw new Error(`Resposta HTTP inválida: ${response.status}`);
    }

    const result = await response.json();
    const streamData = result.data && result.data.length > 0 ? result.data[0] : null;
    return { ok: true, streamData };
  } catch (error) {
    console.error('[Twitch Check Erro] Ocorreu um erro ao verificar o status da live:', error.message);
    return { ok: false, streamData: null };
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

// Constrói e envia a mensagem de alerta no Discord
async function sendDiscordAlert(client, streamData) {
  try {
    const channel = await client.channels.fetch(DISCORD_CHANNEL_ID);
    if (!channel) {
      console.error(`[Discord Erro] Canal ${DISCORD_CHANNEL_ID} não pôde ser encontrado.`);
      return false;
    }

    if (!channel.isTextBased()) {
      console.error('[Discord Erro] O canal fornecido não aceita mensagens de texto.');
      return false;
    }

    const config = loadConfig();
    const streamerUrl = `https://twitch.tv/${TWITCH_STREAMER_NAME}`;

    const defaultContent = `@everyone \n **${streamData.user_name || TWITCH_STREAMER_NAME}** em live agora! ❤️`;
    const contentText = formatLiveAlertText(config.live_alert_msg, streamData, streamerUrl) || defaultContent;
    const embedTitle = formatLiveAlertText(config.live_alert_title, streamData, streamerUrl) || streamData.title || 'Live Iniciada!';
    const embedDesc = config.live_alert_desc
      ? formatLiveAlertText(config.live_alert_desc, streamData, streamerUrl)
      : undefined;

    let embedImageUrl = null;
    if (config.live_alert_image && config.live_alert_image.trim().startsWith('http')) {
      embedImageUrl = config.live_alert_image.trim();
    } else if (streamData.thumbnail_url) {
      embedImageUrl = streamData.thumbnail_url.replace('{width}', '1280').replace('{height}', '720');
    }

    const embed = {
      color: 0x9146FF,
      title: embedTitle,
      url: streamerUrl,
      fields: [
        {
          name: '🐸 Categoria',
          value: streamData.game_name || 'Conversando',
          inline: false
        },
        {
          name: '🟣 Venha assistir ',
          value: streamerUrl,
          inline: false
        }
      ],
      timestamp: new Date(streamData.started_at || Date.now()).toISOString()
    };

    if (embedImageUrl) {
      embed.image = { url: embedImageUrl };
    }

    if (embedDesc) {
      embed.description = embedDesc;
    }

    await channel.send({
      content: contentText,
      embeds: [embed]
    });

    console.log('[Discord] Mensagem de alerta enviada com sucesso!');
    return true;
  } catch (error) {
    console.error('[Discord Erro] Não foi possível enviar a mensagem no canal:', error.message);
    return false;
  }
}

// Checa o status do canal da Twitch
async function checkStreamStatus(client) {
  const { ok, streamData } = await fetchCurrentStreamData();
  if (!ok) return;

  const streamer = TWITCH_STREAMER_NAME.toLowerCase().trim();
  const streamState = getStreamState();

  if (streamData) {
    if (!streamState.isLive) {
      console.log(`[Twitch] ${streamer} acabou de entrar AO VIVO! Enviando alerta...`);
      setStreamLive(true);
      await sendDiscordAlert(client, streamData);
    } else {
      client.user.setActivity(streamer, { type: ActivityType.Watching });
    }
  } else if (streamState.isLive) {
    console.log(`[Twitch] ${streamer} está offline.`);
    setStreamLive(false);
    client.user.setPresence({ activities: [], status: 'online' });
  }
}

function getBrazilTimeParts(date = new Date()) {
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: TIMEZONE,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });

  const parts = {};
  for (const part of formatter.formatToParts(date)) {
    parts[part.type] = part.value;
  }

  return {
    weekday: parts.weekday, // Sun, Mon, Tue, Wed, Thu, Fri, Sat
    hour: parseInt(parts.hour, 10) % 24,
    minute: parseInt(parts.minute, 10)
  };
}

// Calcula o intervalo de checagem conforme status da live, dia da semana e horário de Brasília
function getCheckIntervalMs(date = new Date(), isLive = getStreamState().isLive) {
  // Se a live já está online, verifica a cada 5 minutos em qualquer horário
  if (isLive) {
    return FIVE_MIN_MS;
  }

  const { weekday, hour, minute } = getBrazilTimeParts(date);
  const minutesOfDay = hour * 60 + minute;
  const isWeekend = weekday === 'Sat' || weekday === 'Sun';

  if (isWeekend) {
    // Fim de semana: 08:00–23:59 -> 1 min | 00:00–07:59 -> 5 min
    return minutesOfDay >= 8 * 60 ? ONE_MIN_MS : FIVE_MIN_MS;
  }

  // Dia de semana: 16:30–22:00 -> 1 min | restante -> 3 min
  const isPeakWeekday = minutesOfDay >= (16 * 60 + 30) && minutesOfDay <= (22 * 60);
  return isPeakWeekday ? ONE_MIN_MS : THREE_MIN_MS;
}

// Controle do timer do loop dinâmico de monitoramento da Twitch
let monitorTimer = null;

function scheduleNextCheck(client) {
  if (monitorTimer) {
    clearTimeout(monitorTimer);
  }

  const nextIntervalMs = getCheckIntervalMs();
  monitorTimer = setTimeout(async () => {
    await checkStreamStatus(client);
    scheduleNextCheck(client);
  }, nextIntervalMs);
}

// Inicia o loop dinâmico de monitoramento da Twitch
function startStreamMonitoring(client) {
  (async () => {
    await checkStreamStatus(client);
    scheduleNextCheck(client);
  })();
}

module.exports = {
  getTwitchToken,
  fetchCurrentStreamData,
  formatLiveAlertText,
  sendDiscordAlert,
  checkStreamStatus,
  getCheckIntervalMs,
  scheduleNextCheck,
  startStreamMonitoring
};
