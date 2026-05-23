# Contributing

Thanks for your interest in the BMAD module ecosystem. This document explains
**what belongs in this repository** and how to contribute to it.

## What this repo is (and isn't)

This repository is the **source of truth for the spec and authoring tooling**:

- [`docs/spec.md`](docs/spec.md) — the BMAD Module Manifest Specification.
- [`scripts/validate-module.mjs`](scripts/validate-module.mjs) — the validator.
- [`examples/`](examples/) — the reference modules authors copy as templates.
- the human-facing guides under [`docs/`](docs/).

It is **not** a catalog of community modules, and it is **not** where the
install tooling lives:

- **Community modules are standalone GitHub repositories.** They are installed
  by URL, not vendored or PR-curated here. Do **not** open a PR adding your
  module to this repo. To publish, prep your module against the spec (validate
  it clean) and host it in its own repo — see the [authoring section of the
  README](README.md#authoring-a-module) and
  [`docs/migrating-from-old-marketplace.md`](docs/migrating-from-old-marketplace.md)
  if you are moving from the old curated marketplace.
- **The `bmad-module` install skill and the installer manifest patch ship with
  BMAD-METHOD core**, not from here. Contributions to install behavior belong
  in the [BMAD-METHOD](https://github.com/bmad-code-org/BMAD-METHOD)
  repository.

So contributions here fall into four buckets: **the spec**, **the validator**,
**the reference examples**, and **the docs**.

## Development setup

Requirements: **Node.js ≥ 18** and `git` on `PATH`.

```bash
npm install
```

Verify your checkout is healthy by running the validator against both
reference modules — both must pass:

```bash
npm run validate:minimal          # examples/minimal/acme-md-lint
npm run validate:comprehensive    # examples/comprehensive/acme-devlog
```

Validate any module directory:

```bash
npm run validate -- path/to/your-module
node scripts/validate-module.mjs path/to/your-module --json   # machine-readable
```

## Contributing to the validator

The validator enforces the spec's [validation rules](docs/spec.md#13-validation-rules)
(checks `C01`–`C15`) and advisory warnings (`W01`–`W04`). When you change it:

1. Keep checks traceable to a spec section. A new check needs a spec rule
   behind it — if the rule doesn't exist yet, propose it first (see
   [SPEC-RFC](#proposing-spec-changes-spec-rfc) below).
2. Both reference modules in `examples/` **MUST** still pass.
3. If you add a check, add or extend a fixture (a minimal module directory)
   that exercises both the passing and the failing case.
4. Errors exit `1`; advisory warnings do not. Don't turn a warning into a hard
   error without a corresponding spec major/minor bump.

## Contributing to the reference examples

`examples/` exists to be **copied**. Keep the examples idiomatic, minimal for
what they demonstrate, and always validator-clean:

- `minimal/acme-md-lint` — the smallest valid module (one skill). Keep it the
  smallest thing that passes.
- `comprehensive/acme-devlog` — exercises every supported surface. When the
  spec gains a new optional surface, this is where it should be demonstrated.

Use the `acme-`/`acme.example` placeholder namespace; never use the reserved
`bmad-` `name` prefix in an example.

## Contributing to the docs

Plain prose changes (typos, clarifications, new guides) are welcome as ordinary
PRs. If a doc change encodes a normative rule, that rule belongs in the spec —
land the spec change first, then reference it from the guide.

## Proposing spec changes (SPEC-RFC)

The spec is normative and versioned, so changes go through a lightweight RFC
process rather than landing silently in a PR.

1. **Open an issue titled `SPEC-RFC: <summary>`** (or a PR that edits
   `docs/spec.md` with the same title prefix). Describe the problem, the
   proposed change, and the migration impact for existing modules.
2. **Classify the change** so the version bump is unambiguous:

   | Change | Spec version bump |
   |---|---|
   | Removing/renaming a field, tightening a rule, any break to a conforming v1.x module | **major** |
   | Adding an **optional** field or an additive, backward-compatible rule | **minor** |
   | Wording, clarification, typo, non-normative example | **patch** |

3. **Pair normative changes with validator changes.** A new rule that isn't
   enforceable (or at least warn-able) by `validate-module.mjs` should say so
   explicitly and explain why.
4. **Update the spec version and history.** Bump the `Spec version` header and
   add a row to [§17 Spec version history](docs/spec.md#17-spec-version-history).
   Modules pin `bmad.specVersion`, so version-appropriate validation depends on
   this being accurate.
5. **Breaking changes need a migration note.** A major bump must ship guidance
   for authors of modules built against the prior major.

Maintainers will review the classification and the validator impact before
merging.

## Pull request checklist

- [ ] `npm run validate:minimal` and `npm run validate:comprehensive` pass.
- [ ] Spec changes follow the [SPEC-RFC](#proposing-spec-changes-spec-rfc)
      process and bump the spec version + history table.
- [ ] New/changed validator checks have fixtures covering pass and fail.
- [ ] Docs reference the spec for normative rules rather than restating them.
- [ ] No community module submissions (those live in their own repos).

## License

By contributing, you agree that your contributions are licensed under the
[MIT License](LICENSE).
