/** The organization in the panel's bar: its logo and its name. */
import type { EditorConfig } from "@majornutcracker/cms/editor";

function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="#a4461f" />
      <path d="M8 12h13v6a6 6 0 0 1-6 6h-1a6 6 0 0 1-6-6z" fill="#fbf7f1" />
      <path
        d="M21 14h1.5a2.5 2.5 0 0 1 0 5H21"
        fill="none"
        stroke="#fbf7f1"
        strokeWidth="2"
      />
    </svg>
  );
}

export const brand: EditorConfig["brand"] = {
  name: "Café de Ejemplo",
  Logo,
  // The logo is readable on dark backgrounds too: without it, it would go on a white plate
  LogoDark: Logo,
};
