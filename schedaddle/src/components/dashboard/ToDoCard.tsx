import WidgetSlot from "./WidgetSlot";

/** No backlog story covers this yet — see the note in the dashboard page. */
export default function ToDoCard() {
  return (
    <WidgetSlot
      title="To Do"
      figmaNode="6:22"
      story={null}
      contains="A checkbox list of things needing action, with completed items struck through. The design shows four rows pulled from approvals, polls and shifts."
      className="min-h-[316px]"
    />
  );
}
