import express from 'express';
import bodyParser from 'body-parser';
import fs from 'fs';
import path from 'path';
import axios from 'axios';
import { Telegraf } from 'telegraf';
import exifParser from 'exif-parser';

// ------------------- CONFIG -------------------
const BOT_TOKEN = '8474345779:AAG6-_5ubY9Fq8XfLcMZzNAiWn2UP0huoqA'; // reemplaza con el token de BotFather
const BASE_DIR = '/home/enric/files/images'; // ruta donde se guardarán las fotos
const WEBHOOK_URL = 'https://bot.enricledo.com/webhook';
// ----------------------------------------------

const bot = new Telegraf(BOT_TOKEN);

// Guardar carpeta por usuario (para múltiples usuarios)
const userFolders = {};

// ------------------- EXPRESS -------------------
const app = express();
app.use(bodyParser.json());

// Ruta webhook
app.post('/webhook', (req, res) => {
    bot.handleUpdate(req.body, res);
    res.sendStatus(200);
});

// ------------------- BOT -------------------

// Comando para definir carpeta
bot.command('carpeta', (ctx) => {
    const args = ctx.message.text.split(' ').slice(1);
    if (args.length === 0) {
        return ctx.reply('Debes indicar el nombre de la carpeta. Ej: /carpeta vacaciones');
    }
    const folderName = args.join('_');
    userFolders[ctx.from.id] = folderName;
    ctx.reply(`Ahora tus fotos se guardarán en la carpeta: ${folderName}`);
});

// Recibir documentos (fotos enviadas como archivos)
bot.on('document', async (ctx) => {
    try {
        const folderName = userFolders[ctx.from.id] || 'sin_carpeta';
        const folderPath = path.join(BASE_DIR, folderName);

        if (!fs.existsSync(folderPath)) {
            fs.mkdirSync(folderPath, { recursive: true });
        }

        const fileId = ctx.message.document.file_id;
        const fileLink = await ctx.telegram.getFileLink(fileId);

        // Descargar archivo
        const response = await axios.get(fileLink.href, { responseType: 'arraybuffer' });
        const buffer = Buffer.from(response.data, 'binary');

        // Leer EXIF
        let filename = ctx.message.document.file_name;
        try {
            const parser = exifParser.create(buffer);
            const result = parser.parse();
            if (result.tags && result.tags.DateTimeOriginal) {
                const date = new Date(result.tags.DateTimeOriginal * 1000);
                const formatted = `${date.getFullYear()}-${(date.getMonth()+1).toString().padStart(2,'0')}-${date.getDate().toString().padStart(2,'0')}_${date.getHours().toString().padStart(2,'0')}-${date.getMinutes().toString().padStart(2,'0')}-${date.getSeconds().toString().padStart(2,'0')}`;
                filename = `${formatted}_${filename}`;
            }
        } catch (err) {
            console.log('No se pudo leer EXIF:', err.message);
        }

        const filePath = path.join(folderPath, filename);
        fs.writeFileSync(filePath, buffer);
        ctx.reply(`Foto guardada en: ${folderName}`);
    } catch (err) {
        console.error(err);
        ctx.reply('Error al guardar la foto.');
    }
});

// Recibir texto genérico
bot.on('text', (ctx) => {
    ctx.reply('Envía fotos como documentos y usa /carpeta <nombre> para organizar.');
});

// Lanzar servidor Express
const PORT = process.env.PORT || 3000;
app.listen(PORT, async () => {
    console.log(`Servidor escuchando en puerto ${PORT}`);

    // Configurar webhook en Telegram
    await bot.telegram.setWebhook(WEBHOOK_URL);
    console.log(`Webhook configurado: ${WEBHOOK_URL}`);
});
