# r0021 build(release): release notes, and tags from the cloud

- **Status:** Open: not used so far
- **Date:** 2026-12-26
- **Decisions:** [d0049](../decisions/d0049-versions.md)

## Tools for notes written by hand

| | [Changie](https://changie.dev) 1.27 | Changesets 3.2 |
|:--|:--|:--|
| What a note has | A kind and a component, as fields | Free text |
| Wrong kind | Refused. A wrong component is not | Not checked |
| Made for | One product with one version | Several packages on npm |

Changie would fit, and can be added without changing how versions are counted, see [d0049](../decisions/d0049-versions.md).

## Why cloud sessions cannot push tags

The proxy of Claude Code [only takes branches](https://code.claude.com/docs/en/cloud-environments.md), and answers 403 to a tag. Rights in the repository do not change that.
A GitHub Action could tag each “Version …” commit. Not decided.
