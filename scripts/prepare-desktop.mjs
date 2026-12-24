import {copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {join, resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {tools} from '../plugins/pnp-pathways/server/tools.mjs';

// Claude Desktop provides its own Node runtime. Ship plain JavaScript so that
// the desktop client does not need TypeScript support or a package install.
if (!process.argv[2]) throw new Error('Supply a new staging directory.');
const out = resolve(process.argv[2]);
const root = fileURLToPath(new URL('../plugins/pnp-pathways/', import.meta.url));
const plugin = JSON.parse(readFileSync(join(root, 'plugin.json'), 'utf8'));
mkdirSync(out);
mkdirSync(join(out, 'server/website'), {recursive: true});
for (const file of ['plugin.json', 'server/website/catalogue.json', 'server/website/source-register.json', 'server/website/release.json']) {
  copyFileSync(join(root, file), join(out, file));
}
const modules = readdirSync(join(root, 'server/website')).filter(file => file.endsWith('.ts'));
for (const file of ['mcp.mjs', 'tools.mjs', ...modules.map(file => 'website/' + file)]) {
  const source = readFileSync(join(root, 'server', file), 'utf8');
  const js = file.endsWith('.ts') ? stripTypeScriptTypes(source) : source;
  writeFileSync(join(out, 'server', file.replace(/\.ts$/, '.mjs')), js.replace(/(from\s*['"]\.\/[^'"]+)\.ts(['"])/g, '$1.mjs$2'));
}
const manifest = {
  manifest_version: '0.3', name: plugin.name, display_name: 'PNP Pathways',
  version: plugin.version, description: plugin.description, homepage: plugin.homepage,
  author: {name: 'PNP Pathways'},
  server: {
    type: 'node', entry_point: 'server/mcp.mjs',
    mcp_config: {command: 'node', args: ['${__dirname}/server/mcp.mjs', '--compact']}
  },
  tools: tools.map(({name, description}) => ({name, description})),
  compatibility: {runtimes: {node: '>=20'}}
};
writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
