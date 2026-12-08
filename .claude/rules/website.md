---
paths:
  - "website/**"
---

# Website (Next.js)

- Static export (`output: 'export'`): no server actions, route handlers, middleware or anything else that needs a server at runtime.
- Client components start with `'use client'`.
- Where files go and how to call the backend: `website/docs/CONVENTIONS.md`. `lib/` is generic only; a feature's api calls, components and hooks live together.
- Static images go in `website/public/images/`. Gallery images come from `https://api.tyler-schwenk.com` at runtime.
- JSDoc on exported functions, hooks and components only when the name and types don't already say what it does or what it changes.
- Checks, from `website/`: `npm run lint`, `npm run type-check`, `npm run test`.
