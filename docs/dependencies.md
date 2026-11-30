# Keeping dependencies current

## What watches them

| What | Where | When |
|------|-------|------|
| Dependabot | `.github/dependabot.yml` | Monthly. One grouped pull request each for npm (`website/`), pip (`pi/services/website-backend/`) and GitHub Actions. Major versions are skipped on purpose. |
| Dependency audit | `.github/workflows/audit.yml` | Weekly, and when a lockfile or `requirements.txt` changes. Runs `npm audit --audit-level=high` and `pip-audit`. A failed run means a known vulnerability. |
| Checks on every push | `deploy.yml` (website), `pi-checks.yml` (backend) | Website: type check, eslint, vitest, build. Backend: ruff, import check, pytest on Python 3.11 (the Dockerfile's version). |

The audit workflow is separate from the deploy workflows so an advisory never blocks a deploy.

## Monthly routine

1. Open the grouped Dependabot pull requests. If their checks pass, merge them.
2. For the backend, deploy with `pi/scripts/deploy-remote.sh website-backend` after merging (it backs up the database and smoke tests).
3. Look at the audit workflow's latest run. Fix anything it flags.

## Major versions

Dependabot never opens these, so check by hand every few months:

```bash
cd website && npm outdated
cd pi/services/website-backend && pip list --outdated
```

Upgrade one at a time, run the same checks CI runs, and read the project's changelog first. Known holds:

- **eslint 10** and **TypeScript 7**: `typescript-eslint` doesn't support TypeScript 7, and eslint 10 only installs by overriding peer dependencies. Revisit once `eslint-config-next` and `typescript-eslint` list support.
- **`@types/node`**: keep it on the Node version CI and the site build use (22).

## Backend notes

- `requirements.txt` pins every package, so a Pi rebuild gets exactly what CI tested. Python on the Pi image is 3.11; test locally on the same version when you can.
- A missing bearer token is answered with `401` or `403` depending on the FastAPI version, so the tests accept both.
