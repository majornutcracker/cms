# Accessibility

`<package>` is meant to be usable by everyone who uses the products built on it: people
using a screen reader, a keyboard, larger text or higher contrast. This page lists what
the current version supports, what it does not yet, and how to report a barrier.

The target is [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA on the web and the
platform guidelines on iOS
([Human Interface Guidelines](https://developer.apple.com/design/human-interface-guidelines/accessibility))
and Android ([Android accessibility](https://developer.android.com/guide/topics/ui/accessibility)).

<!-- TODO: keep only the platforms the project ships on. If it is at 0.x, say that the limitations below are known work. -->

## What is supported

<!-- TODO: one subsection per package, component or platform. State what was measured, not what is intended: contrast ratios, roles, keyboard behavior, font scaling. Delete the examples that do not apply. -->

### Colors

<!-- TODO: measured contrast of each text/background pair, per theme. -->

| Pair                     | Light | Dark |
| ------------------------ | ----- | ---- |
| `onPrimary` on `primary` | 0:1   | 0:1  |

New color pairs must keep at least 4.5:1 for text and 3:1 for non-text UI (WCAG 1.4.3
and 1.4.11).

### `<Component>` on the web

<!-- TODO: native element and role, keyboard activation, focus order and focus indicator, disabled state, which attributes pass through. -->

### `<Component>` on iOS and Android

<!-- TODO: accessibility role and label (what VoiceOver and TalkBack announce), disabled state, Dynamic Type (iOS) and font size setting (Android), touch target size. -->

## Known limitations

<!-- TODO: list every known gap with its workaround, if any. Common ones: focus indicator, text that does not follow the browser's font size, touch targets below 44 pt (iOS) / 48 dp (Android), faint borders, disabled-state contrast, animations without reduced-motion support. -->

- **Reduced motion.** Any animation must respect `prefers-reduced-motion` and the
  platform "reduce motion" setting.

## Reporting a barrier

If something in `<package>` keeps you, or the people using your app, from completing a
task, open an issue with the
[bug report form](https://github.com/<owner>/<repo>/issues/new?template=bug_report.yml)
and add the `accessibility` label. Please include the package and version, the platform
and assistive technology (for example VoiceOver on iOS 26, NVDA with Firefox), what you
expected and what happened.

For questions or ideas, use
[Discussions](https://github.com/<owner>/<repo>/discussions).
