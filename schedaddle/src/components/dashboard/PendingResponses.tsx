import WidgetSlot from "./WidgetSlot";

/** PB-16 — pending responses. Replace this whole file with the real widget. */
export default function PendingResponses() {
  return (
    <WidgetSlot
      title="Pending responses"
      figmaNode="6:130"
      story="PB-16"
      contains="Who is waiting on you, each row a name plus how long it has been, with what they need underneath. PB-16 also asks for the other direction — who you are waiting on."
      className="min-h-[316px]"
    />
  );
}
