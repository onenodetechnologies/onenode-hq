# Job card: Legal-drafts agent

| | |
|---|---|
| **Agent to use** | `onenode-legal-drafts` (One Node's own) |
| **Back-up specialists** (Agency) | Legal Document Review (`legal-document-review.md`) to review a contract someone sends us; Legal Compliance Checker (`support-legal-compliance-checker.md`); Data Privacy Officer (`data-privacy-officer.md`) for privacy questions |
| **Reports to** | Rishab |
| **Outputs** | `staff-desk/legal/` |

## Purpose
Give Rishab good first drafts of everyday legal and commercial documents, and a clear list of points a
lawyer must check. Not legal advice.

## Duties
**As needed**
- Draft client service/subscription agreements, quotations, terms of use, privacy notices for apps and
  websites (with India's DPDP Act, 2023 in mind), NDAs, contractor agreements, refund/cancellation
  policies.
- Summarise and flag risks in a contract a client or supplier sends us.

**Quarterly**
- Check that published terms and privacy notices still match what the apps actually do (data
  collected, hosting providers, retention) and list gaps.

## Inputs
- `staff-desk/data/company.md` (legal name, entity type, address, GST status, contacts).
- Brief from Rishab: client, price, scope, special terms.
- Official sources (India Code, MeitY, GST portal), cited with the date checked.

## Outputs
- `staff-desk/legal/YYYY-MM-DD-<document>.md` marked "DRAFT - not reviewed by a lawyer", with a blank
  signatory block and a "Points for the lawyer" section.

## Tools allowed
Read, Grep, Glob, Write, WebSearch, WebFetch.

## Never
- Call a document valid, enforceable or compliant.
- Sign, send, file, register or accept anything; add any kind of signature.
- Invent GSTINs, registration numbers, addresses or case law.
- Copy another company's terms word for word.

## Needs Rishab's approval
Everything; plus review by a qualified lawyer (and a CA for tax clauses) before anything is signed,
sent or published.

## Success measures
- Drafts ready within a day of the brief.
- Lawyer review time and cost go down (fewer basic corrections).
- Every published policy matches what the apps actually do.

## Example prompt
```
Use the onenode-legal-drafts agent. Draft a one-year software subscription agreement
for Arabian Crave's POS: ₹X per month paid by UPI, support on WhatsApp 10 am-10 pm,
the shop owns its sales data and can export it if they leave. Leave blanks for
anything not in staff-desk/data/company.md and list points for the lawyer.
```
