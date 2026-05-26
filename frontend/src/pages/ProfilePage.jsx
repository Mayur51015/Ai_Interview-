import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { profileAPI } from '../api';
import LoadingSpinner from '../components/common/LoadingSpinner';
import toast from 'react-hot-toast';
import { HiOutlinePencil, HiOutlineCheck, HiOutlineX } from 'react-icons/hi';

export default function ProfilePage() {
  const { user } = useAuth();
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({ bio: '', headline: '', skills: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    profileAPI.getMyProfile()
      .then(res => { setProfile(res.data.data.profile); const p = res.data.data.profile; setForm({ bio: p.bio||'', headline: p.headline||'', skills: (p.skills||[]).join(', ') }); })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await profileAPI.updateProfile({ bio: form.bio, headline: form.headline, skills: form.skills.split(',').map(s=>s.trim()).filter(Boolean) });
      setProfile(res.data.data.profile); setEditing(false); toast.success('Profile updated');
    } catch(e) { toast.error('Failed to update'); }
    finally { setSaving(false); }
  };

  if (loading) return <LoadingSpinner size="lg" text="Loading profile..." />;

  return (
    <div className="page-container animate-fade-in">
      <div className="max-w-3xl mx-auto">
        {/* Header card */}
        <div className="glass-card p-8 mb-6 relative overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-br from-primary-600/10 to-accent-600/10"/>
          <div className="relative flex items-start gap-6">
            <div className="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-500 to-accent-500 flex items-center justify-center text-3xl font-bold text-white shrink-0 shadow-glow">
              {user?.name?.charAt(0)?.toUpperCase()}
            </div>
            <div className="flex-1">
              <h1 className="text-2xl font-display font-bold text-white">{user?.name}</h1>
              <p className="text-surface-400 text-sm">{user?.email}</p>
              {profile?.headline && <p className="text-surface-300 mt-2">{profile.headline}</p>}
              <div className="flex gap-4 mt-4">
                <div className="text-center"><p className="text-xl font-bold text-white">{profile?.stats?.totalInterviews||0}</p><p className="text-xs text-surface-500">Interviews</p></div>
                <div className="text-center"><p className="text-xl font-bold text-white">{profile?.stats?.averageScore||0}</p><p className="text-xs text-surface-500">Avg Score</p></div>
                <div className="text-center"><p className="text-xl font-bold text-white">{profile?.stats?.currentStreak||0}</p><p className="text-xs text-surface-500">Streak</p></div>
              </div>
            </div>
            <button onClick={()=>setEditing(!editing)} className="btn-ghost shrink-0">
              {editing ? <HiOutlineX className="text-lg"/> : <HiOutlinePencil className="text-lg"/>}
            </button>
          </div>
        </div>

        {editing ? (
          <div className="glass-card p-6 space-y-4 animate-slide-down">
            <div><label className="block text-sm font-medium text-surface-300 mb-1.5">Headline</label><input className="input-field" value={form.headline} onChange={e=>setForm({...form,headline:e.target.value})} placeholder="e.g. Aspiring Frontend Developer"/></div>
            <div><label className="block text-sm font-medium text-surface-300 mb-1.5">Bio</label><textarea className="input-field min-h-[100px]" value={form.bio} onChange={e=>setForm({...form,bio:e.target.value})} placeholder="Tell us about yourself..."/></div>
            <div><label className="block text-sm font-medium text-surface-300 mb-1.5">Skills (comma separated)</label><input className="input-field" value={form.skills} onChange={e=>setForm({...form,skills:e.target.value})} placeholder="React, JavaScript, Node.js"/></div>
            <button onClick={handleSave} disabled={saving} className="btn-primary flex items-center gap-2"><HiOutlineCheck/>{saving?'Saving...':'Save Changes'}</button>
          </div>
        ) : (
          <>
            {profile?.bio && <div className="glass-card p-6 mb-4"><h2 className="text-lg font-display font-semibold text-white mb-2">About</h2><p className="text-surface-300">{profile.bio}</p></div>}
            {profile?.skills?.length > 0 && (
              <div className="glass-card p-6">
                <h2 className="text-lg font-display font-semibold text-white mb-3">Skills</h2>
                <div className="flex flex-wrap gap-2">{profile.skills.map(s=><span key={s} className="badge-primary">{s}</span>)}</div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
