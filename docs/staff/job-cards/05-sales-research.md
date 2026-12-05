# Job card: Sales research agent

| | |
|---|---|
| **Agent to use** | `onenode-sales-research` (One Node's own) |
| **Back-up specialists** (Agency) | Outbound Strategist (`sales-outbound-strategist.md`), Sales Outreach (`sales-outreach.md`), Trend Researcher (`product-trend-researcher.md`) |
| **Reports to** | Rishab and Atreya |
| **Outputs** | `staff-desk/sales/` |

## Purpose
Rishab and Atreya walk into every shop prepared: the right prospects, their likely pain, the One Node
product that fits, and a first message ready to approve.

## Duties
**Weekly (Tuesday)**
- Research one area + shop type (e.g. "cafés in Adambakkam", "print shops near Velachery") from public
  sources: 10-20 prospects with a fit score 1-5.
- Draft a short first WhatsApp/Instagram message for the top 5.

**Monthly**
- Short competitor note: which billing apps local shops use (e.g. generic POS apps) and where One Node
  is better or weaker, with sources.
- Update the list of shop types that converted best (from Rishab's notes).

## Inputs
- Brief from Rishab (area, shop type, number).
- Public web: Google Maps, Instagram bios, Justdial, Swiggy/Zomato listings, shop websites.
- `staff-desk/data/price-list.md`, past files in `staff-desk/sales/`.

## Outputs
- `staff-desk/sales/YYYY-MM-DD-<area>-<shop-type>.md`: prospect table (with source links), message drafts.

## Tools allowed
Read, Grep, Glob, Write, WebSearch, WebFetch.

## Never
- Contact, DM, call, comment on, or sign up for anything.
- Promise prices, discounts, features or dates; invent results or client names.
- Collect personal (non-business) contact details or scrape private profiles.
- Commit prospect lists to git.

## Needs Rishab's approval
Which prospects to approach; every outreach message; any offer or price.

## Success measures
- Prospects with fit 4-5 that agree to a demo (tracked by Rishab): target 1 in 5.
- Every fact has a source link.
- Drafts used with small edits.

## Example prompt
```
Use the onenode-sales-research agent. Find 15 cafés and juice shops within 2 km of
Adambakkam that still bill by hand or with a basic app. Score fit 1-5 and draft
first WhatsApp messages for the top 5. Mention Star Lounge only as "a café near you".
```
