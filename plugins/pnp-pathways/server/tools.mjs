import {readFileSync} from 'node:fs';
import {CATALOGUE_VERSION, screenCatalogue, screenProgram, validDate} from './website/screening.ts';
import {manualPrompts} from './website/rule-prompts.ts';
import {noc2021Teer} from './website/noc-2021.ts';

const read = (name) => JSON.parse(readFileSync(new URL(`./website/${name}.json`, import.meta.url), 'utf8'));
const catalogue = read('catalogue');
const release = read('release');
const sources = new Map(read('source-register').map(source => [source.id, source]));
const programs = new Map(catalogue.programmes.map(program => [program.id, program]));
if (catalogue.version !== CATALOGUE_VERSION || release.catalogueVersion !== CATALOGUE_VERSION) {
  throw new Error('The bundled immigration catalogue and evaluator have different versions.');
}

const destinations = {
  AB: 'Alberta', BC: 'British Columbia', MB: 'Manitoba', NB: 'New Brunswick',
  NL: 'Newfoundland and Labrador', NS: 'Nova Scotia', NT: 'Northwest Territories',
  NU: 'Nunavut', ON: 'Ontario', PE: 'Prince Edward Island', QC: 'Quebec', SK: 'Saskatchewan', YT: 'Yukon'
};
const systems = ['PNP', 'AIP', 'Quebec'];
const categories = ['Worker', 'Graduate', 'Business'];
const supportedIntake = new Set(['Open', 'Invitation only']);
const federalDirectory = 'https://www.canada.ca/en/immigration-refugees-citizenship/services/immigrate-canada/provincial-nominees/non-express-entry/eligibility.html';
const object = (properties, required = []) => ({type: 'object', properties, required, additionalProperties: false});
const text = {type: 'string'};
const yesNo = {type: 'boolean'};
const province = {type: 'string', enum: Object.keys(destinations)};
const category = {type: 'string', enum: categories};
const system = {type: 'string', enum: systems};
const listingLimit = {type: 'integer', minimum: 1, maximum: 50};
const listingOffset = {type: 'integer', minimum: 0};
const strings = {type: 'object', additionalProperties: text};
const evidenceAnswers = {type: 'object', additionalProperties: {type: 'string', enum: ['met', 'unmet', 'unknown']}};
const language = object({
  test: text, date: text, issuedDate: text, listening: text, reading: text, writing: text, speaking: text,
  rawListening: text, rawReading: text, rawWriting: text, rawSpeaking: text, scaleConfirmed: yesNo
});
const answerSchema = object({
  categories: {type: 'array', items: category},
  destinations: {type: 'array', items: province},
  facts: strings,
  workHistory: {type: 'array', items: strings},
  educationHistory: {type: 'array', items: strings},
  english: language,
  french: language,
  confirmations: evidenceAnswers
});
const tools = [
  {
    name: 'pnp_find_programs',
    description: 'Find pathways in the bundled Canadian catalogue and return stable IDs. Include unavailable records only when historical, paused, or unverified entries are relevant.',
    inputSchema: object({province, system, category, query: text, includeUnavailable: yesNo, limit: listingLimit, offset: listingOffset})
  },
  {
    name: 'pnp_program_details',
    description: 'Read the eligibility, exceptions, intake, application steps, documents, fees, deadlines, and official evidence for one stable program ID. Optionally include the website rule input keys.',
    inputSchema: object({programId: text, includeRuleInputs: yesNo}, ['programId'])
  },
  {
    name: 'pnp_screen_applicant',
    description: 'Screen minimum requirements using only supplied facts. Use programId for detailed findings, or filter a shortlist by province, system or category. Leave unknown answers blank. A possible match does not imply an invitation.',
    inputSchema: object({programId: text, province, system, category, asOf: text, answers: answerSchema, limit: listingLimit, offset: listingOffset}, ['answers'])
  }
].map(tool => ({...tool, annotations: {readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false}}));
export {tools};

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validate(value, schema, path) {
  if (schema.enum && !schema.enum.includes(value)) throw new Error(`${path} has an unsupported value.`);
  if (schema.type === 'object') {
    if (!isObject(value)) throw new Error(`${path} must be an object.`);
    for (const key of schema.required ?? []) {
      if (!Object.hasOwn(value, key)) throw new Error(`${path}.${key} is required.`);
    }
    for (const [key, entry] of Object.entries(value)) {
      if (['__proto__', 'prototype', 'constructor'].includes(key)) throw new Error(`${path} contains an unsupported key.`);
      const child = Object.hasOwn(schema.properties ?? {}, key) ? schema.properties[key] : schema.additionalProperties;
      if (!child) throw new Error(`${path} contains an unsupported key.`);
      validate(entry, child, `${path}.${Object.hasOwn(schema.properties ?? {}, key) ? key : 'entry'}`);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length > 200) throw new Error(`${path} must be an array with at most 200 items.`);
    for (const entry of value) validate(entry, schema.items, `${path} item`);
  } else if (schema.type === 'integer') {
    if (!Number.isSafeInteger(value) || value < schema.minimum || (schema.maximum !== undefined && value > schema.maximum)) {
      throw new Error(`${path} is outside the permitted integer range.`);
    }
  } else if (typeof value !== schema.type || (typeof value === 'string' && value.length > 4000)) {
    throw new Error(`${path} must be a valid ${schema.type}.`);
  }
}

function sourceLinks(evidence = []) {
  return evidence.map(({sourceId, locator}) => {
    const source = sources.get(sourceId);
    if (!source) throw new Error('An evidence entry could not be resolved.');
    return {
      sourceId, locator, url: source.url, title: source.title, retrievedAt: source.retrievedAt,
      usable: source.usable, role: source.role ?? 'Official source', modifiedAt: source.modifiedAt
    };
  });
}

const metadata = () => ({
  catalogueVersion: release.catalogueVersion, recentUpdatesCheckedAt: release.recentUpdatesCheckedAt,
  website: release.website, websiteReleaseCommit: release.commitSha
});
const programSummary = (program) => ({
  id: program.id, name: program.name, province: program.province, destination: destinations[program.province],
  system: program.system, categories: program.categories, summary: program.summary, intake: program.intake,
  checkedAt: program.checkedAt, verification: program.verification,
  programUrl: new URL(`programs/${program.id}/`, release.website).href,
  officialProgramSource: program.source
});

function destinationNote(province) {
  if (province === 'NU') return {text: 'Nunavut has no Provincial Nominee Program. The catalogue has no Nunavut pathways to screen.', source: federalDirectory};
  if (province === 'QC') return {text: 'Quebec selects economic immigrants through its own system.', source: 'https://www.quebec.ca/en/immigration'};
}

function getProgram(id) {
  const program = programs.get(id);
  if (!program) throw new Error('Program ID not found. Use pnp_find_programs to locate its exact ID.');
  return program;
}

const normalize = (value) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().trim();
function filterPrograms(args, allowUnavailable) {
  const query = normalize(args.query ?? '');
  return catalogue.programmes.filter(program =>
    (!args.province || program.province === args.province) &&
    (!args.system || program.system === args.system) &&
    (!args.category || program.categories.includes(args.category)) &&
    (allowUnavailable || supportedIntake.has(program.intake)) &&
    (!query || normalize(`${program.name} ${program.id} ${destinations[program.province]}`).includes(query))
  );
}

function paginate(items, {limit = 20, offset = 0}) {
  return {total: items.length, offset, nextOffset: offset + limit < items.length ? offset + limit : null, items: items.slice(offset, offset + limit)};
}

function findPrograms(args) {
  return {
    ...metadata(), destinationNote: destinationNote(args.province),
    ...paginate(filterPrograms(args, args.includeUnavailable === true).map(programSummary), args)
  };
}

function programDetails(args) {
  const program = getProgram(args.programId);
  const sourced = (rows) => rows.map(({text, evidence}) => ({text, sources: sourceLinks(evidence)}));
  return {
    ...metadata(), ...programSummary(program), verifiedAt: program.verifiedAt, effectiveDate: program.effectiveDate, endedAt: program.endedAt,
    intakeNote: program.intakeNote, intakeSources: sourceLinks(program.intakeEvidence),
    jobOrBusiness: program.offer, language: program.language, expressEntry: program.express, expressEntryOption: program.expressOption,
    requirements: program.criteria.map(({rule, evidence, validationReview, ...criterion}) => ({
      ...criterion, sources: sourceLinks(evidence), ruleInputs: args.includeRuleInputs ? rule : undefined,
      verificationReview: validationReview ? {...validationReview, evidence: sourceLinks(validationReview.evidence)} : undefined
    })),
    applicationSteps: sourced(program.steps), documents: sourced(program.documents), fees: sourced(program.fees),
    exceptions: sourced(program.exceptions), researchGaps: program.gaps, history: program.history, replacements: program.replacementIds
  };
}

function answersForScreening(answers) {
  // Blank optional answers stay unknown. Supply the same empty strings that the website's record editor uses for omitted fields.
  const work = {id: '', start: '', end: '', province: '', noc: '', duties: '', hours: '', employer: '', paid: '', authorized: ''};
  const study = {id: '', province: '', institution: '', credential: '', start: '', end: '', completed: ''};
  const test = {test: '', date: '', listening: '', reading: '', writing: '', speaking: ''};
  const facts = {...answers.facts};
  for (const field of ['offer', 'assessment']) {
    const derived = noc2021Teer(facts[field + 'Noc']);
    if (derived !== undefined && facts[field + 'Teer'] === undefined) facts[field + 'Teer'] = derived;
  }
  if (facts.offerFullTime === undefined && /^\d+(\.\d+)?$/.test(facts.offerHours ?? '')) {
    facts.offerFullTime = Number(facts.offerHours) >= 30 ? 'yes' : 'no';
  }
  return {
    ...answers, facts,
    workHistory: answers.workHistory?.map(entry => ({...work, ...entry})),
    educationHistory: answers.educationHistory?.map(entry => ({...study, ...entry})),
    english: answers.english ? {...test, ...answers.english} : undefined,
    french: answers.french ? {...test, ...answers.french} : undefined
  };
}

function screenApplicant(args) {
  const asOf = args.asOf ?? new Date().toISOString().slice(0, 10);
  if (!validDate(asOf)) throw new Error('asOf must use a valid YYYY-MM-DD date.');
  const answers = answersForScreening(args.answers);
  const context = {
    ...metadata(), assessmentDate: asOf,
    basis: 'Screening uses the bundled catalogue, with its published date rules. Check current official instructions for changes and for the actual deadline or invitation. A potential pathway is a screening result based on supplied facts.'
  };
  if (args.programId) {
    const program = getProgram(args.programId);
    if ((args.province && args.province !== program.province) ||
        (args.system && args.system !== program.system) ||
        (args.category && !program.categories.includes(args.category))) {
      throw new Error('arguments contains a filter that conflicts with the selected program.');
    }
    const result = screenProgram(program, answers, asOf);
    return {
      ...context, ...programSummary(program), status: result.status, intake: result.intake,
      intakeNote: program.intakeNote, intakeSources: sourceLinks(program.intakeEvidence),
      findings: result.findings.map(({rule, evidence, validationReview, ...finding}) => ({
        ...finding, sources: sourceLinks(evidence),
        evidenceQuestions: finding.finding === 'unknown' ? manualPrompts(rule, asOf, answers).filter(prompt => !['met', 'unmet'].includes(answers.confirmations?.[prompt.key])) : undefined
      })),
      missing: result.missing, researchGaps: program.gaps
    };
  }
  const possible = screenCatalogue(filterPrograms(args, false), answers, asOf);
  const shortlist = possible.filter(item => item.status !== 'Not currently available');
  return {
    ...context, destinationNote: destinationNote(args.province ?? (answers.destinations?.length === 1 ? answers.destinations[0] : undefined)),
    ...paginate(shortlist.map(item => ({
      ...programSummary(programs.get(item.programId)), status: item.status, intake: item.intake,
      requirementsToCheck: item.findings.filter(f => f.finding === 'unknown' && f.group !== 'Selection' && (!f.phase || f.phase === 'Application')).slice(0, 3).map(f => f.label),
      unmetRequirements: item.findings.filter(f => f.finding === 'unmet' && f.group !== 'Selection' && (!f.phase || f.phase === 'Application')).slice(0, 3).map(f => f.label)
    })), args),
    nextStep: 'Use pnp_screen_applicant with a program ID for complete findings, missing facts and sources.'
  };
}

const implementations = new Map([
  ['pnp_find_programs', findPrograms],
  ['pnp_program_details', programDetails],
  ['pnp_screen_applicant', screenApplicant]
]);
export function callTool(name, args = {}) {
  const spec = tools.find(tool => tool.name === name);
  if (!spec) throw new Error('Unknown PNP Pathways tool.');
  validate(args, spec.inputSchema, 'arguments');
  return implementations.get(name)(args);
}
