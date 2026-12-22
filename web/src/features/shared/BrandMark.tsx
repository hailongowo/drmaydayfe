export function BrandMark({ size = 40 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 44 44"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect width="44" height="44" rx="14" fill="#006E69" />
      <path fill="#FFFFFF" d="M22 35C-8 15 15 3 22 15C29 3 52 15 22 35" />
      <path
        d="M9 22h8l3-5 4 10 3-5h8"
        fill="none"
        stroke="#006E69"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function BrandMarkOnDark({ size = 34 }: { size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 44 44"
      style={{ flexShrink: 0, display: 'block' }}
    >
      <rect width="44" height="44" rx="12" fill="#FFFFFF" />
      <path fill="#006E69" d="M22 35C-8 15 15 3 22 15C29 3 52 15 22 35" />
      <path
        d="M9 22h8l3-5 4 10 3-5h8"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LoginOverlay() {
  return (
    <svg
      aria-hidden="true"
      className="auth-wave"
      viewBox="0 0 1440 900"
      preserveAspectRatio="none"
    >
      <path
        fill="#E1F7F2"
        d="M0 0h1440v120C1020 230 480 40 0 175ZM0 815c460-115 920 55 1440-95v180H0Z"
      />
      <g fill="none" stroke="#006E69" strokeLinejoin="round">
        <path
          opacity=".16"
          strokeWidth="2"
          d="M0 190C490 60 1010 245 1440 130M0 798c460-115 920 55 1440-95"
        />
        <path
          opacity=".28"
          strokeWidth="2.4"
          d="M0 95h880l16-24 22 48 16-24h506"
        />
      </g>
    </svg>
  );
}
