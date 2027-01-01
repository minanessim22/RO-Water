import React from 'react';

export type InvIconName =
  | 'search'
  | 'plus'
  | 'refresh'
  | 'trace'
  | 'edit'
  | 'close'
  | 'box'
  | 'layers'
  | 'arrow'
  | 'clock'
  | 'alert'
  | 'check'
  | 'lock'
  | 'history'
  | 'label'
  | 'users';

const PATHS: Record<InvIconName, React.ReactNode> = {
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.6-3.6" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  refresh: <path d="M20 12a8 8 0 1 1-2.34-5.66M20 4v4h-4" />,
  trace: (
    <>
      <circle cx="5" cy="6" r="2" />
      <circle cx="19" cy="6" r="2" />
      <circle cx="12" cy="18" r="2" />
      <path d="M7 6h10M5 8v3a2 2 0 0 0 2 2h3M19 8v3a2 2 0 0 1-2 2h-3M12 13v3" />
    </>
  ),
  edit: (
    <>
      <path d="M4 20h4L18.5 9.5a2.12 2.12 0 0 0-3-3L5 17v3Z" />
      <path d="m13.5 7.5 3 3" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6 6 18" />,
  box: (
    <>
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5M12 12v9" />
    </>
  ),
  layers: (
    <>
      <path d="m12 3 9 5-9 5-9-5 9-5Z" />
      <path d="m3 12 9 5 9-5M3 16l9 5 9-5" />
    </>
  ),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  clock: (
    <>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.5V12l3 1.8" />
    </>
  ),
  alert: (
    <>
      <path d="M12 3.5 21 19H3L12 3.5Z" />
      <path d="M12 9.5v4M12 16.5h.01" />
    </>
  ),
  check: <path d="m5 12.5 4.2 4.2L19 7" />,
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2" />
      <path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" />
    </>
  ),
  history: (
    <>
      <path d="M3.5 12a8.5 8.5 0 1 0 2.5-6M3.5 4v5h5" />
      <path d="M12 8v4.2l2.8 1.7" />
    </>
  ),
  label: (
    <>
      <path d="M20.5 13.5 13.5 20.5a2 2 0 0 1-2.8 0L3.5 13.3V3.5h9.8l7.2 7.2a2 2 0 0 1 0 2.8Z" />
      <circle cx="7.8" cy="7.8" r="1.2" />
    </>
  ),
  users: (
    <>
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3.2 20c.6-3.2 2.9-5 5.8-5s5.2 1.8 5.8 5" />
      <path d="M16 5.6a3 3 0 0 1 0 5.4M17.5 15.3c2 .5 3.2 2.2 3.5 4.7" />
    </>
  ),
};

export const InvIcon: React.FC<{ name: InvIconName; className?: string }> = ({
  name,
  className,
}) => (
  <svg
    className={`inv-ico${className ? ` ${className}` : ''}`}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.8}
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    {PATHS[name]}
  </svg>
);
