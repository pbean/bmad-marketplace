# BMAD Marketplace

The **specification, validator, reference modules, and authoring guides** for the **BMAD module ecosystem** — everything you need to prep a module (often one scaffolded by the BMad Builder, `bmb`) so it's installable.

A **BMAD module** is an installable package of skills, agents, commands, and supporting assets. Because each module ships a `.claude-plugin/plugin.json` manifest, the *same repository* is also loadable as a **Claude Code plugin** — one artifact, one manifest, two ecosystems.

> **This repo is author-facing.** It defines the manifest format and gives you the tooling to validate a module against it. It is **not** a catalog of community modules (those are standalone repos, installed by URL) and it does **not** contain the installer — the `bmad-module` install skill ships with **BMAD-METHOD core**. See [Related tooling](#related-tooling-ships-with-bmad-method).

> **Terminology.** The artifact is a **module** (BMAD-METHOD's first-class concept; it installs into `_bmad/<code>/` alongside official modules). "Plugin" is used **only** for Claude Code's own format and surfaces — the `.claude-plugin/plugin.json` filename, Claude Code's plugin marketplace/manager, and `claude /plugin install`. When in doubt, it's a module.

| | BMAD-METHOD (primary host) | Claude Code (secondary entrypoint) |
|---|---|---|
| **Calls it** | a module | a plugin |
| **Installs via** | the `bmad-module` skill → `_bmad/<bmad.code>/` | `claude /plugin install <repo>` |
| **Reads** | the whole manifest, including the `bmad.*` block | top-level Claude-native fields; ignores `bmad.*` |

---

## What's in this repo

| Path | What it is |
|---|---|
| [`docs/spec.md`](docs/spec.md) | **The specification** — manifest format and repository layout (spec v1.0.0). |
| [`scripts/validate-module.mjs`](scripts/validate-module.mjs) | **The validator** — checks a module against the spec before publication. |
| [`examples/`](examples/) | **Reference modules** you can copy as templates — a minimal one and a comprehensive one. |
| [`docs/migrating-from-old-marketplace.md`](docs/migrating-from-old-marketplace.md) | **Migration guide** — moving a module off the old curated marketplace. |
| [`CONTRIBUTING.md`](CONTRIBUTING.md) | How to contribute to the spec, validator, and examples (incl. the SPEC-RFC process). |

This repo is the source of truth for the spec and the authoring tooling. **Community modules themselves are standalone GitHub repositories** — they are installed by URL, not vendored or PR-curated here. The installer that consumes them lives in BMAD-METHOD core ([see below](#related-tooling-ships-with-bmad-method)).

---

## Repository layout

```
bmad-marketplace/
├── docs/
│   ├── spec.md                       # BMAD Module Manifest Specification (v1.0.0)
│   └── migrating-from-old-marketplace.md
├── examples/
│   ├── minimal/acme-md-lint/         # Smallest valid module: one skill
│   └── comprehensive/acme-devlog/    # Every supported surface (skills, agent, hook, MCP, setup)
├── scripts/
│   └── validate-module.mjs           # Manifest validator (15 checks + 4 warnings)
├── CONTRIBUTING.md
├── LICENSE
└── package.json
```

---

## Requirements

The validator is the only tool in this repo, and it needs:

- **Node.js ≥ 18**
- Dependencies: `yaml`, `semver`, `smol-toml` — install with:

```bash
npm install
```

(Installing modules into a project is done by the `bmad-module` skill in BMAD-METHOD core, which additionally needs `git` on `PATH` to clone module repos — see [Related tooling](#related-tooling-ships-with-bmad-method).)

---

## Quick start

### Validate a module

```bash
npm run validate:minimal          # validates examples/minimal/acme-md-lint
npm run validate:comprehensive    # validates examples/comprehensive/acme-devlog
npm run validate -- path/to/your-module   # validate your own
node scripts/validate-module.mjs path/to/your-module --json   # machine-readable
```

A clean module prints `OK <n> pass · <n> warn · 0 fail` and exits `0`. Any error exits `1`.

### Install a module into a BMAD project

Installing is handled by the `bmad-module` skill, which ships with **BMAD-METHOD core** (not from this repo). In a Claude Code session inside a BMAD project (a directory containing `_bmad/`), just ask:

> "install the module `acme/acme-devlog`"

`<source>` accepts a GitHub shorthand (optionally pinned: `owner/repo@<tag-or-branch>`), a full git URL, a browser-style deep link (GitHub `/tree/<ref>/<subdir>`, GitLab `/-/tree/…`, Gitea `/src/branch/…`, or `?path=`) — the ref and a monorepo **subdirectory** are parsed automatically, so a module living in a subfolder installs directly — or a local path. Both module formats install: the current spec (a `.claude-plugin/plugin.json` with a `bmad` block) and the **legacy** format (a `.claude-plugin/marketplace.json` + `module.yaml`). Installs track a channel — `stable` (latest release tag), `next` (default branch), or `pinned` (an explicit `--ref`/`@ref`) — via `--channel`/`--ref`; the full flag reference ships with BMAD-METHOD core.

The normative contract for what the installer does — verbs, install layout, and manifest registration — is [`docs/spec.md` §12 (install-time semantics)](docs/spec.md#12-install-time-semantics). The `bmad-module` skill's own end-user docs ship with BMAD-METHOD core.

---

## The module manifest

Every module ships exactly one manifest at `.claude-plugin/plugin.json`. It has two field families:

1. **Claude-native fields** at the top level (`name`, `version`, `description`, `skills`, `agents`, `commands`, `hooks`, `mcpServers`, …). These match Claude Code's plugin spec.
2. **BMAD extensions** under a single nested `bmad` object (`bmad.code`, `bmad.compatibility`, `bmad.dependencies`, `bmad.install`, …). Claude Code ignores unknown top-level keys, so the entire `bmad` block is invisible to Claude installs.

Minimal manifest:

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

`name` is the **global** identifier (and Claude marketplace namespace); `bmad.code` is the **workspace-local** install directory under `_bmad/`. See [`docs/spec.md`](docs/spec.md) for the full field reference (§4–§6), the "how Claude reacts" matrix (§8), and reserved namespaces (§7).

---

## Authoring a module

1. **Scaffold** from [`examples/minimal/acme-md-lint`](examples/minimal/acme-md-lint) (one skill) or [`examples/comprehensive/acme-devlog`](examples/comprehensive/acme-devlog) (skills + persona-agent + Claude subagent + hook + MCP stub + setup skill).
2. **Pick a unique `bmad.code`.** Avoid the reserved codes (`core`, `bmm`, `bmb`, `cis`, `gds`, `tea`, `wds`, `automator`, the `_config`/`_memory`/`custom` system dirs, and component dir names like `agents`, `hooks`, `skills`). Community modules **should not** use the `bmad-` `name` prefix — that's reserved for verified orgs.
3. **Lay out assets** in the conventional locations (`skills/<name>/SKILL.md`, `agents/`, `hooks/`, etc. — see spec §11).
4. **Validate** with `node scripts/validate-module.mjs <your-module>` until it's clean.
5. **Publish** the repo on GitHub. Users install it by URL with the `bmad-module` skill; users who also want the Claude Code integrations active run `claude /plugin install <repo>`.

Already had a module in the old curated marketplace? See [`docs/migrating-from-old-marketplace.md`](docs/migrating-from-old-marketplace.md).

---

## Components

### Specification — `docs/spec.md`

Normative definition of the manifest and repository structure (spec v1.0.0). Covers required/optional fields, the `bmad.*` namespace, reserved codes/prefixes, install-time semantics, and validation rules.

### Reference modules — `examples/`

- **`minimal/acme-md-lint`** — the smallest valid module: a single skill. Use as a starting template.
- **`comprehensive/acme-devlog`** — exercises every supported surface: multiple skills, a BMAD persona-agent with `customize.toml`, a Claude subagent, a `SessionStart` hook, an MCP server stub, a `bmad-help` catalog entry (`module-help.csv`), and a setup skill that handles install-time configuration.

Both pass the validator (8 and 15 checks respectively) and are wired into the `validate:*` npm scripts.

### Validator — `scripts/validate-module.mjs`

Enforces 15 spec checks (`C01`–`C15`) and emits 4 advisory warnings (`W01`–`W04`):

- **Errors**: manifest present & parses, required fields, `name`/`bmad.code` regex, semver + compatibility range, declared paths exist with no traversal/symlink-escape, `SKILL.md` frontmatter (`name` must equal its directory basename), `moduleDefinition` (legacy)/`setupSkill`/`moduleHelpCsv`/`hooks`/`mcpServers`/`customize.schemas` shape, and `.bmadignore`-vs-`bmad.install.ignore` exclusivity.
- **Warnings**: compatibility range excludes the latest known BMAD-METHOD, a reserved `bmad-` `name` prefix, a skill name colliding with an official BMAD skill, and a `license` SPDX that doesn't match the `LICENSE` file.

---

## Related tooling (ships with BMAD-METHOD)

The pieces that *consume* a conforming module are part of **BMAD-METHOD core**, not this repo. They're documented here only so you understand the contract your module is validated against.

- **The `bmad-module` install skill** — `install` / `update` / `remove` / `list` verbs for community modules. It clones the source, validates the manifest, copies the module into `_bmad/<bmad.code>/`, and registers it in the BMAD manifests with `source: 'community'`. Claude-only surfaces (hooks, MCP/LSP servers, agents, commands, settings) are **copied but not activated** — wiring them up is the user's choice via Claude Code's plugin manager. Its behavior is specified normatively in [`docs/spec.md` §12](docs/spec.md#12-install-time-semantics); the skill's end-user docs ship with BMAD-METHOD core.

---

## Development & testing

```bash
npm install                          # install deps
npm run validate:minimal             # validator vs. minimal example
npm run validate:comprehensive       # validator vs. comprehensive example
npm run validate -- path/to/module   # validate any module directory
```

Both reference modules must pass. If you change the validator, add or extend a fixture covering the new behavior — see [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## Spec status & versioning

- **Spec version 1.0.0 (released).** Modules declare `bmad.specVersion` so future spec revisions can apply version-appropriate validation.
- A module's own `version` is independent product semver; `bmad.compatibility.bmadMethod` declares the supported BMAD-METHOD installer range and is required.
- Spec changes follow the `SPEC-RFC` process described in [`docs/spec.md` §16](docs/spec.md#16-spec-change-process) and [`CONTRIBUTING.md`](CONTRIBUTING.md#proposing-spec-changes-spec-rfc).

## Contributing

See [`CONTRIBUTING.md`](CONTRIBUTING.md) for dev setup, the SPEC-RFC process, and the PR checklist. Migrating a module off the old curated marketplace? See [`docs/migrating-from-old-marketplace.md`](docs/migrating-from-old-marketplace.md).

## License

[MIT](LICENSE) © BMad Code, LLC.
