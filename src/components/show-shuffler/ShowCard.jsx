import React from 'react';

/**
 * ShowCard — Renders an individual TV show card within Show Shuffler.
 *
 * Props:
 *   show           — { id, name, poster, year, releaseInfo, seasonCount, allSeasons, seasons }
 *   onSelect       — (show) => void — handler when clicking card body/title
 *   onRemove       — (showId) => void — handler to remove show (renders default ✕ button if provided)
 *   actionButton   — React.ReactNode — custom action element (overrides default onRemove button if provided)
 *   subtitle       — React.ReactNode | string — custom subtitle override
 *   onClick        — (e) => void — custom onClick handler overriding card default behavior
 *   className      — string — additional container CSS classes
 *   disabled       — boolean — visually & functionally disables interactions
 */
export default function ShowCard({
  show,
  onSelect,
  onRemove,
  actionButton,
  subtitle,
  onClick,
  className = '',
  disabled = false,
}) {
  const hasSeasons = show.allSeasons && show.allSeasons.length > 0;

  const totalSeasons = show.seasonCount ?? (show.allSeasons ? show.allSeasons.length : null);
  const isFiltered = show.seasons != null && Array.isArray(show.seasons);

  let defaultSeasonText = '';
  if (isFiltered) {
    defaultSeasonText = totalSeasons != null
      ? `${show.seasons.length}/${totalSeasons} Seasons · `
      : `${show.seasons.length} Seasons · `;
  } else if (totalSeasons != null) {
    defaultSeasonText = `${totalSeasons} season${totalSeasons !== 1 ? 's' : ''} · `;
  }

  const handleCardClick = (e) => {
    if (disabled) return;
    if (onClick) {
      onClick(e);
    } else if (onSelect) {
      onSelect(show);
    }
  };

  const defaultSubtitle = (
    <>
      {defaultSeasonText}
      {show.year || show.releaseInfo || 'N/A'}
    </>
  );

  return (
    <div
      onClick={handleCardClick}
      className={`flex items-center gap-3 bg-slate-50 p-2.5 border border-slate-200/60 rounded-xl transition-colors ${disabled
        ? 'opacity-60 cursor-default'
        : (onClick || (onSelect && hasSeasons))
          ? 'cursor-pointer hover:bg-blue-50/40 hover:border-blue-100'
          : 'hover:bg-slate-100/50'
        } ${className}`}
    >
      <img
        src={show.poster || '/stremio-roll-poster.png'}
        alt={show.name}
        className="w-8 h-12 object-cover rounded flex-shrink-0 shadow-sm"
        onError={(e) => { e.target.src = '/stremio-roll-poster.png'; }}
      />
      <div className="flex-1 min-w-0">
        <div className="font-semibold text-slate-800 text-xs line-clamp-1">{show.name}</div>
        <div className="text-[10px] text-slate-400 mt-0.5 font-mono truncate">
          {subtitle !== undefined ? subtitle : defaultSubtitle}
        </div>
      </div>
      {actionButton ? (
        <div onClick={(e) => e.stopPropagation()} className="flex-shrink-0">
          {actionButton}
        </div>
      ) : onRemove ? (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled && onRemove) onRemove(show.id);
          }}
          className="text-red-400 hover:text-red-600 hover:bg-red-50 p-1.5 rounded-lg transition-all text-xs font-semibold flex-shrink-0"
          title="Remove show"
        >
          ✕
        </button>
      ) : null}
    </div>
  );
}
