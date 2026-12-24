---
name: pnp-pathways
description: Find Canadian provincial nominee, Quebec and Atlantic immigration pathways, look up official requirements and how to apply, or screen supplied facts against the PNP Pathways catalogue.
---

For questions about Canadian provincial immigration, use the PNP Pathways MCP tools. Your client may add a server prefix to each tool name. The catalogue is a dated snapshot. Check current intake, deadlines and dated changes against official sources. Explain any conflict with newer instructions and leave the affected conclusion open until verified. If the tools are unavailable, say so.

1. Call `pnp_find_programs` to identify stable IDs for a destination or system. Use `AIP` for the Atlantic Immigration Program, `Quebec` for Quebec’s system, and `PNP` for provincial and territorial nominee programs. The finder omits closed, paused, superseded and unverified-intake entries by default. An invitation-only result still needs an invitation.
2. Call `pnp_program_details` for eligibility, application steps, documents, fees, exceptions and official source links. Call it with `includeRuleInputs: true` to see the underlying input keys for a screening criterion.
3. Call `pnp_screen_applicant` when the user asks about an individual. Use only relevant facts the user supplied. Ask for a small number of missing facts at a time. Omit unconfirmed facts and leave documentary confirmations blank until the applicant has actually confirmed the specific evidence. See [Screening inputs](references/screening-inputs.md).

Follow `nextOffset` until it is null before claiming a Canada-wide search is complete. When a reply contains `sourcesById`, match each source ID to that table and cite the official URL. Use `compact: false` for titles and exact locators. Never cite an unusable or discovery-only entry as proof.

Establish occupations from verified duties and the applicable NOC. A title alone is insufficient. Preserve applicable exemptions and alternate routes. For a pathway based on current employment, ask whether the applicant still holds the qualifying job and whether the employer will document and support it. If they say they have no new job offer but may already hold the job, leave `hasOffer` unset until you clarify those facts. For New Brunswick Experience, confirm employer support and the applicable NB-004 documentation.

Explain material unmet requirements and unknowns alongside any potential route. Keep application intake, invitations, endorsement or nomination, and federal permanent residence distinct. State the assessment date and catalogue version.

Do not request names, addresses, dates of birth, passport numbers, account credentials, or uploaded identity documents for screening. Use age when applicable, dates of relevant work or study, and a neutral employer alias if roles must be matched. Never submit an application or claim the screening result is a government decision.
