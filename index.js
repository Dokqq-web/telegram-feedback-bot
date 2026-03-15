const TelegramBot = require('node-telegram-bot-api');

const BOT_TOKEN = process.env.BOT_TOKEN;
const CURATOR_CHAT_ID = process.env.CURATOR_CHAT_ID;
const ALLOWED_CHAT_IDS = process.env.ALLOWED_CHAT_IDS;

if (!BOT_TOKEN) {
  console.error('Missing BOT_TOKEN environment variable.');
  process.exit(1);
}

if (!CURATOR_CHAT_ID) {
  console.error('Missing CURATOR_CHAT_ID environment variable.');
  process.exit(1);
}

if (!ALLOWED_CHAT_IDS) {
  console.error('Missing ALLOWED_CHAT_IDS environment variable.');
  process.exit(1);
}

const allowedChatIds = new Set(
  ALLOWED_CHAT_IDS.split(',')
    .map((id) => id.trim())
    .filter(Boolean)
);

if (allowedChatIds.size === 0) {
  console.error('ALLOWED_CHAT_IDS must contain at least one chat ID.');
  process.exit(1);
}

const bot = new TelegramBot(BOT_TOKEN, { polling: true });
const feedbackRegex = /#фидбек\b/iu;

function getDisplayName(from = {}) {
  if (from.username) {
    return `@${from.username}`;
  }

  const fullName = [from.first_name, from.last_name].filter(Boolean).join(' ').trim();
  return fullName || 'Неизвестный пользователь';
}

function getChatTitle(chat = {}) {
  if (chat.title) {
    return chat.title;
  }

  if (chat.username) {
    return `@${chat.username}`;
  }

  if (chat.type === 'private') {
    return 'Личный чат';
  }

  return 'Без названия';
}

function extractFeedbackText(messageText) {
  const match = messageText.match(feedbackRegex);
  if (!match || typeof match.index !== 'number') {
    return null;
  }

  const startIndex = match.index + match[0].length;
  return messageText.slice(startIndex).trim();
}

function buildCuratorMessage(msg, feedbackText) {
  const from = msg.from || {};
  const chat = msg.chat || {};
  const userId = from.id || 'Неизвестно';
  const chatId = chat.id || 'Неизвестно';
  const usernameLine = from.username ? `\n🔗 Username: @${from.username}` : '';

  return [
    '📩 Новый фидбек',
    '',
    `👤 От: ${getDisplayName(from)}${usernameLine}`,
    `🆔 User ID: ${userId}`,
    `💬 Чат: ${getChatTitle(chat)}`,
    `🆔 Chat ID: ${chatId}`,
    '',
    '📝 Сообщение:',
    feedbackText
  ].join('\n');
}

bot.on('message', async (msg) => {
  const chatId = String(msg.chat?.id ?? '');

  if (!allowedChatIds.has(chatId)) {
    return;
  }

  if (typeof msg.text !== 'string') {
    return;
  }

  if (!feedbackRegex.test(msg.text)) {
    return;
  }

  const feedbackText = extractFeedbackText(msg.text);

  if (!feedbackText) {
    try {
      await bot.sendMessage(msg.chat.id, 'Пожалуйста, напиши текст после #фидбек');
    } catch (error) {
      console.error('Failed to send empty-feedback warning:', error.message);
    }
    return;
  }

  try {
    const curatorMessage = buildCuratorMessage(msg, feedbackText);
    await bot.sendMessage(CURATOR_CHAT_ID, curatorMessage);
    await bot.sendMessage(msg.chat.id, 'Спасибо! Фидбек отправлен.');
  } catch (error) {
    console.error('Failed to process feedback message:', error.message);
  }
});

bot.on('polling_error', (error) => {
  console.error('Polling error:', error.message);
});

console.log('Telegram feedback bot is running in polling mode.');
