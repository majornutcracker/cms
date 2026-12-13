/**
 * The header and the footer, from the `layout` document, around every page. In the editor's canvas
 * they are selectable regions: their texts are edited in place and each menu button is a widget,
 * edited in the side panel.
 */
import { useContext } from "react";
import { Link, Outlet } from "react-router-dom";
import {
  E,
  EditableRegion,
  FrameContext,
  useWidget,
} from "@majornutcracker/cms/site";
import { layout, useContent } from "../content/store.ts";
import { Action } from "./Action.tsx";
import { Line } from "./RichText.tsx";

function Header() {
  const l = layout();
  const widget = useWidget();
  return (
    <header className="header">
      <div className="container header-inner">
        <Link to="/" className="brand">
          <E c="nombre">
            <Line text={l.nombre} />
          </E>
        </Link>
        <nav aria-label="Principal">
          <ul className="menu">
            {l.menu.map((m, i) => (
              <li key={i}>
                <Action to={m.ruta} {...widget(`menu.${i}`, "menu")}>
                  {m.texto}
                </Action>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </header>
  );
}

function Footer() {
  const l = layout();
  return (
    <footer className="footer">
      <div className="container">
        <p>
          <E c="pie.texto">
            <Line text={l.pie.texto} />
          </E>
        </p>
        <p className="small">
          © {new Date().getFullYear()}{" "}
          <E c="pie.derechos">
            <Line text={l.pie.derechos} />
          </E>
        </p>
      </div>
    </footer>
  );
}

export function Layout() {
  useContent();
  // The editor can hide the header and the footer to show only the page
  const withFrame = useContext(FrameContext);
  return (
    <>
      <a href="#content" className="skip-link">
        Saltar al contenido
      </a>
      {withFrame && (
        <EditableRegion docId="layout" region="header">
          <Header />
        </EditableRegion>
      )}
      <main id="content">
        <Outlet />
      </main>
      {withFrame && (
        <EditableRegion docId="layout" region="footer">
          <Footer />
        </EditableRegion>
      )}
    </>
  );
}
