export function Logo({ light = false }: { light?: boolean }) {
  return (
    <svg
      width="39"
      height="43"
      viewBox="0 0 39 43"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M8 8.5 23.5 4 32 11v26L8 32V8.5Z"
        fill={light ? "#e9eee2" : "#315e48"}
      />
      <path
        d="m23.5 4-1 10.5L32 11M14 12v15l12 2.5"
        stroke={light ? "#315e48" : "#f4f3e7"}
        strokeWidth="1.3"
      />
      <path
        d="m17.5 20.8 4.4-4.4M16 26l7.2-6.8"
        stroke={light ? "#315e48" : "#f4f3e7"}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      <circle cx="16" cy="15" r="1" fill={light ? "#315e48" : "#d8debf"} />
    </svg>
  );
}
export function ShirtSketch({ className = "" }: { className?: string }) {
  return (
    <svg
      className={className}
      width="78"
      height="88"
      viewBox="0 0 100 110"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="m37 10 13 8 13-8 18 9 13 43-13 5-10-28v58H29V39L19 67 6 62l13-43 18-9Z"
        fill="#edf0e6"
        stroke="#6e8266"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="m37 10-4 12 12 8 5-12 5 12 12-8-4-12M50 18v78M45 30v66M29 39l-7-15M71 39l7-15M14 58l9 4M77 62l9-4M58 39h9v12l-4.5 3L58 51V39Z"
        stroke="#6e8266"
        strokeWidth="1"
      />
      <path
        d="M33 10 50 4l17 6M32 91h37"
        stroke="#9aab85"
        strokeWidth="1"
        strokeDasharray="2 2"
      />
      {[36, 47, 58, 69, 80, 91].map((y) => (
        <circle key={y} cx="48" cy={y} r=".9" fill="#6e8266" />
      ))}
    </svg>
  );
}
