# Migrating from the old marketplace

This guide is for module authors who published to the original, PR-curated
**[BMad plugins marketplace](https://github.com/bmad-code-org/bmad-plugins-marketplace)**
and need to move to the current model: a **standalone repository** with a
`.claude-plugin/plugin.json` manifest, installed by URL.

If you are authoring a brand-new module, you don't need this guide — start from
the [README authoring section](../README.md#authoring-a-module) and the
[examples](../examples/).

## What changed, and why

The old marketplace was a **central, curated catalog**. Your module was listed
in `bmad-code-org/bmad-plugins-marketplace`, organized by category, pinned to a
maintainer-approved commit, and surfaced through a registry
(`registry/community-index.yaml`, `categories.yaml`) that the installer fetched
over the network. Publishing meant getting a PR merged into that catalog.

That model put every release behind a maintainer review and made the catalog a
bottleneck. The remote registry has now been **fully retired** — the BMAD-METHOD
installer makes no network calls to the old marketplace, and the
`RegistryClient` / `CommunityModuleManager` machinery is gone.

The new model inverts the responsibility:

| | Old (curated catalog) | New (standalone repo) |
|---|---|---|
| **Where the module lives** | Vendored/listed in the central marketplace repo | Your own GitHub repository |
| **How metadata is declared** | A central registry entry maintained by reviewers | A `.claude-plugin/plugin.json` you own, in your repo |
| **How it's published** | PR into the marketplace, pinned to an approved commit | Push to your repo, tag a release |
| **How users install it** | Browse the in-installer community catalog | Install by URL via the `bmad-module` skill (BMAD-METHOD core) |
| **Who guarantees compatibility** | Reviewers at submission time | You, via `bmad.compatibility` + the validator |

The compatibility burden moves to you as the author. In exchange, you ship on
your own schedule without waiting on catalog review.

> The `bmad-module` install skill that consumes these modules ships with
> **BMAD-METHOD core**, not from this repo. This repository gives you the spec,
> the validator, and the reference examples to prep your module against.

## Migration steps

### 1. Move your module into its own repository

If your module currently lives inside the marketplace catalog, lift it out into
a dedicated GitHub repo. The repo root is the module root. Lay it out per
[spec §11](spec.md#11-repository-structure):

```
my-module/
├── .claude-plugin/
│   └── plugin.json          # NEW — the manifest you now own
├── README.md                # REQUIRED
├── LICENSE                  # REQUIRED — SPDX-aligned with the manifest
├── CHANGELOG.md             # recommended
└── skills/
    └── <skill-name>/
        └── SKILL.md
```

Your existing `module.yaml` and `module-help.csv` **carry over and still
install**. `module.yaml` works as a **legacy bridge** (see
[spec §10](spec.md#10-moduleyaml-legacy)) — the manifest is *additional* static
metadata, not a replacement for it — but it is no longer the going-forward way
to do install-time setup: new and migrating modules should fold that logic into a
**setup skill** run via `bmad.install.postInstallSkill`. `module-help.csv` is
**not** legacy; keep it — it remains the live source for the `bmad-help` catalog
(see [spec §6.9](spec.md#69-help-catalog)).

### 2. Author the `plugin.json` manifest

This is the core of the migration. The metadata that used to live in your
central catalog entry now lives in a manifest you control. Map it like this:

| Old catalog entry | New manifest field |
|---|---|
| Module name / slug | `name` (global, kebab-case) **and** `bmad.code` (the short `_bmad/<code>/` dir) |
| Version | `version` (semver) |
| Description shown in the catalog | `description` |
| Category / subcategory | `bmad.category` / `bmad.subcategory` |
| Search keywords | `keywords` |
| Supported BMAD version | `bmad.compatibility.bmadMethod` (now **required**) |
| Author / repo links | `author`, `repository`, `homepage` |
| License | `license` (SPDX) |

A minimal manifest:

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

Copy [`examples/minimal/acme-md-lint`](../examples/minimal/acme-md-lint) or
[`examples/comprehensive/acme-devlog`](../examples/comprehensive/acme-devlog) as
a starting point rather than writing the manifest from scratch.

Two things to watch when migrating an existing module:

- **Pick a non-reserved `bmad.code`.** Avoid the reserved codes and component
  directory names in [spec §7.1](spec.md#71-reserved-bmadcode-values).
- **Drop any `bmad-` prefix from `name`** unless you're a verified org — the
  validator warns on it ([spec §7.2](spec.md#72-reserved-name-prefixes)).

### 3. `marketplace.json` vs `plugin.json`

A legacy repo that ships a `.claude-plugin/marketplace.json` + `module.yaml`
**still installs directly** — the `bmad-module` skill resolves the legacy format
into the same on-disk layout as a current-spec module, so you are not forced to
rewrite anything just to stay installable. Adding a `plugin.json` is still
worthwhile: it is what this spec defines, what the validator checks, and what
makes the same repo loadable as a Claude Code plugin. Know the difference:

- **`marketplace.json`** is a *repo-level index* that lists multiple plugins for
  cross-tool discovery. Keep it only if one repo publishes several modules.
- **`plugin.json`** is the *per-module manifest* this spec defines. It is what
  the validator reads and what unlocks current-spec features. Author one per
  module when you migrate.

A single-module repo only needs `plugin.json`.

### 4. Validate

Run the validator until your module is clean:

```bash
node scripts/validate-module.mjs path/to/my-module
```

A clean module prints `OK <n> pass · <n> warn · 0 fail`. Fix every error
(exit `1`) before publishing; review the warnings.

### 5. Publish and tell your users

Push the repo and tag a release. There is no PR to submit anywhere — your repo
is the distribution point. Update your README's install instructions to the new
URL-based flow. Users on current BMAD-METHOD install with the `bmad-module`
skill:

> "install the module `your-org/your-repo`"

See [`spec.md` §12 (install-time semantics)](spec.md#12-install-time-semantics)
for the installer-side contract. (The `bmad-module` skill's end-user docs ship
with BMAD-METHOD core.)

## What happens to already-installed copies

Users who installed your module from the old catalog keep their installed files
— BMAD-METHOD preserves previously installed community modules in their
`_bmad/_config/manifest.yaml`. They won't get updates through the retired
catalog, though; they pick those up by reinstalling from your repo URL once
you've published the manifest. Calling that out in your CHANGELOG and README
helps existing users make the jump.
