# LZT.MARKET Account Checker Bot

This Telegram bot allows you to quickly check the status of accounts on lzt.market (sold, for sale, deleted) by links using the official API through the `@lolzteam/sdk` package.

## Features
- Check lzt.market account status by links
- Get detailed report as a file
- Account for market commission (3%) in total amounts
- Cache account categories for convenience
- Automatic error handling and retry attempts on API failures

## Requirements
- Node.js v16+
- Telegram bot (create via @BotFather)
- lzt.market API token (get in profile settings on lolz.live)

## Installation
1. Clone the repository or download the source code:
   ```bash
   git clone https://github.com/kun3741/market-parser
   cd market-parser
   ```
2. Install dependencies:
   ```bash
   npm install
   ```

## Configuration
Create a `.env` file in the project root and add your tokens:
```
BOT_TOKEN=your_telegram_bot_token
LZT_TOKEN=your_lzt_market_api_token
```

## Running
```bash
node index.js
```

## Usage
1. Start the bot.
2. In Telegram, send the bot one or more lzt.market account links (each link on a separate line or separated by spaces).
3. The bot will check the statuses and send a detailed report as a text file.

## Report Example
```
===== LZT.MARKET ACCOUNTS REPORT =====
Date created: 01.01.2024, 12:00:00

📊 STATISTICS:
Total checked: 5 accounts
Sold: 2
For sale: 2
Deleted/closed: 1
Check errors: 0

🎮 ACCOUNT TYPES:
Steam: 2 pcs.
Epic Games: 2 pcs.

💰 FINANCIAL REPORT:
TOTAL SALES AMOUNT (with 3% market commission): 1940.00 rub.
TOTAL UNSOLD AMOUNT (with 3% market commission): 970.00 rub.
```

## Dependencies
- [@lolzteam/sdk](https://www.npmjs.com/package/@lolzteam/sdk)
- [node-telegram-bot-api](https://www.npmjs.com/package/node-telegram-bot-api)
- [dotenv](https://www.npmjs.com/package/dotenv)
