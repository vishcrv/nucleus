import { useLocation } from "react-router-dom";
import { Plus, Search, Home, Brain, Settings } from "lucide-react";
import { useTransitionNavigate } from "../lib/routeTransition";
import "./Sidebar.css";

interface SidebarIconButtonProps {
  label: string;
  icon: React.ReactNode;
  active?: boolean;
  disabled?: boolean;
  className?: string;
  onClick?: () => void;
}

function SidebarIconButton({ label, icon, active, disabled, className, onClick }: SidebarIconButtonProps) {
  return (
    <button
      type="button"
      className={`sidebar-icon${active ? " is-active" : ""}${className ? ` ${className}` : ""}`}
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
    >
      {icon}
      <span className="sidebar-icon-label">{label}</span>
    </button>
  );
}

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapsed: () => void;
  onOpenSearch: () => void;
  onOpenSettings: () => void;
}

export function Sidebar({ collapsed, onToggleCollapsed, onOpenSearch, onOpenSettings }: SidebarProps) {
  const navigate = useTransitionNavigate();
  const location = useLocation();

  const isHome = location.pathname === "/" || location.pathname === "/pending";
  const isSpaces = location.pathname.startsWith("/spaces");
  const isSkills = location.pathname.startsWith("/skills");

  return (
    <nav className={`sidebar${collapsed ? "" : " is-expanded"}`} aria-label="Primary">
      <div className="sidebar-group">
        <SidebarIconButton
          label="Nucleus"
          icon={<img src="/assets/nucleus-logo.png" alt="" className="sidebar-logo" />}
          className="is-collapse"
          onClick={onToggleCollapsed}
        />
        <SidebarIconButton label="Search" icon={<Search size={18} />} onClick={onOpenSearch} />
        <SidebarIconButton
          label="Save a link"
          icon={<Plus size={18} />}
          active={isHome}
          onClick={() => navigate("/")}
        />
        
        <SidebarIconButton
          label="Spaces"
          icon={<Home size={18} />}
          active={isSpaces}
          onClick={() => navigate("/spaces")}
        />
        <SidebarIconButton
          label="Skills"
          icon={<Brain size={18} />}
          active={isSkills}
          onClick={() => navigate("/skills")}
        />
      </div>

      <div className="sidebar-group sidebar-group-bottom">
        <SidebarIconButton label="Settings" icon={<Settings size={18} />} onClick={onOpenSettings} />
        {/* <button type="button" className="sidebar-avatar-row" title="Account" aria-label="Account" disabled>
          <span className="sidebar-avatar">N</span>
          <span className="sidebar-avatar-label">Account</span>
        </button> */}
      </div>
    </nav>
  );
}
