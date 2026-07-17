import { Link, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { api } from "../../../lib/api";
import { getTransitionLinkProps } from "../../../lib/routeTransition";
import "./QuickSpaces.css";

export function QuickSpaces() {
  const location = useLocation();
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: () => api.getSpaces() });
  const { data: items } = useQuery({ queryKey: ["items"], queryFn: () => api.getItems() });

  if (!spaces || spaces.length === 0) {
    return (
      <Link to="/spaces" className="quick-spaces-empty" {...getTransitionLinkProps(location.pathname, "/spaces")}>
        <Plus size={14} /> Create your first space
      </Link>
    );
  }

  const recent = [...spaces]
    .sort((a, b) => new Date(b.updated_at ?? b.created_at).getTime() - new Date(a.updated_at ?? a.created_at).getTime())
    .slice(0, 6);

  return (
    <div className="quick-spaces">
      <div className="quick-spaces-row">
        {recent.map((space) => {
          const count = items?.filter((item) => item.space_id === space.id).length ?? 0;
          const to = `/spaces/${space.id}`;
          return (
            <Link key={space.id} to={to} className="quick-space-chip" {...getTransitionLinkProps(location.pathname, to)}>
              <span className="quick-space-name">{space.name}</span>
              <span className="quick-space-count">{count}</span>
            </Link>
          );
        })}
      </div>
      <Link to="/spaces" className="quick-spaces-viewall" {...getTransitionLinkProps(location.pathname, "/spaces")}>
        all spaces
      </Link>
    </div>
  );
}
