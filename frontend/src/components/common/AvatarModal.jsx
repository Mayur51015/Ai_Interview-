import { useState, useRef } from 'react';
import { toast } from 'react-hot-toast';
import { X, Upload, Check, Camera, Sparkles } from 'lucide-react';
import { profileAPI, filesAPI } from '../../api';
import { useAuth } from '../../context/AuthContext';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1580489944761-15a19d654956?w=200&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=200&auto=format&fit=crop&q=80',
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 relative overflow-hidden space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#2563EB] flex items-center justify-center">
              <Camera className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[#172033]">Update Profile Picture</h3>
              <p className="text-xs text-[#64748B]">Choose a photo or professional avatar preset</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Current Preview */}
        <div className="flex flex-col items-center justify-center gap-3 py-2">
          <div className="relative group">
            <div className="w-24 h-24 rounded-full overflow-hidden border-4 border-blue-100 shadow-md bg-[#1E3A5F] flex items-center justify-center text-white text-2xl font-bold">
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
              className="absolute bottom-0 right-0 w-8 h-8 rounded-full bg-[#2563EB] text-white flex items-center justify-center shadow-md hover:bg-[#1D4ED8] transition-colors border-2 border-white"
              title="Upload new image"
            >
              <Upload className="w-4 h-4" />
            </button>
          </div>
          <span className="text-xs font-semibold text-[#172033]">{displayName}</span>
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
            className="w-full py-2.5 px-4 rounded-xl border-2 border-dashed border-blue-200 hover:border-[#2563EB] bg-blue-50/40 hover:bg-blue-50 text-[#2563EB] text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer"
          >
            <Upload className="w-4 h-4" />
            <span>Upload Photo from Computer (Max 5MB)</span>
          </button>
        </div>

        {/* Presets Grid */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs font-semibold text-[#64748B]">
            <span className="flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              Or Pick a Professional Preset
            </span>
          </div>

          <div className="grid grid-cols-4 gap-2.5 pt-1">
            {AVATAR_PRESETS.map((preset, index) => {
              const isSelected = selectedAvatar === preset;
              return (
                <button
                  key={preset || `preset-${index}`}
                  type="button"
                  onClick={() => handleSelectPreset(preset)}
                  className={`relative w-full aspect-square rounded-xl overflow-hidden border-2 transition-all ${
                    isSelected
                      ? 'border-[#2563EB] ring-2 ring-blue-300 scale-105 shadow-md'
                      : 'border-slate-200 hover:border-slate-300 opacity-80 hover:opacity-100'
                  }`}
                >
                  <img
                    src={preset}
                    alt={`Preset ${index + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {isSelected && (
                    <div className="absolute inset-0 bg-[#2563EB]/30 flex items-center justify-center">
                      <div className="w-5 h-5 rounded-full bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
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
        <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={uploading || !selectedAvatar}
            onClick={handleSavePreset}
            className="px-5 py-2 rounded-xl text-xs font-bold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors disabled:opacity-50"
          >
            {uploading ? 'Saving...' : 'Save Picture'}
          </button>
        </div>
      </div>
    </div>
  );
}

