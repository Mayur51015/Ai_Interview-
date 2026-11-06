import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { profileAPI, filesAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import {
  Camera,
  Check,
  Edit2,
  X,
  Upload,
  User,
  Sparkles,
  Briefcase,
  Mail,
  Shield,
  Award
} from 'lucide-react';

const AVATAR_PRESETS = [
  'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=150&auto=format&fit=crop&q=80',
];

export default function ProfilePage() {
  const { user, updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ bio: '', headline: '', skills: '', targetRole: '', location: '' });
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    profileAPI
      .getMyProfile()
      .then((res) => {
        const p = res.data.data.profile;
        setProfile(p);
        setForm({
          bio: p?.bio || '',
          headline: p?.headline || '',
          skills: (p?.skills || []).join(', '),
          targetRole: p?.targetRole || '',
          location: p?.location || '',
        });
      })
      .catch((err) => {
        console.error('Profile fetch error:', err);
      })
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const skillsArray = form.skills.split(',').map((s) => s.trim()).filter(Boolean);
      const res = await profileAPI.updateProfile({
        bio: form.bio,
        headline: form.headline,
        skills: skillsArray,
        targetRole: form.targetRole,
        location: form.location,
      });
      const updated = res.data.data.profile;
      setProfile(updated);
      setEditing(false);
      toast.success('Profile updated successfully');
    } catch {
      toast.error('Failed to update profile');
    } finally {
      setSaving(false);
    }
  };

  const applyAvatar = async (avatarUrl) => {
    setAvatarUploading(true);
    try {
      await profileAPI.updateProfile({ avatar: avatarUrl, avatarUrl });
      setProfile((prev) => ({ ...prev, avatar: avatarUrl, avatarUrl }));
      if (updateUser) {
        updateUser({ avatar: avatarUrl, avatarUrl });
      }
      toast.success('Profile picture updated successfully!');
      setShowPresets(false);
    } catch (err) {
      console.error('Avatar update failed:', err);
      toast.error('Could not save avatar');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleAvatarFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      return toast.error('Please upload an image file (PNG, JPG, WebP)');
    }
    if (file.size > 5 * 1024 * 1024) {
      return toast.error('Avatar must be under 5MB');
    }

    setAvatarUploading(true);
    const toastId = toast.loading('Uploading profile picture...');

    try {
      // 1. Try uploading to backend files API
      let newAvatarUrl = null;
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await filesAPI.upload('avatars', formData);
        newAvatarUrl = res.data.data.url;
      } catch (uploadErr) {
        console.warn('Backend storage upload unavailable, falling back to local processing:', uploadErr);
      }

      // 2. If storage upload fails or yields no url, convert to compressed base64
      if (!newAvatarUrl) {
        newAvatarUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target.result);
          reader.readAsDataURL(file);
        });
      }

      // 3. Save to profile
      await applyAvatar(newAvatarUrl);
      toast.success('Profile picture updated!', { id: toastId });
    } catch (err) {
      toast.error(err.message || 'Failed to upload picture', { id: toastId });
    } finally {
      setAvatarUploading(false);
    }
  };

  if (loading) return <LoadingSpinner size="lg" text="Loading profile..." />;

  const displayAvatar = profile?.avatar || profile?.avatarUrl || user?.avatar || user?.avatarUrl;
  const displayName = user?.name || profile?.user?.name || user?.email?.split('@')[0] || 'User';
  const roleName = (user?.role || profile?.user?.role || 'Candidate').toUpperCase();

  return (
    <div className="max-w-5xl mx-auto space-y-6 pb-12 animate-fade-in">
      {/* Top Banner Card */}
      <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-sm relative overflow-hidden">
        <div className="flex flex-col sm:flex-row items-center sm:items-start gap-6">
          {/* Avatar Container */}
          <div className="relative group shrink-0">
            <div className="w-28 h-28 rounded-2xl overflow-hidden border-2 border-[#1E3A5F]/20 shadow-md bg-gradient-to-tr from-[#1E3A5F] to-[#2563EB] flex items-center justify-center text-white text-3xl font-bold">
              {displayAvatar ? (
                <img
                  src={displayAvatar}
                  alt={displayName}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span>{displayName.charAt(0).toUpperCase()}</span>
              )}
            </div>

            {/* Hover Camera Overlay */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={avatarUploading}
              className="absolute inset-0 bg-[#0B1522]/60 rounded-2xl flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity text-white cursor-pointer"
              title="Change Profile Picture"
            >
              {avatarUploading ? (
                <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Camera className="w-6 h-6 mb-1 text-white" />
                  <span className="text-[11px] font-semibold tracking-wide">Change</span>
                </>
              )}
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={handleAvatarFileUpload}
            />
          </div>

          {/* User Information */}
          <div className="flex-1 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-3">
              <h1 className="text-2xl font-bold text-[#172033]">{displayName}</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#2563EB]/10 text-[#2563EB]">
                <Shield className="w-3 h-3" />
                {roleName}
              </span>
            </div>

            <p className="text-sm text-[#64748B] flex items-center justify-center sm:justify-start gap-1.5 mt-1">
              <Mail className="w-3.5 h-3.5" />
              {user?.email}
            </p>

            {profile?.headline ? (
              <p className="text-sm font-medium text-[#1E3A5F] mt-2">{profile.headline}</p>
            ) : (
              <p className="text-sm italic text-[#94A3B8] mt-2">No headline set. Click edit to describe your expertise.</p>
            )}

            {/* Avatar Quick Actions */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#1E3A5F] text-white hover:bg-[#172E4C] transition-colors shadow-xs"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <button
                type="button"
                onClick={() => setShowPresets(!showPresets)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2E8F0] text-[#172033] hover:bg-[#F5F7FA] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                Choose Avatar
              </button>
            </div>
          </div>

          {/* Edit Profile Button */}
          <button
            onClick={() => setEditing(!editing)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#E2E8F0] text-[#172033] hover:bg-[#F5F7FA] transition-colors self-center sm:self-start"
          >
            {editing ? (
              <>
                <X className="w-4 h-4 text-red-500" />
                Cancel
              </>
            ) : (
              <>
                <Edit2 className="w-4 h-4 text-[#2563EB]" />
                Edit Profile
              </>
            )}
          </button>
        </div>

        {/* Preset Avatars Drawer */}
        {showPresets && (
          <div className="mt-6 pt-5 border-t border-[#E2E8F0] animate-slide-down">
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#64748B]">Select an Avatar Preset</p>
              <button
                onClick={() => setShowPresets(false)}
                className="text-xs text-[#64748B] hover:text-[#172033]"
              >
                Close
              </button>
            </div>
            <div className="grid grid-cols-3 sm:grid-cols-6 gap-3">
              {AVATAR_PRESETS.map((src, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => applyAvatar(src)}
                  disabled={avatarUploading}
                  className="relative group rounded-xl overflow-hidden border-2 border-transparent hover:border-[#2563EB] focus:outline-none transition-all shadow-xs hover:scale-105"
                >
                  <img src={src} alt={`Preset ${i + 1}`} className="w-full h-16 object-cover" />
                  <div className="absolute inset-0 bg-[#2563EB]/20 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
                    <Check className="w-5 h-5 text-white drop-shadow" />
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Profile Details or Edit Form */}
      {editing ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5 animate-slide-down">
          <h2 className="text-lg font-bold text-[#172033] border-b border-[#E2E8F0] pb-3">Edit Profile Information</h2>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Headline / Job Title
              </label>
              <input
                type="text"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="e.g. Senior Frontend Developer | React Specialist"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Target Role
              </label>
              <input
                type="text"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.targetRole}
                onChange={(e) => setForm({ ...form, targetRole: e.target.value })}
                placeholder="e.g. Full Stack Engineer"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
              Location
            </label>
            <input
              type="text"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              value={form.location}
              onChange={(e) => setForm({ ...form, location: e.target.value })}
              placeholder="e.g. San Francisco, CA (or Remote)"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
              Skills (Comma Separated)
            </label>
            <input
              type="text"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="React, TypeScript, Node.js, SQL, TailwindCSS"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
              Professional Bio
            </label>
            <textarea
              rows={4}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Describe your background, achievements, and core competencies..."
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-4 py-2 rounded-lg text-sm font-medium border border-[#E2E8F0] text-[#64748B] hover:bg-[#F5F7FA]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition-colors shadow-xs"
            >
              <Check className="w-4 h-4" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Main Info */}
          <div className="md:col-span-2 space-y-6">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#172033] mb-3 flex items-center gap-2">
                <User className="w-4 h-4 text-[#2563EB]" />
                Professional Summary
              </h2>
              <p className="text-sm text-[#475569] leading-relaxed">
                {profile?.bio || 'No professional bio added yet. Click "Edit Profile" above to share your background.'}
              </p>
            </div>

            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#172033] mb-3 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#2563EB]" />
                Technical & Core Skills
              </h2>
              {profile?.skills && profile.skills.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {profile.skills.map((skill, index) => (
                    <span
                      key={`skill-${skill || index}`}
                      className="px-3 py-1 rounded-lg text-xs font-semibold bg-[#F5F7FA] border border-[#E2E8F0] text-[#1E3A5F]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#94A3B8]">No skills listed yet.</p>
              )}
            </div>
          </div>

          {/* Quick Stats Sidebar */}
          <div className="space-y-6">
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#172033] mb-4 flex items-center gap-2">
                <Briefcase className="w-4 h-4 text-[#2563EB]" />
                Interview Stats
              </h2>
              <div className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F7FA]">
                  <span className="text-xs text-[#64748B]">Interviews Completed</span>
                  <span className="text-sm font-bold text-[#172033]">{profile?.stats?.totalInterviews || 0}</span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F7FA]">
                  <span className="text-xs text-[#64748B]">Average Score</span>
                  <span className="text-sm font-bold text-emerald-600">
                    {profile?.stats?.averageScore ? `${profile.stats.averageScore}%` : 'N/A'}
                  </span>
                </div>
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F7FA]">
                  <span className="text-xs text-[#64748B]">Practice Streak</span>
                  <span className="text-sm font-bold text-amber-600">{profile?.stats?.currentStreak || 0} Days</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
