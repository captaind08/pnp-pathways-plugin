import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {mkdtempSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const repoRoot = fileURLToPath(new URL('../', import.meta.url));
const testHome = mkdtempSync(join(repoRoot, '.codex-test-'));
const marketplace = 'pnp-pathways-marketplace';
const env = {...process.env, CODEX_HOME: testHome};
const invoke = (...args) => {
  const child = spawnSync('codex', args, {cwd: testHome, env, encoding: 'utf8', windowsHide: true, timeout: 30000});
  assert.equal(child.status, 0, child.stderr || child.error?.message);
  return JSON.parse(child.stdout);
};
const installRoot = process.argv[2] ?? repoRoot;
invoke('plugin', 'marketplace', 'add', installRoot, '--json');
const install = invoke('plugin', 'add', `pnp-pathways@${marketplace}`, '--json');
assert.equal(install.version, JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8')).version);
const listed = invoke('plugin', 'list', '--marketplace', marketplace, '--json');
assert.ok(listed.installed.some(plugin => plugin.pluginId === install.pluginId && plugin.enabled));

const child = spawn('codex', ['app-server', '--listen', 'stdio://'], {cwd: testHome, env, windowsHide: true});
const requests = new Map();
let id = 0;
const timer = setTimeout(() => child.kill(), 35000);
const stdin = (msg) => child.stdin.write(JSON.stringify(msg) + '\n');
const call = (method, params) => new Promise((resolve, reject) => {
  requests.set(++id, {resolve, reject});
  stdin({id, method, params});
});
const close = (reason) => {
  for (const {reject} of requests.values()) reject(reason);
  requests.clear();
};
child.on('error', close);
child.on('exit', () => close(new Error('Codex app server closed before finishing the checks.')));
child.stderr.resume();
createInterface({input: child.stdout}).on('line', line => {
  const reply = JSON.parse(line);
  const pending = requests.get(reply.id);
  if (!pending) return;
  requests.delete(reply.id);
  if (reply.error) pending.reject(new Error(reply.error.message));
  else pending.resolve(reply.result);
});

try {
  await call('initialize', {clientInfo: {name: 'pnp-preview-install-test', version: '1.0.0'}});
  stdin({method: 'initialized'});
  const {thread} = await call('thread/start', {cwd: testHome, ephemeral: true});
  const found = await call('mcpServerStatus/list', {threadId: thread.id, serverName: 'pnp-pathways', detail: 'toolsAndAuthOnly'});
  const server = found.data.find(entry => entry.pluginId === install.pluginId);
  assert.ok(server, 'The installed server must be present.');
  assert.ok(Object.keys(server.tools).includes('pnp_find_programs'), server.toolsError || 'No tools advertised.');
  async function run(tool, args) {
    const reply = await call('mcpServer/tool/call', {threadId: thread.id, server: server.name, tool, arguments: args});
    assert.notEqual(reply.isError, true, reply.content?.[0]?.text);
    return reply.structuredContent ?? JSON.parse(reply.content[0].text);
  }
  const match = await run('pnp_find_programs', {system: 'AIP'});
  const details = await run('pnp_program_details', {programId: 'pe-atlantic-immigration'});
  const result = await run('pnp_screen_applicant', {
    programId: 'ns-atlantic-immigration', asOf: '2026-12-23', answers: {facts: {offerNoc: '62020'}}
  });
  assert.equal(match.total, 4);
  assert.match(details.intakeNote, /15 calendar days/);
  assert.equal(result.status, 'Requirements not met');
  console.log(JSON.stringify({
    installed: install.pluginId, version: install.version,
    tools: Object.keys(server.tools), aipCount: match.total, peiDeadlineChecked: true,
    novaScotiaScreening: result.status
  }, null, 2));
} finally {
  clearTimeout(timer);
  child.stdin.end();
  child.kill();
}
