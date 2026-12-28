import React, { useState } from 'react';
import { AlertTriangle, Info, X, Megaphone } from 'lucide-react';
import { TransitAlert } from '../../types/admin';

const DISMISSED_ALERTS_STORAGE_KEY = 'mta_dismissed_transit_alerts_v1';

function loadDismissedAlertIds(): Set<string> {
  try {
    const raw = localStorage.getItem(DISMISSED_ALERTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? new Set(parsed.filter((id): id is string => typeof id === 'string'))
      : new Set();
  } catch {
    return new Set();
  }
}

function saveDismissedAlertIds(ids: Set<string>) {
  try {
    localStorage.setItem(DISMISSED_ALERTS_STORAGE_KEY, JSON.stringify(Array.from(ids).slice(-50)));
  } catch {
    // Ignore storage quota errors
  }
}

interface TransitAlertBannerOverlayProps {
  alerts: TransitAlert[];
  selectedDepotId?: string;
  selectedRouteId?: string;
  onDismissAlert?: (id: string) => void;
}

export const TransitAlertBannerOverlay: React.FC<TransitAlertBannerOverlayProps> = ({
  alerts,
  selectedDepotId,
  selectedRouteId,
  onDismissAlert,
}) => {
  const [dismissedIds, setDismissedIds] = useState<Set<string>>(() => loadDismissedAlertIds());

  // Filter alerts relevant to current route/depot or system-wide (ALL)
  const relevantAlerts = alerts.filter((alert) => {
    if (dismissedIds.has(alert.id)) return false;
    if (!alert.isActive) return false;
    if (!alert.targetRouteId || alert.targetRouteId === 'ALL') return true;
    if (selectedRouteId && alert.targetRouteId === selectedRouteId) return true;
    if (selectedDepotId && alert.targetDepotId === selectedDepotId) return true;
    return false;
  });

  if (relevantAlerts.length === 0) return null;

  const primaryAlert = relevantAlerts[0];
  const extraCount = relevantAlerts.length - 1;
  const isUrgent = primaryAlert.severity === 'urgent';
  const isWarning = primaryAlert.severity === 'warning';

  const handleDismiss = (alertId: string) => {
    setDismissedIds((prev) => {
      const next = new Set(prev);
      next.add(alertId);
      saveDismissedAlertIds(next);
      return next;
    });
    onDismissAlert?.(alertId);
  };

  return (
    <div className="absolute top-16 right-3 sm:right-4 z-20 w-[calc(100vw-1.5rem)] max-w-sm pointer-events-auto">
      <div
        className={`flex items-start justify-between gap-2.5 px-3.5 py-2.5 rounded-xl border shadow-xl backdrop-blur-md transition-all ${
          isUrgent
            ? 'bg-rose-950/95 border-rose-500/60 text-rose-100'
            : isWarning
            ? 'bg-amber-950/95 border-amber-500/60 text-amber-100'
            : 'bg-slate-950/95 border-slate-700/80 text-slate-100'
        }`}
      >
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="shrink-0 p-1 rounded-md bg-black/25 mt-0.5">
            {isUrgent ? (
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
            ) : isWarning ? (
              <Megaphone className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Info className="w-3.5 h-3.5 text-sky-400" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="truncate">{primaryAlert.title}</span>
              {extraCount > 0 && (
                <span className="text-[10px] font-mono opacity-75 shrink-0">
                  +{extraCount}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-300 line-clamp-2 mt-0.5 leading-snug">
              {primaryAlert.message}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleDismiss(primaryAlert.id)}
          className="p-1 text-slate-400 hover:text-slate-100 transition-colors rounded hover:bg-white/10 shrink-0 cursor-pointer"
          title="Dismiss alert"
          aria-label="Dismiss alert"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
