# PNP Pathways for agents

Find Canadian immigration programs, get official requirements and application instructions, and screen an applicant’s facts with the same evaluator as [PNP Pathways](https://pnp.immai.dev/).

The first release bundles 156 records from website catalogue `2026-12-23.1`. It covers the 11 Provincial Nominee Program jurisdictions, Quebec’s separate economic immigration system, and the Atlantic Immigration Program in all four participating provinces. It explains that Nunavut has no PNP. All three tools report the bundled catalogue version. Dates and source links help you confirm current conditions.

## Install in Codex

Requires Node.js 22.18 or later and a [Codex release with plugin marketplace support](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli).

```text
codex plugin marketplace add captaind08/pnp-pathways-plugin --ref v1.0.0
codex plugin add pnp-pathways@pnp-pathways-marketplace
```

Start a new Codex session and ask it to use PNP Pathways. For a downloaded copy, use the extracted repository path in the first command instead of the GitHub repository and ref.

Other agents that support local MCP servers can launch `node /absolute/path/to/plugins/pnp-pathways/server/mcp.mjs` using the stdio transport. Browser-only ChatGPT cannot start that local process.

## Try it

| Ask the agent | What the plugin provides |
|---|---|
| Find Atlantic Immigration Program pathways. | Four provincial listings with stable IDs, availability and official links. |
| How does a designated employer apply for AIP endorsement in PEI? | The endorsement steps, current catalogue deadline wording, documents, fees and source links. |
| Screen a Nova Scotia AIP applicant with a NOC 62020 offer. | The occupation restriction, what else is unknown and the applicable source. |

| Tool | Purpose |
|---|---|
| `pnp_find_programs` | Search by destination, system or category. Include historical or unavailable programs explicitly. |
| `pnp_program_details` | Get criteria, exceptions, documents, fees and official application steps for one program. |
| `pnp_screen_applicant` | Get a shortlist or screen one program against a supplied profile. There is a finding and evidence for each criterion when screening a specific ID. |

## Applicant information

The plugin uses standard input and output. It does not transmit, log or save profiles. Share only facts needed for the screening. The agent’s host may retain your chat or tool activity under its own settings. Screening uses a dated snapshot and does not establish official approval. Follow the exact official application and invitation instructions.

## Refresh and test

To refresh the data, run the export against the exact Git commit of a verified website release:

```text
node scripts/export-catalogue.mjs /path/to/website-checkout FULL_RELEASE_COMMIT_SHA
npm test
```

The export copies the screening engine and its dependencies directly from that commit. It writes the catalogue, release provenance, and official source register. Compare and review the exported changes before assigning a new plugin release version. Update this README’s catalogue statement when the snapshot changes.
