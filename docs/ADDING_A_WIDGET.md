# Adding a widget type (example: `video`)

1. **Shared contract** `packages/shared/src/index.ts`
   - Add `'video'` to `WIDGET_TYPES`.
   - Add a `WIDGET_CATALOG.video` entry: `label`, `description`, `supportsData`, `fields` (drive the admin form automatically), `defaults`.
   - Field types: text, textarea, number, color, image, boolean, select, list (with `itemFields`).
   - For tap actions use a `select` field (`none`/`navigate`/`link`) followed by a value field with `typeField: '<that select's name>'`. The admin then shows nothing for `none`, a dropdown of existing screens for `navigate`, and a URL box for `link`, and clears the value when the type changes.
   - Run `npm run build:shared`.
2. **Admin preview** `apps/admin/src/components/WidgetPreview.tsx`: add a `case 'video'`.
3. **Mobile** `apps/mobile/src/widgets.tsx`: add a `case 'video'` in `Widget`. Install any native module with `npx expo install`.
4. **API**: nothing, unless the widget needs server data mapping (`public.controller.ts`). Validation uses `WIDGET_TYPES` automatically.
5. Verify: `npm run typecheck`, add the widget in the dashboard, publish, check `GET /public/screens/<key>` and the mobile app.

Existing widgets to copy from: `hero`, `features`, `faq` (see `WIDGET_CATALOG`). Multi-column widgets use `props.columns` and the shared `columns()` helper in `WidgetPreview` (phones default to at most 2 columns). Web links must use `link()`/`resolveHref` so unsafe URLs are dropped.

New sections should be animation-ready: on the web add `cms-card` / `cms-btn` / `cms-img` / `cms-st` (+ `--i`) / `cms-px` to the matching elements, and in the app wrap press targets with `Tap`. See "Animations" in AGENTS.md.

Widgets that submit data (see `form`) must post to a public endpoint, validate with the shared validator, and be filtered out of the public screen when their backing data is unavailable.

Old app builds skip unknown widget types, so adding types is backward compatible. Removing or renaming a prop is not: keep old props working.
