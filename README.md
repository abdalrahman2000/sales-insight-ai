# Sales Insight AI (محلل المبيعات الذكي)

A small web app that turns sales files into charts and an AI-written summary with recommended actions.

Built by a sales manager moving into software and AI. It solves a real task from my daily work: turning raw sales sheets into a weekly report.

## Features
- Arabic-first, RTL interface
- Upload Excel (.xlsx/.xls), Word (.docx) or CSV files, or paste CSV
- Reads real Arabic sales reports as they are: finds the header row
  (اسم العميل، الكمية، القيمة...), skips title and totals rows, picks up the
  report period (اعتباراً من ... ولغاية ...) and warehouse name automatically
- Instant stats: revenue, units, records, average
- Bar charts for top products, top customers and monthly revenue (plain JS, no chart library), months shown in Arabic
- AI summary, 3 insights and 3 actions in Arabic through any OpenAI-compatible chat API
- Your API key stays in your browser (localStorage) and is sent only to the API
- Runs with no build step and no backend

## Run it
Open `index.html` in a browser, or serve the folder: `python -m http.server`.
Click "جرّب بيانات تجريبية" to try it.

## Tech
HTML, CSS, vanilla JavaScript (ES6), SheetJS (xlsx) and mammoth.js (docx) vendored locally in vendor/,
`fetch` REST API calls, FileReader API, Git.

## Roadmap
- Chart.js charts and export to PDF
- Merge several monthly reports into one trend view
- Rewrite in React + TypeScript

## Author
Abdalrahman Almubarak, GitHub: abdalrahman2000
