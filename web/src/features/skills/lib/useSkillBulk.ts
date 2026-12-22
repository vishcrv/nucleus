import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, type SkillBulkAction } from "../../../lib/api";

/** Every tag/hide/archive change, single or group, goes through here so all lists refresh together. */
export function useSkillBulk() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ keys, action, tag }: { keys: string[]; action: SkillBulkAction; tag?: string }) =>
      api.bulkSkills(keys, action, tag),
    onSettled: () => {
      for (const key of ["skills", "skills-archived", "plugins", "skill"]) {
        queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}
