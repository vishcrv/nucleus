import type { ReactNode } from "react";
import "./EmptyItems.css";

interface EmptyItemsProps {
  icon: ReactNode;
  heading: string;
  text: string;
  action?: ReactNode;
}

export function EmptyItems({ icon, heading, text, action }: EmptyItemsProps) {
  return (
    <div className="items-empty">
      <div className="items-empty-icon">{icon}</div>
      <h2>{heading}</h2>
      <p>{text}</p>
      {action}
    </div>
  );
}
