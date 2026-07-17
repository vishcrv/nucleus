import { useLocation, useNavigate, type NavigateOptions } from "react-router-dom";

type Direction = "forward" | "back";

// A rough hierarchy depth for our routes, used to auto-pick a slide direction:
// Home (0) < Spaces/Skills/Pending (1) < a space or sub-space detail page (2).
// Two routes at the same depth (e.g. a sub-space and its parent, both
// /spaces/:id) are directionally ambiguous by path alone — callers pass an
// explicit `direction` override for those cases.
function routeDepth(pathname: string): number {
  const segments = pathname.split("/").filter(Boolean);
  if (segments.length === 0) return 0;
  if (segments[0] === "spaces" && segments.length >= 2) return 2;
  return 1;
}

function applyDirection(fromPathname: string, toPathname: string, override?: Direction) {
  const direction: Direction =
    override ??
    (routeDepth(toPathname) > routeDepth(fromPathname)
      ? "forward"
      : routeDepth(toPathname) < routeDepth(fromPathname)
        ? "back"
        : "forward");
  document.documentElement.dataset.direction = direction;
}

/** Imperative navigation with a directional View Transition (falls back to a plain navigate on browsers without support). */
export function useTransitionNavigate() {
  const navigate = useNavigate();
  const location = useLocation();
  return (to: string, opts?: NavigateOptions & { direction?: Direction }) => {
    const { direction, ...navigateOpts } = opts ?? {};
    applyDirection(location.pathname, to, direction);
    navigate(to, { ...navigateOpts, viewTransition: true });
  };
}

/** Spread onto a <Link> to get the same directional View Transition. */
export function useTransitionLinkProps(to: string, direction?: Direction) {
  const location = useLocation();
  return getTransitionLinkProps(location.pathname, to, direction);
}

/**
 * Same as useTransitionLinkProps, but a plain function (not a hook) — for
 * Links built inside a .map() over a dynamic list, where a hook can't be
 * called per iteration. Get `fromPathname` once via useLocation() in the
 * enclosing component and pass it through.
 */
export function getTransitionLinkProps(fromPathname: string, to: string, direction?: Direction) {
  return {
    viewTransition: true as const,
    onClick: () => applyDirection(fromPathname, to, direction),
  };
}
