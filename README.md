# PNP Pathways for Claude, Gemini, Codex, OpenClaw and Hermes

Find Canadian immigration programs, get official requirements and application instructions, and screen an applicant’s facts with the same evaluator as [PNP Pathways](https://pnp.immai.dev/).

Version 1.1.0 includes 156 records from website catalogue `2026-12-23.1`, including historical programs. It covers the 11 Provincial Nominee Program jurisdictions, Quebec’s separate economic immigration system, and the Atlantic Immigration Program in all four participating provinces. It explains that Nunavut has no PNP. The catalogue is a dated snapshot. Check official links for current intake and rule changes.

## Install once

**Claude Desktop** — In Settings → Desktop app → Manage extensions → Advanced settings → Install Extension, select `pnp-pathways-1.1.0.mcpb`. Review the three read-only tools and accept if you trust the package. Claude Desktop supplies Node.js. [Desktop installation guide](https://support.claude.com/en/articles/10949351-getting-started-with-local-mcp-servers-on-claude-desktop)

**Command-line agents** — Install Node.js 22.18 or later. Extract the plugin ZIP into a folder you will keep. Open a terminal in the folder containing this README and run the command for your agent. Review its permission prompt, then start a fresh session.

| Agent | Command |
|---|---|
| [Claude Code](https://code.claude.com/docs/en/plugins/install) | `claude plugin install pnp-pathways --marketplace ./` |
| [Gemini CLI](https://geminicli.com/docs/extensions/reference/) | `gemini extensions install .` |
| [Google Antigravity CLI](https://antigravity.google/docs/plugins/) | `agy plugin install ./plugins/pnp-pathways` |
| [OpenClaw](https://docs.openclaw.ai/tools/mcp) | `openclaw mcp add pnp-pathways --command node --arg "$PWD/plugins/pnp-pathways/server/mcp.mjs" --arg=--compact` |
| [Hermes Agent](https://hermesagent.com/docs/user-guide/features/mcp) | `hermes mcp add pnp-pathways --command node --args "$PWD/plugins/pnp-pathways/server/mcp.mjs" --compact` |

For **OpenClaw or Hermes**, run the command in PowerShell, Bash or Zsh on the machine where the agent runs. If the agent runs in a container or on a server, extract the ZIP there first. Keep the folder in place. These commands connect the three tools through MCP. They do not install the optional skill instructions.

- **OpenClaw** — Check with `openclaw mcp probe pnp-pathways`. Start a fresh agent session.
- **Hermes** — Select all three tools when prompted. Check with `hermes mcp test pnp-pathways`, then start a fresh session or enter `/reload mcp`.

Both checks should list `pnp_find_programs`, `pnp_program_details` and `pnp_screen_applicant`. The agent may add a prefix to each name. For guided screening, ask the agent to read the [shared instructions](plugins/pnp-pathways/skills/pnp-pathways/SKILL.md) before using the tools.

Use Antigravity if your personal Google account is [affected by the Gemini CLI sign-in change](https://developers.google.com/gemini-code-assist/docs/deprecations/code-assist-individuals). These installers work with local clients. Pasting a link into a browser chat does not start the tools.

For [Codex](https://developers.openai.com/plugins/build/plugins#add-a-marketplace-from-the-cli), run both commands in the extracted folder.

```text
codex plugin marketplace add .
codex plugin add pnp-pathways@pnp-pathways-marketplace
```

Other agents that support local MCP servers can launch `node /absolute/path/to/plugins/pnp-pathways/server/mcp.mjs --compact` using the stdio transport.

## Try it

> Use PNP Pathways to find all four Atlantic Immigration Program pathways. Show each province and its official link.

For an assessment, try this prompt.

> Use PNP Pathways to screen me across Canada. Ask for missing facts a few at a time. Show possible programs, unmet requirements and unknowns. Explain how to apply, cite official sources and verify current intake separately.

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

The plugin runs locally without an account or API key of its own. It does not send profiles to a separate service, log them or save them. Your agent provider may process or retain chat messages and tool activity. Omit names, contact information, identifiers and documents. A possible match is preliminary. Only the responsible authorities can make immigration decisions.

## For agent developers

Read the [screening inputs](plugins/pnp-pathways/skills/pnp-pathways/references/screening-inputs.md). Follow `nextOffset` to the last page. In compact mode, each citation is an ID. Look up the URL and availability in `sourcesById`. Request `compact: false` for titles and exact locators. The default standalone server retains full citations. The Claude and Gemini installers request compact replies.

## Refresh and test

To refresh the data, run the export against the exact Git commit of a verified website release.

```text
node scripts/export-catalogue.mjs /path/to/website-checkout FULL_RELEASE_COMMIT_SHA
npm test
```

The export copies the screening engine and its dependencies directly from that commit. It writes the catalogue, release provenance, and official source register. Compare and review the exported changes before assigning a new plugin release version. Update this README’s catalogue statement when the snapshot changes.

To build the desktop installer, use a new staging directory and the [MCP bundle packager](https://github.com/modelcontextprotocol/mcpb). Only the server, catalogue, source register and manifests are packaged.

```text
node scripts/prepare-desktop.mjs ../pnp-desktop
npx --package=@anthropic-ai/mcpb@2.1.2 mcpb pack ../pnp-desktop ../pnp-pathways-1.1.0.mcpb
```
