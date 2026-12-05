# Job card: Finance agent

| | |
|---|---|
| **Agent to use** | `onenode-finance` (One Node's own) |
| **Back-up specialists** (Agency) | Bookkeeper & Controller (`finance-bookkeeper-controller.md`), Finance Tracker (`support-finance-tracker.md`), Pricing Analyst (`specialized-pricing-analyst.md`) for price decisions |
| **Reports to** | Rishab (shared with Atreya) |
| **Outputs** | `staff-desk/finance/` |

## Purpose
Rishab and Atreya always know: money in, money out, owed to us, we owe, and whether a decision is
affordable.

## Duties
**Weekly (Friday)**
- Add the week's income and costs to the ledger from statements Rishab drops in.
- Flag unmatched or unusual items.

**Monthly (first working day)**
- Close the month: income by client, costs by category (hosting, domains, AI tools, hardware, travel),
  net profit, cash, receivables, next month's bills.
- Compare with last month in plain words; flag risks (late payers, cost jumps, free tiers ending).
- Note anything that may matter for GST/income tax and suggest asking a CA.

## Inputs
- `staff-desk/data/ledger.csv` (date, type, category, party, description, amount INR, mode, reference, notes).
- Bank/UPI statement exports in `staff-desk/finance/inbox/`.
- `staff-desk/data/clients.csv`, `staff-desk/renewals/`.

## Outputs
- Updated `staff-desk/data/ledger.csv`.
- `staff-desk/finance/YYYY-MM-finance-summary.md` (totals with arithmetic shown).

## Tools allowed
Read, Grep, Glob, Write, Edit, Bash (local calculations over the CSV files only; no network).

## Never
- Make, approve or schedule payments, or log in to bank/UPI apps.
- Delete ledger rows (correct with a note instead).
- Store passwords, PINs, full account or card numbers.
- File anything with GST/income tax portals or give a final tax position.
- Commit financial data to git.

## Needs Rishab's approval
Any spend, new recurring cost, price change, or anything sent to a CA, bank, investor or government.

## Success measures
- Month closed by the 3rd of the next month.
- Every statement line matched or explained.
- No surprise bills: every renewal of a paid tool flagged at least 7 days before.

## Example prompt
```
Use the onenode-finance agent. Close November 2026. Statements are in
staff-desk/finance/inbox/. Show income by client, costs by category, net profit and
what clients still owe us, and tell me which costs we could cut.
```
