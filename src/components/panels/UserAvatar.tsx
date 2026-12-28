import React, { useState, useEffect } from 'react';
import {
  getAvatarPresetById,
  getDefaultPresetForSeed,
  getUserInitials,
} from '../../utils/avatarPresets';

interface UserAvatarProps {
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  avatarPresetId?: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<UserAvatarProps['size']>, string> = {
  xs: 'w-6 h-6 text-[10px]',
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-10 h-10 text-sm',
  lg: 'w-16 h-16 text-xl',
};

export const UserAvatar: React.FC<UserAvatarProps> = ({
  displayName,
  email,
  photoURL,
  avatarPresetId,
  size = 'sm',
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [photoURL]);

  const trimmedPhoto = (photoURL || '').trim();
  const shouldShowPhoto = Boolean(trimmedPhoto && !avatarPresetId && !imgFailed);
  const preset =
    getAvatarPresetById(avatarPresetId) ||
    getDefaultPresetForSeed(email || displayName || 'mta-commuter');
  const initials = getUserInitials(displayName, email);

  if (shouldShowPhoto) {
    return (
      <img
        src={trimmedPhoto}
        alt={displayName ? `${displayName} profile picture` : 'User profile picture'}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} rounded-full object-cover shrink-0 border border-slate-700/80 bg-slate-800 ${className}`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${SIZE_CLASSES[size]} rounded-full font-display font-bold flex items-center justify-center shrink-0 select-none border border-white/15 shadow-inner ${className}`}
      style={{
        backgroundColor: preset.bgColor,
        color: preset.textColor,
      }}
    >
      {initials}
    </span>
  );
};
