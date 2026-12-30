const fs = require('fs');
const path = require('path');

const STATE_FILE = path.join(__dirname, '..', '..', 'state.json');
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
  return streamState;
}

function saveState() {
  try {
    fs.writeFileSync(STATE_FILE, JSON.stringify(streamState), 'utf8');
  } catch (error) {
    console.error('[Estado] Erro ao salvar state.json:', error.message);
  }
}

function getStreamState() {
  return streamState;
}

function setStreamLive(isLive) {
  streamState.isLive = isLive;
  saveState();
}

module.exports = {
  loadState,
  saveState,
  getStreamState,
  setStreamLive
};
