/**
 * The panel's theme: light, dark or the one of the system. Each person chooses theirs in the account
 * menu; it is kept in this browser and the other tabs of the panel (the guide) follow it.
 */
import { useSyncExternalStore } from "react";

export type ThemeChoice = "claro" | "oscuro" | "sistema";
export type ThemeMode = "light" | "dark";

/** The panel has its own origin, and the guide does not load the configuration: no prefix of the site */
const KEY = "mn-cms:tema";

const isChoice = (v: unknown): v is ThemeChoice =>
  v === "claro" || v === "oscuro" || v === "sistema";

function saved(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return isChoice(v) ? v : "claro";
  } catch {
    return "claro";
  }
}

let choice: ThemeChoice = "claro";
/** On paper, always light */
let printing = false;
const listeners = new Set<() => void>();
const systemDark = () => matchMedia("(prefers-color-scheme: dark)");

export function modeOf(
  chosen: ThemeChoice,
  darkSystem: boolean,
  onPaper = false,
): ThemeMode {
  if (onPaper) return "light";
  return chosen === "oscuro" || (chosen === "sistema" && darkSystem)
    ? "dark"
    : "light";
}

const mode = () =>
  modeOf(choice, choice === "sistema" && systemDark().matches, printing);

/** On `html` too: the background of the page, its scrollbars and the native controls follow it. */
function apply() {
  document.documentElement.dataset.theme = mode();
  for (const f of listeners) f();
}

/** Reads the saved theme and applies it. Before painting, so the panel does not start in another one. */
export function installTheme() {
  choice = saved();
  systemDark().addEventListener("change", apply);
  addEventListener("storage", (ev) => {
    if (ev.key !== KEY && ev.key !== null) return;
    choice = saved();
    apply();
  });
  const paper = (on: boolean) => () => {
    printing = on;
    apply();
  };
  addEventListener("beforeprint", paper(true));
  addEventListener("afterprint", paper(false));
  apply();
}

export function chooseTheme(chosen: ThemeChoice) {
  choice = chosen;
  try {
    localStorage.setItem(KEY, chosen);
  } catch {
    // Without storage (a private window), it lasts until the tab closes
  }
  apply();
}

const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => {
    listeners.delete(f);
  };
};

export const useThemeChoice = () =>
  useSyncExternalStore(subscribe, () => choice);
export const useThemeMode = () => useSyncExternalStore(subscribe, mode);
