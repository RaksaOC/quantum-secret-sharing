/* Small line icons, sized in px, drawn in the text colour. The project uses these, never emoji. */

const svg = (size: number, children: React.ReactNode, strokeWidth = 1.8, className?: string) => (
  <svg
    viewBox="0 0 20 20"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
    fill="none"
    stroke="currentColor"
    strokeWidth={strokeWidth}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{ flex: "none", verticalAlign: "-0.15em" }}
  >
    {children}
  </svg>
);

interface P {
  size?: number;
  className?: string;
}

export function LockIcon({ open = false, size = 16, className }: P & { open?: boolean }) {
  return svg(
    size,
    <>
      <rect x={4} y={9} width={12} height={9} rx={2.2} fill="currentColor" stroke="none" />
      <path d={open ? "M6.5 9V6a3.5 3.5 0 0 1 6.8-1.2" : "M6.5 9V6a3.5 3.5 0 0 1 7 0v3"} />
    </>,
    1.8,
    className,
  );
}

export function CheckIcon({ size = 16, className }: P) {
  return svg(size, <path d="m4.5 10.5 3.5 3.5 7.5-8" />, 2.2, className);
}

export function AlertIcon({ size = 16, className }: P) {
  return svg(
    size,
    <>
      <circle cx={10} cy={10} r={7.5} />
      <path d="M10 6v4.6M10 13.6v.1" />
    </>,
    2,
    className,
  );
}

/** Three lines: a public board anyone can read. */
export function ListIcon({ size = 16, className }: P) {
  return svg(size, <path d="M4 5.5h12M4 10h12M4 14.5h12" />, 2, className);
}

/** A balance: weighing both sides. */
export function ScaleIcon({ size = 16, className }: P) {
  return svg(size, <path d="M10 3v14M6.5 17h7M4 5.5h12M4 5.5 1.8 11a2.3 2.3 0 0 0 4.4 0Zm12 0L13.8 11a2.3 2.3 0 0 0 4.4 0Z" />, 1.6, className);
}
