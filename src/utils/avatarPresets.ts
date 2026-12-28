export interface AvatarPreset {
  id: string;
  label: string;
  bgColor: string;
  textColor: string;
  ringColor: string;
  badgeText?: string;
}

export const AVATAR_PRESETS: AvatarPreset[] = [
  {
    id: 'mta-sky',
    label: 'Select Bus',
    bgColor: '#0284C7',
    textColor: '#FFFFFF',
    ringColor: '#38BDF8',
  },
  {
    id: 'mta-blue',
    label: '8th Ave Blue',
    bgColor: '#0039A6',
    textColor: '#FFFFFF',
    ringColor: '#60A5FA',
  },
  {
    id: 'mta-orange',
    label: '6th Ave Orange',
    bgColor: '#EA580C',
    textColor: '#FFFFFF',
    ringColor: '#FB923C',
  },
  {
    id: 'mta-emerald',
    label: 'Lexington Green',
    bgColor: '#00933C',
    textColor: '#FFFFFF',
    ringColor: '#34D399',
  },
  {
    id: 'mta-purple',
    label: 'Flushing Line',
    bgColor: '#9333EA',
    textColor: '#FFFFFF',
    ringColor: '#C084FC',
  },
  {
    id: 'mta-gold',
    label: 'Broadway Gold',
    bgColor: '#EAB308',
    textColor: '#0F172A',
    ringColor: '#FDE047',
  },
  {
    id: 'mta-red',
    label: '7th Ave Red',
    bgColor: '#DC2626',
    textColor: '#FFFFFF',
    ringColor: '#F87171',
  },
  {
    id: 'mta-slate',
    label: 'Depot Slate',
    bgColor: '#334155',
    textColor: '#F8FAFC',
    ringColor: '#94A3B8',
  },
];

export function getAvatarPresetById(presetId?: string | null): AvatarPreset | null {
  if (!presetId) return null;
  return AVATAR_PRESETS.find((p) => p.id === presetId) || null;
}

export function getDefaultPresetForSeed(seed: string): AvatarPreset {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATAR_PRESETS[hash % AVATAR_PRESETS.length];
}

export function getUserInitials(displayName?: string | null, email?: string | null): string {
  const source = (displayName || email?.split('@')[0] || 'C').trim();
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

export function getFirstName(displayName?: string | null, email?: string | null): string {
  const raw = (displayName || email?.split('@')[0] || 'Account').trim();
  const first = raw.split(/\s+/)[0] || raw;
  return first.length > 16 ? `${first.slice(0, 15)}…` : first;
}

export function validateAvatarUrl(rawUrl: string): { valid: boolean; url: string; error?: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: true, url: '' };
  }
  if (trimmed.length > 2048) {
    return { valid: false, url: '', error: 'Image URL is too long (maximum 2,048 characters).' };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return { valid: false, url: '', error: 'Please use a secure https:// image URL.' };
    }
    return { valid: true, url: parsed.toString() };
  } catch {
    return { valid: false, url: '', error: 'Please enter a valid https:// image URL.' };
  }
}

export async function compressAvatarFile(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose a JPG, PNG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image must be smaller than 10 MB.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Could not read the selected image file.'));
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
    el.src = dataUrl;
  });

  const size = 160;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas image processing is unavailable in this browser.');
  }

  // Center-crop to square
  const minSide = Math.min(img.width, img.height);
  const sx = (img.width - minSide) / 2;
  const sy = (img.height - minSide) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

  // Try quality levels to keep data URL well under Firestore document size bounds (< 32 KB)
  const qualities = [0.84, 0.72, 0.58];
  for (const q of qualities) {
    const encoded = canvas.toDataURL('image/jpeg', q);
    if (encoded.length <= 36000) {
      return encoded;
    }
  }

  // Final smaller pass if photo has extremely high entropy
  const smallCanvas = document.createElement('canvas');
  smallCanvas.width = 112;
  smallCanvas.height = 112;
  const smallCtx = smallCanvas.getContext('2d');
  if (!smallCtx) {
    throw new Error('Could not compress image.');
  }
  smallCtx.drawImage(canvas, 0, 0, 112, 112);
  const fallbackEncoded = smallCanvas.toDataURL('image/jpeg', 0.68);
  if (fallbackEncoded.length > 42000) {
    throw new Error('Image is still too large after compression. Please pick a simpler image.');
  }
  return fallbackEncoded;
}
