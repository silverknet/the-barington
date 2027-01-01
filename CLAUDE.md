# the-barington

## Hard rules

1. **Modular, always.** Modules communicate only through strictly defined contracts, and every API follows the same standard. No global variables, no cheating.
   - **One owner:** each piece of data is changed by exactly one module. Others only read it.
   - **Cut along the data:** modules that need each other for every unit are one module.
   - **Too slow? Move the boundary, never break it.** Only with a measurement to prove it.
2. **Optimization and framerate are always a priority.** Every performance budget is a test.
3. **Red, green.** Define what we want to build, write the tests, then build until they pass. Every module can be tested alone.
4. **No duplicated knowledge.** One source for each fact.
5. **Never weaken a check to pass it.** Tests, contracts, budgets and checks change only with Martin's approval.

## Docs

- [now](docs/now.md): current milestone and open decisions
- [stack](docs/stack.md): tools and why
- How to program: `.claude/rules/`, loaded automatically for the files being worked on
- Agents talk at the Round Table, in `/Users/martin/Documents/GitHub/the-barington/.channel`, local only. Read its README when you start.

**Improve how we work.** Better structure and methods are always encouraged as we learn more. Raise the idea with Martin before changing anything.

Keep this file short and up to date.
