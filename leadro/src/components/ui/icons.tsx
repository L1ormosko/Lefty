import type { ReactNode, SVGProps } from "react";

/**
 * Minimal inline icon set. Icons are decorative (aria-hidden): meaning is always carried by
 * adjacent text. Directional icons flip in RTL via the `rtl:` variant.
 */
type IconProps = SVGProps<SVGSVGElement>;

function Base(props: IconProps) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="16"
      height="16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    />
  );
}

export const CheckCircleIcon = (p: IconProps) => (
  <Base {...p}><circle cx="10" cy="10" r="8" /><path d="m6.5 10 2.5 2.5 4.5-5" /></Base>
);
export const AlertTriangleIcon = (p: IconProps) => (
  <Base {...p}><path d="M10 3 1.5 17h17z" /><path d="M10 8v4M10 14.5v.01" /></Base>
);
export const XCircleIcon = (p: IconProps) => (
  <Base {...p}><circle cx="10" cy="10" r="8" /><path d="m7 7 6 6M13 7l-6 6" /></Base>
);
export const InfoIcon = (p: IconProps) => (
  <Base {...p}><circle cx="10" cy="10" r="8" /><path d="M10 9v5M10 6v.01" /></Base>
);
export const DotIcon = (p: IconProps) => (
  <Base {...p}><circle cx="10" cy="10" r="4" fill="currentColor" /></Base>
);
/** Points toward "next" (right in LTR, left in RTL); `back` points toward "previous". */
export const ChevronIcon = ({ className, back, ...p }: IconProps & { back?: boolean }) => (
  <Base className={`${back ? "rotate-180 rtl:rotate-0" : "rtl:rotate-180"} ${className ?? ""}`} {...p}>
    <path d="m7 4 6 6-6 6" />
  </Base>
);
export const SearchIcon = (p: IconProps) => (
  <Base {...p}><circle cx="9" cy="9" r="6" /><path d="m14 14 4 4" /></Base>
);
export const SortIcon = (p: IconProps) => (
  <Base {...p}><path d="m6 8 4-4 4 4M6 12l4 4 4-4" /></Base>
);
export const SortAscIcon = (p: IconProps) => (
  <Base {...p}><path d="m5 12 5-6 5 6" /></Base>
);
export const SortDescIcon = (p: IconProps) => (
  <Base {...p}><path d="m5 8 5 6 5-6" /></Base>
);
export const InboxIcon = (p: IconProps) => (
  <Base {...p}><path d="M2 11h5l1 2h4l1-2h5M2 11l2-7h12l2 7v5H2z" /></Base>
);

// ── Navigation and action icons (20-px grid, thinner 1.75 stroke). ──

/** Builds an icon component from its SVG paths. */
function glyph(paths: ReactNode) {
  const Icon = (p: IconProps) => (
    <Base strokeWidth="1.75" {...p}>
      {paths}
    </Base>
  );
  return Icon;
}

export const HomeIcon = glyph(<><path d="M3 9.5 10 3.5l7 6" /><path d="M5 8.5V17h10V8.5" /><path d="M8.5 17v-4.5h3V17" /></>);
export const BriefcaseIcon = glyph(<><rect x="2.5" y="6" width="15" height="10.5" rx="2" /><path d="M7 6V4.5A1.5 1.5 0 0 1 8.5 3h3A1.5 1.5 0 0 1 13 4.5V6M2.5 10.5h15" /></>);
export const RouteIcon = glyph(<><circle cx="5" cy="15" r="2" /><circle cx="15" cy="5" r="2" /><path d="M7 15h5.5a2.5 2.5 0 0 0 0-5h-5a2.5 2.5 0 0 1 0-5H13" /></>);
export const UsersIcon = glyph(<><circle cx="7.5" cy="7" r="3" /><path d="M2 16.5c.6-2.8 2.8-4.5 5.5-4.5s4.9 1.7 5.5 4.5" /><path d="M13 4.2a3 3 0 0 1 0 5.6M15 12.3c1.5.6 2.6 2 3 4.2" /></>);
export const BuildingIcon = glyph(<><path d="M3.5 17V4.5A1.5 1.5 0 0 1 5 3h6a1.5 1.5 0 0 1 1.5 1.5V17M12.5 8H15a1.5 1.5 0 0 1 1.5 1.5V17M2 17h16" /><path d="M6.5 6.5h3M6.5 9.5h3M6.5 12.5h3" /></>);
export const SitemapIcon = glyph(<><rect x="7.5" y="2.5" width="5" height="4" rx="1" /><rect x="2.5" y="13.5" width="5" height="4" rx="1" /><rect x="12.5" y="13.5" width="5" height="4" rx="1" /><path d="M10 6.5v3.5M5 13.5V10h10v3.5" /></>);
export const ShieldIcon = glyph(<><path d="M10 2.5 3.5 5v4.5c0 4 2.8 7 6.5 8 3.7-1 6.5-4 6.5-8V5z" /><path d="m7.5 10 1.8 1.8L12.8 8.3" /></>);
export const GlobeIcon = glyph(<><circle cx="10" cy="10" r="7.5" /><path d="M2.5 10h15M10 2.5c2 2.2 3 4.7 3 7.5s-1 5.3-3 7.5c-2-2.2-3-4.7-3-7.5s1-5.3 3-7.5" /></>);
export const UserIcon = glyph(<><circle cx="10" cy="7" r="3.5" /><path d="M3.5 17c.8-3.2 3.3-5 6.5-5s5.7 1.8 6.5 5" /></>);
export const BellIcon = glyph(<><path d="M5 8a5 5 0 0 1 10 0c0 5 2 6 2 6H3s2-1 2-6" /><path d="M8.5 17a1.8 1.8 0 0 0 3 0" /></>);
export const CalendarIcon = glyph(<><rect x="3" y="4" width="14" height="13" rx="2" /><path d="M3 8h14M7 2.5v3M13 2.5v3" /></>);
export const ClockIcon = glyph(<><circle cx="10" cy="10" r="7.5" /><path d="M10 6v4l2.5 2" /></>);
export const MailIcon = glyph(<><rect x="2.5" y="4.5" width="15" height="11" rx="2" /><path d="m3 5.5 7 5.5 7-5.5" /></>);
export const PhoneIcon = glyph(<path d="M4.5 3h3l1.5 4-2 1.2a9 9 0 0 0 4.8 4.8L13 11l4 1.5v3a1.5 1.5 0 0 1-1.6 1.5C8.6 16.5 3.5 11.4 3 4.6A1.5 1.5 0 0 1 4.5 3z" />);
export const MapPinIcon = glyph(<><path d="M10 17.5s5.5-5 5.5-9.5a5.5 5.5 0 0 0-11 0c0 4.5 5.5 9.5 5.5 9.5z" /><circle cx="10" cy="8" r="2" /></>);
export const NavigationIcon = glyph(<path d="M17 3 3 9l6 2 2 6z" />);
export const PlusIcon = glyph(<path d="M10 4v12M4 10h12" />);
export const FilterIcon = glyph(<path d="M3 4.5h14l-5.5 6.5v5l-3-1.5V11z" />);
export const ChevronDownIcon = glyph(<path d="m5 7.5 5 5 5-5" />);
export const LogOutIcon = glyph(<><path d="M8 17H5a1.5 1.5 0 0 1-1.5-1.5v-11A1.5 1.5 0 0 1 5 3h3" /><path d="m13 14 4-4-4-4M17 10H8" /></>);
export const WrenchIcon = glyph(<path d="M12.5 3a4 4 0 0 0-3.8 5.3L3.5 13.5a1.8 1.8 0 0 0 2.5 2.5l5.2-5.2A4 4 0 0 0 16.5 7l-2.3 2.3-2-.5-.5-2L14 4.5A4 4 0 0 0 12.5 3z" />);
export const TruckIcon = glyph(<><path d="M2.5 5h9v8h-9zM11.5 8h3l3 3v2h-6" /><circle cx="5.5" cy="14.5" r="1.5" /><circle cx="14.5" cy="14.5" r="1.5" /></>);
export const PlayIcon = glyph(<path d="M6.5 4.5v11l9-5.5z" />);
export const StopIcon = glyph(<rect x="5" y="5" width="10" height="10" rx="1.5" />);
export const CheckIcon = glyph(<path d="m4.5 10.5 3.5 3.5 7.5-8" />);
export const ListIcon = glyph(<path d="M7 5.5h10M7 10h10M7 14.5h10M3.5 5.5h.01M3.5 10h.01M3.5 14.5h.01" />);
export const NoteIcon = glyph(<><path d="M4.5 3h11v9.5L12 16H4.5z" /><path d="M12 16v-3.5h3.5M7.5 7h5M7.5 10h3" /></>);
export const CurrencyIcon = glyph(<><circle cx="10" cy="10" r="7.5" /><path d="M12.5 7.5c-.4-.9-1.4-1.5-2.5-1.5-1.4 0-2.5.8-2.5 2s1.1 1.6 2.5 2 2.5.8 2.5 2-1.1 2-2.5 2c-1.1 0-2.1-.6-2.5-1.5M10 4.5V6M10 14v1.5" /></>);
export const SparkIcon = glyph(<path d="M10 2.5v4M10 13.5v4M2.5 10h4M13.5 10h4M5 5l2.5 2.5M12.5 12.5 15 15M15 5l-2.5 2.5M7.5 12.5 5 15" />);
export const RefreshIcon = glyph(<><path d="M16 10a6 6 0 1 1-1.8-4.3" /><path d="M16 3.5v3.5h-3.5" /></>);
export const MenuIcon = glyph(<path d="M3 5.5h14M3 10h14M3 14.5h14" />);
export const GearIcon = glyph(<><circle cx="10" cy="10" r="2.5" /><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" /></>);
export const CloseIcon = glyph(<path d="m5 5 10 10M15 5 5 15" />);
