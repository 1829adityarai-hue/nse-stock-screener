# Closebook
Open site/index.html in a browser. Import NSE's “Full Bhavcopy and Security Deliverable data” CSV from https://www.nseindia.com/all-reports to use it immediately. Imports stay in your browser tab. On GitHub Pages the opening snapshot comes from the scheduled workflow.

## Publish
Create a GitHub repository with main as its default branch. Commit the contents of this folder, including .github/workflows/market.yml. In Settings → Pages → Build and deployment select GitHub Actions. Open Actions → Refresh NSE screener → Run workflow. The successful deployment includes the website link.

The workflow checks the NSE archive daily at 6:47 pm and 9:47 pm India time. GitHub may start a run later. Missing reports (HTTP 404) trigger a search back up to 12 calendar days, including special weekend sessions. Invalid files or server errors fail the run before deployment, preserving the previous published site. Check the trading session date on screen. If the runner cannot reach NSE, use CSV import with the official report. An initial successful run is needed to publish.

## Local refresh
Run python3 refresh.py from this folder, then reopen site/index.html. Requires Python 3.8+ and access to nsearchives.nseindia.com. No packages or market-data API key required.

The universe is the NSE EQ series, which may include ETFs. Volume is shares traded, delivery is the exchange-reported percentage, and turnover is TURNOVER_LACS divided by 100. Daily change uses CLOSE_PRICE and PREV_CLOSE. Missing delivery or change is excluded when its filter is active. Export includes every matching row.
