/**
 * QubitMind-Logo (Gehirn-Linie, horizontal gespiegelt) mit transparentem Hintergrund.
 * Die Linienfarbe folgt `currentColor` – also der Textfarbe des Elternelements.
 */
export function Logo({ size = 28, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="160 160 704 704" aria-hidden className={`ui-scale ${className ?? 'shrink-0 text-ink'}`}>
      <g transform="translate(1024 0) scale(-1 1)" fill="none" stroke="currentColor" strokeWidth={size < 32 ? 52 : 40} strokeLinecap="round" strokeLinejoin="round">
        <path d="M 332 503 C 240 503, 195 455, 200 385 C 208 265, 345 215, 485 225 C 665 238, 815 355, 815 495 C 815 605, 705 660, 585 635 C 555 628, 535 615, 520 605" />
        <path d="M 642 708 C 650 655, 725 585, 725 495 C 725 395, 615 335, 505 335 C 395 335, 325 385, 325 465 C 325 555, 415 615, 515 608 C 605 602, 650 545, 645 485 C 640 435, 585 415, 525 425 C 455 438, 405 495, 332 503" />
        <circle cx="642" cy="744" r="32" />
      </g>
    </svg>
  );
}
