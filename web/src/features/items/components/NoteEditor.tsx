import { useEffect } from "react";
import { useEditor, EditorContent, useEditorState } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { TaskList, TaskItem } from "@tiptap/extension-list";
import { Table, TableRow, TableHeader, TableCell } from "@tiptap/extension-table";
import { Markdown } from "@tiptap/markdown";
import Placeholder from "@tiptap/extension-placeholder";
import { cleanMarkdown } from "./cleanMarkdown";
import {
  Bold,
  Italic,
  Code,
  Heading1,
  Heading2,
  List,
  ListOrdered,
  ListChecks,
  Quote,
} from "lucide-react";

interface NoteEditorProps {
  value: string;
  onChange: (markdown: string) => void;
  placeholder?: string;
  autoFocus?: boolean;
  /** Read-only when false: no toolbar, no typing. Defaults to true. */
  editable?: boolean;
  /** Called once with the markdown the editor itself produces for `value` — the reference point for patching edits back into the original text. */
  onBaseline?: (markdown: string) => void;
}

// Markdown in, markdown out: `item.notes` stays a plain markdown string, so the
// backend and .md export don't change; the Skills page edits SKILL.md bodies with it too.
export function NoteEditor({ value, onChange, placeholder, autoFocus, editable = true, onBaseline }: NoteEditorProps) {
  const editor = useEditor({
    extensions: [
      StarterKit,
      TaskList,
      TaskItem.configure({ nested: true }),
      Table,
      TableRow,
      TableHeader,
      TableCell,
      Markdown,
      Placeholder.configure({ placeholder: placeholder ?? "Write something…" }),
    ],
    content: value,
    contentType: "markdown",
    autofocus: autoFocus ? "end" : false,
    editable,
    onCreate: ({ editor }) => onBaseline?.(cleanMarkdown(editor.getMarkdown())),
    onUpdate: ({ editor }) => onChange(cleanMarkdown(editor.getMarkdown())),
  });

  useEffect(() => {
    editor?.setEditable(editable);
  }, [editor, editable]);

  const active = useEditorState({
    editor,
    selector: ({ editor }) => ({
      bold: editor?.isActive("bold") ?? false,
      italic: editor?.isActive("italic") ?? false,
      code: editor?.isActive("code") ?? false,
      h1: editor?.isActive("heading", { level: 1 }) ?? false,
      h2: editor?.isActive("heading", { level: 2 }) ?? false,
      bullet: editor?.isActive("bulletList") ?? false,
      ordered: editor?.isActive("orderedList") ?? false,
      task: editor?.isActive("taskList") ?? false,
      quote: editor?.isActive("blockquote") ?? false,
    }),
  });

  if (!editor) return null;

  const tools = [
    { key: "bold", label: "Bold", Icon: Bold, run: () => editor.chain().focus().toggleBold().run() },
    { key: "italic", label: "Italic", Icon: Italic, run: () => editor.chain().focus().toggleItalic().run() },
    { key: "code", label: "Inline code", Icon: Code, run: () => editor.chain().focus().toggleCode().run() },
    { key: "h1", label: "Heading 1", Icon: Heading1, run: () => editor.chain().focus().toggleHeading({ level: 1 }).run() },
    { key: "h2", label: "Heading 2", Icon: Heading2, run: () => editor.chain().focus().toggleHeading({ level: 2 }).run() },
    { key: "bullet", label: "Bullet list", Icon: List, run: () => editor.chain().focus().toggleBulletList().run() },
    { key: "ordered", label: "Numbered list", Icon: ListOrdered, run: () => editor.chain().focus().toggleOrderedList().run() },
    { key: "task", label: "Checklist", Icon: ListChecks, run: () => editor.chain().focus().toggleTaskList().run() },
    { key: "quote", label: "Quote", Icon: Quote, run: () => editor.chain().focus().toggleBlockquote().run() },
  ] as const;

  return (
    <>
      {editable && (
      <div className="note-toolbar" role="toolbar" aria-label="Formatting">
        {tools.map(({ key, label, Icon, run }) => (
          <button
            key={key}
            type="button"
            className={`note-tool${active?.[key] ? " is-active" : ""}`}
            title={label}
            aria-label={label}
            aria-pressed={active?.[key] ?? false}
            // mousedown keeps the editor selection; click would blur it first.
            onMouseDown={(e) => {
              e.preventDefault();
              run();
            }}
          >
            <Icon size={15} />
          </button>
        ))}
      </div>
      )}
      <EditorContent editor={editor} className="note-editor" />
    </>
  );
}
