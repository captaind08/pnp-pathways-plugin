import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import {callTool, tools} from '../plugins/pnp-pathways/server/tools.mjs';
import {manualPrompts} from '../plugins/pnp-pathways/server/website/rule-prompts.ts';
import {screenProgram} from '../plugins/pnp-pathways/server/website/screening.ts';

const pick = (name) => JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
const catalogue = pick('../plugins/pnp-pathways/server/website/catalogue.json');
const asOf = '2026-12-23';
const pei = 'pe-atlantic-immigration';
const novaScotia = 'ns-atlantic-immigration';
const find = (args) => callTool('pnp_find_programs', args);
const detail = (programId, includeRuleInputs = false) => callTool('pnp_program_details', {programId, includeRuleInputs});
const screen = (programId, answers) => callTool('pnp_screen_applicant', {programId, answers, asOf});
const snapshot = (id) => catalogue.programmes.find(item => item.id === id);

function applicant(province = 'NS') {
  return {
    categories: ['Worker'],
    facts: {
      hasOffer: 'yes', offerProvince: province, offerNoc: '33102', offerNocConfirmed: 'yes', offerTeer: '3',
      offerHours: '30', offerSeasonal: 'no', offerPermanent: 'yes', offerQualified: 'yes', offerAccept: 'yes',
      aipDesignated: 'yes', offerMajorityOwned: 'no', offerSector: 'health', location: 'outside',
      nsWorkArrangement: 'commercial', nsParticipationBar: 'no', familySize: '1', settlementFunds: '3815',
      fundsAccessible: 'yes', workHistoryComplete: 'yes', educationComplete: 'yes', aipGraduate: 'no'
    },
    workHistory: [{
      id: 'work', start: '2024-01-01', end: '2025-02-01', province: 'outside', noc: '33102', nocConfirmed: 'yes',
      duties: 'Provided bedside care and helped patients with activities of daily living.', hours: '30',
      employer: 'Employer A', paid: 'yes', authorized: '', selfEmployed: 'no', student: 'no'
    }],
    educationHistory: [{
      id: 'study', province: 'PE', institution: 'Example college', credential: 'Diploma', level: '3',
      months: '24', start: '2023-01-01', end: '2025-01-01', completed: 'yes', fullTime: 'yes'
    }],
    english: {
      test: 'IELTS General Training', date: '2026-01-01', issuedDate: '2026-01-10', scaleConfirmed: true,
      listening: '5', reading: '5', writing: '5', speaking: '5'
    },
    confirmations: {}
  };
}

test('lookup exposes four AIP programmes and keeps Quebec and Nunavut distinct', () => {
  const aip = find({system: 'AIP'});
  assert.deepEqual(aip.items.map(item => item.province).sort(), ['NB', 'NL', 'NS', 'PE']);
  assert.equal(aip.catalogueVersion, catalogue.version);
  assert.equal(find({province: 'QC', system: 'PNP'}).total, 0);
  assert.equal(find({province: 'NU'}).total, 0);
  assert.match(find({province: 'NU'}).destinationNote.text, /no Provincial Nominee Program/);
  assert.equal(find({query: 'experienced travailleurs', limit: 1}).total, 0);
  assert.ok(find({query: 'quebec', limit: 1}).total > 0);
  assert.equal(find({query: 'qc-peq-worker'}).total, 0);
  assert.equal(find({query: 'qc-peq-worker', includeUnavailable: true}).items[0].intake, 'Closed');
  assert.notEqual(find({system: 'AIP', limit: 1}).items[0].id, find({system: 'AIP', limit: 1, offset: 1}).items[0].id);
});

test('PEI AIP details show dates, fees, documents and source links', () => {
  const p = detail(pei, true);
  assert.match(p.intakeNote, /15 calendar days/);
  assert.ok(p.intakeSources.some(source => source.url.includes('princeedwardisland.ca')));
  assert.ok(p.applicationSteps.length && p.documents.length && p.fees.length && p.exceptions.length);
  assert.ok(p.requirements.every(criterion => criterion.sources.length && criterion.ruleInputs));
  assert.ok(detail(pei).requirements.every(criterion => criterion.ruleInputs === undefined));
});

test('qualification, known failure and missing facts match website findings', () => {
  const a = applicant();
  for (const c of snapshot(novaScotia).criteria) {
    for (const prompt of manualPrompts(c.rule, asOf, a)) a.confirmations[prompt.key] = 'met';
  }
  const knownFailure = {...a, facts: {...a.facts, offerNoc: '62020', offerTeer: '2'}};
  for (const [answers, expected] of [[a, 'Potential pathway'], [knownFailure, 'Requirements not met'], [{}, 'More information needed']]) {
    const result = screen(novaScotia, answers);
    const site = screenProgram(snapshot(novaScotia), answers, asOf);
    assert.equal(result.status, expected);
    assert.equal(result.intake, 'Invitation only');
    assert.equal(result.assessmentDate, asOf);
    assert.deepEqual(result.findings.map(f => [f.id, f.finding, f.reason]), site.findings.map(f => [f.id, f.finding, f.reason]));
    assert.ok(result.findings.every(f => f.sources.length > 0));
  }
  assert.equal(screen('qc-peq-worker', {}).status, 'Not currently available');
  assert.equal(callTool('pnp_screen_applicant', {system: 'AIP', province: 'PE', answers: {}, asOf}).total, 1);
  assert.equal(callTool('pnp_screen_applicant', {province: 'NU', answers: {}, asOf}).total, 0);
});

test('reported NOC and hours fill the same fields as the website form', () => {
  const answers = applicant('PE');
  const populated = {...answers, facts: {...answers.facts, offerFullTime: 'yes'}};
  const website = screenProgram(snapshot(pei), populated, asOf);
  delete answers.facts.offerTeer;
  const result = screen(pei, answers);
  assert.deepEqual(result.findings.map(f => [f.id, f.finding, f.reason]), website.findings.map(f => [f.id, f.finding, f.reason]));
});

test('Atlantic graduate exemption passes at 16 months and fails at 15', () => {
  const a = applicant('PE');
  a.workHistory = [];
  Object.assign(a.facts, {
    aipGraduate: 'yes', aipRecognized: 'yes', aipGraduateProvince: 'PE', aipGraduateResidence: '16',
    aipStudyPermit: 'yes', aipLanguageMajority: 'no', aipDistanceMajority: 'no', aipReturnScholarship: 'no'
  });
  const experience = () => screen(pei, a).findings.find(result => result.label.includes('Atlantic graduate exemption')).finding;
  assert.equal(experience(), 'met');
  a.facts.aipGraduateResidence = '15';
  assert.equal(experience(), 'unmet');
  delete a.facts.aipGraduateResidence;
  assert.equal(experience(), 'unknown');
});

test('invalid input is rejected and incomplete records produce unknowns', () => {
  assert.throws(() => screen(novaScotia, {facts: {offerHours: 30}}), /valid string/);
  assert.throws(() => callTool('pnp_screen_applicant', {asOf: '2026-02-30', answers: {}}), /valid YYYY-MM-DD/);
  assert.throws(() => detail('does-not-exist'), /Program ID not found/);
  assert.throws(() => callTool('pnp_screen_applicant', {programId: pei, province: 'ON', answers: {}}), /conflicts with the selected program/);
  assert.equal(screen(novaScotia, {workHistory: [{}], educationHistory: [{}]}).status, 'More information needed');
});

test('the installed MCP command offers all tools over stdio', () => {
  const manifest = pick('../plugins/pnp-pathways/mcp.json');
  const root = fileURLToPath(new URL('../plugins/pnp-pathways', import.meta.url));
  const request = (id, method, params) => ({jsonrpc: '2.0', id, method, params});
  const input = [
    request(1, 'initialize', {protocolVersion: '2025-11-25', capabilities: {}, clientInfo: {name: 'test', version: '1.0.0'}}),
    request(undefined, 'notifications/initialized'),
    request(2, 'tools/list'),
    request(3, 'tools/call', {name: 'pnp_find_programs', arguments: {system: 'AIP'}}),
    request(4, 'tools/call', {name: 'pnp_program_details', arguments: {programId: pei}}),
    request(5, 'tools/call', {name: 'pnp_screen_applicant', arguments: {answers: {}, programId: novaScotia, asOf}}),
    request(6, 'tools/call', {name: 'pnp_program_details', arguments: {programId: 'bad'}})
  ].map(x => JSON.stringify(x)).join('\n') + '\n';
  const server = manifest.mcpServers['pnp-pathways'];
  const args = server.args.map(arg => arg.replace('${PLUGIN_ROOT}', root));
  const child = spawnSync(process.execPath, args, {input, encoding: 'utf8', timeout: 10000});
  assert.equal(child.status, 0, child.stderr);
  assert.equal(child.stderr, '');
  const output = child.stdout.trim().split('\n').map(line => JSON.parse(line));
  assert.equal(output.length, 6);
  assert.equal(output[0].result.protocolVersion, '2025-11-25');
  assert.deepEqual(output[1].result.tools.map(tool => tool.name), tools.map(tool => tool.name));
  assert.equal(output[2].result.structuredContent.total, 4);
  assert.match(output[3].result.structuredContent.intakeNote, /15 calendar days/);
  assert.equal(output[4].result.structuredContent.status, 'More information needed');
  assert.equal(output[5].result.isError, true);
});
