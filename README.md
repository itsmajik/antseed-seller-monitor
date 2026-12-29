# Antseed Seller Monitor

**[Open the dashboard](https://itsmajik.github.io/antseed-seller-monitor/)** · [Report an issue](https://github.com/itsmajik/antseed-seller-monitor/issues)

Is your seller visible? Which models earned the most? How do your prices compare? Look up a public Antseed seller without a login, wallet connection or inference request.

![Seller Monitor demo with model volume, request health and price comparison](preview.png)

## First look

1. Select **Find seller** and enter a seller name or public address. Check the address because names can repeat. The initial Northstar AI dashboard is fictional.
2. Switch between the last **24 hours**, **7 days** and **30 days**. View gross settlements in USDC, model volume and reported requests. The chain can settle later than the request.
3. Filter the pricing table by model. Compare input, cached input or output against the marketplace median and download the filtered CSV.
4. Save the seller link with the chain icon. The fragment contains the public seller address. Shared links never include imported logs.

## What the numbers mean

- **Listed** means a recent Antscan catalog contains an offer. **Not listed** requires a complete catalog. **Unknown** covers stale data, API errors and inconclusive searches. This is a discovery check. It cannot prove a model will answer or measure uptime. Open tabs refresh every five minutes while visible. Antscan can update more slowly.
- **Settled volume** uses indexed settlement time and converts micro-USDC to USDC. It is gross volume before fees, upstream charges and hosting. Per-model attribution may be incomplete. The settled request count can differ from private request logs.
- **Trust** is Antscan's estimate. Buyers independently calculate their [trust scores](https://antseed.com/docs/reputation/). Trust, listings and prices are current snapshots regardless of the volume window.
- **Comparison** uses exact model IDs and the median of positive prices for each other seller, then the median across those sellers. The count includes free offers. A dash means there is no comparable rate. The [public Antscan API](https://antscan.co/api-docs) can return a partial market. This tool requests up to 5,000 offers.

## Private request health

On the machine running Antseed, export logs to a private directory outside the repository as the seller user.

```sh
umask 077
antseed seller logs --since 720h --limit 200 --json > requests.json
```

If the returned page contains a nonempty `next` cursor, repeat with `--cursor` and that value, saving a different file for each page. Transfer them privately to your device. Choose the correct seller, click **Import logs** and select all pages together (12 MiB combined). Entries with the same event ID count once. Only selected records within the time window contribute. HTTP 400 and above, missing or zero status with an error, and explicit error entries count as failures.

The app reads JSON locally and keeps the summary data in memory until cleared, reloaded or switched to another seller. It does not send log records to Antscan. Antscan receives public seller lookups. Keep logs, credentials and wallet files out of the repository and issue tracker. You can also use a reviewed local copy of the dashboard.

## Telegram listing alerts

GitHub Pages hosts the interface. An optional standalone watcher runs on a trusted, always-on computer with Node.js 20+. It needs only `watch.mjs` and `metrics.js`. First check the public address without credentials or messages.

```sh
node watch.mjs 0xYOUR_SELLER_ADDRESS --once
```

For notifications, create a bot with [BotFather](https://t.me/BotFather), start a chat with the bot and obtain the destination chat ID. Provide `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` through your private environment or secret manager. Keep them out of source files, command history and Pages. Start the watcher with the public address.

```sh
node watch.mjs 0xYOUR_SELLER_ADDRESS
```

Every five minutes it checks the public catalog. After two distinct complete snapshots without the seller, it sends a Telegram message with a public dashboard link. It sends a recovery message on reappearance. Repeated polls, stale snapshots and API failures do not count as absences. State lives in memory and resets on restart. There are no notifications when the watcher is stopped. For low balances, upstream errors or model failures, use [Antseed's built-in alerts](https://antseed.com/docs/provide/monitoring/).

## Development

Open `index.html` in a browser or serve the project directory with a local static server. Run `node --test metrics.test.mjs` for offline tests. No build step, dependencies or private API keys are needed for the dashboard.

Independent community tool, unaffiliated with Antseed or Antscan. If this saves you time, consider starring the repository.
