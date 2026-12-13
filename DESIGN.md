# DESIGN.md

Design system for the Air India Assistant concierge surface. Tokens live in
`src/app/globals.css`; components consume semantic utilities only. Light is
warm ivory **paper**; dark is a low-lit **night cabin**. Vermillion is reserved
for action, active state, and status; brass hairlines provide structure.

## Visual direction

An airline concierge desk rendered with editorial print discipline: generous
ivory paper, deep warm ink, a high-contrast serif greeting, precise monospaced
data, and restrained vermillion/brass accents. Think boarding-pass typography
and departure boards, not a generic SaaS chat card. Effects are quiet; the
content is the ornament.

**Avoid:** AI-purple gradients, glassmorphism, floating blobs, oversized
rounded cards, drop-shadowed "chips", decorative animation that competes with
reading.

## Layout

- Page: full-height warm paper with two faint radial washes (brass top-left,
  vermillion top-right) and a single centered column, `max-w-6xl`.
- Masthead: abstract route mark + "Air India / Concierge" wordmark, supporting
  route codes, and an "Unofficial demo" label.
- Demo notice: one slim bordered strip, not an alarm banner.
- Concierge panel: one bordered surface. On `lg+` it is a two-column grid
  `0.92fr / 1.08fr` — editorial intro + quick actions on the left, transcript +
  composer on the right. Below `lg` it stacks.
- Transcript scrolls inside the panel on desktop (`max-h: min(58vh, 560px)`);
  on mobile the page scrolls naturally.
- Footer: sample-data reminder and exercise attribution in tracked mono.

Breakpoints follow Tailwind defaults; the only structural switch is `lg`
(64rem).

## Color tokens

Semantic variables flip automatically under `prefers-color-scheme`; components
use `bg-paper`, `text-ink`, `border-line`, etc. and never `dark:` classes.

| Token | Light | Dark | Use |
| --- | --- | --- | --- |
| `paper` | `#f3ede1` | `#141210` | page / canvas |
| `paper-raised` | `#faf6ed` | `#1c1915` | panels |
| `paper-sunken` | `#e9e0ce` | `#0f0d0b` | wells, table headers |
| `ink` | `#1b1916` | `#ede5d6` | primary text |
| `ink-soft` | `#423d34` | `#cfc6b5` | body copy |
| `ink-muted` | `#6e6656` | `#9a9182` | meta labels |
| `line` | `#d7ccb6` | `#38322a` | hairlines |
| `line-strong` | `#bfb08f` | `#4b4336` | emphasis borders |
| `brass` | `#96773f` | `#c8a96c` | decorative rules, dots |
| `brass-strong` | `#6f5427` | `#d8bb80` | brass small text (AA) |
| `vermillion` | `#b93a24` | `#d9644b` | action, active, status |
| `vermillion-strong` | `#972c19` | `#b93a24` | hover |
| `on-vermillion` | `#fbf6ec` | `#1a120f` | text on vermillion |
| `success` / `warn` / `danger` | `#2e6a4e` / `#8a5a12` / `#9e3226` | `#6fae8b` / `#d0a45c` / `#e08a7d` | flight/status |

Verified contrast: ink on paper `15:1`, vermillion text `4.9:1`,
vermillion button `5.3:1`, brass-strong small text `6.1:1`.

## Typography

- **Display:** Fraunces (`--font-fraunces`) for the `h1`, panel titles, and
  Markdown headings. Light weight at large sizes; tracking slightly negative.
- **UI/body:** Geist Sans (`--font-geist-sans`), 13–15px, 1.5–1.75 line height.
- **Data/meta:** Geist Mono (`--font-geist-mono`) for flight rows, source
  labels, uppercase micro-labels, and keyboard hints.
- Exactly one `h1` per page; every other heading is subordinate.
- Micro-labels are uppercase mono, 10px, tracked `0.14–0.3em`.

## Spacing and shape

- 4px base rhythm; component padding 8/10/12/16/24/28px.
- Radii: `lg` (8px) for buttons/inputs, `xl` (12px) for cards and the panel,
  `2xl` (16px) for the outer panel. Pills are limited to status dots/labels.
- Elevation is a hairline border plus at most one soft, low-opacity shadow.

## Components

- **Brand mark:** circular brass hairline with a route arc and two dots.
- **Demo notice:** `i` glyph, mono "Demo notice", readable explanation.
- **Quick actions:** full-width, left-aligned bordered rows with a trailing
  brass arrow that nudges on hover.
- **Message turn:** user turns right-aligned ink chips with mono "You";
  assistant turns are full-width editorial blocks with a vermillion dot,
  "Assistant" label, and hairline.
- **Flight departures:** a "Departures" board with a mock-data badge, mono rows
  (`AI101 · DEL → BOM · 06:00 · INR 6,499`), status dots, and a sample-count
  footnote. One authoritative panel, never duplicated prose.
- **Sources:** "Sources" label with vermillion links and an external arrow.
- **Composer:** bordered well with an sr-only "Message" label, growing-resize
  textarea, vermillion send button, and a mono keyboard hint.
- **Status:** three pulsing vermillion dots plus polite live-region text.
- **Error:** danger-tinted panel with plain-language message and a Retry button.

## Interaction and motion

- Motion is CSS-only (`motion-safe:`), no animation library.
- Turn entrance: `reveal-up` 450ms ease-out.
- Empty desk: route hairline draws in 1.2s; a single dot soft-pulses.
- Loading: three dots soft-pulse with 150ms stagger.
- Hover: background/border shifts and 1–2px arrow nudges, 200ms.
- Reduced motion: `reduce-motion:` variant collapses hover changes; a global
  media rule caps animation/transition duration and disables smooth scrolling.
- Focus: every control has a visible 2px outline with 2px offset, using the
  flipping `ink` token.

## Responsive behavior

- 320–390px: single column, no horizontal page overflow; tables scroll inside
  their own `overflow-x-auto` wrapper.
- After the first message on mobile, the intro paragraph and quick actions hide
  so the conversation is immediately prominent; desktop keeps quick actions.
- 1024px+: two-column concierge panel; the "Desk ready" placeholder appears in
  the transcript column until the first message.

## Accessibility

- Semantic landmarks: `banner`, `main`, `complementary`, `contentinfo`; the demo
  notice is a labeled `region`.
- Transcript is a labeled `list`; each turn is a `list-item`.
- Live status via `role="status"` + `aria-live="polite"`; errors use
  `role="alert"`. The composer has an accessible label and send button; all
  icon-only controls carry `aria-label`.
- Color is never the only signal: status dots are paired with labels/titles,
  and state changes are announced in text.
- Dark mode and reduced motion are first-class; contrast targets AA.

## Data and content rules

- Policy answers must cite sources; never invent policy.
- Flight results must render through the structured departures component and
  carry the mock-data label.
- Unsupported inputs get a clarification, not fabricated alternatives.

## Files

- Tokens, keyframes, reduced-motion rule: `src/app/globals.css`
- Fonts and metadata: `src/app/layout.tsx`
- Page frame/masthead: `src/app/page.tsx`
- Panel, turns, departures, composer, states: `src/components/chat/chat-shell.tsx`
- Demo notice + mock-data label: `src/components/demo-disclosure.tsx`
