interface LogoMarkProps {
  size?: number;
}

export function LogoMark({ size = 36 }: LogoMarkProps) {
  return (
    <svg
      className="logo-mark"
      width={size}
      height={size}
      viewBox="0 0 40 40"
      aria-hidden="true"
    >
      <rect
        x="5"
        y="4"
        width="22"
        height="30"
        rx="4"
        fill="#F8FAFC"
        opacity="0.45"
        transform="rotate(-8 16 19)"
      />
      <rect
        x="13"
        y="6"
        width="22"
        height="30"
        rx="4"
        fill="#F8FAFC"
        stroke="#F5B942"
        strokeWidth="2.2"
      />
      <path d="M24 13l4.8 6.2L24 26.5 19.2 19.2z" fill="#F5B942" />
    </svg>
  );
}
