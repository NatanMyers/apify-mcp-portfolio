# One-Time Publish Checklist (~10 Minutes)

Everything in this repository is already built, unit-tested, and live-smoke-tested. Complete these four quick steps once so your portfolio runs automatically and pays out to your **Wise Personal** account:

## 1. Push This Repository to GitHub
1. Create a new empty repository on GitHub (e.g., `apify-mcp-portfolio`, Public or Private).
2. Run these two commands inside `C:\Users\Natan Myers\.gemini\antigravity\scratch\apify-mcp-portfolio`:
   ```powershell
   git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/apify-mcp-portfolio.git
   git push -u origin main
   ```
   > **Automatic Nightly Health Checks:** Once pushed, `.github/workflows/health-check.yml` automatically runs unit tests and live API smoke checks every day at 06:00 UTC and emails you only if an upstream public endpoint breaks.

## 2. Set Up Apify Creator Account & Wise Payouts
1. Sign up on [apify.com](https://apify.com) (free tier).
2. Activate the **Apify Creator Plan** ($500 free platform credits for 6 months) and complete **KYC ID verification** upfront so payouts aren't delayed.
3. In **Settings → Payouts**, connect your **Wise Personal** USD/EUR receiving details ($20 minimum payout; auto-invoiced on the 11th of each month and paid around the 21st–25th).

## 3. Connect Each Actor Subfolder from GitHub
In **Apify Console → Actors → Develop new Actor → Link Git repository**, create 3 Actors pointing to your GitHub repo (leave branch as `main`), setting **Dockerfile / Source folder** for each:
1. `actors/il-gov-tenders-mcp`
2. `actors/web-preflight-mcp`
3. `actors/public-ats-jobs-mcp`

Click **Build** on each (Apify auto-rebuilds whenever you push updates to GitHub).

## 4. Enable Pay-Per-Event Pricing & Publish to Apify Store
For each of the 3 Actors, go to **Publication → Monetization → Pay per event**, copy the exact event names and prices from that Actor's `.actor/pay_per_event.json`, and flip visibility to **Public** so it indexes in the Apify Store and exposes automatically as an **MCP tool** (and x402 agent-payable tool):

| Actor | Event 1 (`actor-start`) | Event 2 |
| --- | --- | --- |
| `il-gov-tenders-mcp` | `$0.001` | `tender-record`: `$0.002` |
| `web-preflight-mcp` | `$0.001` | `url-audited`: `$0.005` |
| `public-ats-jobs-mcp` | `$0.001` | `job-record`: `$0.001` |
