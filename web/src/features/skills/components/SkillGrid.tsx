import type { Skill } from "../../../types";
import { SkillCard } from "./SkillCard";

interface SkillGridProps {
  skills: Skill[];
  onOpen: (skill: Skill) => void;
  onEdit: (skill: Skill) => void;
  onDelete: (skill: Skill) => void;
}

export function SkillGrid({ skills, onOpen, onEdit, onDelete }: SkillGridProps) {
  return (
    <div className="skills-grid">
      {skills.map((skill) => (
        <SkillCard key={skill.id} skill={skill} onOpen={onOpen} onEdit={onEdit} onDelete={onDelete} />
      ))}
    </div>
  );
}
