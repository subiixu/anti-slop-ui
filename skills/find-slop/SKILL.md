---
name: find-slop
description: Use when Anti Slop UI is turned on in a project that has screens, or when an Anti Slop UI brief asks to scan the UI. Lists the AI-looking UI with a before and after for each, and changes nothing.
---

# Find the slop

Goal: `.araniko/plugins/anti-slop-ui/findings.json` lists everything in this project's UI that looks AI-made, each with a before and an after the user can judge at a glance in the Anti Slop UI tab. **Scan only. Don't change any UI file.**

Write `findings.json` in the project's own folder, where the tab reads it, not only in a worker's copy.

## Steps

1. Write `findings.json` with `"state": "scanning"` first, keeping any findings already in it.
2. Read `.araniko/plugins/anti-slop-ui/ui-rules.md`: its direction, what the project uses, and its "Exceptions". Never raise an exception again.
3. Look at what people see. Find the files that draw the UI (pages, components, styles, theme and token files, copy). If the app runs locally without real accounts or real data, run it and look at the main screens; otherwise read the code.
4. Check every screen against the signs below. Judge it as a user would: one sign used once on purpose is not slop; the same default everywhere is.
5. Decide the `level`:
   - `heavy`: many signs across colour, type, icons and copy.
   - `light`: mostly designed, a few signs. Raise only those, and keep the existing look.
   - `none`: say so in `summary`, with no findings. Never invent findings to have something to show.
6. Write one finding per pattern per place, not one per line: "Emoji in the sidebar labels" is one finding even if it's eight lines. If the same pattern comes from one shared source (a theme colour, a Button component), raise it once at the source. At most 40 findings, the most visible first.
7. For each finding write the before and after (format below). The after follows `ui-rules.md` and changes only what the finding is about. Don't replace removed decoration with new decoration.
8. Write `findings.json` with `"state": "ready"`. If you couldn't scan, write `"state": "failed"` with the reason in plain words in `error`.

## The signs

**Colour and effects**
- Purple, indigo or violet as the default accent; a gradient from one colour to another on buttons, headings or backgrounds; gradient text.
- Glow, coloured shadows, neon borders, blurred colour blobs, orbs, aurora backgrounds, glass panels.
- Many accent colours in the frame; a different colour for every icon or card.

**Labels and furniture**
- Tiny uppercase or monospace labels above headings ("// FEATURES", "01 — OVERVIEW").
- Uppercase letter-spaced labels used as decoration.
- Badges and chips on everything: "New", "Pro", "Beta", counts in glowing pills.

**Fake status**
- Pulsing dots, "Live", "Online" or "All systems operational" on things that are always true.
- Made-up numbers, sparklines and progress bars that measure nothing.

**Copy**
- Copy that talks about how the app is built: its stack, its model, "powered by", server or build details, or words lifted from the prompt that made it.
- Hype words (supercharge, seamless, unlock, magic, revolutionary, effortless, game-changing), blanket "AI-powered", exclamation marks, greeting headlines.
- A hint that repeats its button; a label written as an instruction; a full stop at the end of a heading or button.
- Claims nobody can back up ("Loved by 10,000+ teams"); placeholder data ("123,456", "John Doe", "Lorem ipsum").

**Emoji and icons**
- Emoji in headings, buttons, labels, lists, empty states or the logo.
- Decorative icons that explain nothing; icons in their own colours; icon tiles with gradients; mixed icon sets.

**Layout and containers**
- Cards inside cards; a tab stuck on a card's edge; a grid of identical bordered boxes for everything.
- A centred stack (badge, headline, two buttons) as the whole first screen; three feature cards with an icon each.
- An app squeezed into a narrow centred column.

**Type and spacing**
- Heavy headings (700 to 900), italic for emphasis, tight letter spacing on small text.
- A default font nobody chose, with no hierarchy beyond bold.
- One-off spacing values, unequal padding on equal things, icons and labels that don't line up, pills everywhere.

**Motion**
- Looping motion with no reason: pulse, shimmer, floating, breathing glow, parallax.
- Bouncy springs, cards that grow on hover, `transition: all`.

**The second trap**
- The "tasteful" version of the same thing: cream background, serif headline, monospace accents, double slashes, grain or noise, bento grids, used because they're in fashion rather than because they fit this product.

## findings.json (the format the tab reads)

```json
{
  "version": 1,
  "state": "scanning" | "ready" | "fixing" | "failed",
  "level": "heavy" | "light" | "none",
  "summary": "<one or two plain sentences for the user>",
  "scanned_at": "<ISO time>",
  "error": "<plain words, for failed>",
  "canvas": {"background": "#0b0b12", "text": "#f4f4f5", "font": "Inter, system-ui, sans-serif"},
  "findings": [
    {
      "id": "f-001",
      "title": "Purple gradient on the main button",
      "kind": "colour",
      "where": "Home, the top section",
      "files": ["src/components/Hero.tsx:42"],
      "why": "<one plain sentence: what it is and why it reads as AI-made>",
      "change": "<one plain sentence: what you'd do instead>",
      "before": {"html": "<preview>", "code": "<the lines as they are>"},
      "after": {"html": "<preview>", "code": "<the lines as they'd be>"},
      "status": "open" | "fixed" | "kept",
      "note": "<optional: anything the user should know>"
    }
  ]
}
```

- `kind` is one of `colour`, `effects`, `labels`, `status`, `copy`, `emoji`, `icons`, `layout`, `type`, `spacing`, `motion`, `other`.
- `canvas` is the app's own page background, text colour and font, so previews sit on the right backdrop.
- `title`, `where`, `why` and `change` are for someone who doesn't read code: no file names, no class names.
- `code` is at most 12 lines each side, only the lines that change.
- Ids stay the same between scans. On a new scan keep `fixed` and `kept` findings as they are, keep the id of anything still there, and number new ones on from the highest.
- Keep the whole file under 600 KB.

## Previews

`before.html` and `after.html` are small drawings of just that piece of the UI (the button, the heading, the card), as close to the real thing as you can make them: the real text, colours, sizes and spacing. The tab draws them side by side.

- About 320px wide at most. The piece only, not the page.
- Style only with `style="..."` on each element. No classes, no `<style>`, no scripts, no images, no `url(...)`, no fonts to load.
- Tags: `div span p h1 h2 h3 h4 button a ul ol li strong em small label code hr br`, and for icons `svg g path circle rect line polyline`.
- Every element starts with no margin and `box-sizing: border-box`; buttons start with the surrounding font and colour. Set everything else yourself.
- The preview sits on `canvas.background`. If the piece lives on a different surface, wrap it in a `div` with that background.
- Emoji are just text. For an icon in the after, draw the project's own icon as an inline `svg`.
- Motion can't be shown. Draw the still state and say what moves in `why`.
- At most 3,000 characters each. If a finding can't be drawn (a whole-page layout, say), leave `html` out and give `code` and a clear `change`.

Done when `findings.json` parses, matches this format, every open finding has a before and after in at least one form, and no UI file changed.
