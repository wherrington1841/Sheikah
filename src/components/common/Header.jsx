import React from 'react'
import { Link } from 'react-router-dom'

function Header({
  title,
  subtitle,
  loading,
  backTo = '/',
  mobileLeft,
  mobileRight,
  desktopLeft,
  desktopCenter,
  desktopRight,
  bottomClassName = '',
  hideChildrenOnMobile = false,
  children,
}) {
  return (
    <div className="large-ui font-sans sticky top-0 z-30">
      {/* ── Mobile sticky header ─────────────────────────────────────────────── */}
      <header className="md:hidden sticky top-0 bg-slate-50/95 dark:bg-slate-950/95 backdrop-blur-md z-30 flex flex-col safe-top -mt-3 border-b border-slate-200 dark:border-slate-800 flex-shrink-0 relative">
        <div className="flex flex-row items-center justify-between px-3 py-2">
          {/* Left: Back & mobileLeft */}
          <div className="flex items-center space-x-1.5 z-10">
            {backTo && (
              <Link
                to={backTo}
                className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm flex items-center justify-center"
                title="Back"
              >
                &larr;
              </Link>
            )}
            {mobileLeft}
          </div>

          {/* Center: Title & Subtitle */}
          <div className="flex flex-col items-center absolute left-1/2 transform -translate-x-1/2 z-0 pointer-events-none">
            <h1 className="text-sm font-bold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap flex items-center">
              <span>{title}</span>
              <span className="w-3 inline-flex items-center justify-center ml-1">
                {loading && (
                  <span className="inline-block w-1.5 h-1.5 bg-blue-500 rounded-full animate-ping" />
                )}
              </span>
            </h1>
            {subtitle && (
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium whitespace-nowrap leading-tight mt-0.5">
                {subtitle}
              </div>
            )}
          </div>

          {/* Right: mobileRight */}
          <div className="flex items-center space-x-1.5 z-10">
            {mobileRight}
          </div>
        </div>
        {/* Bottom slot (e.g. Add Item form) */}
        {children && !hideChildrenOnMobile && (
          <div className="px-3 pb-2">
            {children}
          </div>
        )}
      </header>

      {/* ── Desktop header (md+) ─────────────────────────────────────────────── */}
      <header className="hidden md:flex w-full flex-col border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 flex-none sticky top-0 z-30 shadow-sm">
        {/* Nav row: back / title / actions */}
        <div className="relative flex flex-row justify-between items-center px-4 pt-4 pb-3 gap-4">
          {/* Left Section */}
          <div className="flex items-center gap-3 z-10">
            {backTo && (
              <Link
                to={backTo}
                className="text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 transition-colors text-sm font-semibold border border-slate-200 dark:border-slate-700 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 shadow-sm flex items-center justify-center"
              >
                &larr;
              </Link>
            )}
            {desktopLeft}
          </div>

          {/* Center Section: Title centered absolutely */}
          <div className="absolute left-1/2 transform -translate-x-1/2 flex flex-col items-center z-10">
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100 tracking-tight whitespace-nowrap flex items-center">
                <span>{title}</span>
                <span className="w-4 inline-flex items-center justify-center ml-1">
                  {loading && (
                    <span className="inline-block w-2 h-2 bg-blue-500 rounded-full animate-ping" />
                  )}
                </span>
              </h1>
              {desktopCenter}
            </div>
            {subtitle && (
              <div className="text-xs text-slate-500 dark:text-slate-400 font-medium leading-tight mt-0.5">
                {subtitle}
              </div>
            )}
          </div>

          {/* Right Section */}
          <div className="flex items-center gap-3 z-10">
            {desktopRight}
          </div>
        </div>

        {/* Bottom slot (e.g. Add Item form) */}
        {children && (
          <div className="px-4 pb-3">
            <div className={bottomClassName}>
              {children}
            </div>
          </div>
        )}
      </header>
    </div>
  )
}

export default Header
