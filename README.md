# Anti Slop UI

**Stops your app looking like every other AI-built app.**

AI agents reach for the same look every time: purple gradients, glowing blobs, emoji in headings, tiny uppercase labels, cards inside cards, pulsing dots and copy that shouts. Anti Slop UI gives your project a set of UI rules so Nayo stops doing that, and cleans up what is already there.

**On a new project,** Nayo reads the project and writes its UI rules: a short list of what to do and what not to do, fitted to your app's own colours, font and icons. Nayo and its workers follow them every time they touch the UI.

**On a project that already has screens,** Nayo also goes through the UI and lists everything that looks AI-made. Nothing is changed yet. The Anti Slop UI tab shows each one as before and after, with the code behind it. For each one you can agree, keep it as it is, or add a comment. Then you send your choices to Nayo, and Nayo fixes only what you agreed to. What you chose to keep becomes an exception in the rules, so it isn't raised again.

Nayo never renames your product, removes a feature or invents claims. It changes how the UI looks and reads, not what it does.

Turning it on writes `.araniko/plugins/anti-slop-ui/` (the rules, the direction and the list), one marked note in the agent notes, one marked line in `.gitignore`, and `.araniko/plugins/anti-slop-ui.md`. Turning it off removes them all. The fixes already made to your UI stay.

## Credit

The rules are written from two sources, in our own words:

- "The Motivated Move", a gist by birep on the UI smells AI models produce: https://gist.github.com/birep/bb865b2799d3f86d55fde62d7911afbb
- unslop by Damir Sokolovsky (@heydamir), licensed CC BY 4.0, adapted here: https://github.com/heydamir/unslop
