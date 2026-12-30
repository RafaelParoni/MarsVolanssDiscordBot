# FumaçaBot — MarsVolanss Discord Bot

Bot de Discord em **Node.js** (`discord.js` v14) focado em alertas automáticos de live na Twitch, comandos configuráveis pelo próprio Discord e reações automáticas no canal de boas-vindas. Otimizado para rodar com baixo consumo de RAM na **Discloud**.

---

## Funcionalidades

### Alerta Automático de Live (Twitch)
- Consulta a API Helix da Twitch e envia um embed personalizável no canal configurado quando a live inicia.
- Persiste o estado (`isLive`) em `state.json` para evitar alertas duplicados em reinicializações.
- **Intervalo de verificação dinâmico** (horário de Brasília — `America/Sao_Paulo`):
  - **Live online (`isLive: true`)**: a cada **5 minutos** em qualquer horário.
  - **Live offline — Fim de semana (sábado e domingo)**:
    - `08:00` às `23:59` → a cada **1 minuto**
    - `00:00` às `07:59` → a cada **5 minutos**
  - **Live offline — Segunda a sexta**:
    - `16:30` às `22:00` → a cada **1 minuto**
    - Demais horários → a cada **3 minutos**

### Status Dinâmico do Bot
- **Em live**: exibe `Assistindo Marsvolanss`.
- **Offline**: alterna automaticamente a cada 15 minutos entre atividades aleatórias de gato (ex.: *Jogando coisas da mesa no chão*, *Assistindo os passarinhos pela janela*, *Ouvindo o sachê sendo aberto*).

### Reação Automática em Boas-vindas
- A cada nova mensagem no canal definido em `WELCOME_CHANNEL_ID` (ignorando bots), reage automaticamente com um emoji aleatório da lista:
  `💛 🐈‍⬛ 😺 😻 😸 😹 🐟 🐠 🐡 💜`

### Comandos Slash

#### Comandos Livres (todos os membros)
- `/live`, `/discord`, `/youtube`, `/social`, `/horario`, `/sobre`, `/livepix` — retornam os textos salvos em `config.json`.

#### Comandos de Administração (apenas Administradores)
- `/config <comando>` — abre um formulário para editar o texto de qualquer comando livre ou personalizar o alerta automático de live (suporta `{streamer}`, `{title}`, `{game}`, `{url}` e `\n`).
- `/live_on [titulo] [categoria]` — envia o alerta de live manualmente, marca `isLive: true` e ajusta o próximo ciclo para 5 minutos.
- `/alert <msg> <channel>` — envia uma mensagem personalizada em um canal de texto (suporta `\n`).
- `/config_cmd` — gerencia comandos Slash personalizados:
  - `/config_cmd create` — cria um novo comando com seletores nativos de cargo (toggle) e canal extra, além de opções de **Embed**, **Efêmero** e **Apenas Admin** (suporta `{user}`, `{username}`, `{server}`, `{channel}` e `\n`).
  - `/config_cmd edit` — edita um comando existente com o formulário já preenchido.
  - `/config_cmd list` — lista todos os comandos personalizados configurados.
  - `/config_cmd delete` — remove um comando personalizado.

---

## Estrutura do Projeto

```text
MarsVolanssDiscordBot/
├── index.js                         # Ponto de entrada (client, intents, eventos e login)
├── config.json                      # Textos dos comandos, alerta de live e comandos customizados
├── discloud.config                  # Configuração de deploy na Discloud
├── package.json
└── src/
    ├── config/
    │   └── env.js                   # Leitura e validação das variáveis de ambiente
    ├── storage/
    │   ├── configStore.js           # Persistência do config.json
    │   └── stateStore.js            # Persistência do state.json (isLive)
    ├── services/
    │   ├── twitchService.js         # OAuth Twitch, monitoramento dinâmico e alerta no Discord
    │   └── presenceService.js       # Status dinâmico (Assistindo Marsvolanss / atividades de gato)
    ├── commands/
    │   ├── definitions.js           # Definição e registro dos Slash Commands
    │   ├── freeCommands.js          # Comandos livres (/live, /discord, etc.)
    │   ├── configCommand.js         # /config
    │   ├── liveOnCommand.js         # /live_on
    │   ├── alertCommand.js          # /alert
    │   ├── configCmdCommand.js      # /config_cmd (create, edit, list, delete)
    │   └── customCommands.js        # Execução dos comandos personalizados
    ├── interactions/
    │   └── modalHandler.js          # Processamento dos formulários (modais)
    └── events/
        ├── ready.js                 # Inicialização do bot e monitoramento Twitch
        ├── interactionCreate.js     # Roteador de comandos e modais
        └── messageCreate.js         # Reação automática no canal de boas-vindas
```

---

## Configuração (.env)

Crie um arquivo `.env` na raiz do projeto com as variáveis abaixo:

```env
DISCORD_TOKEN=seu_token_do_bot
DISCORD_CHANNEL_ID=id_do_canal_de_alertas_de_live
TWITCH_CLIENT_ID=seu_client_id_da_twitch
TWITCH_CLIENT_SECRET=seu_client_secret_da_twitch
TWITCH_STREAMER_NAME=nome_do_canal_na_twitch
WELCOME_CHANNEL_ID=id_do_canal_de_boas_vindas
```

> `WELCOME_CHANNEL_ID` é opcional. Se ficar vazio, a reação automática de boas-vindas fica desativada.

---

## Como Rodar Localmente

Requisitos: **Node.js >= 20.0.0**

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Inicie o bot:
   ```bash
   npm start
   ```

---

## Permissões Recomendadas no Discord
- **Ver Canais**, **Enviar Mensagens** e **Inserir Links/Embeds** (canal de live e canais de comandos).
- **Ler Histórico de Mensagens** e **Adicionar Reações** (canal de boas-vindas).
- **Gerenciar Cargos** (caso utilize a opção de cargo toggle em comandos personalizados).
