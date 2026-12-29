import React from "react";

export function DepofChristmasHat({ hatClass = "christmas-hat" }: { hatClass?: string }) {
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

/** Gorro de Año Nuevo dorado, con las mismas proporciones del gorro original de Depof. */
export function DepofNewYearHat({ hatClass = "depof-newyear-hat" }: { hatClass?: string }) {
  return (
    <svg className={hatClass} viewBox="0 0 34 25" aria-hidden="true">
      <path d="M5.2 16.2C7.1 8.8 12.7 3.5 21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-2.2 4.2H7.2z" fill="#D9A521" stroke="#946A0A" strokeWidth=".8" strokeLinejoin="round"/>
      <path d="M21.5 2.5c1.2 5.2 3.9 9.1 8.5 11.8l-4.2.9c-3.5-2.4-6.1-6.3-7.1-11.9z" fill="#F5D36B" opacity=".82"/>
      <path d="M5.2 16.2c5.8-2.1 15.4-2.4 24.8-1.9l-2.2 4.2H7.2z" fill="#FFF8DF" stroke="#C9A64D" strokeWidth=".8"/>
      <path d="M7.2 18.3c5.8-1.6 14.9-1.8 21.8-1.2l-1.2 1.4H7.8z" fill="#FFFFFF" opacity=".82"/>
      <circle cx="30.2" cy="14.1" r="3" fill="#F8E6A6" stroke="#C9A64D" strokeWidth=".8"/>
    </svg>
  );
}
