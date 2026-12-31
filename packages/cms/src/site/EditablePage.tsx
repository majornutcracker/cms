/**
 * The sections of a page. On the site, the visible ones without their hidden parts; in the editor's
 * canvas, all of them, each inside the editor's wrapper and with its path in the document.
 */
import { Component, Fragment, useContext, type ReactNode } from "react";
import { EditBase, EditingContext } from "./context.ts";
import type { Section } from "./types.ts";

/** Without the elements of its lists hidden in the editor (`visible: false`), at any depth. */
function withoutHidden(value: unknown): unknown {
  if (Array.isArray(value))
    return value
      .filter((x) => (x as { visible?: unknown } | null)?.visible !== false)
      .map(withoutHidden);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, x]) => [k, withoutHidden(x)]),
    );
  return value;
}

/**
 * A copy without the field at the end of `path`. It only goes through the value's own fields: a path
 * written by hand (`__proto__.toString`) finds nothing.
 */
function withoutField(value: unknown, path: readonly string[]): unknown {
  if (!value || typeof value !== "object") return value;
  const [key, ...rest] = path;
  if (Array.isArray(value))
    return value.map((x, i) =>
      rest.length && String(i) === key ? withoutField(x, rest) : x,
    );
  return Object.fromEntries(
    Object.entries(value)
      .filter(([k]) => rest.length || k !== key)
      .map(([k, x]) => [k, k === key ? withoutField(x, rest) : x]),
  );
}

/**
 * A section as it is published: without its hidden parts (`ocultos`, which keep their content in the
 * document) nor the hidden elements of its lists. It returns a copy.
 */
export function publishedSection<S extends Section>(section: S): S {
  return (section.ocultos ?? []).reduce<unknown>(
    (copy, field) => withoutField(copy, field.split(".")),
    withoutHidden(section),
  ) as S;
}

/** If a section breaks, `recover` says whether there is other content to paint instead. */
class Boundary extends Component<
  { recover?: () => boolean; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    if (this.props.recover?.()) this.setState({ failed: false });
    else console.error(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export interface EditablePageProps<S extends Section> {
  /** The page's document */
  docId: string;
  /** Its sections (`secciones`) */
  sections: readonly S[];
  /** Paints a section with the site's component for its type */
  children: (section: S) => ReactNode;
  /**
   * A section broke while painting. Returns true if there is other content to paint: pass the content
   * store's `discardDownloaded`, which goes back to the build's copy.
   */
  recover?: () => boolean;
  /** What is published of a section. Default `publishedSection` */
  publish?: (section: S) => S;
}

export function EditablePage<S extends Section>({
  docId,
  sections,
  children,
  recover,
  publish = publishedSection,
}: EditablePageProps<S>) {
  const editing = useContext(EditingContext);
  if (editing && !sections.length) return <editing.Empty docId={docId} />;
  return (
    <Boundary recover={recover}>
      {editing
        ? sections.map((s, i) => (
            <editing.Wrapper key={s.id} docId={docId} section={s} index={i}>
              <EditBase.Provider value={{ docId, base: `secciones.${i}` }}>
                {children(s)}
              </EditBase.Provider>
            </editing.Wrapper>
          ))
        : sections
            .filter((s) => s.visible)
            .map((s) => <Fragment key={s.id}>{children(publish(s))}</Fragment>)}
    </Boundary>
  );
}
