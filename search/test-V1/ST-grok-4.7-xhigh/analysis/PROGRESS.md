# Analysis progress

Repository: https://github.com/anatal3/repair3d @ fcbb80b45457632eab8fe743f249dba37b71d338
Folder: search/ (15 implementations). Spec was the user prompt; fable-prompt.md was not in the repo.

Status: complete for this phase. No implementation was merged, fixed, or rewritten.

## Implementations

All 15 were listed, compared for near-duplicates, and scored from code that was read or run.

Near-duplicates, not byte-identical:

- S-claude-fable-5.2-high and S-claude-opus-5.6-max(2): 64 identical files, 22 differ. verify.py and spider.py are identical. high is the better of the pair.
- S-claude-opus-5.6 and S-claude-sonnet-5.6-high: same file set, 14 files differ. classify.ts is identical. opus-5.6 is the better of the pair.

## Tests

Shared kit: analysis/testkit/run_blackbox.py
Raw results: analysis/results/blackbox.json and analysis/results/blackbox.md

Executed: classify functions for the Python and TypeScript engines that could be imported, plus full verify/crawl for fable-5.2-max and mistral-5-flash-max against a loopback mock server.

Not executed, and not guessed: Next.js servers, ProjectDiscovery binaries, headless Chrome, live Bertina, live domestic DNS, the implementations' own acceptance tests.

## Deliverables

- analysis/REPORT.md
- analysis/ASSEMBLY_PLAN.md
- analysis/components.json
- analysis/testkit/run_blackbox.py
- analysis/results/blackbox.json
- analysis/results/blackbox.md

Waiting for approval before any assembly.
