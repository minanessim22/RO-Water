import React from 'react';
import type { FormIconName } from '../../domain/forms.ts';

export type IconName =
  | FormIconName
  | 'printer'
  | 'download'
  | 'save'
  | 'plus'
  | 'trash'
  | 'arrow-right'
  | 'arrow-left'
  | 'chevron-left'
  | 'chevron-right'
  | 'refresh'
  | 'lock'
  | 'info'
  | 'warn'
  | 'close'
  | 'calendar'
  | 'clock';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
}

/** Small stroke icon set (no external dependency, inherits currentColor). */
export const Icon: React.FC<IconProps> = ({ name, size = 18, className }) => {
  let body: React.ReactNode;
  switch (name) {
    case 'shield':
      body = (
        <>
          <path d="M12 3.5 19 6.5v5.6c0 4.3-2.9 7.6-7 9.4-4.1-1.8-7-5.1-7-9.4V6.5L12 3.5Z" />
          <path d="m9 12 2.1 2.1L15.3 10" />
        </>
      );
      break;
    case 'warehouse':
      body = (
        <>
          <path d="M3.5 20V9.5L12 4l8.5 5.5V20" />
          <path d="M2.5 20.5h19" />
          <path d="M7 20v-6.5h10V20" />
          <path d="M9.5 16.5h5" />
        </>
      );
      break;
    case 'cart':
      body = (
        <>
          <path d="M3 4h2.2l2.4 11h10.3l2-7.5H6.2" />
          <circle cx="9.2" cy="19.2" r="1.4" />
          <circle cx="17" cy="19.2" r="1.4" />
        </>
      );
      break;
    case 'factory':
      body = (
        <>
          <path d="M3.5 20.5V11l5 3v-3l5 3V8l6.5 3.8v8.7z" />
          <path d="M2.5 20.5h19" />
          <path d="M7 17.5h2M11.5 17.5h2M16 17.5h1.5" />
        </>
      );
      break;
    case 'truck':
      body = (
        <>
          <path d="M2.5 6h11v10h-11z" />
          <path d="M13.5 9.5h4l3 3v3.5h-7z" />
          <circle cx="7" cy="18" r="1.6" />
          <circle cx="17" cy="18" r="1.6" />
          <path d="M8.6 18h6.8" />
        </>
      );
      break;
    case 'scale':
      body = (
        <>
          <path d="M12 4v16" />
          <path d="M8 20h8" />
          <path d="M4 7h16" />
          <path d="m4 7-2.6 5.5a3 3 0 0 0 5.2 0L4 7Z" />
          <path d="m20 7-2.6 5.5a3 3 0 0 0 5.2 0L20 7Z" />
        </>
      );
      break;
    case 'doc':
      body = (
        <>
          <path d="M6.5 3h7.2L18 7.2V21H6.5z" />
          <path d="M13.5 3v4.5H18" />
          <path d="M9.5 12h5M9.5 16h5" />
        </>
      );
      break;
    case 'check':
      body = (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="m8.2 12.2 2.7 2.7 5-5.6" />
        </>
      );
      break;
    case 'tag':
      body = (
        <>
          <path d="M3.5 12.3 12.2 3.6h6.9V10l-8.7 8.7z" />
          <circle cx="16" cy="8" r="1.1" fill="currentColor" stroke="none" />
        </>
      );
      break;
    case 'clipboard':
      body = (
        <>
          <path d="M8.5 5H6.5a1.5 1.5 0 0 0-1.5 1.5v13A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-13A1.5 1.5 0 0 0 17.5 5h-2" />
          <rect x="8.5" y="3" width="7" height="4" rx="1.2" />
          <path d="M9 11.5h6M9 15h6M9 18.5h4" />
        </>
      );
      break;
    case 'search':
      body = (
        <>
          <circle cx="10.8" cy="10.8" r="6.8" />
          <path d="m16 16 4.7 4.7" />
        </>
      );
      break;
    case 'return':
      body = (
        <>
          <path d="M9.5 7.5 5 12l4.5 4.5" />
          <path d="M5 12h10.5a4.2 4.2 0 0 1 0 8.4h-2.2" />
        </>
      );
      break;
    case 'printer':
      body = (
        <>
          <path d="M7 8V3.5h10V8" />
          <path d="M5 8h14a2 2 0 0 1 2 2v6h-4" />
          <path d="M7 16H3v-6a2 2 0 0 1 2-2" />
          <rect x="7" y="13" width="10" height="7.5" rx="1" />
        </>
      );
      break;
    case 'download':
      body = (
        <>
          <path d="M12 3.5v11" />
          <path d="m7.5 10.2 4.5 4.6 4.5-4.6" />
          <path d="M4 20.5h16" />
        </>
      );
      break;
    case 'save':
      body = (
        <>
          <path d="M4.5 3.5h12L20 7v13.5H4.5z" />
          <path d="M8 3.5v5.5h7V3.5" />
          <path d="M7.5 14h9v6.5h-9z" />
        </>
      );
      break;
    case 'plus':
      body = <path d="M12 5v14M5 12h14" />;
      break;
    case 'trash':
      body = (
        <>
          <path d="M4 7h16" />
          <path d="M9.5 7V4h5v3" />
          <path d="m6.5 7 1 13.5h9L17.5 7" />
          <path d="M10 11v6M14 11v6" />
        </>
      );
      break;
    case 'arrow-right':
      body = (
        <>
          <path d="M4 12h15" />
          <path d="m13 6 6 6-6 6" />
        </>
      );
      break;
    case 'arrow-left':
      body = (
        <>
          <path d="M20 12H5" />
          <path d="m11 6-6 6 6 6" />
        </>
      );
      break;
    case 'chevron-left':
      body = <path d="m14.5 6-6 6 6 6" />;
      break;
    case 'chevron-right':
      body = <path d="m9.5 6 6 6-6 6" />;
      break;
    case 'refresh':
      body = (
        <>
          <path d="M20 12a8 8 0 1 1-2.6-5.9" />
          <path d="M20 4.5V9h-4.5" />
        </>
      );
      break;
    case 'lock':
      body = (
        <>
          <rect x="5.5" y="10.5" width="13" height="10" rx="2" />
          <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
          <path d="M12 14.5v2.5" />
        </>
      );
      break;
    case 'info':
      body = (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 11v5.2" />
          <circle cx="12" cy="7.8" r=".9" fill="currentColor" stroke="none" />
        </>
      );
      break;
    case 'warn':
      body = (
        <>
          <path d="M12 3.8 21 20H3z" />
          <path d="M12 9.5v5" />
          <circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none" />
        </>
      );
      break;
    case 'close':
      body = <path d="m6 6 12 12M18 6 6 18" />;
      break;
    case 'calendar':
      body = (
        <>
          <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
          <path d="M3.5 9.5h17M8 3v4M16 3v4" />
          <path d="M8 13h2M14 13h2M8 17h2M14 17h2" />
        </>
      );
      break;
    case 'clock':
      body = (
        <>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5V12l3 1.8" />
        </>
      );
      break;
    default:
      body = null;
  }

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {body}
    </svg>
  );
};

/** Brand droplet used on the paper letterhead (always printed on white). */
export const DropletMark: React.FC<{ size?: number }> = ({ size = 34 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 48 48"
    aria-hidden="true"
    focusable="false"
  >
    <circle cx="24" cy="24" r="23" fill="currentColor" opacity="0.13" />
    <path d="M24 9c5 7 10 12 10 18a10 10 0 0 1-20 0c0-6 5-11 10-18z" fill="currentColor" />
    <path
      d="M19 28a5 5 0 0 0 5 5"
      stroke="#ffffff"
      strokeWidth="2.4"
      fill="none"
      strokeLinecap="round"
    />
  </svg>
);
