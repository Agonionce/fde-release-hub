---
version: 1
slug: "apps-web-src-app-tsx"
primary_target: "apps/web/src/App.tsx"
related_targets: []
---

## Scope

Whole workspace surface of `apps/web` (single-page app): business shell, 需求 view (kanban + table + detail drawer), 版本发布 view (list + detail drawer + rollback dialog), 模拟沙盒 view (playbook runner, webhook composer, Feishu outbox), and the simulator side drawer callable from the 需求 header. Visitor mode: **Operate**. Build path: code-led.

## Audience & task

PM / 发布经理 on a daytime office monitor, checking requirement state, version attribution and release manifests many times a day; secondarily running playbooks to watch Git events drive state. Must stay inside Linear / 飞书项目 conventions (brief-pinned).

## Direction contract

THESIS: A release desk where every requirement shows *why* it sits in its column: the repo that holds it back. Refuses the category default of single-status cards dragged by hand.

OWN-WORLD: Light, daylight office. Cool paper ground (#F7F8FA), white work surfaces, a tinted slate rail (#EEF1F5) for the shell. Feishu blue (#3370FF) only for primary actions and selection. Five status hues on one ramp: slate 开发中, amber 测试中, violet 待合入, cyan-blue 已合入, green 已发布; carmine is reserved for rollback, orange for back-merge debt. System sans (PingFang SC) at 13px base, mono only for branches, SHAs, versions, tags.

STORY: Visitor opens on their business, reads five columns, spots a red 回滚待重发 card or an orange 待反合 rail dot, opens the drawer and sees which repo and which version caused it, then rolls back or replays from the simulator without leaving the board.

FIRST VIEWPORT: Left 248px rail (business switcher with key tiles, mode badges, alert counts, repo list with versions and back-merge dots). Main: compact header (business name, inline stats, view tabs, filters, 新建需求, 模拟器 button top-right), optional rollback banner, then five equal kanban columns filling the width.

FORM: Brief-pinned Linear / 飞书项目 product shell; signature move: the **plank gauge** — each card draws one five-step bar per repo with a vertical waterline at the shortest plank, so the aggregate status is read, not told. Status transitions flash the moved card once. seed: none (brief-pinned; no roll run). Direction pinned in the user's own words — task brief: "Design and implement a Linear / 飞书项目 (Feishu Project) caliber frontend workspace for FDE Release Hub"; confirmed answer (2026-12-17): "以高密度日常 PM 工作台为主体（保持 Linear / 飞书项目的真实生产级产品质感，不做玩具感引导页）". Per new-work, a user- or brief-pinned direction beats the roll.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Unresolved

- Backend (`fde-be`) not ready; verification runs with `VITE_API_MOCK=true` in-memory engine.
