# External GitHub Source Imports

These are independent public repositories owned by third parties. They are not repositories from the MantiqatiX GitHub account. They are attached as Git submodules at immutable commit SHAs so the complete upstream source trees, assets, and licenses remain intact.

## Selected upstream sources

| Source | Pinned commit | License | Verified role |
|---|---|---|---|
| https://github.com/mercurjs/mercur | 4d643f4c278fb1f0e9828168a41eb0aa4a5c3987 | MIT | Complete multi-vendor marketplace engine, admin/vendor dashboards, seller onboarding, catalogs, commissions and payout integrations. |
| https://github.com/MkThingsHQ/mkdirs | 5ba423d494f82135b4177252b238e0a1f148618c | Apache-2.0 | Complete directory application: listings, categories, collections, search, submissions, authentication, CMS/blog, payments and deployment assets. |
| https://github.com/Edraid/nextjs-supabase-saas-starter | f92b8a894d237bc16d839f13b342e89b9a4a6dc7 | MIT | Smaller reference implementation for Supabase authentication, Google OAuth, multi-tenant roles/RLS, invitations, audit log, dashboard and billing. Treat as a pattern source, not as the platform foundation. |

## Integration policy

1. Preserve each upstream source intact and pinned; do not merge its runtime or environment configuration blindly into MantiqatiX.
2. Review each upstream license and preserve its notices when vendoring any code.
3. Never import upstream secrets, environment values, demo credentials, production databases, or user data.
4. Map capabilities to MantiqatiX requirements before selecting code: Arabic/RTL, Egypt governorate/markaz/village hierarchy, activities then specialties, public catalog, merchants, customers, super-admin, commissions, orders, wallet and payment provider.
5. Run dependency, build, unit, integration, authorization and RLS checks before adopting code into the production application.
6. Keep the upstream submodules separate from the production app until a reviewed integration is complete.

## Checkout

Clone this repository with submodules enabled:

    git clone --recurse-submodules https://github.com/MantiqatiX/New-production-code.git

For an existing clone:

    git submodule update --init --recursive

Important: a submodule makes the complete external repository available at a pinned revision; it is not yet a vendored copy merged into the production application. Integration and adaptation are separate steps.
