// ============================
// Bot de Cagadas - Discord
// ============================

const { Client, GatewayIntentBits, Partials, Events, ActionRowBuilder, ButtonBuilder, ButtonStyle, REST, Routes, SlashCommandBuilder } = require('discord.js');
const cron = require('node-cron');
const sqlite3 = require('sqlite3').verbose();
require('dotenv').config();

// ============================
// Configurações
// ============================
const TOKEN = process.env.TOKEN;
const REPORT_CHANNEL_ID = process.env.REPORT_CHANNEL_ID; // canal do botão
const RANK_CHANNEL_ID = process.env.RANK_CHANNEL_ID;     // canal do ranking
const CLIENT_ID = process.env.CLIENT_ID;

// ============================
// Conexão SQLite
// ============================
const db = new sqlite3.Database('./cagadas.db', (err) => {
    if (err) console.error(err.message);
    else console.log('Banco SQLite pronto.');
});

// Cria tabela se não existir
db.run(`CREATE TABLE IF NOT EXISTS cagadas (
    user TEXT PRIMARY KEY,
    count INTEGER
)`);

// ============================
// Configuração do Client
// ============================
const client = new Client({
    intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
        GatewayIntentBits.GuildMessageReactions
    ],
    partials: [Partials.Message, Partials.Channel, Partials.Reaction]
});

// ============================
// Registro de comandos de barra
// ============================
const commands = [
    new SlashCommandBuilder()
        .setName('cagar')
        .setDescription('Registra sua cagada semanal!'),
    new SlashCommandBuilder()
        .setName('cagadas')
        .setDescription('Mostra quantas cagadas você já fez no total!')
].map(command => command.toJSON());

const rest = new REST({ version: '10' }).setToken(TOKEN);

(async () => {
    try {
        console.log('Atualizando comandos de barra...');
        await rest.put(
            Routes.applicationCommands(CLIENT_ID),
            { body: commands },
        );
        console.log('Comandos de barra atualizados.');
    } catch (err) {
        console.error(err);
    }
})();

// ============================
// Bot pronto
// ============================
client.once(Events.ClientReady, async () => {
    console.log(`🤖 Bot logado como ${client.user.tag}`);

    // Canal do botão de registro
    try {
        const channel = await client.channels.fetch(REPORT_CHANNEL_ID);

        const row = new ActionRowBuilder()
            .addComponents(
                new ButtonBuilder()
                    .setCustomId('cagar_button')
                    .setLabel('💩 Cagar')
                    .setStyle(ButtonStyle.Primary)
            );

        const message = await channel.send({
            content: "Clique no botão abaixo para registrar sua cagada semanal!",
            components: [row]
        });

        await message.pin();
        console.log("Mensagem do botão enviada e fixada!");
    } catch (err) {
        console.log("Canal de registro não encontrado! Verifique o REPORT_CHANNEL_ID");
    }
});

// ============================
// Registrar interações
// ============================
client.on('interactionCreate', async interaction => {
    // Comando /cagar
    if (interaction.isChatInputCommand() && interaction.commandName === 'cagar') {
        registrarCagada(interaction.user, interaction);
    }

    // Comando /cagadas (ver total)
    if (interaction.isChatInputCommand() && interaction.commandName === 'cagadas') {
        db.get(`SELECT count FROM cagadas WHERE user = ?`, [interaction.user.username], (err, row) => {
            if (err) return console.error(err.message);

            if (row) {
                interaction.reply({ content: `🚽 ${interaction.user.username}, você já fez ${row.count} cagadas no total! 💩`, flags: 64 });
            } else {
                interaction.reply({ content: `🚽 ${interaction.user.username}, você ainda não registrou nenhuma cagada! 😅`, flags: 64 });
            }
        });
    }

    // Clique no botão
    if (interaction.isButton() && interaction.customId === 'cagar_button') {
        registrarCagada(interaction.user, interaction);
    }
});

// ============================
// Função para registrar cagada
// ============================
function registrarCagada(user, interaction) {
    db.get(`SELECT count FROM cagadas WHERE user = ?`, [user.username], (err, row) => {
        if (err) return console.error(err.message);

        if (row) {
            db.run(`UPDATE cagadas SET count = count + 1 WHERE user = ?`, [user.username]);
        } else {
            db.run(`INSERT INTO cagadas(user, count) VALUES(?, 1)`, [user.username]);
        }
    });

    interaction.reply({ content: `${user.username}, sua cagada foi registrada! 💩`, flags: 64 });
}

// ============================
// Ranking semanal - Top 3
// ============================
cron.schedule('0 10 * * 1', async () => { // segunda-feira às 10h
    try {
        const rankChannel = await client.channels.fetch(RANK_CHANNEL_ID);
        if (!rankChannel) return;

        db.all(`SELECT * FROM cagadas ORDER BY count DESC LIMIT 3`, [], (err, rows) => {
            if (err) return console.error(err.message);

            if (rows.length === 0) {
                rankChannel.send("🚽 Ninguém registrou cagadas essa semana! 😅");
                return;
            }

            let ranking = rows.map((row, index) => `${index + 1}º - ${row.user}: ${row.count} 💩`).join("\n");

            // Texto engraçado para o vencedor
            let vencedor = rows[0]; // primeiro colocado
            let textoEngracado = `🏆 Parabéns ${vencedor.user}! Você foi o **campeão supremo das cagadas** desta semana! 💩😂\n` +
                `Sua performance épica no trono foi digna de medalha de ouro 🥇 em velocidade e estilo. 🚽💨\n` +
                `O reino dos banheiros se curva à sua habilidade lendária. Prepare-se para aplausos imaginários e memes de respeito! 🎉\n` +
                `Que na próxima semana você continue acumulando glórias (e cagadas) sem limites! 😎💩`;

            // Data da semana
            const dataAtual = new Date();
            const dataFormatada = `${dataAtual.getDate()}/${dataAtual.getMonth()+1}/${dataAtual.getFullYear()}`;

            rankChannel.send(`📅 Ranking da semana: ${dataFormatada}\n\n📊 **Top 3 da Semana das Cagadas** 📊\n\n${ranking}\n\n${textoEngracado}`);

            // Reseta contador semanal
            db.run(`DELETE FROM cagadas`);
        });
    } catch (err) {
        console.log("Erro ao postar ranking:", err);
    }
});

// ============================
// Login do bot
// ============================
client.login(TOKEN);
