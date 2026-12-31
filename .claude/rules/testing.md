---
paths:
  - "modules/*/test/**"
  - "modules/*/budget.json"
  - "modules/*/src/contract.ts"
  - "guard/**"
---

# Testing

1. Write the contract, budget and tests. See them fail, then commit.
2. Martin approves with `npm run approve`.
3. Build until `npm run check` is green, without touching approved files.

- Test through the contract. Use plain data in place of other modules.
- Break the code on purpose. If no test fails, a test is missing.
- A new way to cheat goes into `guard/cheats.ts` as a failing test before it is fixed.
