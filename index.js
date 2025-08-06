import { LZTApi } from '@lolzteam/sdk';
import TelegramBot from 'node-telegram-bot-api';
import dotenv from 'dotenv';
dotenv.config();

const TELEGRAM_BOT_TOKEN = process.env.BOT_TOKEN;
const LZT_API_TOKEN = process.env.LZT_TOKEN;
const COMMISSION_RATE = 0.97;
const MAX_RETRIES = 3;
const RETRY_DELAY = 2000;

console.log('Initializing services...');
const bot = new TelegramBot(TELEGRAM_BOT_TOKEN, { polling: true });
const api = new LZTApi({ token: LZT_API_TOKEN, interval_between_requests: 0 });

const categoryCache = new Map();

async function loadAndCacheCategories() {
    try {
        console.log('Loading market categories...');
        const response = await api.market.getCategories();
        let categoriesArray = Array.isArray(response) ? response : (response && Array.isArray(response.categories) ? response.categories : []);

        if (categoriesArray.length === 0) {
            console.error('!!! CRITICAL ERROR: Could not determine response structure from getCategories().');
            return;
        }

        for (const category of categoriesArray) {
            if (category && category.category_id && category.category_title) {
                categoryCache.set(category.category_id, category.category_title);
            }
        }
        
        console.log(`Caching completed. Loaded ${categoryCache.size} categories.`);
    } catch (error) {
        console.error('!!! CRITICAL ERROR: Failed to execute request for loading categories:', error.message);
    }
}

function extractIdFromUrl(url) {
    const match = url.match(/lzt\.market\/(\d+)/);
    return match ? parseInt(match[1], 10) : null;
}

async function checkItemById(itemId) {
    const itemUrl = `https://lzt.market/${itemId}/`;

    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
        try {
            const { item } = await api.market.getItem({ itemId });
            let status;
            
            switch (item.item_state) {
                case 'paid': status = 'sold'; break;
                case 'open': case 'active': status = 'for_sale'; break;
                default: status = 'deleted'; break;
            }

            const price = item.price || 0;
            const categoryId = item.category_id || 0;
            console.log(`[API OK] ID ${itemId} -> Status: ${status}`);
            return { url: itemUrl, status, price, categoryId };

        } catch (error) {
            const errorMessage = error.message || '';
            const statusCode = error.response?.status;

            if (errorMessage.includes('Запрашиваемое объявление удалено') || error.response?.data?.error_description === 'Requested item not found') {
                console.log(`[API DELETED] ID ${itemId} -> Account deleted.`);
                return { url: itemUrl, status: 'deleted', price: 0, categoryId: 0 };
            }

            if (statusCode >= 500 && attempt < MAX_RETRIES) {
                console.warn(`[API WARN] ID ${itemId} -> Server error (attempt ${attempt}/${MAX_RETRIES}). Retrying in ${RETRY_DELAY / 1000}s...`);
                await new Promise(resolve => setTimeout(resolve, RETRY_DELAY));
                continue;
            }
            
            console.error(`[API ERROR] ID ${itemId} -> Failed to check after ${attempt} attempts: ${errorMessage}`);
            return { url: itemUrl, status: 'error', price: 0, categoryId: 0 };
        }
    }
}

bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const messageText = msg.text || '';
    const urls = messageText.match(/https?:\/\/[^\s]+/g) || [];
    const itemIds = [...new Set(urls.map(extractIdFromUrl).filter(id => id !== null))];

    if (itemIds.length === 0) {
        return bot.sendMessage(chatId, 'Send me one or more lzt.market account links to check.');
    }

    if (categoryCache.size === 0) {
        await loadAndCacheCategories();
        if(categoryCache.size === 0) {
             bot.sendMessage(chatId, '⚠️ Failed to load category names. Only category numbers will be shown in the report.');
        }
    }

    bot.sendMessage(chatId, `🚀 Starting check of ${itemIds.length} accounts...`);

    const results = { sold: [], for_sale: [], deleted: [], error: [] };
    const checkedItems = await Promise.all(itemIds.map(id => checkItemById(id)));

    for (const result of checkedItems) {
        results[result.status].push(result);
    }
    
    console.log('[INFO] Check completed. Generating report...');

    results.for_sale.sort((a, b) => extractIdFromUrl(a.url) - extractIdFromUrl(b.url));

    const soldCount = results.sold.length;
    const forSaleCount = results.for_sale.length;
    const deletedCount = results.deleted.length;
    const errorCount = results.error.length;

    const totalSoldValue = results.sold.reduce((sum, acc) => sum + Number(acc.price || 0), 0);
    const totalForSaleValue = results.for_sale.reduce((sum, acc) => sum + Number(acc.price || 0), 0);

    const accountTypes = new Map();
    [...results.sold, ...results.for_sale].forEach(item => {
        if (item.categoryId > 0) {
            const categoryName = categoryCache.get(item.categoryId) || `Category #${item.categoryId}`;
            accountTypes.set(categoryName, (accountTypes.get(categoryName) || 0) + 1);
        }
    });

    const now = new Date();
    const formattedDate = now.toLocaleString('en-US', { timeZone: 'Europe/Moscow' });
    let fileContent = `Report generated with your personal bot\r\n`;
    fileContent += `===== LZT.MARKET ACCOUNTS REPORT =====\r\n`;
    fileContent += `Date created: ${formattedDate}\r\n\r\n`;

    fileContent += `📊 STATISTICS:\r\n`;
    fileContent += `Total checked: ${itemIds.length} accounts\r\n`;
    fileContent += `Sold: ${soldCount}\r\n`;
    fileContent += `For sale: ${forSaleCount}\r\n`;
    fileContent += `Deleted/closed: ${deletedCount}\r\n`;
    if (errorCount > 0) fileContent += `Check errors: ${errorCount}\r\n`;
    fileContent += `\r\n`;

    if (accountTypes.size > 0) {
        fileContent += `🎮 ACCOUNT TYPES:\r\n`;
        accountTypes.forEach((count, name) => {
            fileContent += `${name}: ${count} pcs.\r\n`;
        });
        fileContent += `\r\n`;
    }

    fileContent += `💰 FINANCIAL REPORT:\r\n`;
    fileContent += `TOTAL SALES AMOUNT (with 3% market commission): ${(totalSoldValue * COMMISSION_RATE).toFixed(2)} rub.\r\n`;
    fileContent += `TOTAL UNSOLD AMOUNT (with 3% market commission): ${(totalForSaleValue * COMMISSION_RATE).toFixed(2)} rub.\r\n\r\n`;
    fileContent += `==================================================\r\n\r\n`;

    if (results.for_sale.length > 0) {
        fileContent += `🛒 UNSOLD ACCOUNTS:\r\n`;
        results.for_sale.forEach(acc => fileContent += `${acc.url}\r\n`);
        fileContent += `\r\n`;
    }
    
    if (results.sold.length > 0) {
        fileContent += `💰 SOLD ACCOUNTS (price with commission):\r\n`;
        results.sold.forEach(acc => fileContent += `${acc.url} - ${(Number(acc.price || 0) * COMMISSION_RATE).toFixed(2)} rub.\r\n`);
        fileContent += `\r\n`;
    }

    if (deletedCount > 0) {
        fileContent += `🗑️ DELETED ACCOUNTS:\r\n`;
        results.deleted.forEach(acc => fileContent += `${acc.url}\r\n`);
        fileContent += `\r\n`;
    }
    
    if (errorCount > 0) {
        fileContent += `⚠️ ACCOUNTS WITH CHECK ERRORS:\r\n`;
        results.error.forEach(acc => fileContent += `${acc.url}\r\n`);
    }

    let caption = `📊 **Account check results**\n\n`;
    caption += `✅ Sold: ${soldCount} pcs. for **${(totalSoldValue * COMMISSION_RATE).toFixed(2)} rub.**\n`;
    caption += `⏳ For sale: ${forSaleCount} pcs. for **${(totalForSaleValue * COMMISSION_RATE).toFixed(2)} rub.**\n`;
    caption += `🗑️ Deleted: ${deletedCount} pcs.\n`;
    if (errorCount > 0) {
        caption += `⚠️ Errors: ${errorCount} pcs.\n`;
    }
    caption += `\n📋 Total processed: ${itemIds.length} of ${itemIds.length}`;

    const fileBuffer = Buffer.from(fileContent, 'utf-8');
    const fileName = `lzt_report_${now.toISOString().split('T')[0]}.txt`;

    bot.sendDocument(chatId, fileBuffer, {
        caption: caption,
        parse_mode: 'Markdown',
    }, {
        filename: fileName,
        contentType: 'text/plain',
    });
});

loadAndCacheCategories().then(() => {
    console.log('Bot is ready to receive messages.');
});

