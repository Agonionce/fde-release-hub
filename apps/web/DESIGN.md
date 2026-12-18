---
name: FDE Release Hub
description: A daylight release desk where every requirement shows the repo that holds it back.
colors:
  canvas: "#F7F8FA"
  surface: "#FFFFFF"
  elevated: "#FFFFFF"
  code: "#F8F9FB"
  rail: "#EEF1F5"
  rail-hover: "#E4E8EE"
  rail-active: "#DDE3EC"
  line: "#E4E7EC"
  line-strong: "#D0D5DD"
  ink: "#1F2329"
  ink-2: "#4B5361"
  ink-3: "#646B77"
  ink-4: "#9AA1AC"
  brand: "#3370FF"
  brand-hover: "#245BDB"
  brand-soft: "#EBF1FF"
  brand-ink: "#1D4FD7"
  st-dev: "#8A93A3"
  st-dev-soft: "#EEF0F3"
  st-dev-ink: "#4B5361"
  st-test: "#F2A50C"
  st-test-soft: "#FFF5DE"
  st-test-ink: "#8A5600"
  st-pend: "#8B5CF6"
  st-pend-soft: "#F2ECFF"
  st-pend-ink: "#6234D4"
  st-merged: "#1B9AD6"
  st-merged-soft: "#E3F4FC"
  st-merged-ink: "#0A6596"
  st-rel: "#2EA44F"
  st-rel-soft: "#E6F6EA"
  st-rel-ink: "#17743A"
  alert: "#E0245E"
  alert-soft: "#FDECF1"
  alert-ink: "#B4153F"
  alert-line: "#F6C1D0"
  debt: "#F07B1D"
  debt-soft: "#FFF2E5"
  debt-ink: "#A84B00"
  debt-line: "#FBD3AE"
  tile-1: "#1F2329"
  tile-2: "#3370FF"
  tile-3: "#17743A"
  tile-4: "#6234D4"
  tile-5: "#0A6596"
  tile-6: "#A84B00"
typography:
  headline:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Segoe UI\", \"Microsoft YaHei\", \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
  title:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Segoe UI\", \"Microsoft YaHei\", \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "20px"
  body:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Segoe UI\", \"Microsoft YaHei\", \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "13px"
    fontWeight: 400
    lineHeight: "20px"
    fontFeature: "'tnum' 1"
  body-small:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Segoe UI\", \"Microsoft YaHei\", \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "12px"
    fontWeight: 400
    lineHeight: "18px"
  label:
    fontFamily: "-apple-system, BlinkMacSystemFont, \"PingFang SC\", \"Hiragino Sans GB\", \"Segoe UI\", \"Microsoft YaHei\", \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "11px"
    fontWeight: 500
    lineHeight: "16px"
  mono:
    fontFamily: "ui-monospace, \"SF Mono\", \"JetBrains Mono\", Menlo, Consolas, monospace"
    fontSize: "11px"
    fontWeight: 400
    lineHeight: "16px"
rounded:
  plank: "2px"
  sm: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  hair: "2px"
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.surface}"
    typography: "{typography.title}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-primary-hover:
    backgroundColor: "{colors.brand-hover}"
  button-primary-active:
    backgroundColor: "{colors.brand-ink}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-secondary-hover:
    backgroundColor: "{colors.canvas}"
  button-ghost:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-ghost-hover:
    backgroundColor: "{colors.rail-hover}"
    textColor: "{colors.ink}"
  button-danger:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "32px"
  button-danger-soft:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.alert-ink}"
    rounded: "{rounded.md}"
    padding: "0 10px"
    height: "28px"
  input-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    padding: "6px 10px"
  pill:
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 6px"
    height: "20px"
  status-pill-developing:
    backgroundColor: "{colors.st-dev-soft}"
    textColor: "{colors.st-dev-ink}"
  status-pill-testing:
    backgroundColor: "{colors.st-test-soft}"
    textColor: "{colors.st-test-ink}"
  status-pill-pending-merge:
    backgroundColor: "{colors.st-pend-soft}"
    textColor: "{colors.st-pend-ink}"
  status-pill-merged:
    backgroundColor: "{colors.st-merged-soft}"
    textColor: "{colors.st-merged-ink}"
  status-pill-released:
    backgroundColor: "{colors.st-rel-soft}"
    textColor: "{colors.st-rel-ink}"
  rollback-badge:
    backgroundColor: "{colors.alert}"
    textColor: "{colors.surface}"
    rounded: "{rounded.sm}"
    height: "20px"
  back-merge-badge:
    backgroundColor: "{colors.debt-soft}"
    textColor: "{colors.debt-ink}"
    rounded: "{rounded.sm}"
    height: "20px"
  requirement-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "12px"
  kanban-column:
    backgroundColor: "{colors.rail}"
    rounded: "{rounded.xl}"
    width: "216px"
  nav-item:
    textColor: "{colors.ink-2}"
    typography: "{typography.body}"
    rounded: "{rounded.md}"
    height: "32px"
    padding: "0 8px"
  nav-item-active:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.ink}"
  segmented-control:
    backgroundColor: "{colors.rail}"
    rounded: "{rounded.md}"
    padding: "2px"
  segmented-control-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    height: "28px"
  banner-alert:
    backgroundColor: "{colors.alert-soft}"
    textColor: "{colors.alert-ink}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  banner-debt:
    backgroundColor: "{colors.debt-soft}"
    textColor: "{colors.debt-ink}"
    rounded: "{rounded.lg}"
    padding: "10px 14px"
  dialog:
    backgroundColor: "{colors.elevated}"
    rounded: "{rounded.xl}"
    padding: "16px 20px"
  sheet:
    backgroundColor: "{colors.elevated}"
    width: "640px"
  sidebar:
    backgroundColor: "{colors.rail}"
    width: "248px"
---

# Design System: FDE Release Hub

## Overview

**Creative North Star: "The Release Desk"**

A daylight workbench for PMs and 发布经理 who keep it open all day. Cool paper ground, white work surfaces, and a tinted slate rail make a calm, Linear / 飞书项目 caliber product shell; the colour in the room belongs almost entirely to *state*. Five status hues on one ramp tell you where a requirement sits, two alarm colours tell you what is wrong, and Feishu blue tells you where to act. Nothing else is decorated. An **Obsidian** night palette mirrors every token for late release windows (明亮 / 暗夜 / 跟随系统); the frontmatter lists the Daylight values, and [Themes](#themes-daylight--obsidian) lists Obsidian.

Density is the job, not a compromise. The body runs at 13px with tabular numerals, labels at 11px, controls at 28–32px tall, and the board fills the width with five equal columns. Hierarchy comes from weight (500/600), ink steps, and hairline borders, never from size jumps or ornament. Evidence (branches, SHAs, versions, repo names, event types) is set in mono so it reads as fact, distinct from prose.

The signature is the **plank gauge**: every repo a requirement touches is drawn as a five-step bar, and a dark vertical waterline sits at the shortest plank. The aggregate status is *read off the geometry*, not told by a single label. The product mark repeats the same idea (three uneven planks under an amber waterline).

**Key Characteristics:**
- Light, flat, hairline-bordered; depth only where something floats.
- Colour is semantic: status ramp, rollback red, back-merge orange, action blue.
- 13px system sans (PingFang SC first for Chinese), mono reserved for evidence.
- Compact controls (24/28/32px), 4px grid, 2px plank gaps.
- Risk surfaces (回滚待重发, 待反合) are loud and never buried.

## Colors

A cool-neutral daylight palette that stays quiet so a single status ramp and two alarm colours can carry meaning.

### Primary
- **Feishu Blue** (brand): primary buttons, selection, focus outline, caret, active nav icon, checked switch, info banner, trunk-based mode badge. Hover deepens to **Pressed Blue** (brand-hover); active and on-soft text use **Blue Ink** (brand-ink); selected/soft fills use **Blue Wash** (brand-soft). Text selection is the same blue at 18% alpha.

### Secondary (the status ramp)
Each of the five canonical statuses owns a triplet: a solid (dots, plank segments, column header dot), a soft fill and an ink (pills, chips).
- **Slate** (st-dev, st-dev-soft, st-dev-ink): 开发中. Also neutral meta pills (CI 排队, 待评审, 已关闭).
- **Amber** (st-test, st-test-soft, st-test-ink): 测试中. Also 发布中, CI 运行中, and the dashed border of a candidate VersionPill.
- **Violet** (st-pend, st-pend-soft, st-pend-ink): 待合入.
- **Cyan-Blue** (st-merged, st-merged-soft, st-merged-ink): 已合入. Also Release 分支 type and branch-release mode badge.
- **Green** (st-rel, st-rel-soft, st-rel-ink): 已发布. Also live VersionPill, CI 通过, 评审通过, connected-backend dot.

### Tertiary (the alarms)
- **Rollback Carmine** (alert, alert-soft, alert-ink, alert-line): 回滚待重发 badge and card strip, rolled-back VersionPill (struck through), 已回滚, rollback banner and danger dialogs; also failure states (CI 失败, 要求修改, ErrorState, invalid field, required asterisk).
- **Back-merge Orange** (debt, debt-soft, debt-ink, debt-line): 待反合 badges, rail dots and banner; Hotfix release-type pill.

### Neutral
- **Cool Paper** (canvas): app ground, dialog/sheet footers, disabled inputs.
- **Surface** (surface; white in Daylight): cards, header strip, filter bar, tables, inputs.
- **Elevated** (elevated; white in Daylight, one step lighter than surface in Obsidian): dialogs, sheets, toasts, the selected segment thumb, Feishu cards.
- **Code** (code): code blocks and webhook JSON previews.
- **Tile** (tile-1…6): solid business-key tiles and the product mark's base; white key text in both themes.
- **Slate Rail** (rail / rail-hover / rail-active): sidebar, kanban column wells (at 70%), segmented-control track, ghost hover and active nav fills.
- **Hairline** (line) and **Firm Hairline** (line-strong): card and section borders; input and secondary-button borders, dashed empty slots.
- **Ink ladder** (ink, ink-2, ink-3, ink-4): primary text; secondary text and branch labels; meta text, counts, timestamps; icons, chevrons and disabled text only.

### Named Rules
**The Status-Owns-Hue Rule.** The five status hues mean status (or a directly analogous pipeline state). They are never used for decoration, categories or emphasis.

**The Two Alarms Rule.** Carmine means rollback or failure; orange means back-merge debt or Hotfix. Priority stays in ink (P0 solid ink, P1/P2 outlined), so an alarm colour on screen is always a real risk.

**The Blue-Means-Act Rule.** Feishu Blue marks where to act or what is selected/focused. It is not a status colour and not a fill for large areas.

**The Feishu Quarantine Rule.** The Feishu template palette (header bars, header tints and title inks per template colour, each with a Daylight and an Obsidian tone in `FEISHU_TEMPLATE`) lives only inside FeishuCard / FeishuMessage previews, where it imitates Feishu desktop in both modes. The card body itself uses workspace tokens (elevated surface, line, ink ladder, rail tags), and no template colour leaks into the workspace chrome.

## Themes (Daylight / Obsidian)

Three modes: **明亮** (light), **暗夜** (dark), **跟随系统** (system, the default). The choice persists in `localStorage['fde.theme']`; in system mode the app follows live `prefers-color-scheme` changes without a reload. A pre-paint script in `index.html` stamps `html.dark`, `data-theme` and `color-scheme` before first paint (zero white flash, native scrollbars and `<select>` menus match), and an inline `html` background covers the moment before CSS arrives.

**Mechanism.** Every colour is an RGB-channel variable (`--c-surface: 255 255 255`) declared under `:root` (Daylight) and `.dark` (Obsidian); Tailwind maps each token to `rgb(var(--c-…) / <alpha-value>)`, so components use the same classes in both themes and alpha modifiers (`bg-rail/70`, `ring-brand/20`) keep working. Shadows (`--sh-card/raised/overlay`), skeleton shimmer, scrollbars, placeholder, selection and caret are variables too. A one-frame `theme-switching` guard suppresses colour transitions during a flip.

**Obsidian values** (same token names as the frontmatter):

| Group | Tokens → Obsidian |
| :--- | :--- |
| Surfaces | rail #0D1017 · rail-hover #1A202E · rail-active #232B3D · canvas #11141C · surface #181C26 · elevated #1F2533 · code #131720 |
| Lines & ink | line #252C3B · line-strong #343E52 · ink #F0F3F8 · ink-2 #B8C1CF · ink-3 #8A95A7 · ink-4 #5E687A |
| Brand | brand #4C8DFF · brand-hover #699FFF · brand-soft #182747 · brand-ink #96BEFF |
| Status (solid / soft / ink) | dev #8E98A8 / #232836 / #C5CDD9 · test #F5B027 / #332610 / #FCD36D · pend #A37CFA / #281F45 / #D0B9FF · merged #33B1EB / #132C3F / #82D5FA · rel #3FB950 / #142F20 / #82E88B |
| Alarms (solid / soft / ink / line) | alert #F24976 / #391725 / #FF9AB3 / #6E243D · debt #F48C36 / #362213 / #FDBA74 / #6B3C18 |
| Tiles | #343E52 · #3367E0 · #1B783C · #6846D6 · #0E689A · #A0520E |

**The No-Pure-Black Rule.** Obsidian never uses #000 for a surface. Depth is a luminance ladder, `rail < canvas < surface < elevated`, plus 1px lines; shadows are black-based but restrained, and the only black is the modal scrim (45% Daylight / 65% Obsidian, 1px blur).

**The Same-Class Rule.** Components never branch on theme for colour: use `bg-surface`, `bg-elevated`, `bg-code`, `border-line`, `text-ink*` and the status/alarm triplets. `text-white` appears only on solid brand, alarm, success and tile fills; text on solid ink uses `text-surface` (P0), because Obsidian ink is near-white. The one sanctioned JS branch is `FEISHU_TEMPLATE[color][resolvedTheme]`, since Feishu head colours are content, not tokens.

**Switcher.** A 3-icon radiogroup (`Sun` 明亮 / `Moon` 暗夜 / `Monitor` 跟随系统, `aria-label="主题模式"`, roving tabindex, arrow keys) sits at the right end of every page header; 跟随系统's tooltip names the resolved mode. The sidebar footer carries a small copy next to the API-mode dot; the 60px rail and phone header use a single cycle button.

## Typography

**Body Font:** system sans (-apple-system, PingFang SC, Hiragino Sans GB, Segoe UI, Microsoft YaHei, fallbacks)
**Label/Mono Font:** ui-monospace / SF Mono / JetBrains Mono

**Character:** A native, unbranded system face so Chinese and Latin sit together cleanly at small sizes; mono is the only second voice and it means "this is an identifier".

### Hierarchy
- **Headline** (600, 16px / 24px): dialog titles, drawer titles.
- **Title** (600, 13px / 20px): page title in the 48px header, kanban column names, stat values, toast titles (500).
- **Body** (400–500, 13px / 20px, tabular numerals): card titles (500, two-line clamp), nav items, form controls, banners.
- **Body small** (400–500, 12px / 18px): field labels (500, ink-2), hints, descriptions, timeline event names.
- **Label** (500, 11px / 16px): pills, section labels in the rail (业务线, 仓库), meta rows, timestamps, plank captions. Sentence case, no tracking.
- **Mono** (11–12px): requirement keys (PAY-101), repo names, branches, versions, SHAs, event types, business keys, code blocks.

### Named Rules
**The Mono-Is-Evidence Rule.** Mono is used only for identifiers and Git evidence. Prose, labels and numbers in stats stay in sans.

**The Tabular Rule.** `tnum` is on globally; counts, ratios (1/2 仓已发布) and times always align.

**The 11px Floor Rule.** 11px (the 2xs step) is the smallest text size in the workspace. Hierarchy below body comes from weight and ink, not from shrinking.

## Layout

A full-height app shell: 248px slate rail on the left (collapses to a 60px icon rail while the simulator is docked; becomes a 264px slide-in sheet below `lg`), a main column with a 48px white header (breadcrumb business tile + title, actions right), a white business-context strip (mode badges, description, inline `dl` stats, risk banners), then the view body on cool paper.

The 需求 kanban is five equal flex columns (`flex-1 basis-0`) with a 216px minimum (172px when the simulator is docked), 12px gaps and 12–16px padding, scroll-snapping horizontally on narrow screens. Columns are rail-tinted wells (12px radius) holding white cards stacked 8px apart. Tables set a 900–960px minimum and scroll.

The simulator is a non-modal dock: 340px at `lg`, 380px at `xl`, sitting beside the board so it reflows; below `lg` it becomes a 400px overlay. Detail drawers are right sheets (640px, 480px for narrow content). Dialogs are centred at 8vh with widths from 448px to 896px.

Spacing follows Tailwind's 4px grid, with 2px reserved for plank segment gaps. Common rhythm: 4–6px inside pills and rows, 8–12px between card elements, 12px card padding, 16–20px dialog and sheet padding.

## Elevation & Depth

Flat by default with hairline borders; shadows are thin and cool in Daylight (rgba(16, 24, 40, …)) and black-based but restrained in Obsidian, where surface luminance does most of the layering (see Themes). Resting surfaces carry a 1px whisper shadow so white cards lift just off the paper; a card gains a slightly stronger shadow on hover; only things that genuinely float (dialogs, sheets, toasts, the mobile nav and overlay simulator) get the overlay shadow, over the black scrim (45% Daylight, 65% Obsidian).

### Shadow Vocabulary
- **Card** (`box-shadow: 0 1px 2px rgba(16, 24, 40, 0.05)`): resting cards, inputs, primary/secondary buttons, selected segment, active business row.
- **Raised** (`box-shadow: 0 2px 6px -1px rgba(16, 24, 40, 0.08), 0 1px 2px rgba(16, 24, 40, 0.04)`): requirement card hover only.
- **Overlay** (`box-shadow: 0 12px 32px -8px rgba(16, 24, 40, 0.22), 0 4px 10px -4px rgba(16, 24, 40, 0.10)`): dialogs, sheets, toasts, floating rails.

### Named Rules
**The Hairline-First Rule.** Separation is a 1px line before it is a shadow. Raised is a hover response, overlay is for floating surfaces; nothing at rest is heavier than card.

## Shapes

Small, tiered radii that grow with the container: 2px plank segments; 4px pills, tags, priority tags and segmented thumbs; 6px buttons, inputs, nav items, business tiles and code blocks; 8px cards, banners, toasts, business rows and Feishu cards; 12px dialogs, kanban column wells and the empty-state icon frame; full circles for status dots, avatars, switches and count badges. Borders are 1px solid; dashed borders are reserved for "not yet" (empty column slots, the add-business affordance, candidate versions, the rollback slot in a plank).

## Components

### Buttons
Compact and quiet; colour only on the primary action.
- **Shape:** gently rounded (6px; 4px at the 24px xs size). Heights 24 / 28 / 32px, 13px medium text (12px at xs), 14px icon leading.
- **Primary:** Feishu Blue fill, white text, card shadow; hover Pressed Blue, active Blue Ink, disabled at 50%.
- **Secondary (default):** white, firm-hairline border, ink text; hover border goes to ink-4 and fill to paper.
- **Ghost:** ink-2 text, rail-hover fill on hover.
- **Danger / Danger-soft:** carmine fill for destructive confirmation (回滚); white with alert-line border and alert-ink text for in-banner actions (重试, 只看告警需求).
- **Icon button:** 24/32px square, ink-3 glyph, rail-hover on hover; always labelled.
- **Loading:** spinner replaces the leading icon, `aria-busy` set.

### Chips (Pills)
- **Style:** 20px high, 4px radius, 11px medium text, 6px horizontal padding, optional 6px dot or 12px icon. Soft fill + ink text from the owning tone.
- **Variants:** StatusPill (status triplet with dot); ReleaseStatus / CI / Review / MR pills (mapped onto the same ramp); WorkflowModeBadge (bordered, blue for 主干, cyan for 分支); RollbackBadge (solid carmine, white, rotate icon); BackMergeBadge (orange soft with debt-line border); VersionPill in mono (green live, struck-through carmine rolled-back, dashed amber candidate); PriorityTag (18px mono, ink-only).

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** white on a rail-tinted column well.
- **Shadow Strategy:** card at rest, raised on hover (see Elevation).
- **Border:** hairline; alert-line when the requirement carries a rollback alert, plus a full-bleed carmine strip across the top reading 回滚待重发 with the from→to versions in mono.
- **Internal Padding:** 12px; key + priority + avatar row, two-line title, plank gauge, version pills, owner/relative-time footer.
- **Flash:** a card whose status just changed plays `flash-ring` once (blue wash fading to white with a 3px blue ring, 2.4s) and scrolls itself into view.

### Inputs / Fields
- **Style:** white, 1px firm hairline, 6px radius, 6×10px padding, 13px text, card shadow; label above in 12px medium ink-2, hint/error below in 12px.
- **Focus:** border turns Feishu Blue with a 2px blue ring at 20%; hover border goes to ink-4. Global `:focus-visible` is a 2px blue outline offset 2px.
- **Error / Disabled:** `aria-invalid` swaps border and ring to carmine; disabled sits on paper with ink-3 text.
- **Select / Switch / Checkbox:** select reuses the field with a chevron; switch is a 28×16 pill (blue on, firm-hairline off); checkbox is a bordered row that tints blue-wash when checked.

### Navigation
- **Sidebar rail:** slate rail, 48px brand row (logo mark + 15px semibold wordmark), three 32px nav items with 16px icons (active: rail-active fill, ink text, blue icon), then 业务线 rows (business tile, name, mono key, released ratio, mode badges, back-merge chip, carmine rollback count), then the active business's repo list with live versions in mono and orange 待反合 dots. Footer shows the API mode dot.
- **Collapsed rail:** 60px icon-only column with business tiles and corner dots (carmine count or orange debt dot).
- **View tabs / segmented control:** rail track with 2px inset; selected segment is white with card shadow and ink text.

### Banners
Full-width, 8px radius, 1px tone border, soft tone fill, 16px icon, semibold title with supporting text at 90%. Tones: alert (rollback), debt (back-merge), info (blue). Actions sit right as danger-soft xs buttons.

### Plank Gauge (signature)
One row per repo: mono repo name, a five-segment bar (2px gaps, 4px tall in cards, 6px in dense/detail; filled steps in the track's status solid, unfilled in hairline), and the status in the track's ink. When tracks are uneven, the limiting repo's name goes semibold ink, other captions drop to ink-3, and a 2px ink/70 waterline is drawn at the shortest plank across all rows. A rolled-back track shows its fifth slot as a dashed carmine cell and appends · 回滚. Multi-repo gauges add a caption: "n/m 仓已发布 · 最短板 repo". Variants: card, dense (no right-hand captions), detail (column headers naming the five statuses, the limiting step bolded).

### Feishu Card Preview
A faithful imitation of a Feishu interactive card: 3px template colour bar, tinted header with template ink title, 13/21 body with inline code, two-column field grid, grey tag chips, footer note and timestamp. Wrapped as a bot message (blue circular avatar, FDE Release Bot, 机器人 tag). Governed by the Feishu Quarantine Rule.

### Event Timeline
24px circular icon nodes on a 1px hairline spine; event label, mono event type chip, repo and time on one line; summary below; requirement keys and a StatusPill → StatusPill transition when status changed. Rollback events switch node and label to carmine.

### Feedback States
Skeletons are rail-grey shimmer bars (1.6s linear) shaped like the content; empty states are centred with an optional 40px white icon frame, 13px title and 12px description; empty kanban columns show a dashed slot with the status description; ErrorState is an alert-soft panel with a retry button.

### Motion
One expo-out curve (cubic-bezier(0.16, 1, 0.3, 1)) for entrances: dialog 200ms (8px rise + 0.985 scale), sheet 220ms (24px slide), toast 260ms (12px rise with blur clearing); scrims fade 160ms; colour transitions 150ms. `prefers-reduced-motion` clamps all animation and transition to 1ms.

## Do's and Don'ts

### Do:
- **Do** let status hues carry state only, using the solid for dots/planks and the soft + ink pair for pills.
- **Do** show multi-repo state with the plank gauge and its shortest-plank waterline rather than a single status label.
- **Do** keep rollback (carmine) and back-merge (orange) visible in every view: card strip, rail count, banner, pill.
- **Do** set requirement keys, repo names, branches, versions, SHAs and event types in mono; everything else in system sans with tabular numerals.
- **Do** separate surfaces with 1px hairlines and the card shadow; reserve overlay shadow for floating panels.
- **Do** use dashed borders only for "not yet" (empty slots, candidates, add affordances, rolled-back plank slot).
- **Do** keep Feishu template colours inside the Feishu card preview.

### Don't:
- **Don't** use carmine or orange for priority, emphasis or decoration; P0 is solid ink.
- **Don't** introduce a sixth status hue or reuse a status hue for categories.
- **Don't** set text below 11px or invent new size steps for hierarchy; use weight (500/600) and the ink ladder.
- **Don't** add uppercase tracked kicker labels above sections; section labels are 11px sentence-case ink-3.
- **Don't** use ink-4 for readable text; it is for icons, chevrons and disabled states.
- **Don't** add decorative gradients, glows or heavy shadows; the only gradient is the skeleton shimmer.
