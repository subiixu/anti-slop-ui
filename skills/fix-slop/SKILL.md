---
name: fix-slop
description: Use when an Anti Slop UI brief lists findings the user agreed to fix or chose to keep. Fixes only those, records the ones kept as exceptions, and updates the list.
---

# Fix what the user agreed to

Goal: every finding the user agreed to is fixed the way the tab showed it, every one they chose to keep is an exception in the rules, and nothing else in the UI changed.

The brief lists findings by id under "Fix these" and "Keep as it is", each with the user's comment if they wrote one. The full findings are in `.araniko/plugins/anti-slop-ui/findings.json`; the rules are in `.araniko/plugins/anti-slop-ui/ui-rules.md`.

## Steps

1. Set `"state": "fixing"` in `findings.json`.
2. For each finding under "Fix these":
   - Make the change its `after` shows, everywhere the pattern appears in the place it names. If it comes from a shared source (a theme colour, a shared component), fix the source.
   - **The user's comment wins.** If it asks for something different from the `after` ("keep the green", "icon instead of removing it"), do what the comment says, within `ui-rules.md`.
   - Change how it looks and reads, never what it does. Don't rename the product, remove a feature, reorder sections or invent content, claims or data.
   - Don't put new decoration where the old one was.
3. Work in this order when several findings touch the same screen: spacing, colour, icons, copy, type, layout, details, motion.
4. For each finding under "Keep as it is": set its `status` to `kept`, and add one line under "Exceptions" in `ui-rules.md`: what, where, and the user's reason if they gave one.
5. Leave findings the brief doesn't name exactly as they are.
6. Run the project's own checks (build, lint, tests). If the app runs locally, look at each changed screen once.
7. Set each fixed finding's `status` to `fixed`. If a fix had to be smaller or different from what was shown, say why in its `note` in plain words. If one couldn't be done, leave it `open` and say why in `note`.
8. If a comment changes how the project wants things done from now on ("we always use the green"), update "What this project uses" in `ui-rules.md` to match.
9. Set `"state": "ready"`.

Done when the project's checks pass, `findings.json` shows the right status for every finding the brief named, kept ones are under "Exceptions", and no other UI changed.
