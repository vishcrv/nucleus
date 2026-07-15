import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { api } from "../../../lib/api";
import "./PendingPill.css";

export function PendingPill() {
  const { data: items } = useQuery({
    queryKey: ["items", { status: "pending_space" }],
    queryFn: () => api.getItems({ status: "pending_space" }),
  });

  if (!items || items.length === 0) return null;

  return (
    <Link to="/pending" className="pending-pill">
      <Inbox size={14} />
      {items.length} item{items.length === 1 ? "" : "s"} awaiting a space
    </Link>
  );
}
