# Accessibility

`@majornutcracker/cms` is meant to be usable by everyone who uses the products built on it: people
using a screen reader, a keyboard, larger text or higher contrast. This page lists what
the current version supports, what it does not yet, and how to report a barrier.

The target is [WCAG 2.2](https://www.w3.org/TR/WCAG22/) level AA. The package ships web UI only:
the editing panel (`/editor`) and the marks it adds to a site's pages inside the panel's canvas. On the
published site, `/site` adds nothing to the HTML: the site's own accessibility is the site's.

The package is at 0.x: the limitations below are known work, not decisions.

## What is supported

### Colors of the panel

Measured contrast of the `panel-*` tokens (`src/editor/styles.css`):

| Pair                             | Ratio   |
| -------------------------------- | ------- |
| `panel-ink` on white             | 15.62:1 |
| `panel-ink` on `panel-sheet`     | 13.67:1 |
| `panel-gray` on white            | 5.83:1  |
| `panel-gray` on `panel-sheet`    | 5.10:1  |
| `panel-error` on white           | 5.45:1  |
| `panel-error` on `panel-sheet`   | 4.77:1  |
| `panel-ink` on `panel-highlight` | 10.78:1 |

New color pairs must keep at least 4.5:1 for text and 3:1 for non-text UI (WCAG 1.4.3
and 1.4.11).

### Motion

The panel's animations are turned off under `prefers-reduced-motion: reduce`, and the canvas paints the
site without its entrance animations.

## Known limitations

- **Focus indicator.** Inside the panel, focus is a 3 px `panel-highlight` outline, which reaches
  1.45:1 against white and 1.27:1 against `panel-sheet` (below the 3:1 of WCAG 1.4.11). It is clear
  next to dark elements, not on light backgrounds.
- **Faint borders.** `panel-line` reaches 1.35:1 against white: it separates areas but does not
  identify controls on its own.
- **Not yet audited with assistive technology.** Keyboard and screen reader use of the panel (VoiceOver,
  NVDA) and of the canvas has not been audited for this version.
- **One language.** The panel's interface is in Spanish only.

## Reporting a barrier

If something in `@majornutcracker/cms` keeps you, or the people using your app, from completing a
task, open an issue with the
[bug report form](https://github.com/majornutcracker/cms/issues/new?template=bug_report.yml)
and add the `accessibility` label. Please include the package and version, the platform
and assistive technology (for example VoiceOver on iOS 26, NVDA with Firefox), what you
expected and what happened.

For questions or ideas, use
[Discussions](https://github.com/majornutcracker/cms/discussions).
