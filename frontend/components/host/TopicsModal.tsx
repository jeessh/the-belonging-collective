"use client";

import { useState } from "react";
import { Modal } from "@/components/Modal";
import { Button } from "@/components/ui/Button";
import { FilterChip } from "@/components/ui/FilterChip";
import { Glyph } from "@/components/ui/Glyph";
import { categoryStyle } from "@/lib/categories";

/**
 * The event form's topics, picked in a dialog (the form shows them as a
 * card like Description): the topic chips, at least one. A draft until
 * Save. Not a <form>: it renders inside the event form.
 */
export function TopicsModal({
  categories,
  value,
  onSave,
  onClose,
}: {
  categories: { slug: string; label: string }[];
  value: string[];
  onSave: (next: string[]) => void;
  onClose: () => void;
}) {
  const [draft, setDraft] = useState<string[]>(value);
  const [error, setError] = useState<string | null>(null);
  const toggle = (slug: string) => {
    setDraft((d) => (d.includes(slug) ? d.filter((s) => s !== slug) : [...d, slug]));
    setError(null);
  };
  return (
    <Modal title="Topics" size="md" snug onClose={onClose}>
      <div className="mt-5 flex flex-col gap-5">
        <div role="group" aria-label="Topics" className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <FilterChip light key={c.slug} selected={draft.includes(c.slug)} onClick={() => toggle(c.slug)}>
              <Glyph icon={categoryStyle(c.slug).icon} />
              &nbsp;{c.label}
            </FilterChip>
          ))}
        </div>
        {error && <p className="text-sm text-danger-fg">{error}</p>}
        <div className="modal-footer flex gap-3 [&>*]:flex-1">
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => (draft.length ? onSave(draft) : setError("Pick at least one topic."))}
          >
            Save
          </Button>
        </div>
      </div>
    </Modal>
  );
}
