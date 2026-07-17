import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api } from "../lib/api";
import { useTransitionNavigate, useTransitionLinkProps } from "../lib/routeTransition";

export function NewSpace() {
  const [name, setName] = useState("");
  const [emoji, setEmoji] = useState("");
  const navigate = useTransitionNavigate();
  const backLinkProps = useTransitionLinkProps("/");
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: () => api.createSpace({ name: name.trim(), emoji: emoji.trim() || undefined }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["spaces"] });
      navigate("/");
    },
  });

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    mutation.mutate();
  }

  return (
    <div className="page">
      <Link to="/" {...backLinkProps}>&larr; Back</Link>
      <h1>New Space</h1>
      <form className="new-space-form" onSubmit={handleSubmit}>
        <input
          type="text"
          placeholder="Emoji (optional)"
          value={emoji}
          onChange={(e) => setEmoji(e.target.value)}
          maxLength={4}
        />
        <input
          type="text"
          placeholder="Space name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          required
        />
        <button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Creating…" : "Create"}
        </button>
        {mutation.isError && <p className="error">Failed to create space.</p>}
      </form>
    </div>
  );
}
