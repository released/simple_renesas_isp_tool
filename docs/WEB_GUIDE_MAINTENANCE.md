# Web guide sources and projection

RL78, RH850 and RA6 use Markdown sources, reviewed JSON data and the shared
JavaScript projection. Their public pages use the same renderer, stylesheet,
chapter navigation and language runtime.

| Responsibility | Source |
| --- | --- |
| Reading tasks and MCU family destinations | `scripts/guide_entry_catalog.json` |
| Chapter layout and stable bookmark ownership | `scripts/web_guide_layout.json` |
| Tool operations | `docs/TOOL_INTERFACE_OPERATIONS_zh-TW.md` |
| RL78 and RH850 technical chapters | The corresponding `docs/*_zh-TW.md` sources |
| RA6 technical chapters | `docs/ra6/*.md` |
| RA6 portable measurement fields | `docs/data/ra6_guide_measurements.json` |
| Boot footprint data | `docs/data/boot_flash_usage.json` |
| English translations bound to source text | `docs/i18n/guide_english.json` |
| Protocol-independent Flash/IDE workshop for every model | `docs/FLASH_LIBRARY_WORKSHOP_zh-TW.md` and `scripts/flash_workshop_content.mjs` |

## Authoring and checking

Supply the existing consolidated website checkout as the explicit argument:

```text
node scripts/sync_bootloader_guides.mjs <released.github.io checkout>
node scripts/sync_bootloader_guides.mjs <released.github.io checkout> --check
```

- Normal projection updates chapter Markdown, English pages, shared reader shells,
  route maps and the website's runtime/declaration projections.
- `--check` compares those outputs without rewriting them.
- The earlier RH850 entry remains available for compatible callers.
- The RA6 report importer is an engineering utility. It does not own public prose
  or page projection.
- PDFs are exported from the same rendered print chapter in each language.
  Inspect changed tables and figures after export.
- The Flash workshop joins the existing porting chapter through the shared
  JavaScript planner. Model quick links and vendor-library search terms use the
  existing navigation catalog; no separate platform renderer is required.
- `scripts/test_flash_workshop.mjs` checks the workshop's language/technical
  bindings. `scripts/test_web_optimization.ps1 -FlashWorkshop -WebRoot <checkout>`
  checks actual model journeys and exports six focused PDFs plus the RA6 books.
  Exports use the shared print layout and public URLs rather than loopback links.
  Firmware compilation and board acceptance remain separate.

Technical literals, links, diagram branches and headings remain bound across the
language pair. New MCU families extend the shared catalog and layout, with
platform-specific configuration and evidence kept in their technical chapters.

Existing URLs and explicit anchors remain compatibility interfaces. RA6 permits
the same local anchor on different pages. Such ambiguous names do not receive an
unqualified home-page redirect.

## Publication checks

- The website publisher checks the union of the remote-base/candidate diff,
  staged/unstaged edits and untracked files.
- A clean worktree with an outgoing commit still selects its affected source hooks.
- RA6 publication requires the canonical Tool checkout through `ReferenceRoot`,
  using the same common `--check` entry as the other MCU guides.
- A changed remote, a mismatched canonical source or a failed hook stops publication.
- Documentation projection does not establish hardware acceptance or release a
  withheld firmware project. I2C evidence remains separate from UART/Xmodem.

Focused checks include `tests/guide_localization_tests.mjs`,
`scripts/verify_guide_entries.mjs`, `scripts/verify_web_guide_layout.mjs` and the
website's `scripts/test_publication_scope.ps1`. Browser/PDF checks use an isolated
installed Chromium profile and the common loopback preview server.
