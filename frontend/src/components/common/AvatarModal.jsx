import { useState, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { X, Upload, Check, Camera } from 'lucide-react';
import { profileAPI, filesAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';

const makeSvgAvatar = (bg, fg, label) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="16" fill="${bg}"/><circle cx="64" cy="48" r="22" fill="${fg}" fill-opacity="0.9"/><path d="M24 114c4-22 20-34 40-34s36 12 40 34" fill="${fg}" fill-opacity="0.9"/><text x="108" y="24" text-anchor="end" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="${fg}" fill-opacity="0.65">${label}</text></svg>`
  )}`;

const AVATAR_PRESETS = [
  makeSvgAvatar('#1867C0', '#FFFFFF', '01'),
  makeSvgAvatar('#1E293B', '#F8FAFC', '02'),
  makeSvgAvatar('#0F766E', '#FFFFFF', '03'),
  makeSvgAvatar('#334155', '#F1F5F9', '04'),
  makeSvgAvatar('#1D4ED8', '#EFF6FF', '05'),
  makeSvgAvatar('#374151', '#F9FAFB', '06'),
  makeSvgAvatar('#0369A1', '#FFFFFF', '07'),
  makeSvgAvatar('#475569', '#FFFFFF', '08'),
];

export default function AvatarModal({ isOpen, onClose }) {
  const { user, updateUser } = useAuth();
  const [selectedAvatar, setSelectedAvatar] = useState(user?.avatar || user?.avatarUrl || '');
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  if (!isOpen) return null;

  const currentAvatar = selectedAvatar || user?.avatar || user?.avatarUrl;
  const displayName = user?.name || user?.email?.split('@')[0] || 'User';

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      return toast.error('Please upload an image file (PNG, JPG, WebP)');
    }
    if (file.size > 5 * 1024 * 1024) {
      return toast.error('Avatar file must be under 5MB');
    }

    setUploading(true);
    const toastId = toast.loading('Uploading photo...');

    try {
      let finalUrl = null;
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await filesAPI.upload('avatars', formData);
        if (res.data?.data?.url) {
          finalUrl = res.data.data.url;
        }
      } catch (err) {
        console.warn('Storage upload encountered fallback:', err);
      }

      if (!finalUrl) {
        finalUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target.result);
          reader.readAsDataURL(file);
        });
      }

      setSelectedAvatar(finalUrl);
      await profileAPI.updateProfile({ avatar: finalUrl, avatarUrl: finalUrl });
      if (updateUser) {
        updateUser({ avatar: finalUrl, avatarUrl: finalUrl });
      }
      toast.success('Profile picture updated!', { id: toastId });
      onClose();
    } catch (err) {
      toast.error(err.message || 'Failed to upload photo', { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  const handleSelectPreset = (url) => {
    setSelectedAvatar(url);
  };

  const handleSavePreset = async () => {
    if (!selectedAvatar) return;
    setUploading(true);
    const toastId = toast.loading('Saving profile picture...');

    try {
      await profileAPI.updateProfile({ avatar: selectedAvatar, avatarUrl: selectedAvatar });
      if (updateUser) {
        updateUser({ avatar: selectedAvatar, avatarUrl: selectedAvatar });
      }
      toast.success('Profile picture saved successfully!', { id: toastId });
      onClose();
    } catch (err) {
      toast.error(err.message || 'Could not update profile picture', { id: toastId });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/55 animate-fade-in">
      <div className="bg-[var(--surface-card)] border border-[var(--border-color)] shadow-[var(--shadow-elevated)] rounded-lg max-w-md w-full p-5 relative space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[var(--border-color)] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[var(--accent-subtle)] border border-[var(--accent-border)] text-[var(--accent-primary)] flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="erp-card-title">Update Profile Picture</h3>
              <p className="text-xs text-[var(--text-secondary)]">Upload a photo or select a profile emblem</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
            aria-label="Close avatar modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Current Preview */}
        <div className="flex flex-col items-center justify-center gap-2.5 py-2">
          <div className="relative">
            <div className="w-20 h-20 rounded-lg overflow-hidden border border-[var(--border-strong)] bg-[var(--accent-primary)] text-white flex items-center justify-center text-2xl font-semibold">
              {currentAvatar ? (
                <img
                  src={currentAvatar}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                displayName.charAt(0).toUpperCase()
              )}
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="absolute -bottom-1.5 -right-1.5 w-7 h-7 rounded-md bg-[var(--btn-primary-bg)] text-white flex items-center justify-center shadow-xs hover:bg-[var(--btn-primary-hover)] transition-colors border border-[var(--surface-card)]"
              title="Upload new image"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
          </div>
          <span className="text-xs font-medium text-[var(--text-primary)]">{displayName}</span>
        </div>

        {/* Upload Button */}
        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png, image/jpeg, image/webp"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full py-2.5 px-4 rounded-lg border border-dashed border-[var(--border-strong)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] text-xs font-medium flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Upload className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>Upload Photo from Computer (Max 5MB)</span>
          </button>
        </div>

        {/* Presets Grid */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Or select a profile emblem
          </div>

          <div className="grid grid-cols-4 gap-2.5">
            {AVATAR_PRESETS.map((preset, index) => {
              const isSelected = selectedAvatar === preset;
              return (
                <button
                  key={`preset-${index}`}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`relative w-full aspect-square rounded-lg overflow-hidden border-2 transition-colors ${
                    isSelected
                      ? 'border-[var(--accent-primary)]'
                      : 'border-[var(--border-color)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <img
                    src={preset}
                    alt={`Avatar preset ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <div className="absolute inset-0 bg-slate-900/40 flex items-center justify-center">
                      <div className="w-5 h-5 rounded-full bg-white text-[var(--accent-primary)] flex items-center justify-center shadow-xs">
                        <Check className="w-3 h-3 stroke-[3]" />
                      </div>
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-color)]">
          <button
            type="button"
            onClick={onClose}
            className="btn-ghost text-xs font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading || !selectedAvatar}
            onClick={handleSavePreset}
            className="btn-primary text-xs font-medium"
          >
            {uploading ? 'Saving...' : 'Save Picture'}
          </button>
        </div>
      </div>
    </div>
  );
}
