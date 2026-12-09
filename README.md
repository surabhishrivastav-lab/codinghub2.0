# Moneta Personal Finance Tracker

Moneta is a responsive, browser-only personal finance tracker built with HTML, CSS, and vanilla JavaScript. It has no backend, account system, or network dependency.

The interface uses a white content area, dark navy navigation, green income indicators, and red expense indicators, with layouts for mobile, tablet, and desktop.

## Run locally

1. Keep `index.html`, `styles.css`, `app.js`, `chart.umd.min.js`, `income-illustration.svg`, and `expense-illustration.svg` together in one folder.
2. Open `index.html` in a modern browser.

Chart.js 4.5.1 is bundled locally, so the charts work without a CDN or internet connection.

## Features

- Record, edit, and delete income and expense transactions.
- Review monthly totals, budget usage, category spending, and daily expense charts.
- Filter transaction history by date range, type, and category.
- View weekly and monthly reports with income, expenses, net savings, cash-flow charts, and category-wise spending.
- View local SVG illustrations for income and expense summaries.
- Download the selected report as a CSV file.
- Set a savings goal and estimate the required monthly contribution.
- Choose a display currency.

## Local data and privacy

Transactions, budgets, savings goals, and currency preferences are saved automatically in this browser's `localStorage`; use **Save data** in the top bar to save again manually. The data is not sent to a server and is not synchronized or backed up. Keep opening the same app file in the same browser profile. Clearing browser storage, using private browsing, or changing browsers/devices may remove or leave the data behind. Use **Clear local data** in the app to remove Moneta's saved information from this browser.

Reports are calculated from the locally saved transactions. CSV exports are generated in the browser and downloaded directly to the device.
