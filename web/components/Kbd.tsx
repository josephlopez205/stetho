/** A keycap for keyboard shortcuts. */
export default function Kbd({ children, light = false }: { children: React.ReactNode; light?: boolean }) {
  return (
    <kbd className={`rounded-[3px] border border-b-2 px-1.5 py-px font-mono text-[12px] font-medium ${light ? "border-[#F2C9BF] text-sheet" : "border-faint bg-sheet text-ink"}`}>
      {children}
    </kbd>
  );
}
