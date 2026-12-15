import { itemNote } from "../lib/format.js";

// One item's words, with anything after a "/" shown as a note in red
// italics (see itemNote in lib/format.js). Used on the invoice and Search.
export default function ItemText({ text }) {
  const { name, note } = itemNote(text);
  if (!note) return <>{name}</>;
  return (
    <>
      {name}
      {name ? " " : ""}
      <em className="item-note">{note}</em>
    </>
  );
}
