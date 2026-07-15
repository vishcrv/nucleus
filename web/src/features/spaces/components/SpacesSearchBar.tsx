import { Search } from "lucide-react";
import "./SpacesSearchBar.css";

interface SpacesSearchBarProps {
  value: string;
  onChange: (value: string) => void;
}

export function SpacesSearchBar({ value, onChange }: SpacesSearchBarProps) {
  return (
    <div className="spaces-search">
      <Search size={15} className="spaces-search-icon" />
      <input
        type="text"
        placeholder="Search spaces..."
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}
