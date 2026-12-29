import React from "react";

function DepofChristmasHat({ hatClass = "christmas-hat" }: { hatClass?: string }) {
  return (
    <svg className={hatClass} viewBox="0 0 34 25" aria-hidden="true">
          <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D93636" stroke="#A91F2B" strokeWidth=".8" strokeLinejoin="round"/>
          <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F05A4A" opacity=".72"/>
          <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#F7F4EC" stroke="#D8D2C7" strokeWidth=".8"/>
          <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".8"/>
          <circle cx="30.2" cy="14.1" r="3" fill="#FFFDF7" stroke="#D8D2C7" strokeWidth=".8"/>
        
    </svg>
  );
}

export function DepofFileMark({ label }: { label: string }) {
  const initial = Array.from(label.trim())[0]?.toLocaleUpperCase("es-PE") ?? "•";
  return (
    <span className="depof-file-mark" aria-hidden="true">
      <span className="depof-file-mark__letter">{initial}</span>
      <DepofChristmasHat hatClass="depof-file-hat" />
    </span>
  );
}

export function DepofLogo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center font-mono font-bold ${className}`} aria-label="depof">
      <span className="christmas-d relative inline-block">d
        <DepofChristmasHat />
      </span>
      <span>epof</span>
    </span>
  );
}
