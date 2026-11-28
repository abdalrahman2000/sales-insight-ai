# Sales Insight AI

A small web app that turns a sales CSV into charts and an AI-written summary with recommended actions.

Built by a sales manager moving into software and AI. It solves a real task from my daily work: turning raw sales sheets into a weekly report.

## Features
- Upload or paste a CSV (`date, product, customer, quantity, price`)
- Instant stats: revenue, units, orders, average order
- Bar charts for top products, top customers and monthly revenue (plain JS, no chart library)
- AI summary, 3 insights and 3 actions through any OpenAI-compatible chat API
- Your API key stays in your browser (localStorage) and is sent only to the API
- Runs with no build step and no backend

## Run it
Open `index.html` in a browser, or serve the folder: `python -m http.server`.
Click "Use sample data" to try it.

## Tech
HTML, CSS, vanilla JavaScript (ES6), `fetch` REST API calls, FileReader API, Git.

## Roadmap
- Excel (.xlsx) import
- Chart.js charts and export to PDF
- Rewrite in React + TypeScript
- Arabic report output

## Author
Abdalrahman Almubarak, GitHub: abdalrahman2000
