import { useEffect, type RefObject } from "react";

export function useClickOutside(ref: RefObject<HTMLElement | null>, onOutside: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement;
      // A move-submenu's flyout panel is portaled to document.body, so it
      // isn't a DOM descendant of `ref` even though it's visually part of
      // this menu — don't treat clicks inside it as "outside".
      if (target.closest?.(".move-submenu-panel")) return;
      if (ref.current && !ref.current.contains(target)) {
        onOutside();
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [ref, onOutside, enabled]);
}
