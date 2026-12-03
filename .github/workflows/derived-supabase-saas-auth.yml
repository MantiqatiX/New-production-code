name: Derived Supabase SaaS Auth checks

on:
  pull_request:
    paths:
      - ".github/workflows/derived-supabase-saas-auth.yml"
      - "derived/supabase-saas-auth/**"
  push:
    branches:
      - main
      - "derived/**"
      - "fix/**"
      - "feat/**"
    paths:
      - ".github/workflows/derived-supabase-saas-auth.yml"
      - "derived/supabase-saas-auth/**"

permissions:
  contents: read

concurrency:
  group: derived-supabase-saas-auth-${{ github.event.pull_request.number || github.ref }}
  cancel-in-progress: true

jobs:
  quality:
    name: Lint, typecheck, and production build
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: derived/supabase-saas-auth
    env:
      NEXT_PUBLIC_SUPABASE_URL: https://placeholder.supabase.co
      NEXT_PUBLIC_SUPABASE_ANON_KEY: placeholder-anon-key
      SUPABASE_SERVICE_ROLE_KEY: placeholder-service-role-key
      SUPABASE_AUTH_WEBHOOK_SECRET: placeholder-auth-webhook-secret
      STRIPE_SECRET_KEY: sk_test_placeholder
      NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: pk_test_placeholder
      STRIPE_WEBHOOK_SECRET: whsec_placeholder
      STRIPE_PRICE_STARTER_MONTHLY: price_starter_monthly
      STRIPE_PRICE_STARTER_ANNUAL: price_starter_annual
      STRIPE_PRICE_PRO_MONTHLY: price_pro_monthly
      STRIPE_PRICE_PRO_ANNUAL: price_pro_annual
      RESEND_API_KEY: re_placeholder
      EMAIL_FROM: build@example.test
      NEXT_PUBLIC_APP_URL: https://example.test
    steps:
      - name: Checkout
        uses: actions/checkout@v5

      - name: Set up Node.js
        uses: actions/setup-node@v5
        with:
          node-version: 24

      - name: Install dependencies
        run: npm ci --no-audit --no-fund

      - name: Start local Supabase for schema type generation
        run: npm run db:start:minimal

      - name: Rebuild local database from committed migrations
        run: npm run db:reset

      - name: Generate database types from the migrated schema
        run: npm run db:types

      - name: Print generated database types for review
        run: cat lib/database.types.ts

      - name: Lint
        run: npm run lint

      - name: TypeScript
        run: npm run typecheck

      - name: Billing unit tests
        run: npm run test:unit

      - name: Production build
        run: npm run build

      - name: Stop local Supabase after quality checks
        if: always()
        run: npm run db:stop

      - name: Verify clean package extraction and independent install
        shell: bash
        run: |
          set -euo pipefail
          extracted="$RUNNER_TEMP/supabase-saas-auth-extracted"
          mkdir -p "$extracted"
          git -C "$GITHUB_WORKSPACE" archive --format=tar HEAD derived/supabase-saas-auth \
            | tar -xf - --strip-components=2 -C "$extracted"

          test -f "$extracted/package.json"
          test -f "$extracted/package-lock.json"
          test -f "$extracted/supabase/config.toml"
          test -f "$extracted/.env.example"

          cd "$extracted"
          npm ci --no-audit --no-fund

          cleanup() {
            npm run db:stop || true
          }
          trap cleanup EXIT

          npm run db:start:minimal
          npm run db:reset

          DB_CONTAINER="$(docker ps --filter 'name=supabase_db_' --format '{{.Names}}' | head -n 1)"
          test -n "$DB_CONTAINER"
          docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/checks/security_privilege_checks.sql
          docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/checks/functional_rls_checks.sql
          bash supabase/checks/concurrent_owner_removal.sh "$DB_CONTAINER"

          npm run db:stop
          trap - EXIT

          npm run lint
          npm run typecheck
          npm run test:unit
          npm run build

  database:
    name: Supabase migrations and privilege checks
    runs-on: ubuntu-latest
    timeout-minutes: 20
    defaults:
      run:
        working-directory: derived/supabase-saas-auth
    steps:
      - name: Checkout
        uses: actions/checkout@v5

      - name: Set up Node.js
        uses: actions/setup-node@v5
        with:
          node-version: 24

      - name: Install dependencies
        run: npm ci --no-audit --no-fund

      - name: Start local Supabase
        run: npm run db:start:minimal

      - name: Rebuild local database from migrations
        run: npm run db:reset

      - name: Run SQL privilege regression checks
        shell: bash
        run: |
          set -euo pipefail
          DB_CONTAINER="$(docker ps --filter 'name=supabase_db_' --format '{{.Names}}' | head -n 1)"
          test -n "$DB_CONTAINER"
          docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/checks/security_privilege_checks.sql
          docker exec -i "$DB_CONTAINER" psql -U postgres -d postgres -v ON_ERROR_STOP=1 < supabase/checks/functional_rls_checks.sql
          bash supabase/checks/concurrent_owner_removal.sh "$DB_CONTAINER"

      - name: Stop local Supabase
        if: always()
        run: npm run db:stop
