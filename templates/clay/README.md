# Clay.com Enrichment Recipes ("Run Apify Actor")

Use Clay's native **Run Apify Actor** enrichment column to screen Israeli counterparties, track EU clinical sponsors, verify AI bot/CDN traffic, and gate EUDR supplier shipments synchronously in **3–10 seconds** at **$0.002–$0.025 per verified item** (`$0` charged on misses).

> Tip: In Clay's **Input Data (JSON)** box, keep keys double-quoted (`"entityNumbers"`) and insert Clay column tokens cleanly inside quotes where string values are expected.

## 1. Israeli Company KYB & Breaching Status Enrichment (`ח.פ.`)

- **Actor:** [`nathanmyers/israel-companies-kyb-api`](https://apify.com/nathanmyers/israel-companies-kyb-api{{AFFILIATE_FPR}})
- **Input Data (JSON):**
```json
{
  "registries": ["companies"],
  "entityNumbers": ["{{ChetPeh_Number}}"],
  "includeProperManagementCert": false,
  "maxResults": 1
}
```
- **Columns to Extract:** `nameEn`, `nameHe`, `status`, `isActive`, `isViolating` (`חברה מפרה`), `city`, `incorporationDate`.

## 2. Israeli Nonprofit (Amuta) & Licensed Contractor Enrichment

- **Actor:** [`nathanmyers/israel-companies-kyb-api`](https://apify.com/nathanmyers/israel-companies-kyb-api{{AFFILIATE_FPR}})
- **Input Data (JSON):**
```json
{
  "registries": ["amutot", "contractors"],
  "entityNumbers": ["{{Entity_OR_License_Id}}"],
  "includeProperManagementCert": true,
  "maxResults": 2
}
```
- **Columns to Extract:** `properManagementStatus`, `properManagementYear`, `contractorDetails.classificationTier`, `contractorDetails.branches`.

## 3. EU CTIS Pharma Sponsor & Clinical Pipeline Enrichment

- **Actor:** [`nathanmyers/eu-ctis-clinical-trials`](https://apify.com/nathanmyers/eu-ctis-clinical-trials{{AFFILIATE_FPR}})
- **Input Data (JSON):**
```json
{
  "sponsor": "{{Company_Name}}",
  "countries": ["Germany", "France"],
  "includeFullDetails": false,
  "maxResults": 10
}
```
- **Columns to Extract:** `ctNumber`, `ctStatusLabel`, `shortTitle`, `trialPhase`, `decisionDateOverall`, `countries`. (Set `"includeFullDetails": true` when you also need US ClinicalTrials.gov `nctNumber` join keys.)

## 4. Cloud, CDN & AI Bot Verification Enrichment

- **Actor:** [`nathanmyers/cloud-ai-crawler-ip-lookup`](https://apify.com/nathanmyers/cloud-ai-crawler-ip-lookup{{AFFILIATE_FPR}})
- **Input Data (JSON):**
```json
{
  "checks": [
    {
      "ip": "{{Client_IP}}",
      "claimedBot": "{{User_Agent}}"
    }
  ]
}
```
- **Columns to Extract:** `primaryCategory`, `primaryProvider`, `isVerifiedAiCrawler`, `isCloudOrCdn`, `botVerificationStatus` (`VERIFIED`, `SPOOFED`, or `UNVERIFIABLE`).
