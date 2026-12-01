import type { SVGProps, JSX } from "react";

/**
 * Custom inline SVG icons (stroke based, 24x24 grid).
 * No icon libraries, no emoji. Each icon is its own React component.
 */
type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(name: string, body: JSX.Element) {
  const C = ({ size = 18, className = "i", ...rest }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
      {...rest}
    >
      {body}
    </svg>
  );
  C.displayName = name;
  return C;
}

export const CartIcon = make("CartIcon", <><path d="M3 4h2l2.4 11h10.8l2-8H6.2" /><circle cx="9" cy="19.5" r="1.3" /><circle cx="17" cy="19.5" r="1.3" /></>);
export const MicIcon = make("MicIcon", <><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></>);
export const SearchIcon = make("SearchIcon", <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>);
export const TagIcon = make("TagIcon", <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="7.5" r="1.5" /></>);
export const TrendIcon = make("TrendIcon", <path d="M3 7l6 6 4-4 8 8M15 17h6v-6" />);
export const TicketIcon = make("TicketIcon", <path d="M4 6h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4zM14 6v2M14 11v2M14 16v2" />);
export const HeartIcon = make("HeartIcon", <path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z" />);
export const ArrowIcon = make("ArrowIcon", <path d="M5 12h14M13 6l6 6-6 6" />);
export const GridIcon = make("GridIcon", <><rect x="4" y="4" width="6" height="6" rx="1.5" /><rect x="14" y="4" width="6" height="6" rx="1.5" /><rect x="4" y="14" width="6" height="6" rx="1.5" /><rect x="14" y="14" width="6" height="6" rx="1.5" /></>);
export const BagIcon = make("BagIcon", <path d="M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0" />);
export const FilterIcon = make("FilterIcon", <path d="M4 6h16M7 12h10M10 18h4" />);
export const XIcon = make("XIcon", <path d="M6 6l12 12M18 6 6 18" />);
export const ClockIcon = make("ClockIcon", <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>);
export const BellIcon = make("BellIcon", <path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4zM10 20a2 2 0 0 0 4 0" />);
export const ChatIcon = make("ChatIcon", <path d="M4 20l1.5-4A8 8 0 1 1 8 19z" />);
export const MailIcon = make("MailIcon", <><rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 6 9-6" /></>);
export const CopyIcon = make("CopyIcon", <><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a1 1 0 0 1 1-1h10" /></>);
export const CheckCircleIcon = make("CheckCircleIcon", <><circle cx="12" cy="12" r="9" /><path d="M8 12l3 3 5-6" /></>);
export const CheckIcon = make("CheckIcon", <path d="M5 12l5 5 9-10" />);
export const CompareIcon = make("CompareIcon", <path d="M8 3 4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />);
export const DownIcon = make("DownIcon", <path d="M12 5v14M6 13l6 6 6-6" />);
export const BankIcon = make("BankIcon", <><rect x="3" y="6" width="18" height="12" rx="2" /><path d="M3 10h18M7 15h3" /></>);
export const PercentIcon = make("PercentIcon", <><path d="M19 5 5 19" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /></>);
export const PhoneIcon = make("PhoneIcon", <><rect x="7" y="3" width="10" height="18" rx="2" /><path d="M11 18h2" /></>);
export const WhatsAppIcon = make("WhatsAppIcon", <><path d="M4 20l1.4-4.2A8.5 8.5 0 1 1 8.3 19z" /><path d="M9 8.5c0 3.5 2.5 6.5 6.5 6.5l1-1.5-2-1-1 1c-1.2-.5-2.5-1.8-3-3l1-1-1-2z" /></>);
export const FacebookIcon = make("FacebookIcon", <path d="M14 8h3V4h-3a4 4 0 0 0-4 4v3H7v4h3v6h4v-6h3l1-4h-4V8z" />);
export const TelegramIcon = make("TelegramIcon", <path d="M21 4 3 11l6 2 2 6 3-4 5 4zM9 13 21 4" />);
export const InstagramIcon = make("InstagramIcon", <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".6" /></>);
export const LinkIcon = make("LinkIcon", <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />);
export const ShareIcon = make("ShareIcon", <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.3M8.2 13.2l7.6 4.3" /></>);
export const HomeIcon = make("HomeIcon", <path d="M3 11 12 3l9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />);
export const BoxIcon = make("BoxIcon", <><path d="M12 2 3 7v10l9 5 9-5V7z" /><path d="m3 7 9 5 9-5M12 12v10" /></>);
export const ShieldCheckIcon = make("ShieldCheckIcon", <><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>);
export const PulseIcon = make("PulseIcon", <path d="M2 12h4l3-7 4 14 3-7h6" />);
export const BarsIcon = make("BarsIcon", <path d="M4 20V12h4v8zM10 20V6h4v14zM16 20V9h4v11z" />);
export const UsersIcon = make("UsersIcon", <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 14a6 6 0 0 1 3.5 6" /></>);
export const SettingsIcon = make("SettingsIcon", <><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></>);
export const LogoutIcon = make("LogoutIcon", <path d="M14 4H5v16h9M10 12h11M17 8l4 4-4 4" />);
export const FlameIcon = make("FlameIcon", <path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-5 3-7 1 2 2 3 3 3 0-3-1-5 0-8z" />);
export const ChevronRightIcon = make("ChevronRightIcon", <path d="M9 5l7 7-7 7" />);
export const CrownIcon = make("CrownIcon", <path d="M3 8l4 4 5-7 5 7 4-4-2 11H5z" />);
export const SparkIcon = make("SparkIcon", <path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z" />);
export const StarIcon = ({ size = 13, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="#ffb21a" d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4-4.7-4.4 6.4-.8z" />
  </svg>
);
export const UploadIcon = make(
  "UploadIcon",
  <>
    <path d="M12 15V4" />
    <path d="m7.5 8.5 4.5-4.5 4.5 4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </>
);
export const TreeIcon = make(
  "TreeIcon",
  <>
    <rect x="3" y="3" width="7" height="5" rx="1.5" />
    <rect x="14" y="10" width="7" height="5" rx="1.5" />
    <rect x="14" y="17" width="7" height="4" rx="1.5" />
    <path d="M6.5 8v11.5H14M6.5 12.5H14" />
  </>
);
export const EditIcon = make(
  "EditIcon",
  <>
    <path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4Z" />
    <path d="m13.5 6.5 4 4" />
  </>
);
export const TrashIcon = make(
  "TrashIcon",
  <>
    <path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" />
    <path d="M10 11v5M14 11v5" />
  </>
);
export const DownloadIcon = make(
  "DownloadIcon",
  <>
    <path d="M12 4v11" />
    <path d="m7.5 10.5 4.5 4.5 4.5-4.5" />
    <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
  </>
);
export const MenuIcon = make(
  "MenuIcon",
  <>
    <path d="M4 7h16M4 12h16M4 17h16" />
  </>
);
export const ChevronLeftIcon = make("ChevronLeftIcon", <path d="M15 5l-7 7 7 7" />);
export const SendIcon = make("SendIcon", <path d="M4 12 20 4l-6 16-3-7z" />);
export const UserIcon = make("UserIcon", <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>);
export const ChevronDownIcon = make("ChevronDownIcon", <path d="M6 9l6 6 6-6" />);
export const YouTubeIcon = make("YouTubeIcon", <><rect x="2.5" y="5.5" width="19" height="13" rx="4" /><path d="M10 9.5v5l4.5-2.5z" fill="currentColor" /></>);
export const XLogoIcon = make("XLogoIcon", <path d="M4 4l16 16M20 4 4 20" />);
export const HeartFillIcon = ({ size = 12, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={className}>
    <path fill="#ef2b3c" d="M12 21s-7.5-4.6-9.6-9.4A5.2 5.2 0 0 1 12 6.7a5.2 5.2 0 0 1 9.6 4.9C19.5 16.4 12 21 12 21z" />
  </svg>
);
