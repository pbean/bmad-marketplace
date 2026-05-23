#!/usr/bin/env node
// validate-module.mjs — BMAD Module Manifest validator
//
// Implements docs/spec.md §13. Run as:
//
//   node scripts/validate-module.mjs <module-root>
//   node scripts/validate-module.mjs <module-root> --json
//
// Exits 0 on clean (warnings still printed), 1 on any error, 2 on usage error.

import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import semver from 'semver';
import { parse as parseToml } from 'smol-toml';

// ---------------------------------------------------------------------------
// Constants — refresh these as the BMAD ecosystem evolves.

const SPEC_VERSION = '1.0.0';

// Latest BMAD-METHOD release used for the W01 compatibility warning. Update
// when a new BMAD-METHOD ships so `bmad.compatibility.bmadMethod` warnings
// reflect current reality.
const LATEST_KNOWN_BMAD = '6.7.1';

// Reserved bmad.code values per spec §7.1.
const RESERVED_CODES = new Set([
  // Official BMAD modules
  'core', 'bmm', 'bmb', 'cis', 'gds', 'tea', 'wds', 'automator',
  // BMAD system directories
  '_config', '_memory', 'custom',
  // Component directory names (collide with module layout)
  'agents', 'hooks', 'config', 'commands', 'skills',
]);

// Claude Code hook event names recognized by the loader. Unknown events are
// downgraded to a warning rather than an error — Anthropic may add new events.
const KNOWN_HOOK_EVENTS = new Set([
  'SessionStart', 'SessionEnd', 'UserPromptSubmit',
  'PreToolUse', 'PostToolUse', 'Notification',
  'Stop', 'SubagentStop', 'PreCompact',
]);

// Representative official BMAD skill names (W03 collision warning). Not
// exhaustive; refresh from BMAD-METHOD/src as needed.
const KNOWN_OFFICIAL_SKILLS = new Set([
  'bmad-help', 'bmad-customize', 'bmad-shard-doc', 'bmad-index-docs',
  'bmad-distillator', 'bmad-brainstorming', 'bmad-advanced-elicitation',
  'bmad-party-mode', 'bmad-document-project',
  'bmad-agent-analyst', 'bmad-agent-architect', 'bmad-agent-dev',
  'bmad-agent-pm', 'bmad-agent-tech-writer', 'bmad-agent-ux-designer',
  'bmad-agent-builder', 'bmad-module-builder', 'bmad-workflow-builder',
  'bmad-bmb-setup',
  'bmad-create-prd', 'bmad-edit-prd', 'bmad-validate-prd',
  'bmad-create-ux-design', 'bmad-create-architecture',
  'bmad-create-epics-and-stories', 'bmad-generate-project-context',
  'bmad-create-story', 'bmad-dev-story', 'bmad-code-review',
  'bmad-checkpoint-preview', 'bmad-correct-course',
  'bmad-quick-dev', 'bmad-retrospective',
  'bmad-sprint-planning', 'bmad-sprint-status',
  'bmad-domain-research', 'bmad-market-research', 'bmad-technical-research',
  'bmad-prfaq', 'bmad-product-brief',
  'bmad-tea', 'bmad-teach-me-testing', 'bmad-check-implementation-readiness',
]);

const NAME_REGEX = /^[a-z][a-z0-9-]+$/;
const CODE_REGEX = /^[a-z][a-z0-9-]{1,31}$/;

// ---------------------------------------------------------------------------
// Reporting

class Report {
  constructor() { this.results = []; }
  pass(id, msg = '')  { this.results.push({ id, kind: 'pass',  message: msg }); }
  warn(id, msg)       { this.results.push({ id, kind: 'warn',  message: msg }); }
  error(id, msg)      { this.results.push({ id, kind: 'error', message: msg }); }
  ok() { return !this.results.some(r => r.kind === 'error'); }
}

// ---------------------------------------------------------------------------
// Helpers

// Resolve a declared relative path inside `rootAbs`. Returns the absolute
// path on success, null on path traversal or symlink-escape.
function safePathInsideRoot(rootAbs, declared) {
  if (typeof declared !== 'string' || declared === '') return null;
  if (path.isAbsolute(declared)) return null;
  if (declared.split(/[\\/]/).includes('..')) return null;
  const resolved = path.resolve(rootAbs, declared);
  if (resolved !== rootAbs && !resolved.startsWith(rootAbs + path.sep)) return null;
  if (fs.existsSync(resolved)) {
    try {
      const real = fs.realpathSync(resolved);
      const realRoot = fs.realpathSync(rootAbs);
      if (real !== realRoot && !real.startsWith(realRoot + path.sep)) return null;
    } catch { return null; }
  }
  return resolved;
}

function parseFrontmatter(content) {
  const m = content.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (!m) return null;
  try { return parseYaml(m[1]); } catch { return null; }
}

function readJsonFile(absPath) {
  return JSON.parse(fs.readFileSync(absPath, 'utf8'));
}

// ---------------------------------------------------------------------------
// Checks (each consumes ctx = { root, manifest, report } )

function checkManifestExists(ctx) {
  const p = path.join(ctx.root, '.claude-plugin', 'plugin.json');
  if (!fs.existsSync(p)) {
    ctx.report.error('C01', `missing .claude-plugin/plugin.json`);
    return false;
  }
  try {
    ctx.manifest = readJsonFile(p);
    ctx.report.pass('C01', 'manifest present and parses');
    return true;
  } catch (e) {
    ctx.report.error('C01', `plugin.json failed to parse: ${e.message}`);
    return false;
  }
}

function checkRequiredFields(ctx) {
  const m = ctx.manifest;
  const missing = [];
  if (typeof m.name !== 'string') missing.push('name');
  if (typeof m.version !== 'string') missing.push('version');
  if (typeof m.description !== 'string') missing.push('description');
  if (!m.bmad || typeof m.bmad !== 'object') {
    missing.push('bmad');
  } else {
    if (typeof m.bmad.specVersion !== 'string') missing.push('bmad.specVersion');
    if (typeof m.bmad.code !== 'string')        missing.push('bmad.code');
    if (typeof m.bmad.compatibility?.bmadMethod !== 'string') {
      missing.push('bmad.compatibility.bmadMethod');
    }
  }
  if (missing.length) {
    ctx.report.error('C02', `missing required fields: ${missing.join(', ')}`);
  } else {
    ctx.report.pass('C02', 'all required fields present');
  }
}

function checkNameRegex(ctx) {
  const name = ctx.manifest?.name;
  if (typeof name !== 'string') return;
  if (!NAME_REGEX.test(name) || name.length < 3 || name.length > 64) {
    ctx.report.error('C03', `name "${name}" must match /^[a-z][a-z0-9-]+$/ and be 3–64 chars`);
  } else {
    ctx.report.pass('C03', `name "${name}" ok`);
  }
}

function checkSemver(ctx) {
  const m = ctx.manifest;
  if (typeof m.version === 'string') {
    if (!semver.valid(m.version)) {
      ctx.report.error('C04a', `version "${m.version}" is not valid semver`);
    } else {
      ctx.report.pass('C04a', `version ${m.version} ok`);
    }
  }
  const range = m.bmad?.compatibility?.bmadMethod;
  if (typeof range === 'string') {
    if (!semver.validRange(range)) {
      ctx.report.error('C04b', `bmad.compatibility.bmadMethod "${range}" is not a valid semver range`);
    } else {
      ctx.report.pass('C04b', `bmad.compatibility.bmadMethod "${range}" ok`);
    }
  }
  const claudeRange = m.bmad?.compatibility?.claudeCode;
  if (claudeRange != null && (typeof claudeRange !== 'string' || !semver.validRange(claudeRange))) {
    ctx.report.warn('C04c', `bmad.compatibility.claudeCode is set but not a valid semver range`);
  }
}

function checkBmadCode(ctx) {
  const code = ctx.manifest?.bmad?.code;
  if (typeof code !== 'string') return;
  if (!CODE_REGEX.test(code)) {
    ctx.report.error('C05a', `bmad.code "${code}" must match /^[a-z][a-z0-9-]{1,31}$/`);
    return;
  }
  if (RESERVED_CODES.has(code)) {
    ctx.report.error('C05b', `bmad.code "${code}" is reserved (spec §7.1)`);
    return;
  }
  ctx.report.pass('C05', `bmad.code "${code}" ok`);
}

function collectDeclaredPaths(m) {
  const out = [];
  const arr = (key, val) => Array.isArray(val) && val.forEach(v => out.push({ key, val: v }));
  const str = (key, val) => typeof val === 'string' && out.push({ key, val });
  arr('skills', m.skills);
  arr('agents', m.agents);
  arr('commands', m.commands);
  str('hooks', m.hooks);
  if (typeof m.mcpServers === 'string') str('mcpServers', m.mcpServers);
  str('lspServers', m.lspServers);
  str('settings', m.settings);
  str('bmad.moduleDefinition', m.bmad?.moduleDefinition);
  str('bmad.moduleHelpCsv',    m.bmad?.moduleHelpCsv);
  arr('bmad.customize.schemas', m.bmad?.customize?.schemas);
  if (m.bmad?.docs) {
    str('bmad.docs.readme',    m.bmad.docs.readme);
    str('bmad.docs.changelog', m.bmad.docs.changelog);
    if (typeof m.bmad.docs.homepage === 'string' && !/^https?:/.test(m.bmad.docs.homepage)) {
      str('bmad.docs.homepage', m.bmad.docs.homepage);
    }
  }
  return out;
}

function checkPaths(ctx) {
  const declared = collectDeclaredPaths(ctx.manifest);
  let allOk = true;
  for (const { key, val } of declared) {
    const safe = safePathInsideRoot(ctx.root, val);
    if (safe === null) {
      ctx.report.error('C07', `${key}: "${val}" — path traversal or symlink escape`);
      allOk = false;
      continue;
    }
    if (!fs.existsSync(safe)) {
      ctx.report.error('C06', `${key}: "${val}" — does not exist`);
      allOk = false;
    }
  }
  if (allOk && declared.length) {
    ctx.report.pass('C06', `${declared.length} declared paths resolve safely`);
  }
}

function checkSkillFiles(ctx) {
  const skills = ctx.manifest?.skills;
  if (!Array.isArray(skills)) return;
  for (const rel of skills) {
    const skillDir = safePathInsideRoot(ctx.root, rel);
    if (!skillDir) continue;
    const skillMd = path.join(skillDir, 'SKILL.md');
    if (!fs.existsSync(skillMd)) {
      ctx.report.error('C08a', `skill "${rel}" missing SKILL.md`);
      continue;
    }
    const fm = parseFrontmatter(fs.readFileSync(skillMd, 'utf8'));
    if (!fm || typeof fm.name !== 'string' || typeof fm.description !== 'string') {
      ctx.report.error('C08b', `${rel}/SKILL.md missing or unparseable frontmatter with name+description`);
      continue;
    }
    const basename = path.basename(skillDir);
    if (fm.name !== basename) {
      ctx.report.error('C09', `${rel}/SKILL.md frontmatter name "${fm.name}" must equal dir basename "${basename}"`);
      continue;
    }
    ctx.report.pass('C08/C09', `skill "${rel}" frontmatter ok`);
  }
}

function checkModuleDefinition(ctx) {
  const m = ctx.manifest;
  const rel = m.bmad?.moduleDefinition;
  if (typeof rel !== 'string') return;
  const abs = safePathInsideRoot(ctx.root, rel);
  if (!abs || !fs.existsSync(abs)) return;
  let parsed;
  try { parsed = parseYaml(fs.readFileSync(abs, 'utf8')); }
  catch (e) {
    ctx.report.error('C10', `${rel} failed to parse as YAML: ${e.message}`);
    return;
  }
  if (parsed?.code !== m.bmad.code) {
    ctx.report.error('C10', `${rel}#code "${parsed?.code}" must equal bmad.code "${m.bmad.code}"`);
  } else {
    ctx.report.pass('C10', `moduleDefinition code matches bmad.code`);
  }
}

function checkSetupSkillName(ctx) {
  const v = ctx.manifest?.bmad?.setupSkill;
  if (typeof v !== 'string') return;
  if (!v.endsWith('-setup')) {
    ctx.report.error('C11', `bmad.setupSkill "${v}" must end in "-setup"`);
  } else {
    ctx.report.pass('C11', `bmad.setupSkill "${v}" ok`);
  }
}

function checkHooksFile(ctx) {
  const rel = ctx.manifest?.hooks;
  if (typeof rel !== 'string') return;
  const abs = safePathInsideRoot(ctx.root, rel);
  if (!abs || !fs.existsSync(abs)) return;
  let parsed;
  try { parsed = readJsonFile(abs); }
  catch (e) {
    ctx.report.error('C12a', `${rel} failed to parse as JSON: ${e.message}`);
    return;
  }
  if (!parsed.hooks || typeof parsed.hooks !== 'object') {
    ctx.report.error('C12b', `${rel} missing top-level "hooks" object`);
    return;
  }
  const unknownEvents = Object.keys(parsed.hooks).filter(k => !KNOWN_HOOK_EVENTS.has(k));
  if (unknownEvents.length) {
    ctx.report.warn('C12c', `${rel} declares unknown event(s): ${unknownEvents.join(', ')}`);
  } else {
    ctx.report.pass('C12', `${rel} ok`);
  }
}

function checkMcpServers(ctx) {
  const v = ctx.manifest?.mcpServers;
  if (typeof v !== 'string') return;
  const abs = safePathInsideRoot(ctx.root, v);
  if (!abs || !fs.existsSync(abs)) return;
  let parsed;
  try { parsed = readJsonFile(abs); }
  catch (e) {
    ctx.report.error('C13a', `${v} failed to parse as JSON: ${e.message}`);
    return;
  }
  const servers = parsed.mcpServers ?? parsed;
  if (typeof servers !== 'object' || servers === null) {
    ctx.report.error('C13b', `${v}: expected an object of server entries`);
    return;
  }
  let problems = 0;
  for (const [name, entry] of Object.entries(servers)) {
    if (typeof entry?.command !== 'string') {
      ctx.report.error('C13c', `${v}#${name}: missing "command"`);
      problems++;
    } else if (!Array.isArray(entry.args)) {
      ctx.report.error('C13d', `${v}#${name}: "args" must be an array`);
      problems++;
    }
  }
  if (!problems) ctx.report.pass('C13', `${v} structure ok`);
}

function checkCustomizeSchemas(ctx) {
  const schemas = ctx.manifest?.bmad?.customize?.schemas;
  if (!Array.isArray(schemas)) return;
  for (const rel of schemas) {
    const abs = safePathInsideRoot(ctx.root, rel);
    if (!abs || !fs.existsSync(abs)) continue;
    try {
      parseToml(fs.readFileSync(abs, 'utf8'));
      ctx.report.pass('C14', `${rel} parses as TOML`);
    } catch (e) {
      ctx.report.error('C14', `${rel} failed to parse as TOML: ${e.message}`);
    }
  }
}

function checkIgnoreExclusivity(ctx) {
  const hasField = ctx.manifest?.bmad?.install?.ignore != null;
  const hasFile = fs.existsSync(path.join(ctx.root, '.bmadignore'));
  if (hasField && hasFile) {
    ctx.report.error('C15', `both .bmadignore and bmad.install.ignore present — pick one`);
  } else if (hasField || hasFile) {
    ctx.report.pass('C15', `ignore declaration is unique`);
  }
}

// --- Warnings ---

function warnBmadVersion(ctx) {
  const range = ctx.manifest?.bmad?.compatibility?.bmadMethod;
  if (!range || !semver.validRange(range)) return;
  if (!semver.satisfies(LATEST_KNOWN_BMAD, range)) {
    ctx.report.warn('W01', `bmad.compatibility.bmadMethod "${range}" excludes latest known BMAD-METHOD ${LATEST_KNOWN_BMAD}`);
  }
}

function warnNamePrefix(ctx) {
  const name = ctx.manifest?.name;
  if (typeof name === 'string' && name.startsWith('bmad-')) {
    ctx.report.warn('W02', `name "${name}" uses reserved "bmad-" prefix (spec §7.2: only for verified orgs)`);
  }
}

function warnSkillNameCollisions(ctx) {
  const skills = ctx.manifest?.skills;
  if (!Array.isArray(skills)) return;
  for (const rel of skills) {
    const abs = safePathInsideRoot(ctx.root, rel);
    if (!abs) continue;
    const skillMd = path.join(abs, 'SKILL.md');
    if (!fs.existsSync(skillMd)) continue;
    const fm = parseFrontmatter(fs.readFileSync(skillMd, 'utf8'));
    if (fm?.name && KNOWN_OFFICIAL_SKILLS.has(fm.name)) {
      ctx.report.warn('W03', `skill name "${fm.name}" collides with an official BMAD skill`);
    }
  }
}

function warnLicenseSpdx(ctx) {
  const spdx = ctx.manifest?.license;
  if (typeof spdx !== 'string') return;
  const licPath = path.join(ctx.root, 'LICENSE');
  if (!fs.existsSync(licPath)) {
    ctx.report.warn('W04', `license declared "${spdx}" but no LICENSE file present`);
    return;
  }
  const head = fs.readFileSync(licPath, 'utf8').split('\n').slice(0, 3).join(' ');
  const sniff = {
    'MIT':          /MIT License/i,
    'Apache-2.0':   /Apache License.*2\.0|Version 2\.0.*Apache/is,
    'BSD-2-Clause': /BSD 2-Clause/i,
    'BSD-3-Clause': /BSD 3-Clause/i,
    'ISC':          /ISC License/i,
    'GPL-3.0':      /GNU GENERAL PUBLIC LICENSE.*Version 3/is,
    'AGPL-3.0':     /AFFERO GENERAL PUBLIC LICENSE/i,
  };
  const pat = sniff[spdx];
  if (pat && !pat.test(head)) {
    ctx.report.warn('W04', `license SPDX "${spdx}" does not match LICENSE file content`);
  }
}

// ---------------------------------------------------------------------------
// Output

function printPretty(report, moduleRoot, jsonMode) {
  if (jsonMode) {
    process.stdout.write(JSON.stringify({
      ok: report.ok(),
      moduleRoot,
      specVersion: SPEC_VERSION,
      results: report.results,
    }, null, 2) + '\n');
    return;
  }
  const useColor = process.stdout.isTTY;
  const ansi = useColor ? {
    green:  s => `\x1b[32m${s}\x1b[0m`,
    yellow: s => `\x1b[33m${s}\x1b[0m`,
    red:    s => `\x1b[31m${s}\x1b[0m`,
    bold:   s => `\x1b[1m${s}\x1b[0m`,
    dim:    s => `\x1b[2m${s}\x1b[0m`,
  } : { green: s=>s, yellow: s=>s, red: s=>s, bold: s=>s, dim: s=>s };

  console.log(ansi.bold(`Validating ${moduleRoot}`));
  console.log(ansi.dim(`(spec ${SPEC_VERSION})`));
  console.log('');
  for (const r of report.results) {
    const tag =
      r.kind === 'pass' ? ansi.green('PASS') :
      r.kind === 'warn' ? ansi.yellow('WARN') :
                          ansi.red('FAIL');
    console.log(`  [${r.id.padEnd(9)}] ${tag}  ${r.message}`);
  }

  const counts = { pass: 0, warn: 0, error: 0 };
  for (const r of report.results) counts[r.kind === 'error' ? 'error' : r.kind]++;
  const summary = `${counts.pass} pass · ${counts.warn} warn · ${counts.error} fail`;
  console.log('');
  console.log(report.ok() ? ansi.green(ansi.bold('OK ') + summary) : ansi.red(ansi.bold('FAILED ') + summary));
}

// ---------------------------------------------------------------------------
// CLI

function main() {
  const args = process.argv.slice(2);
  const jsonMode = args.includes('--json');
  const positional = args.filter(a => !a.startsWith('--'));
  const target = positional[0];
  if (!target) {
    console.error('Usage: node scripts/validate-module.mjs <module-root> [--json]');
    process.exit(2);
  }
  const root = path.resolve(target);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    console.error(`Not a directory: ${root}`);
    process.exit(2);
  }

  const report = new Report();
  const ctx = { root, manifest: null, report };

  if (!checkManifestExists(ctx)) {
    printPretty(report, root, jsonMode);
    process.exit(1);
  }

  checkRequiredFields(ctx);
  checkNameRegex(ctx);
  checkSemver(ctx);
  checkBmadCode(ctx);
  checkPaths(ctx);
  checkSkillFiles(ctx);
  checkModuleDefinition(ctx);
  checkSetupSkillName(ctx);
  checkHooksFile(ctx);
  checkMcpServers(ctx);
  checkCustomizeSchemas(ctx);
  checkIgnoreExclusivity(ctx);

  warnBmadVersion(ctx);
  warnNamePrefix(ctx);
  warnSkillNameCollisions(ctx);
  warnLicenseSpdx(ctx);

  printPretty(report, root, jsonMode);
  process.exit(report.ok() ? 0 : 1);
}

main();
