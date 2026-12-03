# Supply-chain and framework security audit

Audit date: 2026-12-03  
Scope: `derived/supabase-saas-auth/` and its GitHub Actions workflows.

## 1. Framework version finding

The GitHub Actions log for the previous quality run installed Next.js 15.1.2 from the package's broad `^15.0.0` range.

That version is below multiple security fixes affecting the Next.js App Router:
- The December 2025 React Server Components security advisory lists 15.1.9 as the original fixed release for the 15.1 line.
- The January 26, 2026 React Server Components denial-of-service advisory lists 15.1.12 as fixed for the 15.1 line and 15.5.10 for the 15.5 line.
- The October 14, 2026 Next.js Image Optimization RCE advisory lists 15.5.28 as fixed.
- The November 3, 2026 Next.js cross-client response injection/disclosure advisory lists 15.5.29 as fixed.

The package therefore now pins:
- `next: 15.5.29`
- `eslint-config-next: 15.5.29`

This moves the starter onto the maintained Next.js 15.5 line and beyond the published fixed versions above. It is not a substitute for ongoing advisory monitoring.

Primary references:
- https://nextjs.org/blog/CVE-2025-66478
- https://react.dev/blog/2025/12/03/critical-security-vulnerability-in-react-server-components
- https://github.com/vercel/next.js/security/advisories/GHSA-2464-fhr4-w9xw
- https://github.com/vercel/next.js/security/advisories/GHSA-pc58-hwjq-p385
- https://nextjs.org/support-policy

Next.js' support policy states that security releases for Next.js 15 continue through January 31, 2027. Review the policy again before selecting the framework version for a new project.

## 2. Lint gate

The previous workflow failed before TypeScript and production build:
- Unescaped apostrophes in the forgot-password page.
- Unescaped apostrophes in the API-key page.
- Unescaped apostrophes and an unused import in the invitation page.
- An unescaped apostrophe in onboarding.
- An unused React hook import in the toast component.

These source issues have been corrected on the quality branch. The lint script now uses ESLint CLI and explicitly includes JavaScript, JSX, TypeScript, and TSX files.

## 3. Dependency Review API finding

The repository's Dependency Review action returned `Forbidden` when requesting the dependency diff. GitHub's documentation lists the repository Dependency Graph as a prerequisite for the Dependency Review action.

The workflow now:
1. Keeps the Dependency Review result visible but non-blocking when the endpoint is unavailable.
2. Installs the standalone SaaS Auth package dependencies.
3. Runs `npm audit --audit-level=high` against that package's resolved dependency tree.

This fallback does not replace repository-wide Dependency Review. Enable Dependency Graph under the repository's security settings to restore the full action.

Reference:
- https://docs.github.com/en/code-security/how-tos/secure-your-supply-chain/manage-your-dependency-security/configure-dependency-review-action

## 4. Reproducibility gap

There is no committed `package-lock.json` or `npm-shrinkwrap.json` inside the standalone package at the time of this audit.

The workflow currently runs `npm install`, which resolves a dependency tree during each run. Before production certification:
- Generate and commit a reviewed `package-lock.json`.
- Use `npm ci` in CI and deployment builds.
- Regenerate the lockfile only through controlled dependency updates.
- Run npm audit on the committed lockfile.

## 5. Current release state

| Control | State |
|---|---|
| Patched Next.js version selected | Implemented on quality branch; CI pending |
| JSX lint corrections | Implemented on quality branch; CI pending |
| Dependency Review fallback | Implemented on quality branch; CI pending |
| Full repository Dependency Graph review | Blocked by repository setting |
| Committed lockfile | Missing |
| Production security certification | Not granted |
