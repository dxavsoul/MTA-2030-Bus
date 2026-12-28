import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  Upload,
  Link as LinkIcon,
  Palette,
  Star,
  Search,
  Check,
  Volume2,
  VolumeX,
  Building2,
  Clock,
  Trash2,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { HomeBoroughPreference } from '../../types/admin';
import { MtaDepot, ObaRoute } from '../../types/transit';
import {
  AVATAR_PRESETS,
  compressAvatarFile,
  validateAvatarUrl,
} from '../../utils/avatarPresets';
import { playTransitAlertChime } from '../../services/busAlertService';
import { UserAvatar } from './UserAvatar';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  routes: ObaRoute[];
  depots: MtaDepot[];
  onFocusHomeDepot?: (depotId: string) => void;
}

type AvatarTab = 'UPLOAD' | 'URL' | 'PRESET';

const LEAD_TIME_OPTIONS = [2, 5, 8, 10, 15] as const;
const BOROUGH_OPTIONS: { value: HomeBoroughPreference; label: string }[] = [
  { value: 'ALL', label: 'Any' },
  { value: 'Queens', label: 'Queens' },
  { value: 'Brooklyn', label: 'Brooklyn' },
  { value: 'Manhattan', label: 'Manhattan' },
];

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  routes,
  depots,
  onFocusHomeDepot,
}) => {
  const { currentUser, userProfile, isAdmin, updateProfileSettings } = useAuth();

  const [displayName, setDisplayName] = useState<string>('');
  const [photoURL, setPhotoURL] = useState<string>('');
  const [avatarPresetId, setAvatarPresetId] = useState<string>('');
  const [avatarTab, setAvatarTab] = useState<AvatarTab>('UPLOAD');
  const [urlInput, setUrlInput] = useState<string>('');

  const [homeBorough, setHomeBorough] = useState<HomeBoroughPreference>('ALL');
  const [homeDepotId, setHomeDepotId] = useState<string>('');
  const [favoriteRouteIds, setFavoriteRouteIds] = useState<string[]>([]);
  const [routeSearch, setRouteSearch] = useState<string>('');

  const [defaultAlertMinutes, setDefaultAlertMinutes] = useState<number>(5);
  const [alertSoundEnabled, setAlertSoundEnabled] = useState<boolean>(true);

  const [isProcessingImage, setIsProcessingImage] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen || !currentUser) return;
    const initialPhoto = userProfile?.photoURL ?? currentUser.photoURL ?? '';
    const initialPreset = userProfile?.avatarPresetId ?? '';
    setDisplayName(
      userProfile?.displayName || currentUser.displayName || currentUser.email?.split('@')[0] || ''
    );
    setPhotoURL(initialPhoto);
    setAvatarPresetId(initialPreset);
    setUrlInput(initialPhoto.startsWith('https://') ? initialPhoto : '');
    setAvatarTab(initialPreset ? 'PRESET' : 'UPLOAD');
    setHomeBorough(userProfile?.homeBorough || 'ALL');
    setHomeDepotId(userProfile?.homeDepotId || '');
    setFavoriteRouteIds(
      Array.isArray(userProfile?.favoriteRouteIds) ? userProfile.favoriteRouteIds.slice(0, 12) : []
    );
    setDefaultAlertMinutes(
      typeof userProfile?.defaultAlertMinutes === 'number' ? userProfile.defaultAlertMinutes : 5
    );
    setAlertSoundEnabled(
      typeof userProfile?.alertSoundEnabled === 'boolean' ? userProfile.alertSoundEnabled : true
    );
    setRouteSearch('');
    setFeedback(null);
  }, [isOpen, currentUser, userProfile]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const filteredDepots = useMemo(() => {
    if (homeBorough === 'ALL') return depots;
    return depots.filter((d) => d.borough === homeBorough);
  }, [depots, homeBorough]);

  const filteredRoutes = useMemo(() => {
    const q = routeSearch.trim().toLowerCase();
    const list = !q
      ? routes
      : routes.filter(
          (r) =>
            r.shortName.toLowerCase().includes(q) ||
            r.longName.toLowerCase().includes(q) ||
            r.id.toLowerCase().includes(q) ||
            (r.borough && r.borough.toLowerCase().includes(q))
        );
    return list.slice(0, 40);
  }, [routes, routeSearch]);

  const pinnedRoutes = useMemo(() => {
    const routeMap = new Map(routes.map((r) => [r.id, r]));
    return favoriteRouteIds
      .map((id) => routeMap.get(id))
      .filter((r): r is ObaRoute => Boolean(r));
  }, [favoriteRouteIds, routes]);

  if (!isOpen || !currentUser) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFeedback(null);
    setIsProcessingImage(true);
    try {
      const compressed = await compressAvatarFile(file);
      setPhotoURL(compressed);
      setAvatarPresetId('');
      setUrlInput('');
      setFeedback({ type: 'success', text: 'Photo ready. Click Save Changes to apply.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to process image file.',
      });
    } finally {
      setIsProcessingImage(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleApplyUrl = () => {
    setFeedback(null);
    const result = validateAvatarUrl(urlInput);
    if (!result.valid) {
      setFeedback({ type: 'error', text: result.error || 'Invalid image URL.' });
      return;
    }
    setPhotoURL(result.url);
    setAvatarPresetId('');
    setFeedback({
      type: 'success',
      text: result.url
        ? 'Image URL preview updated. Click Save Changes to apply.'
        : 'Custom photo cleared.',
    });
  };

  const handleSelectPreset = (presetId: string) => {
    setAvatarPresetId(presetId);
    setPhotoURL('');
    setUrlInput('');
    setFeedback(null);
  };

  const handleRemoveAvatar = () => {
    setPhotoURL('');
    setAvatarPresetId('');
    setUrlInput('');
    setFeedback(null);
  };

  const toggleFavoriteRoute = (routeId: string) => {
    setFeedback(null);
    setFavoriteRouteIds((prev) => {
      if (prev.includes(routeId)) {
        return prev.filter((id) => id !== routeId);
      }
      if (prev.length >= 12) {
        setFeedback({
          type: 'error',
          text: 'You can pin up to 12 favorite routes. Remove one to add another.',
        });
        return prev;
      }
      return [...prev, routeId];
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    const trimmedName = displayName.trim();
    if (!trimmedName) {
      setFeedback({ type: 'error', text: 'Display name cannot be empty.' });
      return;
    }

    // If user typed a URL in the URL tab without clicking Apply, validate it automatically
    let finalPhotoUrl = photoURL;
    let finalPresetId = avatarPresetId;
    if (avatarTab === 'URL' && urlInput.trim() && urlInput.trim() !== photoURL) {
      const checked = validateAvatarUrl(urlInput);
      if (!checked.valid) {
        setFeedback({ type: 'error', text: checked.error || 'Invalid image URL.' });
        return;
      }
      finalPhotoUrl = checked.url;
      finalPresetId = '';
    }

    setIsSaving(true);
    try {
      await updateProfileSettings({
        displayName: trimmedName,
        photoURL: finalPhotoUrl,
        avatarPresetId: finalPresetId,
        homeBorough,
        homeDepotId,
        favoriteRouteIds,
        defaultAlertMinutes,
        alertSoundEnabled,
      });
      setFeedback({ type: 'success', text: 'Profile and preferences saved.' });
      setTimeout(() => {
        onClose();
      }, 650);
    } catch (err) {
      setFeedback({
        type: 'error',
        text:
          err instanceof Error && err.message.includes('permission')
            ? 'Could not save to cloud profile. Please verify your account session and try again.'
            : 'Unable to save profile right now. Please try again.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="user-profile-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-xl max-h-[92dvh] flex flex-col bg-[#0F172A] border border-slate-800 rounded-2xl shadow-2xl overflow-hidden text-slate-100">
        {/* Header */}
        <div className="px-5 py-4 bg-[#0B0F17] border-b border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2
              id="user-profile-modal-title"
              className="text-base font-display font-bold tracking-tight text-white truncate"
            >
              Profile &amp; Commuter Preferences
            </h2>
            <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5 truncate">
              <span className="truncate">{currentUser.email}</span>
              <span aria-hidden="true">·</span>
              <span className={isAdmin ? 'text-emerald-400 font-medium' : 'text-slate-300'}>
                {isAdmin ? 'Administrator' : 'Commuter Account'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close profile settings"
            className="min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSave} className="flex-1 min-h-0 flex flex-col">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
            {/* Section 1: Avatar & Display Name */}
            <section className="space-y-4">
              <div className="flex items-center gap-4">
                <UserAvatar
                  displayName={displayName}
                  email={currentUser.email}
                  photoURL={photoURL}
                  avatarPresetId={avatarPresetId}
                  size="lg"
                  className="ring-2 ring-slate-700/80"
                />
                <div className="flex-1 min-w-0 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-200">Profile Picture</span>
                    {(photoURL || avatarPresetId) && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-rose-300 transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Reset</span>
                      </button>
                    )}
                  </div>

                  {/* Avatar Source Mode Tabs */}
                  <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                    <button
                      type="button"
                      onClick={() => setAvatarTab('UPLOAD')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        avatarTab === 'UPLOAD'
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>Upload</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAvatarTab('URL')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        avatarTab === 'URL'
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <LinkIcon className="w-3.5 h-3.5 shrink-0" />
                      <span>URL</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAvatarTab('PRESET')}
                      className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        avatarTab === 'PRESET'
                          ? 'bg-sky-500/20 text-sky-300 border border-sky-500/35'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <Palette className="w-3.5 h-3.5 shrink-0" />
                      <span>Presets</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Active Avatar Editor Control */}
              {avatarTab === 'UPLOAD' && (
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  <div className="text-xs text-slate-400 leading-relaxed">
                    Choose a JPG, PNG, or WebP photo. It is automatically center-cropped and resized
                    for fast loading.
                  </div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingImage}
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
                  >
                    {isProcessingImage ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5 text-sky-400" />
                    )}
                    <span>{isProcessingImage ? 'Processing…' : 'Choose Photo'}</span>
                  </button>
                </div>
              )}

              {avatarTab === 'URL' && (
                <div className="flex items-center gap-2">
                  <input
                    type="url"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/your-photo.jpg"
                    className="flex-1 min-w-0 bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Preview
                  </button>
                </div>
              )}

              {avatarTab === 'PRESET' && (
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2 p-3 rounded-xl bg-slate-950/70 border border-slate-800">
                  {AVATAR_PRESETS.map((preset) => {
                    const isSelected = avatarPresetId === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        title={preset.label}
                        aria-label={`Select ${preset.label} preset avatar`}
                        className={`relative flex flex-col items-center justify-center p-1.5 rounded-xl border transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-slate-800 border-sky-400'
                            : 'bg-transparent border-transparent hover:bg-slate-900 hover:border-slate-700'
                        }`}
                      >
                        <UserAvatar
                          displayName={displayName}
                          email={currentUser.email}
                          avatarPresetId={preset.id}
                          size="md"
                        />
                        {isSelected && (
                          <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-sky-400 text-slate-950 flex items-center justify-center">
                            <Check className="w-2.5 h-2.5 stroke-[3]" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Display Name */}
              <div>
                <label
                  htmlFor="profile-display-name"
                  className="block text-xs font-semibold text-slate-300 mb-1.5"
                >
                  Display Name
                </label>
                <input
                  id="profile-display-name"
                  type="text"
                  maxLength={128}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Your name or commuter handle"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-lg px-3 py-2 text-base sm:text-sm text-slate-100 placeholder:text-slate-500 outline-none"
                />
              </div>
            </section>

            {/* Hairline Divider */}
            <div className="border-t border-slate-800/90" />

            {/* Section 2: Home Borough, Home Depot & Favorite Routes */}
            <section className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Home Borough
                  </label>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                    {BOROUGH_OPTIONS.map((b) => (
                      <button
                        key={b.value}
                        type="button"
                        onClick={() => {
                          setHomeBorough(b.value);
                          if (b.value !== 'ALL' && homeDepotId) {
                            const match = depots.find((d) => d.id === homeDepotId);
                            if (match && match.borough !== b.value) {
                              setHomeDepotId('');
                            }
                          }
                        }}
                        className={`py-1.5 px-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer truncate ${
                          homeBorough === b.value
                            ? 'bg-sky-400 text-slate-950'
                            : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {b.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <label
                      htmlFor="profile-home-depot"
                      className="text-xs font-semibold text-slate-300 flex items-center gap-1.5"
                    >
                      <Building2 className="w-3.5 h-3.5 text-sky-400" />
                      <span>Home Depot</span>
                    </label>
                    {homeDepotId && onFocusHomeDepot && (
                      <button
                        type="button"
                        onClick={() => {
                          onFocusHomeDepot(homeDepotId);
                          onClose();
                        }}
                        className="text-[11px] font-medium text-sky-400 hover:underline cursor-pointer"
                      >
                        View on map
                      </button>
                    )}
                  </div>
                  <select
                    id="profile-home-depot"
                    value={homeDepotId}
                    onChange={(e) => setHomeDepotId(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-lg px-3 py-2 text-base sm:text-xs text-slate-100 outline-none"
                  >
                    <option value="">No preferred depot</option>
                    {filteredDepots.map((depot) => (
                      <option key={depot.id} value={depot.id}>
                        {depot.name} ({depot.borough})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Saved Favorite Routes */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5">
                    <Star className="w-3.5 h-3.5 text-amber-400" />
                    <span>Saved Favorite Routes</span>
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {favoriteRouteIds.length}/12 pinned
                  </span>
                </div>

                {pinnedRoutes.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {pinnedRoutes.map((route) => (
                      <button
                        key={route.id}
                        type="button"
                        onClick={() => toggleFavoriteRoute(route.id)}
                        title={`Remove ${route.shortName} from favorites`}
                        className="inline-flex items-center gap-1.5 pl-2 pr-1.5 py-1 rounded-md bg-slate-950 border border-slate-700 hover:border-rose-500/60 text-xs transition-colors cursor-pointer group"
                      >
                        <span
                          className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold"
                          style={{
                            backgroundColor: `#${route.color || '0284c7'}`,
                            color: `#${route.textColor || 'ffffff'}`,
                          }}
                        >
                          {route.shortName}
                        </span>
                        <X className="w-3 h-3 text-slate-500 group-hover:text-rose-400" />
                      </button>
                    ))}
                  </div>
                )}

                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={routeSearch}
                    onChange={(e) => setRouteSearch(e.target.value)}
                    placeholder="Search routes to pin (e.g. Q67, B32, B38, Q58)..."
                    className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-lg pl-8 pr-3 py-2 text-base sm:text-xs text-slate-100 placeholder:text-slate-500 outline-none"
                  />
                </div>

                <div className="max-h-36 overflow-y-auto rounded-lg border border-slate-800 bg-slate-950/60 divide-y divide-slate-800/70">
                  {filteredRoutes.length === 0 ? (
                    <div className="px-3 py-4 text-center text-xs text-slate-500">
                      No matching bus routes found.
                    </div>
                  ) : (
                    filteredRoutes.map((route) => {
                      const isPinned = favoriteRouteIds.includes(route.id);
                      return (
                        <button
                          key={route.id}
                          type="button"
                          onClick={() => toggleFavoriteRoute(route.id)}
                          className={`w-full px-3 py-2 flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
                            isPinned ? 'bg-sky-500/10' : 'hover:bg-slate-900'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className="px-1.5 py-0.5 rounded text-[10px] font-mono font-bold shrink-0"
                              style={{
                                backgroundColor: `#${route.color || '0284c7'}`,
                                color: `#${route.textColor || 'ffffff'}`,
                              }}
                            >
                              {route.shortName}
                            </span>
                            <span className="text-xs text-slate-200 truncate">
                              {route.longName}
                            </span>
                          </div>
                          <span
                            className={`text-[11px] font-semibold shrink-0 flex items-center gap-1 ${
                              isPinned ? 'text-amber-400' : 'text-slate-500'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${isPinned ? 'fill-amber-400 text-amber-400' : ''}`}
                            />
                            <span className="hidden sm:inline">{isPinned ? 'Pinned' : 'Pin'}</span>
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            </section>

            {/* Hairline Divider */}
            <div className="border-t border-slate-800/90" />

            {/* Section 3: Default Arrival Notification Preferences */}
            <section className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 items-start">
                <div>
                  <span className="text-xs font-semibold text-slate-300 flex items-center gap-1.5 mb-1.5">
                    <Clock className="w-3.5 h-3.5 text-amber-400" />
                    <span>Default Alert Window</span>
                  </span>
                  <div className="grid grid-cols-5 gap-1 p-1 bg-slate-950 border border-slate-800 rounded-lg">
                    {LEAD_TIME_OPTIONS.map((mins) => (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => setDefaultAlertMinutes(mins)}
                        className={`py-1.5 rounded-md text-xs font-mono font-semibold transition-colors cursor-pointer ${
                          defaultAlertMinutes === mins
                            ? 'bg-amber-400 text-slate-950'
                            : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {mins}m
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="text-xs font-semibold text-slate-300 block mb-1.5">
                    Arrival Chime Sound
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setAlertSoundEnabled((prev) => !prev)}
                      className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        alertSoundEnabled
                          ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                          : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {alertSoundEnabled ? (
                        <>
                          <Volume2 className="w-3.5 h-3.5" />
                          <span>Sound On</span>
                        </>
                      ) : (
                        <>
                          <VolumeX className="w-3.5 h-3.5" />
                          <span>Muted</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => playTransitAlertChime()}
                      title="Preview arrival chime"
                      className="px-3 py-2 rounded-lg text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      Test
                    </button>
                  </div>
                </div>
              </div>

              {isAdmin && (
                <div className="flex items-center gap-2 text-[11px] text-emerald-300/90 pt-1">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>Authorized administrator account with Administration Console access.</span>
                </div>
              )}
            </section>

            {/* Feedback Banner */}
            {feedback && (
              <div
                className={`flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs border ${
                  feedback.type === 'error'
                    ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                    : 'bg-emerald-950/60 border-emerald-500/40 text-emerald-200'
                }`}
              >
                {feedback.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="px-5 py-3.5 bg-[#0B0F17] border-t border-slate-800 flex items-center justify-end gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-slate-300 hover:text-white bg-slate-900 hover:bg-slate-800 border border-slate-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving || isProcessingImage}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold text-slate-950 bg-sky-400 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSaving && <RefreshCw className="w-3.5 h-3.5 animate-spin" />}
              <span>{isSaving ? 'Saving…' : 'Save Changes'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
