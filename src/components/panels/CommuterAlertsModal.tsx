import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Bell,
  BellRing,
  X,
  Plus,
  Trash2,
  Clock,
  Volume2,
  AlertCircle,
  MapPin,
  Search,
  ChevronDown,
  Check,
  LocateFixed,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  deleteRouteSubscription,
  saveRouteSubscription,
  subscribeUserSubscriptions,
} from '../../services/firebaseClient';
import { RouteSubscription } from '../../types/admin';
import { ObaRoute, ObaStop, SiriVehicleActivity } from '../../types/transit';
import { ROUTE_CATALOG } from '../../data/nycMtaCache';
import {
  ArrivalNotificationToast,
  findClosestApproachingBusForRoute,
  getNotificationSupportStatus,
  loadLocalRouteSubscriptions,
  playTransitAlertChime,
  requestNotificationPermission,
  saveLocalRouteSubscriptions,
  sendBrowserNotification,
} from '../../services/busAlertService';
import {
  calculateDistanceMeters,
  formatDistance,
  GpsLocation,
} from '../../services/gpsLocationService';

interface CommuterAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableRoutes: ObaRoute[];
  activities?: SiriVehicleActivity[];
  defaultRouteId?: string;
  userLocation?: GpsLocation | null;
  onTriggerTestToast?: (toast: ArrivalNotificationToast) => void;
}

interface StopWithDistance {
  stop: ObaStop;
  distanceMeters: number | null;
}

export const CommuterAlertsModal: React.FC<CommuterAlertsModalProps> = ({
  isOpen,
  onClose,
  availableRoutes,
  activities = [],
  defaultRouteId,
  userLocation = null,
  onTriggerTestToast,
}) => {
  const { currentUser, userProfile, signIn } = useAuth();
  const [cloudSubscriptions, setCloudSubscriptions] = useState<RouteSubscription[]>([]);
  const [localSubscriptions, setLocalSubscriptions] = useState<RouteSubscription[]>(() =>
    loadLocalRouteSubscriptions()
  );
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    defaultRouteId && defaultRouteId !== 'ALL'
      ? defaultRouteId
      : availableRoutes[0]?.id || 'MTA NYCT_Q67'
  );
  const [selectedStopId, setSelectedStopId] = useState<string>('');
  const [thresholdMinutes, setThresholdMinutes] = useState<number>(
    typeof userProfile?.defaultAlertMinutes === 'number' ? userProfile.defaultAlertMinutes : 5
  );
  const [supportStatus, setSupportStatus] = useState(() => getNotificationSupportStatus());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Searchable Bus Route combobox state
  const [isRouteMenuOpen, setIsRouteMenuOpen] = useState<boolean>(false);
  const [routeSearch, setRouteSearch] = useState<string>('');
  const routeDropdownRef = useRef<HTMLDivElement | null>(null);
  const routeInputRef = useRef<HTMLInputElement | null>(null);

  // Searchable Target Stop combobox + GPS location state
  const [isStopMenuOpen, setIsStopMenuOpen] = useState<boolean>(false);
  const [stopSearch, setStopSearch] = useState<string>('');
  const [localCoords, setLocalCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [isLocatingStop, setIsLocatingStop] = useState<boolean>(false);
  const stopDropdownRef = useRef<HTMLDivElement | null>(null);
  const stopInputRef = useRef<HTMLInputElement | null>(null);

  const effectiveCoords = useMemo(() => {
    if (localCoords) return localCoords;
    if (userLocation) return { lat: userLocation.lat, lng: userLocation.lng };
    return null;
  }, [localCoords, userLocation]);

  // Sync default route and preferred lead time when modal opens
  useEffect(() => {
    if (isOpen) {
      setSupportStatus(getNotificationSupportStatus());
      setLocalSubscriptions(loadLocalRouteSubscriptions());
      setIsRouteMenuOpen(false);
      setIsStopMenuOpen(false);
      setRouteSearch('');
      setStopSearch('');
      if (typeof userProfile?.defaultAlertMinutes === 'number') {
        setThresholdMinutes(userProfile.defaultAlertMinutes);
      }
      if (defaultRouteId && defaultRouteId !== 'ALL') {
        setSelectedRouteId(defaultRouteId);
        setSelectedStopId('');
      }
    }
  }, [isOpen, defaultRouteId, userProfile?.defaultAlertMinutes]);

  // Close open combobox menus when clicking outside
  useEffect(() => {
    if (!isRouteMenuOpen && !isStopMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        isRouteMenuOpen &&
        routeDropdownRef.current &&
        !routeDropdownRef.current.contains(target)
      ) {
        setIsRouteMenuOpen(false);
      }
      if (
        isStopMenuOpen &&
        stopDropdownRef.current &&
        !stopDropdownRef.current.contains(target)
      ) {
        setIsStopMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isRouteMenuOpen, isStopMenuOpen]);

  // Autofocus search inputs when opening comboboxes
  useEffect(() => {
    if (isRouteMenuOpen) {
      requestAnimationFrame(() => routeInputRef.current?.focus());
    }
  }, [isRouteMenuOpen]);

  useEffect(() => {
    if (isStopMenuOpen) {
      requestAnimationFrame(() => stopInputRef.current?.focus());
    }
  }, [isStopMenuOpen]);

  useEffect(() => {
    if (!currentUser) {
      setCloudSubscriptions([]);
      return;
    }
    const unsub = subscribeUserSubscriptions(currentUser.uid, (subs) => {
      setCloudSubscriptions(subs);
    });
    return () => unsub();
  }, [currentUser]);

  const subscriptions = currentUser ? cloudSubscriptions : localSubscriptions;

  const selectedRouteObj = useMemo(
    () => availableRoutes.find((r) => r.id === selectedRouteId) || availableRoutes[0],
    [availableRoutes, selectedRouteId]
  );

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    if (!q) return availableRoutes;
    return availableRoutes
      .filter(
        (r) =>
          r.shortName.toLowerCase().includes(q) ||
          r.id.toLowerCase().includes(q) ||
          (r.longName && r.longName.toLowerCase().includes(q)) ||
          (r.description && r.description.toLowerCase().includes(q)) ||
          (r.borough && r.borough.toLowerCase().includes(q))
      )
      .sort((a, b) => {
        const aExact = a.shortName.toLowerCase() === q ? 1 : 0;
        const bExact = b.shortName.toLowerCase() === q ? 1 : 0;
        if (aExact !== bExact) return bExact - aExact;
        const aStarts = a.shortName.toLowerCase().startsWith(q) ? 1 : 0;
        const bStarts = b.shortName.toLowerCase().startsWith(q) ? 1 : 0;
        if (aStarts !== bStarts) return bStarts - aStarts;
        return a.shortName.localeCompare(b.shortName);
      });
  }, [availableRoutes, routeSearch]);

  const stopsForSelectedRoute = useMemo(() => {
    const def = ROUTE_CATALOG.find((r) => r.route.id === selectedRouteId);
    if (!def) return [];
    const seen = new Set<string>();
    const combined = [
      ...(def.directionalStops?.['0'] || def.stops),
      ...(def.directionalStops?.['1'] || []),
    ];
    return combined.filter((s) => {
      if (seen.has(s.id)) return false;
      seen.add(s.id);
      return true;
    });
  }, [selectedRouteId]);

  const stopsWithDistance = useMemo<StopWithDistance[]>(() => {
    const list: StopWithDistance[] = stopsForSelectedRoute.map((stop) => ({
      stop,
      distanceMeters: effectiveCoords
        ? calculateDistanceMeters(effectiveCoords.lat, effectiveCoords.lng, stop.lat, stop.lon)
        : null,
    }));
    if (effectiveCoords) {
      list.sort(
        (a, b) => (a.distanceMeters ?? Infinity) - (b.distanceMeters ?? Infinity)
      );
    }
    return list;
  }, [stopsForSelectedRoute, effectiveCoords]);

  const filteredStops = useMemo(() => {
    const q = stopSearch.trim().toLowerCase();
    if (!q) return stopsWithDistance;
    return stopsWithDistance.filter(
      ({ stop }) =>
        stop.name.toLowerCase().includes(q) ||
        (stop.code && stop.code.toLowerCase().includes(q)) ||
        (stop.direction && stop.direction.toLowerCase() === q)
    );
  }, [stopsWithDistance, stopSearch]);

  const selectedStopWithDistance = useMemo(
    () => stopsWithDistance.find((item) => item.stop.id === selectedStopId) || null,
    [stopsWithDistance, selectedStopId]
  );

  if (!isOpen) return null;

  const showTempStatus = (type: 'success' | 'info' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const selectNearestStopForCoords = (lat: number, lng: number) => {
    if (stopsForSelectedRoute.length === 0) {
      showTempStatus('info', 'No individual stops listed for this route.');
      return;
    }
    let bestStop: ObaStop | null = null;
    let bestDist = Infinity;
    for (const stop of stopsForSelectedRoute) {
      const dist = calculateDistanceMeters(lat, lng, stop.lat, stop.lon);
      if (dist < bestDist) {
        bestDist = dist;
        bestStop = stop;
      }
    }
    if (bestStop) {
      setSelectedStopId(bestStop.id);
      setIsStopMenuOpen(false);
      setStopSearch('');
      showTempStatus(
        'success',
        `Nearest stop selected: ${bestStop.name} (${formatDistance(bestDist)})`
      );
    }
  };

  const handleUseLocationForStop = () => {
    if (stopsForSelectedRoute.length === 0) return;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      if (effectiveCoords) {
        selectNearestStopForCoords(effectiveCoords.lat, effectiveCoords.lng);
      } else {
        showTempStatus('error', 'Geolocation is not supported by this browser.');
      }
      return;
    }

    setIsLocatingStop(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setLocalCoords(coords);
        setIsLocatingStop(false);
        selectNearestStopForCoords(coords.lat, coords.lng);
      },
      (err) => {
        setIsLocatingStop(false);
        // Fall back to existing map GPS / simulated hub location if available
        if (effectiveCoords) {
          selectNearestStopForCoords(effectiveCoords.lat, effectiveCoords.lng);
        } else {
          showTempStatus(
            'error',
            err.code === 1
              ? 'Location permission denied. Search for your stop by name instead.'
              : 'Could not determine GPS location. Search for your stop by name instead.'
          );
        }
      },
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 }
    );
  };

  const handleEnableBrowserAlerts = async () => {
    const perm = await requestNotificationPermission();
    const nextStatus = getNotificationSupportStatus();
    setSupportStatus(nextStatus);

    if (perm === 'granted') {
      playTransitAlertChime();
      const fired = sendBrowserNotification('MTA Bus 2030 Alerts Enabled', {
        body: 'You will be notified with sound and push alerts when your bus is approaching.',
        tag: `mta-bus-2030-enabled-${Date.now()}`,
      });
      showTempStatus(
        'success',
        fired
          ? 'Browser notifications enabled! Test alert sent.'
          : 'Permission granted. In-app alerts & transit chime are active.'
      );
    } else if (perm === 'denied') {
      showTempStatus(
        'info',
        'Browser push is blocked in site settings — in-app banners & sound alerts will still notify you.'
      );
    }
  };

  const handleSendTestAlert = async () => {
    let status = getNotificationSupportStatus();
    if (status.supported && status.permission === 'default') {
      await requestNotificationPermission();
      status = getNotificationSupportStatus();
      setSupportStatus(status);
    }

    const routeObj =
      availableRoutes.find((r) => r.id === selectedRouteId) || availableRoutes[0];
    const routeShort = routeObj?.shortName || 'Q67';
    const chosenStop = stopsForSelectedRoute.find((s) => s.id === selectedStopId);
    const closest = findClosestApproachingBusForRoute(
      activities,
      selectedRouteId,
      chosenStop?.id,
      chosenStop?.name
    );

    const vehicleNumber = closest?.vehicleNumber || '7952';
    const stopName = chosenStop?.name || closest?.stopName || 'Next Stop';
    const etaMinutes = closest ? Math.max(1, Math.round(closest.etaMinutes)) : 3;

    const title = `MTA Bus 2030: ${routeShort} Bus #${vehicleNumber} Approaching`;
    const body = `${routeShort} Bus #${vehicleNumber} is ~${etaMinutes} min from ${stopName}.`;

    if (userProfile?.alertSoundEnabled !== false) {
      playTransitAlertChime();
    }
    const nativeFired = sendBrowserNotification(title, {
      body,
      tag: `mta-test-alert-${Date.now()}`,
    });

    onTriggerTestToast?.({
      id: `test-${Date.now()}`,
      routeId: routeObj?.id || selectedRouteId,
      routeShortName: routeShort,
      routeColor: routeObj?.color || '38BDF8',
      vehicleRef: closest?.activity.MonitoredVehicleJourney.VehicleRef,
      vehicleNumber,
      stopName,
      etaMinutes,
      thresholdMinutes,
      title,
      body,
    });

    showTempStatus(
      nativeFired ? 'success' : 'info',
      nativeFired
        ? `Test push notification, banner & chime sent for ${routeShort}!`
        : `In-app alert banner & chime triggered for ${routeShort} (native push ${status.permission}).`
    );
  };

  const handleAddSubscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      if (supportStatus.supported && supportStatus.permission === 'default') {
        await requestNotificationPermission();
        setSupportStatus(getNotificationSupportStatus());
      }

      const routeObj = availableRoutes.find((r) => r.id === selectedRouteId);
      const stopObj = stopsForSelectedRoute.find((s) => s.id === selectedStopId);
      const sub: RouteSubscription = {
        id: `sub_${currentUser?.uid || 'local'}_${selectedRouteId.replace(/\s+/g, '_')}_${Date.now()}`,
        userId: currentUser?.uid || 'local-commuter',
        routeId: selectedRouteId,
        stopId: stopObj?.id,
        alertMinutesThreshold: Number(thresholdMinutes),
        channels: ['in_app', 'browser'],
        createdAt: new Date().toISOString(),
      };

      if (currentUser) {
        await saveRouteSubscription(sub);
      } else {
        const updated = [sub, ...localSubscriptions];
        setLocalSubscriptions(updated);
        saveLocalRouteSubscriptions(updated);
      }

      playTransitAlertChime();
      showTempStatus(
        'success',
        `Alert active for ${routeObj?.shortName || selectedRouteId}${
          stopObj ? ` at ${stopObj.name}` : ''
        } (< ${thresholdMinutes} min)`
      );
    } catch (err) {
      console.error(err);
      const stopObj = stopsForSelectedRoute.find((s) => s.id === selectedStopId);
      const fallbackSub: RouteSubscription = {
        id: `sub_local_${selectedRouteId.replace(/\s+/g, '_')}_${Date.now()}`,
        userId: currentUser?.uid || 'local-commuter',
        routeId: selectedRouteId,
        stopId: stopObj?.id,
        alertMinutesThreshold: Number(thresholdMinutes),
        channels: ['in_app', 'browser'],
        createdAt: new Date().toISOString(),
      };
      const updated = [fallbackSub, ...localSubscriptions];
      setLocalSubscriptions(updated);
      saveLocalRouteSubscriptions(updated);
      showTempStatus('info', 'Saved alert locally on this device.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteSubscription = async (subId: string) => {
    if (currentUser && !subId.startsWith('sub_local_')) {
      try {
        await deleteRouteSubscription(subId);
      } catch (err) {
        console.error(err);
      }
    } else {
      const updated = localSubscriptions.filter((s) => s.id !== subId);
      setLocalSubscriptions(updated);
      saveLocalRouteSubscriptions(updated);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#0F172A] border border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-100 max-h-[92dvh]">
        {/* Header */}
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-800 bg-[#0B0F17] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 bg-sky-500/10 border border-sky-500/20 rounded-lg text-sky-400 shrink-0">
              <Bell className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-100 truncate">
                Commuter Arrival Alerts
              </h2>
              <p className="text-xs text-slate-400">
                Get live push, banner &amp; chime notifications when your bus approaches
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts modal"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 sm:p-5 space-y-4 sm:space-y-5 overflow-y-auto flex-1 min-h-0">
          {/* Notification permission & test bar */}
          <div className="p-3.5 rounded-lg border border-slate-800 bg-slate-900/60 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    supportStatus.permission === 'granted'
                      ? 'bg-emerald-400'
                      : supportStatus.permission === 'denied'
                      ? 'bg-rose-400'
                      : 'bg-amber-400'
                  }`}
                />
                <div className="text-xs min-w-0">
                  <p className="font-medium text-slate-200">
                    Browser Push:{' '}
                    <span className="capitalize text-slate-300 font-mono">
                      {supportStatus.permission}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-400">
                    In-app banner &amp; sound alerts are always active
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleSendTestAlert}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  title="Send a test notification right now"
                >
                  <Volume2 className="w-3.5 h-3.5 text-sky-400" />
                  <span>Test</span>
                </button>
                {supportStatus.supported && supportStatus.permission !== 'granted' && (
                  <button
                    type="button"
                    onClick={handleEnableBrowserAlerts}
                    className="px-2.5 py-1.5 text-xs font-semibold text-sky-300 bg-sky-950/70 hover:bg-sky-900 border border-sky-700/80 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                  >
                    Enable Push
                  </button>
                )}
              </div>
            </div>

            {supportStatus.reason && (
              <div className="flex items-start gap-1.5 text-[11px] text-amber-300/90 bg-amber-500/10 border border-amber-500/20 rounded-md px-2.5 py-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{supportStatus.reason}</span>
              </div>
            )}
          </div>

          {/* Add New Alert Form (Works for BOTH Guests & Signed-In Users!) */}
          <form onSubmit={handleAddSubscription} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Searchable Bus Route Combobox */}
              <div ref={routeDropdownRef} className="relative">
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Bus Route
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setIsRouteMenuOpen((open) => !open);
                    setIsStopMenuOpen(false);
                  }}
                  aria-expanded={isRouteMenuOpen}
                  aria-haspopup="listbox"
                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 text-xs bg-[#0B0F17] border rounded-lg text-slate-200 transition-colors cursor-pointer ${
                    isRouteMenuOpen
                      ? 'border-sky-500 ring-1 ring-sky-500/30'
                      : 'border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {selectedRouteObj && (
                      <span
                        className="px-1.5 py-0.5 rounded font-mono font-bold text-[11px] shrink-0"
                        style={{
                          backgroundColor: `#${selectedRouteObj.color || '0284c7'}`,
                          color: `#${selectedRouteObj.textColor || 'ffffff'}`,
                        }}
                      >
                        {selectedRouteObj.shortName}
                      </span>
                    )}
                    <span className="truncate text-left">
                      {selectedRouteObj?.longName || selectedRouteObj?.description || 'Select route'}
                    </span>
                  </div>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                      isRouteMenuOpen ? 'rotate-180 text-sky-400' : ''
                    }`}
                  />
                </button>

                {isRouteMenuOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-[#0B0F17] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                    <div className="p-2 border-b border-slate-800 bg-slate-950/80">
                      <div className="relative flex items-center">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                        <input
                          ref={routeInputRef}
                          type="text"
                          value={routeSearch}
                          onChange={(e) => setRouteSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && filteredRoutes.length > 0) {
                              e.preventDefault();
                              setSelectedRouteId(filteredRoutes[0].id);
                              setSelectedStopId('');
                              setIsRouteMenuOpen(false);
                              setRouteSearch('');
                            } else if (e.key === 'Escape') {
                              setIsRouteMenuOpen(false);
                            }
                          }}
                          placeholder="Search route (e.g. B32, Q67, Queens)..."
                          className="w-full pl-8 pr-7 py-1.5 text-base sm:text-xs bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg text-slate-100 placeholder:text-slate-500 outline-none"
                        />
                        {routeSearch && (
                          <button
                            type="button"
                            onClick={() => setRouteSearch('')}
                            className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Clear route search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div
                      role="listbox"
                      className="max-h-56 overflow-y-auto divide-y divide-slate-800/60"
                    >
                      {filteredRoutes.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-slate-500">
                          No routes match &quot;{routeSearch}&quot;.
                        </div>
                      ) : (
                        filteredRoutes.map((r) => {
                          const isSelected = r.id === selectedRouteId;
                          return (
                            <button
                              key={r.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSelectedRouteId(r.id);
                                setSelectedStopId('');
                                setIsRouteMenuOpen(false);
                                setRouteSearch('');
                              }}
                              className={`w-full px-2.5 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-500/15 text-sky-200'
                                  : 'hover:bg-slate-900 text-slate-200'
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className="px-1.5 py-0.5 rounded font-mono font-bold text-[10px] shrink-0"
                                  style={{
                                    backgroundColor: `#${r.color || '0284c7'}`,
                                    color: `#${r.textColor || 'ffffff'}`,
                                  }}
                                >
                                  {r.shortName}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-xs font-medium text-slate-100 truncate">
                                    {r.longName || r.description}
                                  </div>
                                  <div className="text-[10px] text-slate-500 truncate">
                                    {r.borough}
                                  </div>
                                </div>
                              </div>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Notify Within Window */}
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Notify Within
                </label>
                <select
                  value={thresholdMinutes}
                  onChange={(e) => setThresholdMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500 h-[38px]"
                >
                  <option value={3}>3 Minutes</option>
                  <option value={5}>5 Minutes</option>
                  <option value={8}>8 Minutes</option>
                  <option value={10}>10 Minutes</option>
                </select>
              </div>
            </div>

            {/* Searchable Target Stop Combobox + Use My Location GPS Button */}
            {stopsForSelectedRoute.length > 0 && (
              <div ref={stopDropdownRef} className="relative">
                <div className="flex items-center justify-between gap-2 mb-1">
                  <label className="block text-xs font-medium text-slate-400">
                    Target Stop (Optional)
                  </label>
                  <button
                    type="button"
                    onClick={handleUseLocationForStop}
                    disabled={isLocatingStop}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold text-sky-300 bg-sky-500/10 hover:bg-sky-500/20 border border-sky-500/30 transition-colors cursor-pointer disabled:opacity-60"
                    title="Find and select the closest stop on this route to your current GPS location"
                  >
                    {isLocatingStop ? (
                      <RefreshCw className="w-3 h-3 animate-spin" />
                    ) : (
                      <LocateFixed className="w-3 h-3" />
                    )}
                    <span>{isLocatingStop ? 'Locating...' : 'Nearest Stop (GPS)'}</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setIsStopMenuOpen((open) => !open);
                      setIsRouteMenuOpen(false);
                    }}
                    aria-expanded={isStopMenuOpen}
                    aria-haspopup="listbox"
                    className={`flex-1 min-w-0 flex items-center justify-between gap-2 px-3 py-2 text-xs bg-[#0B0F17] border rounded-lg text-slate-200 transition-colors cursor-pointer ${
                      isStopMenuOpen
                        ? 'border-sky-500 ring-1 ring-sky-500/30'
                        : 'border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin
                        className={`w-3.5 h-3.5 shrink-0 ${
                          selectedStopWithDistance ? 'text-sky-400' : 'text-slate-500'
                        }`}
                      />
                      <span className="truncate text-left">
                        {selectedStopWithDistance
                          ? selectedStopWithDistance.stop.name
                          : 'Any approaching bus on this route'}
                      </span>
                      {selectedStopWithDistance?.distanceMeters !== null &&
                        selectedStopWithDistance?.distanceMeters !== undefined && (
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 shrink-0">
                            {formatDistance(selectedStopWithDistance.distanceMeters)}
                          </span>
                        )}
                    </div>
                    <ChevronDown
                      className={`w-3.5 h-3.5 text-slate-400 shrink-0 transition-transform ${
                        isStopMenuOpen ? 'rotate-180 text-sky-400' : ''
                      }`}
                    />
                  </button>

                  {selectedStopId && (
                    <button
                      type="button"
                      onClick={() => setSelectedStopId('')}
                      title="Clear target stop (monitor any approaching bus)"
                      aria-label="Clear target stop"
                      className="p-2 rounded-lg bg-[#0B0F17] border border-slate-800 text-slate-400 hover:text-white hover:border-slate-700 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isStopMenuOpen && (
                  <div className="absolute left-0 right-0 top-full mt-1.5 z-30 bg-[#0B0F17] border border-slate-700 rounded-xl shadow-2xl overflow-hidden">
                    <div className="p-2 border-b border-slate-800 bg-slate-950/80 flex items-center gap-1.5">
                      <div className="relative flex items-center flex-1 min-w-0">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 pointer-events-none" />
                        <input
                          ref={stopInputRef}
                          type="text"
                          value={stopSearch}
                          onChange={(e) => setStopSearch(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && filteredStops.length > 0) {
                              e.preventDefault();
                              setSelectedStopId(filteredStops[0].stop.id);
                              setIsStopMenuOpen(false);
                              setStopSearch('');
                            } else if (e.key === 'Escape') {
                              setIsStopMenuOpen(false);
                            }
                          }}
                          placeholder="Search street, intersection, or stop ID..."
                          className="w-full pl-8 pr-7 py-1.5 text-base sm:text-xs bg-slate-900 border border-slate-800 focus:border-sky-500 rounded-lg text-slate-100 placeholder:text-slate-500 outline-none"
                        />
                        {stopSearch && (
                          <button
                            type="button"
                            onClick={() => setStopSearch('')}
                            className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
                            aria-label="Clear stop search"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={handleUseLocationForStop}
                        disabled={isLocatingStop}
                        title="Auto-select closest stop using GPS"
                        className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-[11px] font-semibold flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-60"
                      >
                        {isLocatingStop ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <LocateFixed className="w-3.5 h-3.5" />
                        )}
                        <span className="hidden sm:inline">My GPS</span>
                      </button>
                    </div>

                    <div
                      role="listbox"
                      className="max-h-56 overflow-y-auto divide-y divide-slate-800/60"
                    >
                      {/* Default option: Any approaching bus */}
                      {!stopSearch.trim() && (
                        <button
                          type="button"
                          role="option"
                          aria-selected={selectedStopId === ''}
                          onClick={() => {
                            setSelectedStopId('');
                            setIsStopMenuOpen(false);
                          }}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            selectedStopId === ''
                              ? 'bg-sky-500/15 text-sky-200'
                              : 'hover:bg-slate-900 text-slate-300'
                          }`}
                        >
                          <span className="text-xs font-medium">
                            Any approaching bus on this route
                          </span>
                          {selectedStopId === '' && (
                            <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                          )}
                        </button>
                      )}

                      {filteredStops.length === 0 ? (
                        <div className="px-3 py-4 text-center text-xs text-slate-500">
                          No stops match &quot;{stopSearch}&quot;.
                        </div>
                      ) : (
                        filteredStops.map(({ stop, distanceMeters }) => {
                          const isSelected = stop.id === selectedStopId;
                          return (
                            <button
                              key={stop.id}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onClick={() => {
                                setSelectedStopId(stop.id);
                                setIsStopMenuOpen(false);
                                setStopSearch('');
                              }}
                              className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-500/15 text-sky-200'
                                  : 'hover:bg-slate-900 text-slate-200'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-medium text-slate-100 truncate">
                                  {stop.name}
                                </div>
                                <div className="flex items-center gap-1.5 text-[10px] font-mono text-slate-500">
                                  {stop.direction && <span>Dir {stop.direction}</span>}
                                  {stop.code && <span>#{stop.code}</span>}
                                </div>
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {distanceMeters !== null && (
                                  <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-sky-300">
                                    {formatDistance(distanceMeters)}
                                  </span>
                                )}
                                {isSelected && (
                                  <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                                )}
                              </div>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-3 pt-1">
              {statusMessage ? (
                <span
                  className={`text-xs font-medium ${
                    statusMessage.type === 'error'
                      ? 'text-rose-400'
                      : statusMessage.type === 'info'
                      ? 'text-amber-300'
                      : 'text-emerald-400'
                  }`}
                >
                  {statusMessage.text}
                </span>
              ) : (
                <span className="text-[11px] text-slate-500">
                  {currentUser ? 'Synced to your account' : 'Saved locally on this device'}
                </span>
              )}
              <button
                type="submit"
                disabled={isSaving}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 rounded-lg transition-colors disabled:opacity-50 shrink-0 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Add Alert'}</span>
              </button>
            </div>
          </form>

          {/* Existing Subscriptions List */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between text-xs text-slate-400 font-medium">
              <span>Active Arrival Alerts ({subscriptions.length})</span>
              <span>Live ETA / Window</span>
            </div>

            {subscriptions.length === 0 ? (
              <div className="py-7 text-center text-xs text-slate-500 border border-slate-800/80 rounded-lg">
                No arrival alerts yet. Pick a route above and click <strong className="text-slate-300">Add Alert</strong>.
              </div>
            ) : (
              <div className="space-y-2">
                {subscriptions.map((sub) => {
                  const route = availableRoutes.find((r) => r.id === sub.routeId);
                  const routeDef = ROUTE_CATALOG.find((r) => r.route.id === sub.routeId);
                  const stopObj = sub.stopId
                    ? [
                        ...(routeDef?.directionalStops?.['0'] || routeDef?.stops || []),
                        ...(routeDef?.directionalStops?.['1'] || []),
                      ].find((s) => s.id === sub.stopId)
                    : undefined;
                  const closest = findClosestApproachingBusForRoute(
                    activities,
                    sub.routeId,
                    sub.stopId,
                    stopObj?.name
                  );

                  return (
                    <div
                      key={sub.id}
                      className="flex items-center justify-between gap-3 p-3 rounded-lg bg-slate-900/60 border border-slate-800 hover:border-slate-700 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="px-2 py-0.5 rounded font-mono font-bold text-xs shrink-0"
                          style={{
                            backgroundColor: `#${route?.color || '0284c7'}`,
                            color: `#${route?.textColor || 'ffffff'}`,
                          }}
                        >
                          {route?.shortName || sub.routeId.replace(/^MTA\s+(?:NYCT|BC)_/i, '')}
                        </span>
                        <div className="text-xs min-w-0">
                          <p className="font-medium text-slate-200 truncate">
                            {route?.longName || 'NYC Bus Route'}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                            {stopObj ? (
                              <>
                                <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                                <span className="truncate">{stopObj.name}</span>
                              </>
                            ) : (
                              <span>Any approaching bus</span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2.5 shrink-0">
                        <div className="text-right font-mono tabular-nums">
                          {closest ? (
                            <div
                              className={`text-xs font-semibold flex items-center justify-end gap-1 ${
                                closest.etaMinutes <= sub.alertMinutesThreshold
                                  ? 'text-emerald-400'
                                  : 'text-sky-300'
                              }`}
                            >
                              <BellRing className="w-3 h-3" />
                              <span>
                                {closest.etaMinutes < 1
                                  ? 'Now'
                                  : `${Math.round(closest.etaMinutes)}m`}
                              </span>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-500">Scanning</div>
                          )}
                          <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400">
                            <Clock className="w-2.5 h-2.5 text-amber-400" />
                            <span>&lt; {sub.alertMinutesThreshold}m</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleDeleteSubscription(sub.id)}
                          className="p-1.5 text-slate-500 hover:text-rose-400 rounded transition-colors cursor-pointer"
                          title="Delete alert"
                          aria-label="Delete alert"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {!currentUser && (
            <div className="p-3 rounded-lg border border-slate-800/80 bg-slate-900/40 flex items-center justify-between gap-3 text-xs">
              <span className="text-slate-400">
                Sign in to sync your route alerts across devices.
              </span>
              <button
                type="button"
                onClick={() => signIn('login')}
                className="px-3 py-1.5 text-xs font-semibold text-sky-300 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                Log In
              </button>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3 bg-[#0B0F17] border-t border-slate-800 flex items-center justify-between text-xs text-slate-500 shrink-0">
          <span className="truncate">
            {currentUser ? `Synced: ${currentUser.email}` : 'Guest mode (local device alerts)'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded transition-colors cursor-pointer shrink-0"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
