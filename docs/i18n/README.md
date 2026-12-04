# Firmware README translations

The existing RL78 and RH850 examples retain English `README.md` and Traditional
Chinese `README.zh-TW.md`. Both entries contain reciprocal language links.
RA6M3 retains its existing Chinese `README.md` and English `README.en.md`.

`firmware_readme_zh_tw.json` contains reviewed translations and source/output
digests for the supported example matrix. It preserves complete sections, literal
code, technical values, links and diagram branches. It is not a translation API.

Run the read-only check with the actual device workspace:

```text
python -B scripts/sync_firmware_readmes.py --device-root <device-workspace>
```

- English changes require reviewing the corresponding Chinese sections and catalog.
- Unknown source text, changed values, broken local links and damaged characters
  stop the check.
- `--write` writes reviewed Chinese entries only after validating the complete
  selected source set. `--project <folder-name>` limits the selection.
- Source comments and command examples retain their original language. Mermaid
  labels are translated while node IDs and branch structure remain unchanged.
- This check does not build firmware, access hardware or publish repositories.
