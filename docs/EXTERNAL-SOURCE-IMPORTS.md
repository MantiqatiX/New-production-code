# External GitHub Source Snapshots

The directories under `external-vendor/` are complete, independent working-tree copies of public third-party repositories. The files are committed directly into this repository at fixed upstream revisions.

**They are not Git submodules.** No submodule pointers or nested upstream `.git` directories are used. A normal clone of this repository contains the actual source files.

## Verified upstream sources

| Folder | Upstream repository | Pinned commit | Source files | License declared by upstream |
|---|---|---|---:|---|
| `external-vendor/mercur/` | [mercurjs/mercur](https://github.com/mercurjs/mercur) | `4d643f4c278fb1f0e9828168a41eb0aa4a5c3987` | 7,313 | MIT for the open-source core |
| `external-vendor/mkdirs/` | [MkThingsHQ/mkdirs](https://github.com/MkThingsHQ/mkdirs) | `5ba423d494f82135b4177252b238e0a1f148618c` | 422 | Apache-2.0 |
| `external-vendor/supabase-saas-auth/` | [Edraid/nextjs-supabase-saas-starter](https://github.com/Edraid/nextjs-supabase-saas-starter) | `f92b8a894d237bc16d839f13b342e89b9a4a6dc7` | 67 | MIT |

Every folder has a `.SOURCE-COMMIT` file identifying the exact upstream revision. Original source files, license notices, README files, assets, tests, configuration, and lockfiles are retained. Only upstream Git metadata is omitted; the destination repository owns the commits that contain these snapshots.

## Integrity verification

The vendor workflow is [`.github/workflows/vendor-external-sources.yml`](../.github/workflows/vendor-external-sources.yml). It checks out the pinned upstream commits, copies their working trees, force-adds the snapshot paths (including paths that destination ignore rules might otherwise hide), and compares the staged Git tree against the upstream Git tree.

The independent audit of the committed `main` tree confirmed:

- 7,802 upstream file entries across the three sources.
- 0 missing source paths.
- 0 file-mode, object-type, or blob-SHA mismatches.
- 0 unexpected files inside source folders, excluding each `.SOURCE-COMMIT` marker.

The audit compares Git object IDs and modes; it is stronger than checking file counts alone.

## Clone

Use a normal clone:

```bash
git clone https://github.com/MantiqatiX/New-production-code.git
```

No `--recurse-submodules` flag or submodule initialization is needed. The actual source files are already committed under `external-vendor/`.

## Preservation and reuse rules

1. Keep each upstream project in its own directory.
2. Do not merge dependencies, environment files, databases, runtime configuration, or code between projects.
3. Do not edit the snapshot in place. Put any experiments, patches, compatibility layers, or derived implementations in a separate location and record their upstream origin.
4. Preserve each upstream license and notice when reusing code. Check the license and any trademark or enterprise restrictions before redistribution.
5. Never copy upstream demo credentials, secrets, production data, or private user data.
6. Updating a source means choosing a new upstream commit deliberately, updating the pinned SHA in the vendor workflow, rerunning the import, and verifying the complete tree again.

## Scope

This repository is an independent source and template library. These snapshots are not automatically integrated into MantiqatiX or into one another. No build, deployment, or runtime certification is implied by a successful snapshot-integrity check.

For the architectural inventory and preliminary review findings, see [External Source Catalog](EXTERNAL-SOURCE-CATALOG.md).
