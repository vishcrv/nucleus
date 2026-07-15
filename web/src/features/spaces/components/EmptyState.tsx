import { Layers } from "lucide-react";
import "./EmptyState.css";

interface EmptyStateProps {
  onCreate: () => void;
}

export function EmptyState({ onCreate }: EmptyStateProps) {
  return (
    <div className="spaces-empty">
      <div className="spaces-empty-icon">
        <Layers size={28} />
      </div>
      <h2>No spaces yet</h2>
      <p>Create your first space to start organizing your work.</p>
      <button type="button" className="btn-primary" onClick={onCreate}>
        Create Space
      </button>
    </div>
  );
}
