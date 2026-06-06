# BMAD Module Manifest Specification

**Spec version:** 1.0.0
**Status:** Released
**Last updated:** 2026-06-06

---

## 1. Scope

This specification defines the manifest format and repository structure for **BMAD modules** — installable packages of skills, agents, and supporting assets that target BMAD-METHOD as their primary host and Claude Code's plugin marketplace as a secondary entrypoint.

A conforming module:

- Ships a `.claude-plugin/plugin.json` manifest readable by both Claude Code's plugin marketplace and BMAD-METHOD's `bmad-module` install skill.
- Lays out skills, agents, and other assets in the conventional locations defined in §11.
- Validates cleanly against `scripts/validate-module.mjs` (this repo) before publication.

This document is normative for **what modules must do**. The installer that consumes a conforming module — the `bmad-module` skill — ships with BMAD-METHOD core; its required behavior is specified in §12 (Install-time semantics).

## 2. Conformance terminology

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT**, and **MAY** in this document are to be interpreted as described in RFC 2119.

## 3. Manifest file

### 3.1 Location

The manifest **MUST** live at `<module-root>/.claude-plugin/plugin.json`. This path matches Claude Code's plugin spec exactly; BMAD-METHOD's `bmad-module` install skill reads the same file.

### 3.2 Format

The manifest **MUST** be a single UTF-8 JSON file. JSONC-style comments **MUST NOT** be present — Claude Code's loader does not accept them.

### 3.3 Schema overview

A manifest contains two field families:

1. **Claude-native fields** at the top level (`name`, `version`, `skills`, `agents`, etc.). These match Claude Code's `plugin.json` reference exactly.
2. **BMAD extensions** under a single nested `bmad` object. Claude Code silently ignores unknown top-level keys, so the `bmad` object is invisible to Claude installs.

The entire `bmad.*` namespace is reserved by this specification (§7.3).

## 4. Required fields

A manifest **MUST** declare:

| Field | Type | Constraint |
|---|---|---|
| `name` | string | kebab-case, 3–64 chars, matches `^[a-z][a-z0-9-]+$`. Globally unique across the module ecosystem. |
| `version` | string | Valid semver 2.0.0 (e.g. `"0.1.0"`, `"1.2.3-rc.1"`). |
| `description` | string | One sentence, 10–200 chars. Used by Claude's marketplace UI and BMAD's install confirmation. |
| `bmad.specVersion` | string | Semver. The spec version this module targets (current: `"1.0.0"`). Validators use this to apply version-appropriate rules. |
| `bmad.code` | string | Matches `^[a-z][a-z0-9-]{1,31}$`. Becomes the `_bmad/<code>/` install directory. **MUST NOT** be a reserved code (§7.1). |
| `bmad.compatibility.bmadMethod` | string | Semver range against BMAD-METHOD installer (e.g. `">=6.6.0 <7.0.0"`). |

> `name` and `bmad.code` are intentionally distinct: `name` is the **global** module identifier (used by Claude's marketplace and by `bmad-module install` as the source identifier); `bmad.code` is the **workspace-local** install directory under `_bmad/`. They MAY share a value but usually shouldn't — `name` is verbose, `code` is short.

## 5. Optional Claude-native fields

| Field | Type | Purpose |
|---|---|---|
| `displayName` | string | Human label for UI surfaces. If absent, BMAD derives one from `name`. |
| `author` | object `{name, email?, url?}` | Attribution. `name` is required if `author` is present. |
| `repository` | string \| `{type, url}` | Source repository URL. |
| `license` | string | SPDX identifier (e.g. `"MIT"`, `"Apache-2.0"`). |
| `homepage` | string | Documentation URL. |
| `keywords` | string[] | Discovery tags. |
| `skills` | string[] | Array of relative directory paths, each containing a `SKILL.md`. **MUST** be an array, not a single string. |
| `agents` | string[] | Array of relative paths to Claude subagent `.md` files. **Claude subagents are distinct from BMAD persona-agent skills** (§9). |
| `commands` | string[] | Array of relative paths to Claude slash command definitions. |
| `hooks` | string | Relative path to a `hooks.json` (Claude hook config). |
| `mcpServers` | string \| object | Relative path to `.mcp.json`, or an inline server-map object. |
| `lspServers` | string | Relative path to `.lsp.json`. |
| `settings` | string | Relative path to a `settings.json` shipped with the module. |

All path values **MUST** be relative to the module root and **MUST NOT** contain `..` segments or be absolute. Validators **MUST** reject path traversal.

## 6. The `bmad` object

All BMAD-specific extensions live under one nested object. Claude Code silently ignores unknown top-level keys, so the entire `bmad` block is invisible to Claude installations.

### 6.1 Identity

| Field | Type | Required | Purpose |
|---|---|---|---|
| `bmad.specVersion` | string | yes | Spec version (see §4). |
| `bmad.code` | string | yes | Install dir name (see §4). |
| `bmad.displayName` | string | no | UI override for BMAD surfaces. Overrides top-level `displayName`. |
| `bmad.moduleVersion` | string | no | Semver override for the BMAD module version. If absent, top-level `version` is used. |
| `bmad.defaultSelected` | boolean | no | Mirrors legacy `module.yaml#default_selected`. Default `false`. |

### 6.2 Categorization

| Field | Type | Purpose |
|---|---|---|
| `bmad.category` | string | Free-form. Recommended values: `developer-tools`, `knowledge-management`, `testing`, `game-dev`, `creative`, `business-strategy`, `agents`, `workflows`, `documentation`. |
| `bmad.subcategory` | string | Free-form. |

### 6.3 Compatibility

| Field | Type | Required | Purpose |
|---|---|---|---|
| `bmad.compatibility.bmadMethod` | string | yes | Semver range against BMAD-METHOD installer (e.g. `">=6.6.0 <7.0.0"`). |
| `bmad.compatibility.claudeCode` | string | no | Advisory semver range. Validator warns on conflict; installer does not enforce. |

### 6.4 Legacy module bridge

> **Legacy / transitional only.** These fields exist solely so modules that have not yet migrated to this spec keep installing. New modules **MUST NOT** use them — express install-time setup with a setup skill via `bmad.install.postInstallSkill` (§6.7) instead. See §10.

These fields point BMAD's install logic — the `bmad-module` skill and the BMAD-METHOD installer, which share the same resolution strategies — at an existing legacy `module.yaml`.

| Field | Type | Purpose |
|---|---|---|
| `bmad.moduleDefinition` | string | Relative path to a legacy `module.yaml`. Default: `skills/module.yaml`. |
| `bmad.setupSkill` | string | Name of a `-setup` skill (**MUST** end in `-setup`). Triggers the legacy setup-skill resolution strategy (Strategy 2). |

### 6.5 Customization

| Field | Type | Purpose |
|---|---|---|
| `bmad.customize.schemas` | string[] | Paths to skill-level `customize.toml` files. Used by the validator and by future UI to surface customization points. |

### 6.6 Dependencies

| Field | Type | Purpose |
|---|---|---|
| `bmad.dependencies.modules[]` | object[] | Required BMAD modules, by install code. Each entry: `{code: string, version: string}` (version is a semver range). |
| `bmad.dependencies.community[]` | object[] | Required peer community modules, fetchable from the marketplace. Each entry: `{name: string, version: string, repository: string}`. |

Dependencies are advisory in v1.0.0: the install skill **SHOULD** warn (best-effort) when a declared module dependency is not present in `_bmad/_config/manifest.yaml`, but does not block the install. Community-module dependencies are likewise advisory (warn, do not block).

### 6.7 Install hints

| Field | Type | Purpose |
|---|---|---|
| `bmad.install.ignore` | string[] | gitignore-style patterns. Matching files are **not** copied into `_bmad/<code>/`. |
| `bmad.install.postInstallSkill` | string | Skill name to invoke after copy completes (typically a `-setup` skill). |

A module **MUST NOT** ship both `bmad.install.ignore` and a top-level `.bmadignore` file. Validators **MUST** error if both are present.

### 6.8 Docs

| Field | Type | Purpose |
|---|---|---|
| `bmad.docs.readme` | string | Relative path. Default `./README.md`. Surfaced in install confirmation and `bmad-help`. |
| `bmad.docs.changelog` | string | Relative path. Default `./CHANGELOG.md`. |
| `bmad.docs.homepage` | string | Relative path or URL. |

### 6.9 Help catalog

| Field | Type | Purpose |
|---|---|---|
| `bmad.moduleHelpCsv` | string | Relative path to `module-help.csv`. Default: `skills/module-help.csv`. |

`module-help.csv` lists a module's skills and agents for the BMAD help system. At install time its rows are merged into `_bmad/_config/bmad-help.csv`, which the `bmad-help` skill reads at runtime to guide users. This field is **optional and independent of `module.yaml`**: a current-spec module **SHOULD** ship `module-help.csv` so its surfaces appear in `bmad-help`; if omitted, the module installs but contributes no help entries.

## 7. Reserved namespaces

### 7.1 Reserved `bmad.code` values

Modules **MUST NOT** use these codes for `bmad.code`:

- **Official BMAD modules:** `core`, `bmm`, `bmb`, `cis`, `gds`, `tea`, `wds`, `automator`
- **BMAD system directories:** `_config`, `_memory`, `custom`
- **Component directory names** (would collide with module layout): `agents`, `hooks`, `config`, `commands`, `skills`

### 7.2 Reserved `name` prefixes

The `bmad-` prefix on `name` is reserved for modules published by `bmad-code-org` and verified-partner organizations. Community modules **SHOULD** use a non-`bmad-` prefix (e.g. `acme-md-lint`, `username-toolkit`). Enforcement is social, not technical; the validator emits a warning.

### 7.3 Reserved top-level manifest keys

The keys listed in §4 and §5 are owned by Anthropic's Claude Code spec. The `bmad` object is owned by this spec. New top-level keys **MUST NOT** be introduced by modules; future extensions belong under `bmad.*`.

If a future Claude Code release introduces a top-level `bmad` key with conflicting semantics, the spec maintainers will publish a migration path and bump `bmad.specVersion`. Modules targeting v1.x continue to work under the old interpretation.

## 8. "How Claude reacts" matrix

The same `plugin.json` is consumed by both ecosystems. Behavior differs as follows:

| Field | Claude Code | BMAD-METHOD |
|---|---|---|
| `name` | Marketplace ID and namespace prefix (`/<name>:<skill>`). | Stored in manifest as `moduleName`. |
| `version` | Pins exact version. | Stored in `_bmad/_config/manifest.yaml`. |
| `description` | UI display. | UI display. |
| `displayName`, `author`, `repository`, `license`, `homepage`, `keywords` | UI metadata. | UI metadata (BMAD-specific overrides apply). |
| `skills[]` | Auto-loads each `SKILL.md` into the skill registry. | Copies each dir into `_bmad/<code>/`; appends rows to `skill-manifest.csv`. |
| `agents[]` | Loads each `.md` as a Claude subagent. | Copies files into `_bmad/<code>/agents/`; **not** auto-wired (warning printed). |
| `commands[]` | Loads as slash commands. | Copies; not auto-wired. |
| `hooks` | Activates the hook config. | Copies; not auto-wired. |
| `mcpServers` / `lspServers` | Activates server configs. | Copies; not auto-wired. |
| `settings` | Applies default settings. | Copies; not applied. |
| `bmad.*` | **Silently ignored.** | Fully consumed by `bmad-module` and the validator. |

The asymmetry is deliberate. BMAD's responsibility is scoped to the `_bmad/` tree; activating Claude Code integrations (hooks, MCP servers, etc.) is the user's choice. BMAD ships the files but does not register them with Claude Code. Users who want full Claude integration should also `claude /plugin install <repo>` from the same source.

## 9. BMAD persona-agents vs Claude subagents

These are **two different concepts** that frequently confuse new authors.

- A **Claude subagent** is a `.md` file in `<module>/agents/`. Claude dispatches it as a separate conversation thread on demand.
- A **BMAD persona-agent** is a *skill* (lives in `<module>/skills/<skill-name>/`) whose `SKILL.md` loads a persona definition from `customize.toml` and adopts that persona in the current conversation.

A module **MAY** ship both. They serve different use cases:

- Claude subagent: fan-out summarization, parallel analysis, isolated review threads.
- BMAD persona-agent: extended sessions with a named role (e.g. a PM persona that runs a multi-step interview).

Naming: BMAD persona-agent skills **SHOULD** be named `bmad-agent-<role>` (e.g. `bmad-agent-historian`) or `<vendor>-agent-<role>` (e.g. `acme-agent-historian`). Claude subagent files have no required prefix.

## 10. `module.yaml` (legacy)

`module.yaml` is the install-time configuration format from the **pre-`plugin.json`** module system: it declares config prompts, default values, directory creation, and agent rosters. BMAD-METHOD's installer still reads it (including for the official modules), so it is **supported as a backward-compatibility bridge** for modules that have not yet migrated to this spec.

**New modules MUST NOT rely on `module.yaml`.** `plugin.json` is the canonical manifest and deliberately does not carry interactive prompt definitions — that's behavior, not metadata.

If a new module needs install-time setup (prompting the user, creating directories, writing a config file), ship a dedicated **setup skill** and invoke it after copy via `bmad.install.postInstallSkill` (§6.7). The setup skill performs configuration directly in its `SKILL.md` instructions; see `examples/comprehensive/acme-devlog` for the pattern.

The legacy bridge fields `bmad.moduleDefinition` and `bmad.setupSkill` (§6.4) exist only to point the installer at a legacy `module.yaml`; omit them in new modules. Note that `module-help.csv` / `bmad.moduleHelpCsv` is **not** legacy — it remains the live source for the `bmad-help` catalog (§6.9).

## 11. Repository structure

```
my-module/
├── .claude-plugin/
│   └── plugin.json                 # REQUIRED. Canonical manifest.
├── README.md                       # REQUIRED. Front door.
├── LICENSE                         # REQUIRED. SPDX-aligned with manifest.
├── CHANGELOG.md                    # SHOULD exist for any released module.
├── .bmadignore                     # OPTIONAL. Alt to bmad.install.ignore; mutually exclusive.
│
├── skills/                         # All BMAD skills.
│   ├── module.yaml                 # LEGACY. Pre-plugin.json install config; new modules omit. See §10.
│   ├── module-help.csv             # OPTIONAL. bmad-help catalog source (§6.9); independent of module.yaml.
│   ├── bmad-<code>-setup/          # OPTIONAL. Setup skill, run via bmad.install.postInstallSkill (§6.7).
│   │   ├── SKILL.md
│   │   └── assets/
│   └── <skill-name>/
│       ├── SKILL.md                # REQUIRED per skill.
│       ├── customize.toml          # OPTIONAL. Runtime override schema.
│       ├── scripts/                # OPTIONAL. Skill-local scripts.
│       └── assets/                 # OPTIONAL. Templates, prompts, CSVs.
│
├── agents/                         # OPTIONAL. Claude subagent .md files.
├── commands/                       # OPTIONAL. Claude slash command .md files.
├── hooks/
│   └── hooks.json                  # OPTIONAL. Claude hook config.
├── .mcp.json                       # OPTIONAL. Claude MCP server config.
├── .lsp.json                       # OPTIONAL. Claude LSP server config.
├── settings.json                   # OPTIONAL. Default Claude settings.
│
├── docs/                           # OPTIONAL. Human-facing docs; not copied to _bmad/.
├── scripts/                        # OPTIONAL. Module-level scripts (not skill-scoped).
└── tests/                          # OPTIONAL. Excluded by validator default-ignore.
```

### 11.1 Skill frontmatter

Each `SKILL.md` **MUST** begin with YAML frontmatter:

```yaml
---
name: <skill-name>
description: <one-sentence when-to-use trigger>
---
```

- `name` **MUST** match the basename of the containing directory.
- `description` **MUST** be a single sentence describing when Claude should invoke the skill.

### 11.2 customize.toml

Skill-level customization (BMAD personas, workflow knobs) lives in `<skill>/customize.toml`. The schema is determined by the `bmad-customize` core skill; see `BMAD-METHOD/src/core-skills/bmad-customize/` for canonical examples. Module-level `customize.toml` is **not** supported.

## 12. Install-time semantics

The same contract resolves both module formats: a current-spec repo (a `plugin.json` with a `bmad` block) and a legacy repo (a `.claude-plugin/marketplace.json` + `module.yaml`) install into the same on-disk layout.

When `bmad-module install` processes a manifest:

1. The module repo is fetched into a shared clone cache (under `~/.bmad/cache/`) and materialized to a temp working tree (or copied, for local paths). The source may name a ref and a monorepo subdirectory, and the install tracks a channel (`stable` / `next` / `pinned`); resolution details ship with BMAD-METHOD core.
2. The manifest is validated against §13.
3. Files matching `bmad.install.ignore` or `.bmadignore` are excluded.
4. Declared asset paths (§5) are walked; the target tree is staged in temp.
5. The staged tree is atomically moved to `_bmad/<bmad.code>/`.
6. Manifest registration: `bmad.code` is added to `_bmad/_config/manifest.yaml` with `source: 'community'`, `moduleName: <name>`, `version`, `sha`, `repoUrl`.
7. Each `SKILL.md` under the new tree is registered in `_bmad/_config/skill-manifest.csv`.
8. Every copied file is registered in `_bmad/_config/files-manifest.csv` (path, sha256) for surgical uninstall.
9. Claude-only fields (`hooks`, `mcpServers`, `lspServers`, `agents/`, `commands/`, `settings`) are copied into `_bmad/<bmad.code>/` for completeness but **not** activated. A warning is printed.
10. The module's skills are distributed to every coding assistant the user selected at `bmad install` — read from the `ides:` list in `_bmad/_config/manifest.yaml` — landing in each assistant's skill directory (e.g. `.claude/skills/<id>/`). The canonical end-state for a skill is the IDE directory, not `_bmad/<bmad.code>/`; `update` and `remove` re-sync or prune those copies accordingly.

User customizations under `_bmad/custom/<bmad.code>/` are **never** modified by `install`, `update`, or non-`--purge` `remove`.

## 13. Validation rules

A conforming validator (e.g. `scripts/validate-module.mjs`) **MUST** enforce:

1. Manifest is present at `.claude-plugin/plugin.json` and parses as JSON.
2. All required fields (§4) are present and well-typed.
3. `name` matches `^[a-z][a-z0-9-]+$` and is 3–64 chars.
4. `version` parses as semver. `bmad.compatibility.bmadMethod` parses as a semver range.
5. `bmad.code` matches `^[a-z][a-z0-9-]{1,31}$` and is not reserved (§7.1).
6. Every relative path declared in §5 or §6 exists on disk inside the repo root.
7. No declared path contains `..` or resolves outside the repo via symlinks.
8. Each `skills[]` entry contains a parseable `SKILL.md` with `name` and `description` frontmatter.
9. Each `SKILL.md` frontmatter `name` equals its containing directory's basename.
10. (legacy) If `bmad.moduleDefinition` resolves, the legacy `module.yaml`'s `code:` field equals `bmad.code`.
11. (legacy) If `bmad.setupSkill` is set, the value ends in `-setup`.
12. If `hooks` resolves, the JSON parses and uses recognized Claude hook event names (`SessionStart`, `PreToolUse`, `PostToolUse`, `Stop`, etc.).
13. If `mcpServers` resolves to a file, the JSON parses and each entry has `command` and `args`.
14. If `bmad.customize.schemas[]` are listed, each path resolves and parses as TOML.
15. `.bmadignore` and `bmad.install.ignore` are mutually exclusive (hard error).

Warnings (non-fatal):

- `bmad.compatibility.bmadMethod` excludes the latest known BMAD-METHOD version.
- A `name` starting with `bmad-` outside of verified organizations.
- A skill `name` collides with a skill in the official BMAD module set.
- `license` SPDX does not match a sniff of the `LICENSE` file's first line.

## 14. Versioning policy

- The module's own `version` follows the module's product semver. Bump on releases.
- `bmad.compatibility.bmadMethod` declares the BMAD installer version range supported. This **MUST** be present for spec v1.0.0.
- `bmad.compatibility.claudeCode` is advisory; the install skill does not enforce it.
- This spec itself follows semver. The current spec is `1.0.0`; modules declare `bmad.specVersion` so future spec changes can apply version-appropriate validation.

## 15. Examples

### 15.1 Minimal

```json
{
  "name": "acme-md-lint",
  "version": "0.1.0",
  "description": "Lints markdown headings and link rot in BMad projects.",
  "license": "MIT",
  "skills": ["./skills/acme-md-lint"],
  "bmad": {
    "specVersion": "1.0.0",
    "code": "mdlint",
    "compatibility": { "bmadMethod": ">=6.6.0" }
  }
}
```

### 15.2 Comprehensive

```json
{
  "name": "acme-devlog",
  "version": "0.4.0",
  "displayName": "Devlog",
  "description": "Daily engineering devlog: write entries, summarize history, and consult Clio the Historian.",
  "author": { "name": "Acme Corp", "email": "team@acme.example" },
  "repository": "https://github.com/acme/acme-devlog",
  "license": "MIT",
  "homepage": "https://acme.example/devlog",
  "keywords": ["devlog", "history", "summarization"],

  "skills": [
    "./skills/bmad-devlog-setup",
    "./skills/bmad-devlog-write",
    "./skills/bmad-devlog-summarize",
    "./skills/bmad-agent-historian"
  ],
  "agents": ["./agents/changelog-archivist.md"],
  "hooks": "./hooks/hooks.json",
  "mcpServers": "./.mcp.json",

  "bmad": {
    "specVersion": "1.0.0",
    "code": "devlog",
    "category": "knowledge-management",
    "subcategory": "history",
    "compatibility": {
      "bmadMethod": ">=6.6.0 <7.0.0"
    },
    "moduleHelpCsv": "skills/bmad-devlog-setup/assets/module-help.csv",
    "customize": {
      "schemas": ["./skills/bmad-agent-historian/customize.toml"]
    },
    "dependencies": {
      "modules": [{ "code": "bmm", "version": ">=6.6.0" }]
    },
    "install": {
      "ignore": ["docs/**", "tests/**", "*.test.*"],
      "postInstallSkill": "bmad-devlog-setup"
    },
    "docs": {
      "readme": "./README.md",
      "changelog": "./CHANGELOG.md"
    }
  }
}
```

## 16. Spec change process

Proposed changes **MUST** be opened as a `SPEC-RFC` issue or PR against this repo, following `CONTRIBUTING.md`. Breaking changes bump the spec major version; additive optional fields bump minor; documentation/wording bumps patch.

## 17. Spec version history

| Version | Date | Notes |
|---|---|---|
| 1.0.0 | 2026-05-21 | Initial release. |
