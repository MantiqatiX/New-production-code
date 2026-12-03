# Complete external source snapshots

These are full working-tree copies of third-party public repositories at fixed upstream commits. The original source files, licenses, notices, READMEs, configurations, tests, lockfiles, and assets are retained.

**These are real committed files, not Git submodules.** Upstream `.git` metadata is omitted. Each folder has a `.SOURCE-COMMIT` file identifying its exact source revision.

| Folder | Public source | Pinned commit | Source file count |
|---|---|---|---:|
| `mkdirs` | https://github.com/MkThingsHQ/mkdirs | `5ba423d494f82135b4177252b238e0a1f148618c` | 422 |
| `supabase-saas-auth` | https://github.com/Edraid/nextjs-supabase-saas-starter | `f92b8a894d237bc16d839f13b342e89b9a4a6dc7` | 67 |
| `mercur` | https://github.com/mercurjs/mercur | `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987` | 7,313 |

**Integrity status:** all 7,802 upstream file entries were independently matched against the committed Git tree by path, file mode, object type, and blob SHA. No source entries are missing or mismatched.

For architecture, setup prerequisites, and preliminary code-review findings, see [the external source catalog](../docs/EXTERNAL-SOURCE-CATALOG.md). Import behavior and preservation rules are documented in [the external source import guide](../docs/EXTERNAL-SOURCE-IMPORTS.md).

Each project remains independent. These source snapshots are not merged with one another and are not automatically integrated into MantiqatiX. A successful integrity check confirms the snapshot, not that the project has been installed, built, deployed, or runtime-tested.
