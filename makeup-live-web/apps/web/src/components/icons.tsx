// Ikon garis 24×24 (stroke mengikuti warna teks). Inline supaya tanpa paket ikon tambahan.
import type { ReactNode } from 'react';

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className="icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export function CameraIcon() {
  return (
    <Icon>
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
      <circle cx="12" cy="13" r="3.5" />
    </Icon>
  );
}

/** Orang di depan latar: ganti latar belakang. */
export function BackgroundIcon() {
  return (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="12" cy="10" r="2.5" />
      <path d="M7 20c0-3 2.2-5 5-5s5 2 5 5" />
    </Icon>
  );
}

/** Layar terbelah: bandingkan sebelum/sesudah. */
export function CompareIcon() {
  return (
    <Icon>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M12 2v20" />
      <path d="M12 4h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-7z" fill="currentColor" stroke="none" opacity="0.35" />
    </Icon>
  );
}

export function ResetIcon() {
  return (
    <Icon>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4v4h4" />
    </Icon>
  );
}

export function BlurIcon() {
  return (
    <Icon>
      <circle cx="7" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17" cy="8" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="7" cy="13" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="12" cy="13" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="17" cy="13" r="1.8" fill="currentColor" stroke="none" />
      <circle cx="9.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="14.5" cy="18" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function NoneIcon() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8" />
      <path d="M6.5 17.5l11-11" />
    </Icon>
  );
}
