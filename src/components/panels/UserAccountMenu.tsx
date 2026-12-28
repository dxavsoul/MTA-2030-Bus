import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  ChevronDown,
  UserCog,
  Bell,
  Shield,
  LogOut,
  Star,
  Building2,
  MapPin,
} from 'lucide-react';
import { User as FirebaseUser } from 'firebase/auth';
import { UserProfile } from '../../types/admin';
import { MtaDepot, ObaRoute } from '../../types/transit';
import { getFirstName } from '../../utils/avatarPresets';
import { UserAvatar } from './UserAvatar';

interface UserAccountMenuProps {
  currentUser: FirebaseUser;
  userProfile: UserProfile | null;
  isAdmin: boolean;
  personalAlertsCount: number;
  routes: ObaRoute[];
  depots: MtaDepot[];
  activeView: 'LIVE_MAP' | 'ADMIN_DASHBOARD';
  onOpenProfile: () => void;
  onOpenAlerts: () => void;
  onSelectRoute: (routeId: string) => void;
  onSelectHomeDepot: (depotId: string) => void;
  onToggleAdminView: () => void;
  onSignOut: () => void;
  onMenuOpen?: () => void;
}

export const UserAccountMenu: React.FC<UserAccountMenuProps> = ({
  currentUser,
  userProfile,
  isAdmin,
  personalAlertsCount,
  routes,
  depots,
  activeView,
  onOpenProfile,
  onOpenAlerts,
  onSelectRoute,
  onSelectHomeDepot,
  onToggleAdminView,
  onSignOut,
  onMenuOpen,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const displayName =
    userProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || 'Commuter';
  const email = userProfile?.email || currentUser.email || '';
  const photoURL = userProfile?.photoURL ?? currentUser.photoURL ?? '';
  const avatarPresetId = userProfile?.avatarPresetId ?? '';
  const firstName = getFirstName(displayName, email);

  const favoriteRoutes = useMemo(() => {
    const ids = userProfile?.favoriteRouteIds || [];
    if (ids.length === 0) return [];
    const byId = new Map(routes.map((r) => [r.id, r]));
    return ids.map((id) => byId.get(id)).filter((r): r is ObaRoute => Boolean(r));
  }, [userProfile?.favoriteRouteIds, routes]);

  const homeDepot = useMemo(() => {
    if (!userProfile?.homeDepotId) return null;
    return depots.find((d) => d.id === userProfile.homeDepotId) || null;
  }, [userProfile?.homeDepotId, depots]);

  useEffect(() => {
    if (!isOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [isOpen]);

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next) onMenuOpen?.();
      return next;
    });
  };

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={`Account menu for ${displayName}`}
        title={`${displayName} (${email})`}
        className={`flex items-center gap-2 pl-1.5 pr-2 py-1 rounded-lg border transition-colors cursor-pointer whitespace-nowrap min-h-[34px] ${
          isOpen
            ? 'bg-slate-800 border-sky-500/60 text-white'
            : 'bg-slate-900 hover:bg-slate-800 border-slate-800 hover:border-slate-700 text-slate-200 hover:text-white'
        }`}
      >
        <UserAvatar
          displayName={displayName}
          email={email}
          photoURL={photoURL}
          avatarPresetId={avatarPresetId}
          size="xs"
        />
        <span className="hidden sm:inline text-xs font-semibold tracking-tight max-w-[104px] truncate">
          {firstName}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-slate-400 transition-transform duration-150 ${
            isOpen ? 'rotate-180 text-sky-400' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          className="absolute right-0 top-full mt-2 z-50 w-72 max-w-[calc(100vw-1.5rem)] bg-[#0B0F17]/98 backdrop-blur-xl border border-slate-800 rounded-xl shadow-2xl overflow-hidden text-xs"
        >
          {/* Identity Summary */}
          <div className="px-3.5 py-3 bg-slate-900/50 border-b border-slate-800 flex items-center gap-3">
            <UserAvatar
              displayName={displayName}
              email={email}
              photoURL={photoURL}
              avatarPresetId={avatarPresetId}
              size="md"
            />
            <div className="min-w-0 flex-1">
              <div className="text-sm font-display font-semibold text-white truncate">
                {displayName}
              </div>
              <div className="text-[11px] text-slate-400 truncate">{email}</div>
              <div className="text-[11px] mt-0.5 flex items-center gap-1.5">
                <span className={isAdmin ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                  {isAdmin ? 'Administrator' : 'Commuter'}
                </span>
                {userProfile?.homeBorough && userProfile.homeBorough !== 'ALL' && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-slate-400">{userProfile.homeBorough}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Saved Favorite Routes Quick Switcher */}
          <div className="px-3.5 py-2.5 border-b border-slate-800/80">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[11px] font-medium text-slate-400 flex items-center gap-1.5">
                <Star className="w-3 h-3 text-amber-400" />
                <span>Favorite Routes</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenProfile();
                }}
                className="text-[11px] font-medium text-sky-400 hover:underline cursor-pointer"
              >
                {favoriteRoutes.length > 0 ? 'Edit' : 'Add'}
              </button>
            </div>

            {favoriteRoutes.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {favoriteRoutes.map((route) => (
                  <button
                    key={route.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      onSelectRoute(route.id);
                      setIsOpen(false);
                    }}
                    title={`Focus ${route.shortName} · ${route.longName}`}
                    className="px-2 py-1 rounded-md font-mono text-[11px] font-bold transition-transform active:scale-95 hover:brightness-110 cursor-pointer"
                    style={{
                      backgroundColor: `#${route.color || '0284c7'}`,
                      color: `#${route.textColor || 'ffffff'}`,
                    }}
                  >
                    {route.shortName}
                  </button>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenProfile();
                }}
                className="w-full text-left text-[11px] text-slate-500 hover:text-slate-300 transition-colors cursor-pointer"
              >
                Pin your daily bus routes for one-tap map switching.
              </button>
            )}
          </div>

          {/* Primary Menu Actions */}
          <div className="p-1.5 space-y-0.5">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                onOpenProfile();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors cursor-pointer text-left"
            >
              <UserCog className="w-4 h-4 text-sky-400 shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-medium">Profile &amp; Preferences</div>
                <div className="text-[10px] text-slate-400 truncate">
                  Photo, favorite routes, alert defaults
                </div>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                onOpenAlerts();
              }}
              className="w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors cursor-pointer text-left"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-amber-400 shrink-0" />
                <span className="font-medium truncate">My Arrival Alerts</span>
              </span>
              <span className="font-mono tabular-nums text-[11px] text-slate-400 shrink-0">
                {personalAlertsCount}
              </span>
            </button>

            {homeDepot && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onSelectHomeDepot(homeDepot.id);
                  setIsOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-200 hover:bg-slate-800/80 hover:text-white transition-colors cursor-pointer text-left"
              >
                <Building2 className="w-4 h-4 text-sky-400 shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="font-medium truncate">{homeDepot.name}</div>
                  <div className="text-[10px] text-slate-400 flex items-center gap-1">
                    <MapPin className="w-2.5 h-2.5" />
                    <span>Jump to home depot</span>
                  </div>
                </div>
              </button>
            )}

            {isAdmin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  onToggleAdminView();
                  setIsOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-emerald-300 hover:bg-emerald-500/10 hover:text-emerald-200 transition-colors cursor-pointer text-left"
              >
                <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                <span className="font-medium">
                  {activeView === 'ADMIN_DASHBOARD'
                    ? 'Return to Live Map'
                    : 'Administration Console'}
                </span>
              </button>
            )}
          </div>

          {/* Sign Out */}
          <div className="p-1.5 border-t border-slate-800/80">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setIsOpen(false);
                onSignOut();
              }}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-slate-300 hover:text-rose-300 hover:bg-rose-950/40 transition-colors cursor-pointer text-left"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="font-medium">Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
