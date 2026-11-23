# Native design system

The mobile app uses a quiet emerald palette, neutral surfaces, native system typography,
and a shared spacing scale. Financial values and record status carry the strongest emphasis.
API calls, session handling, financial calculations, and workspace persistence stay in their
existing modules.

## Shared foundations

- `src/theme.ts` owns colors, spacing, radii, text sizes, and transition duration.
- `src/ui.tsx` owns buttons, focused inputs, amount inputs, choices, status badges, notices,
  cards, empty states, settings disclosures, sheet headers, and page transitions.
- `ScreenTitle` gives primary screens the same heading hierarchy. `Heading` is for sections.
- `Touch` provides a minimum 44-point touch height and consistent pressed feedback.
- `Disclosure` keeps its children mounted while collapsed, preserving unsaved account edits.
- Amounts use tabular digits. Status labels include text, so their meaning does not depend on color.
- System fonts scale with the device setting. Narrow layouts simplify the header and record rows;
  the dashboard stacks balance columns when space or text size calls for it.

Use `Choice segmented` for short, related modes such as balance direction. Use
`Choice horizontal` for a long row of filters; ordinary choices wrap so form options remain visible.
Use `Field prominent` for the main transaction amount, with ordinary fields for dates and notes.

## Navigation and forms

The five main tabs remain Home, Utang, Groups, Reminders, and More. Secondary pages have a back
control that restores the originating page and group context. Sheet back returns to the previous
workflow; close dismisses the workflow stack. Busy sheets prevent dismissal, and new sheet content
starts at the top.

Keep inputs inside `KeyboardScrollView` and use `Field` so focus and keyboard measurement stay
connected. Keep the bottom safe area on the navigation container, and top/side safe areas on the
workspace. Sheets handle all four safe-area edges.

Page fades use the native animation driver. Reduced-motion settings suppress fades and sheet
slides. Press feedback is immediate and does not add an animation dependency.

The wallet mark matches the web logo in `clients/web/src/Icons.tsx`. Both clients use the mobile
wordmark style: bold system type, an all-teal “UtangPH”, and slightly tightened letter spacing.
`scripts/generate-assets.ps1` regenerates the matching teal-and-gold launcher icons on sage,
plus the white notification silhouette.
App icon and native configuration changes require a new native build; ordinary component changes
can be loaded by the existing development client.

## Verification

Run the repository client checks and tests, and export both platforms. On constrained machines,
export with one Metro worker:

```powershell
npm.cmd run check
npm.cmd test
npm.cmd run export:android --workspace @untangph/mobile -- --max-workers 1
npm.cmd run export:ios --workspace @untangph/mobile -- --max-workers 1
```

The native regression suite covers navigation, account edits, PIN and password flows, payments,
shared records, reminder retries, media, and keyboard scrolling. The redesign adds checks for
balance visibility, sheet back/dismissal, collapsed settings, password reveal, and narrow-screen
route availability.

Component previews rendered through a browser adapter help review hierarchy and spacing, but do
not verify native layout. Before release, check Android and iOS devices for safe areas, the last
field in each form while the keyboard is open, large text, system back/swipe behavior, and native
photo, attachment, notification, and share dialogs. See `FEATURE_PARITY.md` and `README.md` for the
complete device workflow checklist.
