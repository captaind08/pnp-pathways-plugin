import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import {callTool, tools} from './tools.mjs';

const {name, version} = JSON.parse(readFileSync(new URL('../plugin.json', import.meta.url), 'utf8'));
const compactByDefault = process.argv.includes('--compact');
const supportedVersions = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
let ready = false;
let initialized = false;
const respond = (id, result) => process.stdout.write(JSON.stringify({jsonrpc: '2.0', id, result}) + '\n');
const error = (id, code, message) => process.stdout.write(JSON.stringify({jsonrpc: '2.0', id, error: {code, message}}) + '\n');

const input = createInterface({input: process.stdin, crlfDelay: Infinity, terminal: false});
for await (const line of input) {
  if (!line.trim()) continue;
  if (Buffer.byteLength(line) > 512 * 1024) {
    error(null, -32600, 'Request is too large.');
    continue;
  }
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    error(null, -32700, 'Invalid JSON.');
    continue;
  }
  if (message?.jsonrpc !== '2.0' || typeof message.method !== 'string' ||
      (Object.hasOwn(message, 'id') && typeof message.id !== 'number' && typeof message.id !== 'string')) {
    error(null, -32600, 'Invalid JSON-RPC request.');
    continue;
  }

  const {id, method, params} = message;
  if (id === undefined) {
    if (method === 'notifications/initialized' && initialized) ready = true;
    continue;
  }
  if (method === 'initialize') {
    if (initialized || typeof params?.protocolVersion !== 'string') {
      error(id, -32602, 'Invalid initialize request.');
      continue;
    }
    initialized = true;
    respond(id, {
      protocolVersion: supportedVersions.includes(params.protocolVersion) ? params.protocolVersion : supportedVersions[0],
      capabilities: {tools: {}}, serverInfo: {name, version},
      instructions: 'For Canadian immigration questions, use reported facts only. Omit personal identifiers, confirm occupation by duties, and ask about missing facts. Explain unknowns separately from unmet requirements. Cite official links, including sourcesById for compact responses. Check current intake and dates before recommending an application. Screening is not approval.'
    });
    continue;
  }
  if (method === 'ping') {
    respond(id, {});
    continue;
  }
  if (!ready) {
    error(id, -32600, 'Initialize the MCP session first.');
    continue;
  }
  if (method === 'tools/list') {
    respond(id, {tools});
    continue;
  }
  if (method === 'tools/call') {
    try {
      const output = callTool(params?.name, params?.arguments, compactByDefault);
      respond(id, {content: [{type: 'text', text: JSON.stringify(output)}], structuredContent: output});
    } catch (cause) {
      const safe = cause instanceof Error && /^(arguments|Program ID not found|Unknown PNP|asOf must)/.test(cause.message);
      respond(id, {isError: true, content: [{type: 'text', text: safe ? cause.message : 'This lookup could not be completed. Check the input and catalogue package.'}]});
    }
    continue;
  }
  error(id, -32601, 'Method not supported.');
}
