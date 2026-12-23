import type { HTMLAttributes } from "react";

type DefHolidayLogoProps = HTMLAttributes<HTMLSpanElement>;

export function DefHolidayLogo({ className = "", ...props }: DefHolidayLogoProps) {
  return (
    <span {...props} className={`relative block aspect-square ${className}`}>
      <img src="/def/def-logo.png" alt="Def" className="size-full" />
      <svg viewBox="0 0 180 112" className="pointer-events-none absolute -top-[14%] left-1/2 h-[85%] w-[125%] -translate-x-1/2 overflow-visible" aria-hidden="true">
        <g transform="rotate(-13 88 55)">
          <path d="M24 59 111 9Q122 3 130 14L151 55Z" fill="#D71932" stroke="#8F1024" strokeWidth="3" strokeLinejoin="round" />
          <path d="M108 11Q119 4 129 14L143 31Q126 37 108 29Q91 38 74 38Q53 39 34 57L24 59Q38 43 58 35Q82 24 108 11Z" fill="#F04452" opacity=".75" />
          <path d="M23 58Q39 48 57 47Q78 45 96 35Q119 43 143 31L153 51Q134 63 111 57Q89 68 67 64Q43 63 23 72Q16 67 23 58Z" fill="#FFFDF7" stroke="#D8D4CE" strokeWidth="3" strokeLinejoin="round" />
          <path d="M30 57Q39 52 47 53Q53 61 48 69Q39 73 30 67Q24 63 30 57ZM57 49Q67 47 76 44Q84 49 80 59Q73 66 63 62Q55 57 57 49ZM88 39Q98 36 106 35Q116 39 111 50Q103 58 93 53Q86 48 88 39ZM119 39Q130 38 140 34Q150 38 147 48Q139 58 128 54Q120 49 119 39Z" fill="#FFFFFF" />
          <circle cx="132" cy="13" r="15" fill="#FFFDF7" stroke="#D8D4CE" strokeWidth="3" />
          <path d="M126 5Q132 1 138 7" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
        </g>
      </svg>
    </span>
  );
}
