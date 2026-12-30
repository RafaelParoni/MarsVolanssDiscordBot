const { ActivityType } = require('discord.js');
const { getStreamState } = require('../storage/stateStore');

const LIVE_PRESENCE_NAME = 'Marsvolanss';
const CAT_ROTATION_INTERVAL_MS = 15 * 60 * 1000; // 15 minutos

const CAT_ACTIVITIES = [
  { name: 'coisas da mesa no chão 🐾', type: ActivityType.Playing },
  { name: 'com uma caixa de papelão 📦', type: ActivityType.Playing },
  { name: 'com o novelo de lã 🧶', type: ActivityType.Playing },
  { name: 'corrida às 3h da manhã 💨', type: ActivityType.Playing },
  { name: 'esconde-esconde debaixo da cama 🐈‍⬛', type: ActivityType.Playing },
  { name: 'os passarinhos pela janela 🐦', type: ActivityType.Watching },
  { name: 'o pontinho vermelho do laser 🔴', type: ActivityType.Watching },
  { name: 'o pote de ração vazio 🍽️', type: ActivityType.Watching },
  { name: 'o sachê sendo aberto 🐟', type: ActivityType.Listening },
  { name: 'barulho de pacote de petisco 🐾', type: ActivityType.Listening }
];

let lastCatIndex = -1;

function setLivePresence(client) {
  if (!client.user) return;
  client.user.setPresence({
    status: 'online',
    activities: [{ name: LIVE_PRESENCE_NAME, type: ActivityType.Watching }]
  });
}

function setRandomCatPresence(client) {
  if (!client.user) return;

  let index = Math.floor(Math.random() * CAT_ACTIVITIES.length);
  if (CAT_ACTIVITIES.length > 1 && index === lastCatIndex) {
    index = (index + 1) % CAT_ACTIVITIES.length;
  }
  lastCatIndex = index;

  const activity = CAT_ACTIVITIES[index];
  client.user.setPresence({
    status: 'online',
    activities: [activity]
  });
}

function syncPresence(client) {
  if (getStreamState().isLive) {
    setLivePresence(client);
  } else {
    setRandomCatPresence(client);
  }
}

function startPresenceRotation(client) {
  syncPresence(client);

  setInterval(() => {
    if (!getStreamState().isLive) {
      setRandomCatPresence(client);
    }
  }, CAT_ROTATION_INTERVAL_MS);
}

module.exports = {
  CAT_ACTIVITIES,
  setLivePresence,
  setRandomCatPresence,
  syncPresence,
  startPresenceRotation
};
