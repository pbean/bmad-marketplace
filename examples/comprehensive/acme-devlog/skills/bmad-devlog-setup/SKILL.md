---
name: bmad-devlog-setup
description: One-time setup for the acme-devlog module. Use after `bmad-module install acme/acme-devlog`, or when the user says "configure devlog" or "re-run devlog setup".
---

# Devlog Setup

Installs and configures the devlog module by collecting two settings and writing `_bmad/devlog/config.yaml`.

This skill is invoked automatically by `bmad-module install` (via `bmad.install.postInstallSkill`). It is also safe to re-run any time — it merges over the existing config without losing prior answers.

## EXECUTION

### Step 1: The settings to collect

This module ships no `module.yaml` — the prompts live here, in this skill. Collect these two settings (ask for each in Step 2):

- **`devlog_path`** — where daily entries are stored.
  - Prompt: "Where should daily devlog entries be stored?"
  - Default: `{output_folder}/devlog`
  - Result template: `{project-root}/{value}`
- **`entry_format`** — how entry filenames are formatted (affects how the summarize skill walks history). Single-select, default `iso`:
  - `iso` — ISO 8601, e.g. `2026-05-21.md`
  - `weekly` — ISO week, e.g. `2026-W21.md` (one file per week)
  - `monthly` — Year-month, e.g. `2026-05.md` (one file per month, append entries)
  - Result template: `{value}`

### Step 2: Collect answers

For each prompt, ask the user. Show the default in parens. Accept the default when the user replies with empty input or "use default".

If `_bmad/devlog/config.yaml` already exists, load existing answers and pre-fill them as the prompt default.

### Step 3: Apply variable substitution

Resolve `{value}`, `{project-root}`, and `{output_folder}` placeholders using each prompt's `result:` template.

### Step 4: Write config

Write the resolved key/value map to `_bmad/devlog/config.yaml` (YAML, 2-space indent, keys sorted).

### Step 5: Create directories

Ensure `{devlog_path}` exists on disk. Create it if absent.

### Step 6: Confirm

Print:

```
Devlog configured.
  devlog_path:  <resolved>
  entry_format: <resolved>
Try `/bmad-devlog-write` to create today's entry.
```
