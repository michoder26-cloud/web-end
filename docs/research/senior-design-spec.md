# What senior-level studio sites do, in numbers

Measured on 29 Nov 2026 in Chrome at 1440×900 and 390×844: computed type styles weighted by characters, colours by area, margins, section padding, image sizes, menus, buttons and motion. Sites from the 112-site study list: burocratik.com, refokus.com, dennissnellenberg.com, unseen.co, obys.agency, bureau.cool, aristidebenoist.com and apple.com. offbrand.studio did not load and is left out. Only structure and proportions are taken, never words, photos, logos, fonts or code.

Three of the eight (unseen, obys, aristide) are one-screen WebGL pieces, so they inform type, colour and motion but not page layout.

## The eight rules the numbers show

| # | Rule | Measured | web-end today |
|---|---|---|---|
| 1 | **One font family, one weight.** Hierarchy comes from size, not bold. | 8 of 8 use one family; body and headings are weight 400–450 | two families, headings 600–700 |
| 2 | **Huge contrast in size.** Body is small, display is enormous. | body 11–18 px; display 72–340 px; ratio 4:1 to 25:1 (Büro 17.6 → 284, Dennis 17.3 → 216, Refokus 18 → 88) | body 17–19, h1 up to 108, h2 56: ratio about 5:1 with a crowded middle |
| 3 | **Big type is set tight.** | display tracking −0.03 to −0.07 em, line height 1.0–1.1; body 1.2–1.6 | −0.025 to −0.045 em, line height 1.08 |
| 4 | **Labels are tiny capitals.** | 10–12 px, uppercase, tracking +0.02 to +0.05 em | 15 px bold eyebrow |
| 5 | **Two neutrals and at most one accent.** | Büro black/white; Dennis #1c1d20 + #999d9e; Unseen #efded9 + #212121; Bureau #dedede + black; Refokus #0f1215 + white + one orange #f75d00 | accent used on buttons, links and bands |
| 6 | **The page runs edge to edge on an uneven grid.** Small outer margins; text starts a third of the way in; lines are short. | outer margin 18–56 px on 1440 (phone 8–20 px); text columns start at 373–492 px; 30–60 characters per line | 1200 px centred box, 48 px gutters, text from the left edge |
| 7 | **Hairlines, not cards. Square or fully round, nothing between.** | sections split by 1 px rules, padding 96–190 px; image radius 0; buttons are pills (radius 320–980 px) or plain underlined words | cards with 3–22 px radius |
| 8 | **Everything moves a little, slowly, with a long ease-out.** | 14–96 elements with transitions per page; 0.3–0.8 s (up to 1.6 s); `cubic-bezier(0.16, 1, 0.3, 1)`, `(0.23, 1, 0.32, 1)`, `(0.7, 0, 0.2, 1)`; smooth scrolling on 3, WebGL on 6 | boutique only: one fade-in |

Menus are almost absent: 3 or 4 words at 11–17 px, fixed over the page, or one floating pill at the bottom (Büro). On phones it is a single "Menu" pill. Photos fill the screen (1440 px wide) or sit in strict 4:5 tiles (256×320).

## What cannot be taken over

- WebGL scenes, cursor effects, sound, loaders: web-end pages are plain HTML and CSS.
- Their typefaces (Commercial Gräphik, Neue Montreal, custom faces) are licensed. web-end carries Inter, Manrope, Space Grotesk, Bricolage Grotesque, Fraunces and Source Serif 4. Inter or Manrope at weight 400–450 with tight tracking is the closest.
- Their photography. A studio look needs the owner's own large, good photos; with weak photos no layout rescues the page.

## Spec for a new web-end style, "atelier"

For studios, architects, photographers and portfolios.

```
font            Inter Variable, weight 420, for everything
body            16px / 1.5
label           11px / 1.2, uppercase, tracking 0.04em
h3              clamp(20px, 1.6vw, 24px) / 1.2, tracking -0.02em
h2              clamp(34px, 5vw, 76px) / 1.05, tracking -0.045em
h1 (display)    clamp(56px, 13vw, 220px) / 0.95, tracking -0.06em
outer margin    clamp(16px, 2.5vw, 40px); no centred max-width box
grid            12 columns, gap 20px; labels in columns 1–4, content from column 5
measure         max 46ch for paragraphs
section         padding clamp(72px, 11vw, 176px) 0; 1px rule on top, colour ink at 14%
colours         background, ink, and the accent only on one band or one word
radius          0 on photos and boxes; 999px on buttons
button          pill, 1px ink border, transparent, 14px, padding 12px 22px; fills with ink on hover
photos          hero 100vw × 86vh; tiles 4:5; no captions over photos, a label row under them
header          transparent, over the hero, 3–4 links at 14px, mix-blend-mode difference
phone           margin 16px, h1 clamp(44px, 15vw, 72px), one "Menu" pill bottom right
motion          0.7s cubic-bezier(0.16, 1, 0.3, 1); sections rise 32px and fade as they enter;
                photos scale from 1.06 to 1 as they enter; links draw an underline left to right;
                all off under prefers-reduced-motion
```

New block shapes this needs:
- **index**: a list of projects as full-width rows (number, name, kind, year) with a hairline between, the photo shown beside the row under the pointer and stacked on phones.
- **statement**: one sentence at h2 size starting in column 5, with a label in column 1.
- **hero layout `display`**: the name set at display size across the full width, over or under one full-bleed photo.
