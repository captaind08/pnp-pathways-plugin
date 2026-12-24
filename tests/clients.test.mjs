import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {callTool, tools} from '../plugins/pnp-pathways/server/tools.mjs';

const repo = fileURLToPath(new URL('../', import.meta.url));
const json = path => JSON.parse(readFileSync(path, 'utf8'));
const plugin = join(repo, 'plugins/pnp-pathways');
const {version} = json(join(repo, 'package.json'));
const catalogue = json(join(plugin, 'server/website/catalogue.json'));
const asOf = '2026-12-23';
const screen = 'pnp_screen_applicant';
const details = 'pnp_program_details';
const ns = 'ns-atlantic-immigration';

test('compact replies preserve findings, rule inputs, application steps and source links across the catalogue', () => {
  for (const {id} of catalogue.programmes) {
    for (const [name, args] of [
      [screen, {programId: id, asOf, answers: {}}],
      [details, {programId: id, includeRuleInputs: true}]
    ]) {
      const full = callTool(name, args);
      const compact = callTool(name, {...args, compact: true});
      assert.ok(JSON.stringify(compact).length < 50000, id);
      const {sourcesById, ...body} = compact;
      // Independent projection of the complete response, including review evidence.
      const expected = JSON.stringify(full, (key, value) => {
        if (!value?.sourceId || !value.url) return value;
        const {sourceId, title, locator, ...source} = value;
        assert.deepEqual(sourcesById[sourceId], source, id);
        return sourceId;
      });
      assert.equal(JSON.stringify(body), expected, id);
    }
  }
});

test('named fields remain visible when a client removes additionalProperties', () => {
  const schema = tools.find(tool => tool.name === screen).inputSchema;
  const stripped = JSON.parse(JSON.stringify(schema, (k, v) => k === 'additionalProperties' ? undefined : v));
  const a = stripped.properties.answers.properties;
  assert.equal(a.facts.properties.offerNoc.type, 'string');
  assert.equal(a.educationHistory.items.properties.level.type, 'string');
  assert.equal(a.workHistory.items.properties.duties.type, 'string');
  assert.equal(a.evidence.items.properties.key.type, 'string');
  assert.match(a.french.description, /NCLC/);
  assert.match(a.english.description, /CLB/);
});

test('named evidence has the same meaning as a confirmed map and rejects conflicting or unsafe keys', () => {
  const run = answers => callTool(screen, {programId: ns, answers, asOf});
  const prompt = run({}).findings.flatMap(f => f.evidenceQuestions ?? [])[0];
  const key = prompt.key;
  const evidence = [{key, finding: 'unmet'}];
  const mapped = run({confirmations: {[key]: 'unmet'}});
  assert.deepEqual(run({evidence}), mapped);
  assert.notDeepEqual(mapped.findings, run({}).findings);
  assert.throws(() => run({evidence, confirmations: {}}), /one evidence format/);
  assert.throws(() => run({evidence: [...evidence, {key, finding: 'met'}]}), /unique keys/);
  assert.throws(() => run({evidence: [{key: '__proto__', finding: 'met'}]}), /unsupported key/);
  assert.throws(() => run({evidence: [{key, finding: 'guessed'}]}), /unsupported value/);
});

function exercise(config, variable, root) {
  assert.equal(config.command, 'node');
  const args = config.args.map(arg => arg.replace(variable, root));
  const requests = [
    ['initialize', {protocolVersion: '2025-06-18', capabilities: {}, clientInfo: {name: 'smoke-test', version}}],
    ['notifications/initialized'],
    ['tools/list'],
    ['tools/call', {name: 'pnp_find_programs', arguments: {system: 'AIP'}}],
    ['tools/call', {name: details, arguments: {programId: 'pe-atlantic-immigration'}}],
    ['tools/call', {name: screen, arguments: {programId: ns, asOf, answers: {facts: {offerNoc: '62020'}}}}],
    ['tools/call', {name: screen, arguments: {programId: ns, asOf, answers: {}, compact: false}}]
  ];
  const input = requests.map(([method, params], i) => JSON.stringify({
    jsonrpc: '2.0', id: i === 1 ? undefined : i, method, params
  })).join('\n') + '\n';
  if (variable === '${__dirname}') args.unshift('--no-experimental-strip-types');
  const child = spawnSync(process.execPath, args, {cwd: tmpdir(), input, encoding: 'utf8', timeout: 15000});
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr, '');
  const out = child.stdout.trim().split('\n').map(line => JSON.parse(line).result);
  assert.equal(out.length, 6);
  assert.equal(out[0].serverInfo.version, version);
  assert.deepEqual(out[1].tools.map(t => t.name), tools.map(t => t.name));
  for (const result of out.slice(2)) {
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
  }
  assert.equal(out[2].structuredContent.total, 4);
  const pe = out[3].structuredContent;
  assert.ok(pe.sourcesById[pe.applicationSteps[0].sources[0]].url.startsWith('https://'));
  assert.equal(out[4].structuredContent.status, 'Requirements not met');
  assert.equal(out[5].structuredContent.status, 'More information needed');
  assert.ok(out[5].structuredContent.findings[0].sources[0].locator);
}

test('Claude, Gemini and Antigravity launch the shared server and use the same guidance', () => {
  const entry = json(join(repo, '.claude-plugin/marketplace.json')).plugins[0];
  assert.equal(join(repo, entry.source), plugin);
  const claude = json(join(plugin, '.claude-plugin/plugin.json'));
  const gemini = json(join(repo, 'gemini-extension.json'));
  assert.equal(join(repo, gemini.contextFileName), join(plugin, 'skills/pnp-pathways/SKILL.md'));
  for (const manifest of [claude, gemini, json(join(plugin, 'plugin.json'))]) {
    assert.equal(manifest.version, version);
    assert.equal(manifest.name, entry.name);
  }
  exercise(claude.mcpServers[entry.name], '${CLAUDE_PLUGIN_ROOT}', plugin);
  exercise(gemini.mcpServers[entry.name], '${extensionPath}', repo);
  exercise(json(join(plugin, 'mcp_config.json')).mcpServers[entry.name], '${PLUGIN_ROOT}', plugin);
});

test('Claude Desktop staged bundle launches without TypeScript support', t => {
  const parent = mkdtempSync(join(tmpdir(), 'pnp desktop '));
  t.after(() => rmSync(parent, {recursive: true, force: true}));
  const stage = join(parent, 'bundle');
  const result = spawnSync(process.execPath, [join(repo, 'scripts/prepare-desktop.mjs'), stage], {encoding: 'utf8'});
  assert.equal(result.status, 0, result.stderr);
  const manifest = json(join(stage, 'manifest.json'));
  assert.equal(manifest.version, version);
  exercise(manifest.server.mcp_config, '${__dirname}', stage);
});
