import React, { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { TAG_NAME_MAX, normalizeTagName } from "../lib/tags";
import { SettingsGroup, SettingsRow } from "./settingsGroup";

function renameError(error) {
  if (error?.code === "23505") return "You already have a tag with that name.";
  if (/tags_name_ok|check constraint/i.test(error?.message || "")) {
    return "Use a name between 1 and 40 characters.";
  }
  if (/permission|policy|42501/i.test(`${error?.code || ""} ${error?.message || ""}`)) {
    return "Renaming is not set up yet. Run the latest SQL migration, then try again.";
  }
  return error?.message || "Could not rename that tag.";
}

function TagRow({ tag, onRenamed }) {
  const [name, setName] = useState(tag.name);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const next = normalizeTagName(name);
  const changed = next && next !== tag.name;

  const save = async (event) => {
    event.preventDefault();
    setError("");

    if (!next) {
      setError("Enter a name.");
      return;
    }
    if (next.length > TAG_NAME_MAX) {
      setError("Use 40 characters or fewer.");
      return;
    }
    if (next === tag.name) return;

    setSaving(true);
    const { error: updateError } = await supabase
      .from("tags")
      .update({ name: next })
      .eq("id", tag.id);

    setSaving(false);

    if (updateError) {
      setError(renameError(updateError));
      return;
    }

    onRenamed(tag.id, next);
  };

  return (
    <SettingsRow>
      <form onSubmit={save} className="flex min-h-12 items-center gap-3 px-4">
        <label htmlFor={`tag-${tag.id}`} className="sr-only">
          Rename {tag.name}
        </label>
        <input
          id={`tag-${tag.id}`}
          value={name}
          maxLength={TAG_NAME_MAX}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1 bg-transparent py-3 text-[15px] text-ink outline-none"
        />
        <button
          type="submit"
          disabled={saving || !changed}
          className="shrink-0 text-sm font-semibold text-green transition hover:text-ink disabled:text-muted disabled:opacity-70"
        >
          {saving ? "Saving…" : "Save"}
        </button>
      </form>
      {error && <p className="px-4 pb-2 text-sm text-danger">{error}</p>}
    </SettingsRow>
  );
}

export default function RenameTags() {
  const [tags, setTags] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    (async () => {
      const { data, error: queryError } = await supabase
        .from("tags")
        .select("id, name")
        .order("name");

      if (!active) return;
      if (queryError) {
        setError(queryError.message);
        setTags([]);
        return;
      }
      setTags(data || []);
    })();

    return () => {
      active = false;
    };
  }, []);

  const renamed = (id, name) => {
    setTags((current) =>
      (current || [])
        .map((tag) => (tag.id === id ? { ...tag, name } : tag))
        .sort((a, b) => a.name.localeCompare(b.name))
    );
  };

  return (
    <SettingsGroup
      label="Tags"
      labelId="tags-heading"
      footer="Rename a tag to fix a typo. Every expense and purchase that uses it updates."
    >
      {error && <p className="px-4 py-3 text-sm text-danger">{error}</p>}
      {tags == null && !error && <p className="px-4 py-3 text-sm text-muted">Loading tags…</p>}
      {tags?.length === 0 && !error && (
        <p className="px-4 py-3 text-sm text-muted">No tags yet. Add one on an expense or purchase.</p>
      )}
      {tags?.map((tag) => (
        <TagRow key={tag.id} tag={tag} onRenamed={renamed} />
      ))}
    </SettingsGroup>
  );
}
