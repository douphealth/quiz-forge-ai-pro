import { useLocation, type Location } from "react-router-dom";

/** Where to go after signing in: back to the page that asked for it, otherwise to the dashboard. */
export function useReturnPath() {
  const { state } = useLocation();
  const from = (state as { from?: Location } | null)?.from;

  return { returnPath: from ? from.pathname + from.search : "/dashboard", state };
}
