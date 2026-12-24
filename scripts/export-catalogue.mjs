import {execFileSync} from 'node:child_process';
import {mkdirSync, writeFileSync} from 'node:fs';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const [checkoutArg, commitSha] = process.argv.slice(2);
if (!checkoutArg || !/^[a-f0-9]{40}$/.test(commitSha ?? '')) {
  throw new Error('Usage: node scripts/export-catalogue.mjs <website-git-checkout> <full-released-commit-sha>');
}

const checkout = resolve(checkoutArg);
const destination = fileURLToPath(new URL('../plugins/pnp-pathways/server/website/', import.meta.url));
const get = (name) => execFileSync('git', ['-C', checkout, 'show', `${commitSha}:src/lib/${name}`], {
  encoding: 'utf8',
  maxBuffer: 12 * 1024 * 1024
});
const files = new Map();
function addModule(name) {
  if (files.has(name)) return;
  if (!/^[a-z0-9-]+\.ts$/.test(name)) throw new Error(`Unexpected evaluator import: ${name}`);
  const source = get(name);
  files.set(name, source);
  for (const line of source.split('\n')) {
    const ref = /^(?:import|export)\s.+?\sfrom\s+['"]([^'"]+)['"]/.exec(line)?.[1];
    if (!ref) continue;
    if (!ref.startsWith('./')) throw new Error(`External evaluator import: ${ref}`);
    addModule(ref.slice(2));
  }
}
addModule('screening.ts');
addModule('rule-prompts.ts');

const catalogue = JSON.parse(get('catalogue.json'));
const sources = JSON.parse(get('source-register.json'));
const versionSource = files.get('research-version.ts');
const version = /CATALOGUE_VERSION\s*=\s*['"]([^'"]+)['"]/.exec(versionSource)?.[1];
const recentUpdatesCheckedAt = /CATALOGUE_UPDATE_REVIEW\s*=\s*['"]([^'"]+)['"]/.exec(versionSource)?.[1];
if (catalogue.version !== version || !recentUpdatesCheckedAt) throw new Error('Catalogue and evaluator versions do not match.');
const ids = new Set(sources.map(source => source.id));
for (const program of catalogue.programmes) {
  for (const match of JSON.stringify(program).matchAll(/"sourceId":"([^"]+)"/g)) {
    if (!ids.has(match[1])) throw new Error(`Missing source for ${program.id}: ${match[1]}`);
  }
}
if (sources.some(source => {
  const url = new URL(source.url);
  return url.protocol !== 'https:' || url.username || url.password;
})) throw new Error('The export contains an unexpected source URL.');

mkdirSync(destination, {recursive: true});
for (const [name, source] of files) writeFileSync(join(destination, name), source);
const save = (name, value) => writeFileSync(join(destination, name), JSON.stringify(value) + '\n');
save('catalogue.json', catalogue);
save('source-register.json', sources);
save('release.json', {website: 'https://pnp.immai.dev/', commitSha, catalogueVersion: version, recentUpdatesCheckedAt});
console.log(`Exported ${catalogue.programmes.length} records and ${files.size} website modules from ${version}.`);
