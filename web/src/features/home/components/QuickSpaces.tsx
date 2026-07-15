import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { api } from "../../../lib/api";
import "./QuickSpaces.css";

export function QuickSpaces() {
  const { data: spaces } = useQuery({ queryKey: ["spaces"], queryFn: api.getSpaces });
  const { data: items } = useQuery({ queryKey: ["items"], queryFn: () => api.getItems() });

  if (!spaces || spaces.length === 0) {
    return (
      <Link to="/spaces" className="quick-spaces-empty">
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
          return (
            <Link key={space.id} to={`/spaces/${space.id}`} className="quick-space-chip">
              <span className="quick-space-name">{space.name}</span>
              <span className="quick-space-count">{count}</span>
            </Link>
          );
        })}
      </div>
      <Link to="/spaces" className="quick-spaces-viewall">
        all spaces 
      </Link>
    </div>
  );
}
