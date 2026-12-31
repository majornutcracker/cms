/** What the pages of the panel (the editor and the guide) share: the theme, its texts and the logos. */
import type { ReactNode } from "react";
import {
  Logo,
  ThemeProvider,
  type Labels,
} from "@majornutcracker/design-system-react";
import { cn } from "./cn.ts";
import type { EditorConfig } from "./config.ts";
import { useThemeMode } from "./theme.ts";

/** The texts the design system brings, once for the whole panel. */
const LABELS: Partial<Labels> = {
  close: "Cerrar",
  clear: "Borrar",
  optional: "(opcional)",
  loading: "Cargando",
  remove: "Quitar {name}",
  help: "Ayuda: {name}",
};

export function PanelTheme({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <ThemeProvider
      mode={useThemeMode()}
      labels={LABELS}
      className={cn("panel font-panel text-panel-ink", className)}
    >
      {children}
    </ThemeProvider>
  );
}

/**
 * The organization's logo. In the dark theme, its version for dark backgrounds or, without one, the same
 * logo on a white plate: it is always readable.
 */
export function BrandLogo({
  brand: { Logo: Light, LogoDark: Dark },
  className,
}: {
  brand: EditorConfig["brand"];
  className?: string;
}) {
  const dark = useThemeMode() === "dark";
  const size = "h-7 w-auto";
  return (
    <span className={cn("shrink-0", className)}>
      {dark && Dark ? (
        <Dark className={size} />
      ) : dark ? (
        <span className="block rounded-md bg-white px-1.5 py-0.5">
          <Light className={size} />
        </span>
      ) : (
        <Light className={size} />
      )}
    </span>
  );
}

/**
 * «Powered by Majornutcracker», linked from the organization's CDN: a site with a
 * Content-Security-Policy allows `https://cdn.majornutcracker.com` in `img-src`. If it does not load,
 * its text shows.
 */
export function PoweredBy() {
  return (
    <Logo
      variant="poweredBy"
      width={96}
      label="Powered by Majornutcracker (se abre en otra pestaña)"
      target="_blank"
      rel="noopener noreferrer"
      className="text-xs text-panel-gray"
    />
  );
}
