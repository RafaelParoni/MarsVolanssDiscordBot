const fs = require('fs');
const path = require('path');

const CONFIG_FILE = path.join(__dirname, '..', '..', 'config.json');

const DEFAULT_CONFIG = {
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
  customCommands: []
};

function saveConfig(config) {
  try {
    fs.writeFileSync(CONFIG_FILE, JSON.stringify(config, null, 2), 'utf8');
  } catch (error) {
    console.error('[Config] Erro ao salvar config.json:', error.message);
  }
}

function loadConfig() {
  try {
    if (fs.existsSync(CONFIG_FILE)) {
      const data = fs.readFileSync(CONFIG_FILE, 'utf8');
      const config = JSON.parse(data);

      if (!Array.isArray(config.customCommands)) {
        config.customCommands = [];
      }

      return config;
    }
  } catch (error) {
    console.warn('[Config] Erro ao ler config.json, usando padrão:', error.message);
  }

  const defaultConfig = {
    ...DEFAULT_CONFIG,
    customCommands: []
  };
  saveConfig(defaultConfig);
  return defaultConfig;
}

module.exports = {
  loadConfig,
  saveConfig
};
