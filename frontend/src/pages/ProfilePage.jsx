import { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthContext';
import { profileAPI, filesAPI, taxonomyAPI } from '../api';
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
  Award,
  Layers,
  GraduationCap,
  FolderGit2,
  Calendar,
  Compass
} from 'lucide-react';
import { TRACKS, PRESENTATION_TIERS, fetchCanonicalTaxonomy, filterRolesByTrack, findRoleByIdOrTitle } from '../utils/taxonomy';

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
  const [taxonomy, setTaxonomy] = useState({ tracks: [], experienceLevels: [], jobFamilies: [], roles: [] });
  const [taxonomyLoading, setTaxonomyLoading] = useState(true);
  const [form, setForm] = useState({
    bio: '',
    headline: '',
    skills: '',
    targetRole: '',
    targetRoleId: '',
    careerTrack: 'UNSPECIFIED',
    experienceLevel: 'UNSPECIFIED',
    yearsOfExperience: '',
    functionalDomain: '',
    location: '',
  });
  const [saving, setSaving] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [showPresets, setShowPresets] = useState(false);
  const fileInputRef = useRef(null);

  useEffect(() => {
    // 1. Fetch authenticated candidate profile
    profileAPI
      .getMyProfile()
      .then((res) => {
        const p = res.data.data.profile;
        setProfile(p);
        setForm({
          bio: p?.bio || '',
          headline: p?.headline || '',
          skills: (p?.skills || p?.professionalSkills || []).join(', '),
          targetRole: p?.targetRole || '',
          targetRoleId: p?.targetRoleId || '',
          careerTrack: p?.careerTrack || 'UNSPECIFIED',
          experienceLevel: p?.experienceLevel || 'UNSPECIFIED',
          yearsOfExperience: p?.yearsOfExperience !== null && p?.yearsOfExperience !== undefined ? p.yearsOfExperience : '',
          functionalDomain: p?.functionalDomain || '',
          location: p?.location || '',
        });
      })
      .catch((err) => {
        console.error('Profile fetch error:', err);
      })
      .finally(() => setLoading(false));

    // 2. Fetch authoritative taxonomy from backend
    fetchCanonicalTaxonomy()
      .then((data) => {
        setTaxonomy(data);
      })
      .catch((err) => {
        console.error('Taxonomy fetch error:', err);
      })
      .finally(() => setTaxonomyLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const skillsArray = form.skills.split(',').map((s) => s.trim()).filter(Boolean);
      const parsedYoe = form.yearsOfExperience === '' || form.yearsOfExperience === null ? null : parseInt(form.yearsOfExperience, 10);
      const res = await profileAPI.updateProfile({
        bio: form.bio,
        headline: form.headline,
        skills: skillsArray,
        professionalSkills: skillsArray,
        targetRole: form.targetRole,
        targetRoleId: form.targetRoleId || undefined,
        careerTrack: form.careerTrack,
        experienceLevel: form.experienceLevel,
        yearsOfExperience: Number.isFinite(parsedYoe) ? parsedYoe : null,
        functionalDomain: form.functionalDomain,
        location: form.location,
      });
      const updated = res.data.data.profile;
      setProfile(updated);
      setEditing(false);
      toast.success('Profile updated successfully');
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to update profile';
      toast.error(msg);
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

    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image size must be under 5MB');
      return;
    }

    setAvatarUploading(true);
    const toastId = toast.loading('Uploading profile picture...');
    try {
      let newAvatarUrl = '';
      try {
        const formData = new FormData();
        formData.append('file', file);
        const res = await filesAPI.upload('avatars', formData);
        newAvatarUrl = res.data?.data?.accessUrl || res.data?.data?.url || '';
      } catch {
        newAvatarUrl = await new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = (ev) => resolve(ev.target.result);
          reader.readAsDataURL(file);
        });
      }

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
  const trackLabel = profile?.careerTrack === 'TECHNICAL'
    ? 'Technical Track'
    : profile?.careerTrack === 'NON_TECHNICAL'
    ? 'Non-Technical Track'
    : 'Track Unspecified';
  const expTier =
    PRESENTATION_TIERS[profile?.experienceLevel]?.label ||
    taxonomy.experienceLevels.find((l) => l.id === profile?.experienceLevel)?.label ||
    'Unspecified Level';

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
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
              <h1 className="text-2xl font-bold text-[#172033]">{displayName}</h1>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#2563EB]/10 text-[#2563EB]">
                <Shield className="w-3 h-3" />
                {roleName}
              </span>
              <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold ${
                profile?.careerTrack === 'TECHNICAL'
                  ? 'bg-indigo-50 text-indigo-700 border border-indigo-200'
                  : profile?.careerTrack === 'NON_TECHNICAL'
                  ? 'bg-amber-50 text-amber-700 border border-amber-200'
                  : 'bg-slate-100 text-slate-600 border border-slate-200'
              }`}>
                <Compass className="w-3 h-3" />
                {trackLabel}
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                <Briefcase className="w-3 h-3" />
                {expTier} {profile?.yearsOfExperience !== null && profile?.yearsOfExperience !== undefined ? `(${profile.yearsOfExperience} yrs)` : ''}
              </span>
            </div>

            <p className="text-sm text-[#64748B] flex items-center justify-center sm:justify-start gap-1.5 mt-1">
              <Mail className="w-3.5 h-3.5" />
              {user?.email}
            </p>

            {profile?.headline ? (
              <p className="text-sm font-medium text-[#1E3A5F] mt-2">{profile.headline}</p>
            ) : (
              <p className="text-sm italic text-[#94A3B8] mt-2">No headline set. Click edit to configure your professional profile.</p>
            )}

            {/* Avatar Quick Actions */}
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mt-4">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={avatarUploading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F5F7FA] hover:bg-[#E2E8F0] text-[#1E3A5F] border border-[#E2E8F0] transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload Photo
              </button>
              <button
                type="button"
                onClick={() => setShowPresets(!showPresets)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#F5F7FA] hover:bg-[#E2E8F0] text-[#1E3A5F] border border-[#E2E8F0] transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-[#2563EB]" />
                Choose Preset
              </button>
              {!editing && (
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white transition-colors ml-auto"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  Edit Profile
                </button>
              )}
            </div>

            {/* Preset Selector Dropdown */}
            {showPresets && (
              <div className="mt-4 p-3 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0] animate-fade-in">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-semibold text-[#172033]">Select an Avatar Preset:</span>
                  <button
                    type="button"
                    onClick={() => setShowPresets(false)}
                    className="text-[#64748B] hover:text-[#172033] p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2.5">
                  {AVATAR_PRESETS.map((preset, idx) => (
                    <button
                      key={`preset-${idx}`}
                      type="button"
                      onClick={() => applyAvatar(preset)}
                      className="w-12 h-12 rounded-xl overflow-hidden border-2 border-transparent hover:border-[#2563EB] focus:border-[#2563EB] transition-all transform hover:scale-105"
                    >
                      <img src={preset} alt={`Preset ${idx + 1}`} className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Profile Form (Edit Mode) vs Profile Cards (View Mode) */}
      {editing ? (
        <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-6">
          <div className="flex items-center justify-between pb-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="text-lg font-bold text-[#172033]">Edit Professional Profile</h2>
              <p className="text-xs text-[#64748B]">Update your career track, target role, experience, and core competencies</p>
            </div>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="p-1.5 text-[#64748B] hover:text-[#172033] rounded-lg hover:bg-[#F5F7FA]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Professional Track
              </label>
              <select
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.careerTrack}
                onChange={(e) => setForm({ ...form, careerTrack: e.target.value })}
              >
                <option value="UNSPECIFIED">Select Track (Pending Onboarding)</option>
                <option value="TECHNICAL">Technical (Engineering, Data, Security, Cloud)</option>
                <option value="NON_TECHNICAL">Non-Technical (Sales, Marketing, HR, Finance, Ops)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Experience Level
              </label>
              <select
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.experienceLevel}
                onChange={(e) => setForm({ ...form, experienceLevel: e.target.value })}
              >
                <option value="UNSPECIFIED">Select Experience Level</option>
                {(taxonomy.experienceLevels.length > 0
                  ? taxonomy.experienceLevels
                  : Object.keys(PRESENTATION_TIERS)
                      .filter((k) => k !== 'UNSPECIFIED')
                      .map((k) => ({ id: k, label: PRESENTATION_TIERS[k].label }))
                ).map((lvl) => (
                  <option key={lvl.id} value={lvl.id}>
                    {lvl.label} {PRESENTATION_TIERS[lvl.id]?.badge ? `(${PRESENTATION_TIERS[lvl.id].badge})` : ''}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Years of Experience
              </label>
              <input
                type="number"
                min="0"
                max="60"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.yearsOfExperience}
                onChange={(e) => setForm({ ...form, yearsOfExperience: e.target.value })}
                placeholder="e.g. 0 for fresher, or leave empty if unknown"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Target Role
              </label>
              <input
                type="text"
                list="roles-datalist"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.targetRole}
                onChange={(e) => {
                  const val = e.target.value;
                  const matched = findRoleByIdOrTitle(taxonomy.roles, val);
                  setForm({
                    ...form,
                    targetRole: val,
                    targetRoleId: matched ? (matched.role_id || matched.id) : form.targetRoleId,
                    careerTrack: matched && form.careerTrack === 'UNSPECIFIED' ? matched.track : form.careerTrack,
                  });
                }}
                placeholder="e.g. Full Stack Developer, Account Executive, Financial Analyst"
              />
              <datalist id="roles-datalist">
                {taxonomy.roles.map((r) => (
                  <option key={r.role_id || r.id} value={r.title} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
                Professional Headline
              </label>
              <input
                type="text"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                value={form.headline}
                onChange={(e) => setForm({ ...form, headline: e.target.value })}
                placeholder="e.g. Senior Backend Engineer | Distributed Systems"
              />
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
                placeholder="e.g. New York, NY (or Remote)"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
              Skills & Competencies (Comma Separated)
            </label>
            <input
              type="text"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              value={form.skills}
              onChange={(e) => setForm({ ...form, skills: e.target.value })}
              placeholder="e.g. React, Node.js, SQL or B2B Sales, CRM, Financial Analysis"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#172033] mb-1.5 uppercase tracking-wider">
              Professional Bio & Executive Summary
            </label>
            <textarea
              rows={4}
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#E2E8F0] text-sm text-[#172033] focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
              value={form.bio}
              onChange={(e) => setForm({ ...form, bio: e.target.value })}
              placeholder="Describe your career focus, notable achievements, and primary areas of domain expertise..."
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
            {/* Professional Summary */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h2 className="text-base font-bold text-[#172033] flex items-center gap-2">
                  <User className="w-4 h-4 text-[#2563EB]" />
                  Professional Summary
                </h2>
                <div className="flex items-center gap-2">
                  {profile?.fieldSources?.summary?.source && (
                    <span className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                      {profile.fieldSources.summary.source === 'manual'
                        ? 'Manual'
                        : `Synced from Resume${profile.resumeSyncState?.lastSyncedVersionNumber ? ` v${profile.resumeSyncState.lastSyncedVersionNumber}` : ''}`}
                    </span>
                  )}
                  <a
                    href="/resume"
                    className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-[#1D4ED8] transition"
                  >
                    Sync from Resume
                  </a>
                </div>
              </div>
              <p className="text-sm text-[#475569] leading-relaxed">
                {profile?.professionalSummary || profile?.bio || 'No professional bio added yet. Click "Edit Profile" above or sync from your resume.'}
              </p>
            </div>

            {/* Career Track & Target Role Card */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#172033] mb-4 flex items-center gap-2">
                <Layers className="w-4 h-4 text-[#2563EB]" />
                Career Track & Target Role
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
                  <span className="text-xs text-[#64748B] block">Professional Track</span>
                  <span className="text-sm font-bold text-[#172033] mt-0.5 block">{trackLabel}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
                  <span className="text-xs text-[#64748B] block">Experience Tier</span>
                  <span className="text-sm font-bold text-[#172033] mt-0.5 block">{expTier}</span>
                </div>
                <div className="p-3.5 rounded-xl bg-[#F5F7FA] border border-[#E2E8F0]">
                  <span className="text-xs text-[#64748B] block">Target Role</span>
                  <span className="text-sm font-bold text-[#1E3A5F] mt-0.5 block">
                    {profile?.targetRole || 'Not specified'}
                  </span>
                </div>
              </div>
            </div>

            {/* Core Competencies */}
            <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
              <h2 className="text-base font-bold text-[#172033] mb-3 flex items-center gap-2">
                <Award className="w-4 h-4 text-[#2563EB]" />
                Professional Skills & Competencies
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
                <p className="text-sm text-[#94A3B8]">No skills listed yet. Click edit to add core skills.</p>
              )}
            </div>

            {/* Work History (if present) */}
            {profile?.workExperience && profile.workExperience.length > 0 && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#172033] mb-4 flex items-center gap-2">
                  <Briefcase className="w-4 h-4 text-[#2563EB]" />
                  Work Experience
                </h2>
                <div className="space-y-4">
                  {profile.workExperience.map((exp, idx) => (
                    <div key={`exp-${idx}`} className="p-4 rounded-xl border border-[#E2E8F0] bg-[#FAFAFA]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-[#172033]">{exp.title}</h3>
                        <span className="text-xs text-[#64748B]">{exp.duration || (exp.isCurrent ? 'Present' : '')}</span>
                      </div>
                      <p className="text-xs font-semibold text-[#1E3A5F] mt-0.5">{exp.company}</p>
                      {exp.leadershipScope && (
                        <p className="text-xs text-indigo-600 mt-1">Leadership: {exp.leadershipScope}</p>
                      )}
                      {exp.achievements && exp.achievements.length > 0 && (
                        <ul className="list-disc list-inside text-xs text-[#475569] mt-2 space-y-1">
                          {exp.achievements.map((ach, aIdx) => (
                            <li key={aIdx}>{ach}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Projects (if present) */}
            {profile?.projects && profile.projects.length > 0 && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#172033] mb-4 flex items-center gap-2">
                  <FolderGit2 className="w-4 h-4 text-[#2563EB]" />
                  Projects & Portfolio Deliverables
                </h2>
                <div className="space-y-4">
                  {profile.projects.map((proj, idx) => (
                    <div key={`proj-${idx}`} className="p-4 rounded-xl border border-[#E2E8F0] bg-[#FAFAFA]">
                      <h3 className="text-sm font-bold text-[#172033]">{proj.title}</h3>
                      <p className="text-xs text-[#475569] mt-1">{proj.description}</p>
                      {proj.techStack && proj.techStack.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {proj.techStack.map((tech, tIdx) => (
                            <span key={tIdx} className="text-[10px] font-medium bg-blue-50 text-blue-700 px-2 py-0.5 rounded">
                              {tech}
                            </span>
                          ))}
                        </div>
                      )}
                      {proj.toolsUsed && proj.toolsUsed.length > 0 && (
                        <div className="flex flex-wrap gap-1 mt-2">
                          {proj.toolsUsed.map((tool, tIdx) => (
                            <span key={tIdx} className="text-[10px] font-medium bg-amber-50 text-amber-700 px-2 py-0.5 rounded">
                              {tool}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Education History, Certifications & Domain Context */}
            {((profile?.educationHistory?.length > 0) || profile?.education?.degree) && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#172033] mb-3">
                  Education
                </h2>
                <div className="space-y-3">
                  {(profile?.educationHistory?.length > 0
                    ? profile.educationHistory
                    : [profile.education]
                  ).map((edu, idx) => (
                    <div
                      key={`${edu.degree}_${idx}`}
                      className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] flex flex-wrap items-start justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#172033]">{edu.degree}</p>
                        <p className="text-xs text-[#64748B]">
                          {edu.institution}
                          {(edu.graduationYear || edu.year) ? ` · Class of ${edu.graduationYear || edu.year}` : ''}
                          {edu.gpaOrScore ? ` · ${edu.gpaOrScore}` : ''}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-white border border-[#CBD5E1] text-[#475569]">
                        {edu.source === 'resume_confirmed' ? 'Resume Synced' : 'Manual'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {profile?.certifications?.length > 0 && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm">
                <h2 className="text-base font-bold text-[#172033] mb-3">
                  Certifications ({profile.certifications.length})
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {profile.certifications.map((cert, idx) => (
                    <div key={`${cert.name}_${idx}`} className="p-3.5 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[#172033]">{cert.name}</p>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-medium bg-white border border-[#CBD5E1] text-[#475569]">
                          {cert.source === 'resume_confirmed' ? 'Resume' : 'Manual'}
                        </span>
                      </div>
                      <p className="text-xs text-[#64748B] mt-0.5">
                        {cert.issuer}{cert.year ? ` · ${cert.year}` : ''}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(profile?.achievements?.length > 0 ||
              profile?.languages?.length > 0 ||
              profile?.relevantDomains?.length > 0) && (
              <div className="bg-white border border-[#E2E8F0] rounded-2xl p-6 shadow-sm space-y-4">
                {profile.achievements?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-[#172033] mb-2">Achievements</h3>
                    <ul className="list-disc list-inside text-xs text-[#475569] space-y-1">
                      {profile.achievements.map((a, i) => (
                        <li key={i}>{a}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {profile.relevantDomains?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-[#172033] mb-2">Relevant Domains</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.relevantDomains.map((d) => (
                        <span key={d} className="px-2.5 py-1 rounded-full text-xs bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]">
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
                {profile.languages?.length > 0 && (
                  <div>
                    <h3 className="text-sm font-bold text-[#172033] mb-2">Spoken Languages</h3>
                    <div className="flex flex-wrap gap-1.5">
                      {profile.languages.map((lang) => (
                        <span key={lang} className="px-2.5 py-1 rounded-full text-xs bg-[#F1F5F9] text-[#334155] border border-[#E2E8F0]">
                          {lang}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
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
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#F5F7FA]">
                  <span className="text-xs text-[#64748B]">Onboarding Status</span>
                  <span className={`text-xs font-bold uppercase ${
                    profile?.onboardingStatus === 'completed' ? 'text-emerald-600' : 'text-amber-600'
                  }`}>
                    {profile?.onboardingStatus || 'pending'}
                  </span>
                </div>
              </div>

              <div className="mt-4 pt-4 border-t border-[#E2E8F0] text-xs space-y-1.5">
                <p className="font-semibold text-[#172033]">Resume Sync Status</p>
                {profile?.resumeSyncState?.lastSyncedAt ? (
                  <p className="text-[#475569]">
                    Last synced with Resume v{profile.resumeSyncState.lastSyncedVersionNumber || 1} on{' '}
                    {new Date(profile.resumeSyncState.lastSyncedAt).toLocaleDateString()}.
                  </p>
                ) : (
                  <p className="text-[#64748B]">Not yet synchronized with a resume.</p>
                )}
                <p className="text-[11px] text-[#64748B]">
                  Name, email, phone & location remain strictly account-managed.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
