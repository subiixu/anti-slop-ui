# Turn off Anti Slop UI

Goal: everything Anti Slop UI added is gone, the UI fixes already merged stay, and the project still builds.

1. Read `.araniko/plugins/anti-slop-ui.md`.
2. Remove the note between `<!-- plugin:anti-slop-ui -->` and `<!-- /plugin:anti-slop-ui -->` in the agent notes, and the lines between `# plugin:anti-slop-ui` and `# /plugin:anti-slop-ui` in `.gitignore`, markers included.
3. Delete the folder `.araniko/plugins/anti-slop-ui/` (`ui-rules.md`, `findings.json`).
4. **Leave the UI as it is.** Fixes the user agreed to are theirs. Don't put any removed gradient, emoji or badge back.
5. Delete `.araniko/plugins/anti-slop-ui.md`.

Done when the blocks and the folder are gone and the project still builds.
