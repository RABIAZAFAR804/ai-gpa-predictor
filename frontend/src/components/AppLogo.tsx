import React from 'react';

interface AppLogoProps {
  className?: string;
  variant?: 'navbar' | 'card';
}

export const AppLogo: React.FC<AppLogoProps> = ({ className = 'h-9 w-9', variant = 'navbar' }) => {
  const isNavbar = variant === 'navbar';
  return (
    <svg
      viewBox="0 0 44 44"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Rounded emblem frame */}
      <rect
        x="2"
        y="2"
        width="40"
        height="40"
        rx="12"
        fill={isNavbar ? '#F5EFE6' : '#065F46'}
        stroke={isNavbar ? '#B57C8E' : '#F5EFE6'}
        strokeWidth="1.5"
      />
      {/* Circular GPA progress arc */}
      <path
        d="M11 26.5C11 19.5 16 14 22.5 14C27.4 14 31.6 17 33 21.3"
        stroke="#B57C8E"
        strokeWidth="2.8"
        strokeLinecap="round"
      />
      {/* Graduation cap crown */}
      <path
        d="M22 10.5L32.5 15.2L22 19.8L11.5 15.2L22 10.5Z"
        fill={isNavbar ? '#065F46' : '#F5EFE6'}
      />
      {/* Upward GPA trajectory curve */}
      <path
        d="M12.5 30.5L18.5 25.5L23.5 27.8L31.5 20.5"
        stroke={isNavbar ? '#065F46' : '#F5EFE6'}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Dusty Rose target data node */}
      <circle cx="31.5" cy="20.5" r="3" fill="#B57C8E" stroke={isNavbar ? '#F5EFE6' : '#065F46'} strokeWidth="1.2" />
    </svg>
  );
};
