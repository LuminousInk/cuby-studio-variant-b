// Minimal line icons (24px grid, 1.6 stroke) in the Cuby catalogue style.
type P = { size?: number }
const S = ({ size = 20, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>{children}</svg>
)

export const IconExterior = (p: P) => <S {...p}><path d="M3 20h18" /><path d="M5 20V10l7-5 7 5v10" /><path d="M10 20v-5h4v5" /></S>
export const IconOrbit = (p: P) => <S {...p}><path d="M4.2 15.5C3.4 14.6 3 13.4 3 12c0-3.3 4-6 9-6s9 2.7 9 6-4 6-9 6H6" /><path d="m9 15-3 3 3 3" /></S>
export const IconZoom = (p: P) => <S {...p}><path d="m9 15-5 5m0-5v5h5M15 9l5-5m-5 0h5v5" /></S>
export const IconWalk = (p: P) => <S {...p}><circle cx="12" cy="4.5" r="1.6" /><path d="M9 21l2-6-2-3 1.5-4.5L14 9l2 3" /><path d="M11 15l3 2 1 4" /></S>
export const IconPlan = (p: P) => <S {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="1" /><path d="M3.5 12h7v8.5M10.5 3.5V8M14 12h6.5M14 12v3" /></S>
export const IconHomes = (p: P) => <S {...p}><rect x="3.5" y="3.5" width="7" height="7" rx="1" /><rect x="13.5" y="3.5" width="7" height="7" rx="1" /><rect x="3.5" y="13.5" width="7" height="7" rx="1" /><rect x="13.5" y="13.5" width="7" height="7" rx="1" /></S>
export const IconDesign = (p: P) => <S {...p}><path d="M4 6h3m4 0h9M4 12h9m4 0h3M4 18h5m4 0h7M9 4v4m6 2v4m-4 2v4" /></S>
export const IconMaterials = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M4.3 14.5h15.4M8 8.5h8" /></S>
export const IconOptions = (p: P) => <S {...p}><rect x="3.5" y="4" width="17" height="6" rx="3" /><rect x="3.5" y="14" width="17" height="6" rx="3" /><path d="M8 6.9v.2m8 9.8v.2" /></S>
export const IconShare = (p: P) => <S {...p}><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M5 12v7.5h14V12" /></S>
export const IconBrochure = (p: P) => <S {...p}><path d="M6 3.5h8l4 4v13H6z" /><path d="M14 3.5v4h4" /><path d="M9 12h6M9 15.5h6" /></S>
export const IconCamera = (p: P) => <S {...p}><path d="M4 7.5h3l1.6-2.5h6.8L17 7.5h3v11H4z" /><circle cx="12" cy="13" r="3.4" /></S>
export const IconEdit = (p: P) => <S {...p}><path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-4-4L4 16v4z" /><path d="M13.5 6.5l4 4" /></S>
export const IconPrev = (p: P) => <S {...p}><path d="M14.5 5.5 8 12l6.5 6.5" /></S>
export const IconNext = (p: P) => <S {...p}><path d="M9.5 5.5 16 12l-6.5 6.5" /></S>
export const IconPlay = (p: P) => <S {...p}><path d="M7 4.5l12 7.5-12 7.5z" /></S>
export const IconPause = (p: P) => <S {...p}><path d="M9 5v14m6-14v14" strokeWidth="2.5" /></S>
export const IconSkip = (p: P) => <S {...p}><path d="M5 6l9 6-9 6zM18 6v12" /></S>
export const IconClose = (p: P) => <S {...p}><path d="M6 6l12 12M18 6 6 18" /></S>
export const IconSun = (p: P) => <S {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.2 5.2l1.4 1.4M17.4 17.4l1.4 1.4M5.2 18.8l1.4-1.4M17.4 6.6l1.4-1.4" /></S>
export const IconMoon = (p: P) => <S {...p}><path d="M19.5 14.5A8 8 0 0 1 9.5 4.5a8 8 0 1 0 10 10z" /></S>
export const IconInfo = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 11v5M12 8v.01" /></S>
export const IconMore = (p: P) => <S {...p}><g fill="currentColor" stroke="none"><circle cx="6" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="18" cy="12" r="1.4" /></g></S>
export const IconExpand = (p: P) => <S {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></S>
export const IconPin = (p: P) => <S {...p}><path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></S>

export function CubyMark({ size = 22 }: { size?: number }) {
  // isometric cube mark echoing the Cuby logo
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 2 21 7v10l-9 5-9-5V7z" fill="currentColor" opacity="0.92" />
      <path d="M12 12 21 7M12 12 3 7M12 12v10" stroke="currentColor" strokeWidth="1.4" fill="none" />
      <path d="M12 12 3 7 12 2l9 5z" fill="currentColor" opacity="0.18" />
    </svg>
  )
}
