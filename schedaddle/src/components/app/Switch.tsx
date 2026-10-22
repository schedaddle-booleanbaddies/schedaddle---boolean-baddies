/**
 * On/off switch from the Figma (the toggles in Customise Dashboard and
 * Compose Announcement): 40×22, brand green when on.
 */
export default function Switch({
  checked,
  onChange,
  labelledBy,
  disabled = false,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** id of the visible text that names the switch. */
  labelledBy: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex h-[22px] w-[40px] shrink-0 items-center rounded-[11px] px-[2px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-60 ${
        checked ? "justify-end bg-brand" : "justify-start bg-line"
      }`}
    >
      <span className="size-[18px] rounded-[9px] bg-white" />
    </button>
  );
}
