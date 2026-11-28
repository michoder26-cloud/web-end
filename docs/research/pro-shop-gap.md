# Why a web-end shop still looks AI-made: a side-by-side with pro brand sites

Measured on 28 Nov 2026 in a desktop browser 1024 px wide. The references come from the 112-site study list. The web-end side is the "ดีดี" test shop on 0.42.0, built from the shop starter plus a hand-tuned home page.

Aesop and Gucci block automated browsers: one shows a "verify you are human" check and the other returns Access Denied. They were skipped, not bypassed.

## Measurements

| | Apple TH | Nike TH | Off-White | Balenciaga | ดีดี (web-end) |
|---|---|---|---|---|---|
| Share of the page that is photo | high, product bands | high, about 90% | high | **86%** | **34%** |
| Text sizes used | 12–48 | 14–76 | **12, 14, 16 only** | 10–28 | 14–87 (8 sizes) |
| Biggest heading | 34–48 px | 76 px on photo | 16 px | 28 px | **87 px** |
| Header | 44 px, fixed | 60 px with icons | 56 px, fixed, icons only | 90 px, logo centred | 77 px, scrolls away |
| Product card | photo band with 2 pill buttons | portrait photo, text and button on the photo | **3:4 portrait, square corners, 1 px gaps, heart icon** | 3-up, uppercase caption | square, big "add to cart" bar, 2 lines of description |
| Horizontal rows with arrows | yes | **25** | no | no | none |
| Animated or moving elements | **482**, 1 video | many | some | some | **0** |
| Buttons | 8 px radius pill | white pill on photo | none on grid | white, 4 px, thin border, 12 px uppercase | underlined text link |

## What makes the pro sites feel pro

1. **Photos do the talking.** 80–90% of the page is photography, edge to edge, often two photos side by side with no gap. Words are short labels on or under the photo.
2. **Small, quiet type.** Fashion brands use 3 to 5 text sizes, mostly 10–16 px, often uppercase with letter spacing. Only Apple and Nike use big headings, and those sit on a photo or a colour band.
3. **Photos of people and places, not objects on white.** Nike and Balenciaga show the product being worn or used. Isolated objects on white read as stock.
4. **Product grid = photo + name + price.** No description and no add-to-cart bar on the grid. The product opens its own page, where the size picker and bag button live. Cards are 3:4 portrait.
5. **Text and buttons sit on the photo.** A label and one or two small buttons over the lower part of a big photo (Nike, Balenciaga).
6. **Rows you swipe sideways** ("Trending", "Gifts") with small arrow buttons, so the page shows a lot without getting long.
7. **A slim, sticky header** with icons for search, saved and bag. The menu is category names.
8. **Motion is quiet but present.** Images fade in, hover zooms a little, there is a video or an autoplay band. Never zero.

## Where web-end falls short (engine, not content)

| Gap | Today | Needed |
|---|---|---|
| Full-bleed photo pairs | gallery sits inside page margins, with gaps and captions below | a gallery variant `bleed` with 2–3 photos edge to edge and the label and button on the photo |
| Overlay text on tiles | not possible | caption and button over the photo, bottom-left or centred |
| Product card | square, description, large add-to-cart bar | 3:4 portrait, name and price only, whole card links to `/product/{id}`, optional quick-add on hover |
| Swipe rows | none (the guide forbids carousels) | a `row` layout for collection and gallery: one line you scroll sideways, with arrow buttons, scroll-snap and no autoplay |
| Type scale | the hero heading reaches 87 px and pages use 8 sizes | a `quiet` type scale for fashion and brand looks: labels 11–12 px uppercase with letter spacing, headings 22–32 px |
| Header | static, 77 px | sticky, slim (56 px), icons for search, saved and cart |
| Motion | 0 | fade-up on scroll and a slight image zoom on hover, both off under `prefers-reduced-motion` |
| Photos | CC0 objects on white | lifestyle photos with people; the AI must ask the owner for real photos before calling the site finished |

## Process change

Before the AI builds or rebuilds a site, it opens 3–5 sites of the same kind from the study list in a browser. It measures them as in this file and writes a short design brief: photo share, type scale, card shape, header and rows. Then it builds from that brief. It takes structure and proportions only, never words, photos, logos or a site's look as a whole.
