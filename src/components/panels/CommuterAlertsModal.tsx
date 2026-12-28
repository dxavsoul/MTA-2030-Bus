import React, { useState, useEffect, useMemo } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  deleteRouteSubscription,
  saveRouteSubscription,
  subscribeUserSubscriptions,
} from '../../services/firebaseClient';
import { RouteSubscription } from '../../types/admin';
import { ObaRoute, SiriVehicleActivity } from '../../types/transit';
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

interface CommuterAlertsModalProps {
  isOpen: boolean;
  onClose: () => void;
  availableRoutes: ObaRoute[];
  activities?: SiriVehicleActivity[];
  defaultRouteId?: string;
  onTriggerTestToast?: (toast: ArrivalNotificationToast) => void;
}

export const CommuterAlertsModal: React.FC<CommuterAlertsModalProps> = ({
  isOpen,
  onClose,
  availableRoutes,
  activities = [],
  defaultRouteId,
  onTriggerTestToast,
}) => {
  const { currentUser, signIn } = useAuth();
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
  const [thresholdMinutes, setThresholdMinutes] = useState<number>(5);
  const [supportStatus, setSupportStatus] = useState(() => getNotificationSupportStatus());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'info' | 'error';
    text: string;
  } | null>(null);

  // Sync default route when modal opens with an active route on the map
  useEffect(() => {
    if (isOpen) {
      setSupportStatus(getNotificationSupportStatus());
      setLocalSubscriptions(loadLocalRouteSubscriptions());
      if (defaultRouteId && defaultRouteId !== 'ALL') {
        setSelectedRouteId(defaultRouteId);
        setSelectedStopId('');
      }
    }
  }, [isOpen, defaultRouteId]);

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

  if (!isOpen) return null;

  const showTempStatus = (type: 'success' | 'info' | 'error', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 4500);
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

    playTransitAlertChime();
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
      // Prompt once nicely if browser permission hasn't been decided yet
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
      // Fallback to local storage if Firestore write fails so alerts still work!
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <div className="w-full max-w-lg bg-[#0F172A] border border-slate-800 rounded-xl shadow-2xl flex flex-col overflow-hidden text-slate-100">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-[#0B0F17]">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-sky-500/10 border border-sky-500/20 rounded-lg text-sky-400">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-100">Commuter Arrival Alerts</h2>
              <p className="text-xs text-slate-400">
                Get live push, banner &amp; chime notifications when your bus approaches
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close alerts modal"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-5 max-h-[75vh] overflow-y-auto">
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
          <form onSubmit={handleAddSubscription} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Bus Route
                </label>
                <select
                  value={selectedRouteId}
                  onChange={(e) => {
                    setSelectedRouteId(e.target.value);
                    setSelectedStopId('');
                  }}
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  {availableRoutes.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.shortName} · {r.longName || r.description}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Notify Within
                </label>
                <select
                  value={thresholdMinutes}
                  onChange={(e) => setThresholdMinutes(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value={3}>3 Minutes</option>
                  <option value={5}>5 Minutes</option>
                  <option value={8}>8 Minutes</option>
                  <option value={10}>10 Minutes</option>
                </select>
              </div>
            </div>

            {stopsForSelectedRoute.length > 0 && (
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1">
                  Target Stop (Optional)
                </label>
                <select
                  value={selectedStopId}
                  onChange={(e) => setSelectedStopId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-[#0B0F17] border border-slate-800 rounded-lg text-slate-200 focus:outline-none focus:border-sky-500"
                >
                  <option value="">Any approaching bus on this route</option>
                  {stopsForSelectedRoute.map((stop) => (
                    <option key={stop.id} value={stop.id}>
                      {stop.name}
                    </option>
                  ))}
                </select>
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
        <div className="px-5 py-3 bg-[#0B0F17] border-t border-slate-800 flex items-center justify-between text-xs text-slate-500">
          <span>{currentUser ? `Synced: ${currentUser.email}` : 'Guest mode (local device alerts)'}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1.5 text-xs text-slate-300 hover:text-slate-100 hover:bg-slate-800 rounded transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
