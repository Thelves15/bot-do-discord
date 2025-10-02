require('dotenv').config();
const { Client, GatewayIntentBits, Partials, ActionRowBuilder, ButtonBuilder, ButtonStyle, Events, REST, Routes, SlashCommandBuilder } = require('discord.js');
const sqlite3 = require('sqlite3').verbose();

const client = new Client({
    intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent],
    partials: [Partials.Channel]
});

const REPORT_CHANNEL_ID = process.env.REPORT_CHANNEL_ID; // canal do botão
const RANK_CHANNEL_ID = process.env.RANK_CHANNEL_ID;     // canal do ranking semanal

// Banco de dados SQLite
const db = new sqlite3.Database('./cagadas.db', (err) => {
    if (err) console.error(err.message);
    else console.log('Banco SQLite pronto.');
});

// Cria tabela se não existir
db.run(`CREATE TABLE IF NOT EXISTS cagadas (
    userId TEXT PRIMARY KEY,
    username TEXT,
    count INTEGER
)`);

// Deploy dos comandos de barra (rodar toda vez que iniciar o bot)
const commands = [
    new SlashCommandBuilder()
        .setName('cagar')
        .setDescription('Registra uma cagada sua no ranking semanal'),

    new SlashCommandBuilder()
        .setName('cagadas')
        .setDescription('Mostra quantas cagadas você já fez no total')
].map(c => c.toJSON());

const rest = new REST({ version: '10' }).setToken(process.env.TOKEN);
(async () => {
    try {
        console.log('Atualizando comandos de barra...');
        await rest.put(Routes.applicationCommands(process.env.CLIENT_ID), { body: commands });
        console.log('Comandos de barra atualizados!');
    } catch (err) {
        console.error(err);
    }
})();

// Quando o bot estiver online
client.once(Events.ClientReady, async () => {
    console.log(`🤖 Bot logado como ${client.user.tag}`);

    // Envia mensagem com botão fixado no canal de registro
    const reportChannel = await client.channels.fetch(REPORT_CHANNEL_ID);
    if (!reportChannel) return console.log('Canal de registro não encontrado!');

    const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
            .setCustomId('cagar_button')
            .setLabel('💩 CAGAR')
            .setStyle(ButtonStyle.Primary)
    );

    let mensagem;
    const messages = await reportChannel.messages.fetch({ limit: 10 });
    mensagem = messages.find(m => m.author.id === client.user.id);
    if (!mensagem) {
        mensagem = await reportChannel.send({ content: 'Clique no botão para registrar sua cagada! 💩', components: [row] });
        await mensagem.pin();
    }
});

// Interações (botão ou comandos)
client.on(Events.InteractionCreate, async interaction => {
    // Botão de cagar
    if (interaction.isButton() && interaction.customId === 'cagar_button') {
        const userId = interaction.user.id;
        const username = interaction.user.username;

        db.get(`SELECT * FROM cagadas WHERE userId = ?`, [userId], (err, row) => {
            if (err) return console.error(err.message);

            if (row) {
                db.run(`UPDATE cagadas SET count = count + 1 WHERE userId = ?`, [userId]);
            } else {
                db.run(`INSERT INTO cagadas (userId, username, count) VALUES (?, ?, 1)`, [userId, username]);
            }
        });

        await interaction.reply({ content: `💩 ${username}, sua cagada foi registrada!`, ephemeral: true });
    }

    // Comando de barra /cagar (para testar sem botão)
    if (interaction.isChatInputCommand() && interaction.commandName === 'cagar') {
        const userId = interaction.user.id;
        const username = interaction.user.username;

        db.get(`SELECT * FROM cagadas WHERE userId = ?`, [userId], (err, row) => {
            if (err) return console.error(err.message);

            if (row) {
                db.run(`UPDATE cagadas SET count = count + 1 WHERE userId = ?`, [userId]);
            } else {
                db.run(`INSERT INTO cagadas (userId, username, count) VALUES (?, ?, 1)`, [userId, username]);
            }
        });

        await interaction.reply({ content: `💩 ${username}, sua cagada foi registrada!`, ephemeral: true });
    }

    // Comando de barra /cagadas
    if (interaction.isChatInputCommand() && interaction.commandName === 'cagadas') {
        const userId = interaction.user.id;

        db.get(`SELECT count FROM cagadas WHERE userId = ?`, [userId], (err, row) => {
            if (err) return console.error(err.message);

            const count = row ? row.count : 0;
            interaction.reply({ content: `💩 Você já fez ${count} cagadas no total!`, ephemeral: true });
        });
    }
});

// Ranking semanal (rodar toda segunda)
const cron = require('node-cron');
cron.schedule('0 12 * * MON', () => { // toda segunda às 12:00
    db.all(`SELECT * FROM cagadas ORDER BY count DESC LIMIT 3`, [], async (err, rows) => {
        if (err) return console.error(err.message);
        if (!rows || rows.length === 0) return;

        const rankChannel = await client.channels.fetch(RANK_CHANNEL_ID);
        if (!rankChannel) return console.log('Canal de ranking não encontrado!');

        const vencedor = rows[0];
        const ranking = rows.map((r, i) => `${i + 1}º - ${r.username} (${r.count} cagadas)`).join('\n');

        const data = new Date();
        const dataFormatada = `${data.getDate()}/${data.getMonth() + 1}/${data.getFullYear()}`;

        rankChannel.send(
            `📅 Ranking da semana (${dataFormatada})\n\n` +
            ranking + '\n\n' +
            `🏆 Parabéns ${vencedor.username}! Você foi o **campeão supremo das cagadas** desta semana! 💩😂\n` +
            `Sua performance épica no trono foi digna de medalha de ouro 🥇 em velocidade e estilo. 🚽💨\n` +
            `O reino dos banheiros se curva à sua habilidade lendária. Prepare-se para aplausos imaginários e memes de respeito! 🎉\n` +
            `Que na próxima semana você continue acumulando glórias (e cagadas) sem limites! 😎💩`
        );
    });
});

client.login(process.env.TOKEN);
