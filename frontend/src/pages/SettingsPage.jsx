import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { settingsAPI } from '../api';
import { toast } from 'react-hot-toast';
import {
  User,
  Shield,
  Bell,
  Palette,
  Sliders,
  Eye,
  HardDrive,
  Check,
  AlertCircle,
  Lock,
  Mail,
  Phone,
  Copy,
  ExternalLink,
  LogOut,
  Trash2,
  Download,
  RefreshCw,
  Sun,
  Moon,
  Monitor,
  CheckCircle2,
  ChevronRight,
  Sparkles,
  KeyRound,
  ShieldAlert,
  Globe,
  Clock,
  Calendar,
} from 'lucide-react';

const SECTIONS = [
  { id: 'account', label: 'Account Settings', icon: User, desc: 'Personal details, contact info, and role overview' },
  { id: 'security', label: 'Security & Access', icon: Shield, desc: 'Password management, sessions, and credentials' },
  { id: 'notifications', label: 'Notifications', icon: Bell, desc: 'Email alerts, in-app notifications, and digest frequency' },
  { id: 'appearance', label: 'Appearance', icon: Palette, desc: 'Theme preferences, dark mode, and UI density' },
  { id: 'preferences', label: 'Preferences', icon: Sliders, desc: 'Language, timezone, date formats, and default interview mode' },
  { id: 'privacy', label: 'Privacy Controls', icon: Eye, desc: 'Profile visibility, community anonymity, and telemetry' },
  { id: 'data', label: 'Data & Account', icon: HardDrive, desc: 'Data export, archive download, and account deletion' },
];

export default function SettingsPage() {
  const { section = 'account' } = useParams();
  const navigate = useNavigate();
  const { user, updateUser, logout, updatePassword, resetPassword } = useAuth();
  const { theme, setTheme } = useTheme();

  // Active section validation
  const activeSection = useMemo(() => {
    const valid = SECTIONS.some((s) => s.id === section);
    return valid ? section : 'account';
  }, [section]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [exporting, setExporting] = useState(false);

  // Unified Settings State
  const [settings, setSettings] = useState({
    account: {
      name: '',
      email: '',
      phone: '',
      role: 'CANDIDATE',
      roles: ['Candidate'],
      createdAt: null,
      id: '',
      uuid: '',
      avatar: null,
      isActive: true,
    },
    notifications: {
      emailInterviewReminders: true,
      inAppInterviewReminders: true,
      emailInterviewerBooking: true,
      inAppInterviewerBooking: true,
      emailCommunityActivity: true,
      inAppCommunityActivity: true,
      emailRecruiterUpdates: true,
      inAppRecruiterUpdates: true,
      emailPlatformAnnouncements: true,
      digestFrequency: 'daily',
    },
    appearance: {
      theme: 'light',
      fontSize: 'normal',
    },
    preferences: {
      language: 'en-US',
      timezone: 'UTC',
      dateFormat: 'MM/DD/YYYY',
      timeFormat: '12h',
      defaultInterviewType: 'technical',
    },
    privacy: {
      profileVisibility: 'public',
      showStatsInCommunity: true,
      anonymousCommunity: false,
      allowAnalytics: true,
    },
    security: {
      lastLogin: null,
      hasPasswordAuth: false,
      supabaseManaged: true,
      accountStatus: 'Active',
    },
  });

  // Password Change Form State
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [passwordChanging, setPasswordChanging] = useState(false);

  // Account Deletion Modal State
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletePassword, setDeletePassword] = useState('');
  const [deleting, setDeleting] = useState(false);

  // Fetch settings from backend
  const fetchSettings = async () => {
    try {
      setLoading(true);
      const res = await settingsAPI.getSettings();
      if (res?.data?.data?.settings) {
        const s = res.data.data.settings;
        setSettings(s);
        // Sync appearance theme if present
        if (s.appearance?.theme && s.appearance.theme !== theme) {
          setTheme(s.appearance.theme);
        }
      }
    } catch (err) {
      console.error('Failed to load user settings:', err);
      toast.error('Failed to load user preferences');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSelectSection = (id) => {
    navigate(`/settings/${id}`);
  };

  // ---------------------------------------------------------------------------
  // Account Form Handlers
  // ---------------------------------------------------------------------------
  const handleSaveAccount = async (e) => {
    e.preventDefault();
    if (!settings.account.name || settings.account.name.trim().length < 2) {
      toast.error('Name must be at least 2 characters');
      return;
    }
    setSaving(true);
    try {
      const res = await settingsAPI.updateAccount({
        name: settings.account.name.trim(),
        phone: settings.account.phone.trim(),
      });
      if (res?.data?.data?.account) {
        updateUser({ name: res.data.data.account.name });
      }
      toast.success('Account information updated successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update account details');
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Generic Preferences Save Handler (Notifications, Appearance, Preferences, Privacy)
  // ---------------------------------------------------------------------------
  const handleSaveSettings = async (sectionKey, customMessage) => {
    setSaving(true);
    try {
      const payload = {
        [sectionKey]: settings[sectionKey],
      };
      const res = await settingsAPI.updateSettings(payload);
      if (res?.data?.data?.settings) {
        setSettings(res.data.data.settings);
      }
      toast.success(customMessage || 'Preferences saved successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save preferences');
    } finally {
      setSaving(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Appearance Theme Handler
  // ---------------------------------------------------------------------------
  const handleThemeChange = async (newTheme) => {
    setTheme(newTheme);
    setSettings((prev) => ({
      ...prev,
      appearance: { ...prev.appearance, theme: newTheme },
    }));
    try {
      await settingsAPI.updateSettings({
        appearance: { ...settings.appearance, theme: newTheme },
      });
    } catch {
      // Local theme is already applied in ThemeContext
    }
  };

  // ---------------------------------------------------------------------------
  // Security Handlers
  // ---------------------------------------------------------------------------
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (passwordForm.newPassword.length < 6) {
      toast.error('New password must be at least 6 characters');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error('Passwords do not match');
      return;
    }
    setPasswordChanging(true);
    try {
      // 1. Update via backend settings API
      await settingsAPI.changePassword({
        currentPassword: passwordForm.currentPassword,
        newPassword: passwordForm.newPassword,
      });

      // 2. Also sync client-side Supabase auth if managed
      if (updatePassword) {
        await updatePassword(passwordForm.newPassword).catch(() => {});
      }

      toast.success('Password updated successfully');
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update password');
    } finally {
      setPasswordChanging(false);
    }
  };

  const handleSendPasswordReset = async () => {
    if (!settings.account.email) return;
    try {
      if (resetPassword) {
        await resetPassword(settings.account.email);
        toast.success(`Password reset email sent to ${settings.account.email}`);
      } else {
        toast.error('Password reset service unavailable');
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send reset email');
    }
  };

  // ---------------------------------------------------------------------------
  // Data Export Handler
  // ---------------------------------------------------------------------------
  const handleExportData = async () => {
    setExporting(true);
    try {
      const res = await settingsAPI.exportData();
      const exportData = res?.data?.data?.export || {};
      const dataStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(exportData, null, 2));
      const downloadAnchor = document.createElement('a');
      downloadAnchor.setAttribute('href', dataStr);
      downloadAnchor.setAttribute('download', `mavi-user-data-export-${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(downloadAnchor);
      downloadAnchor.click();
      downloadAnchor.remove();
      toast.success('User archive exported successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to export account data');
    } finally {
      setExporting(false);
    }
  };

  // ---------------------------------------------------------------------------
  // Account Deletion Handler
  // ---------------------------------------------------------------------------
  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim() !== 'DELETE MY ACCOUNT') {
      toast.error("Please type 'DELETE MY ACCOUNT' to confirm");
      return;
    }
    setDeleting(true);
    try {
      await settingsAPI.deleteAccount({
        confirmationPhrase: deleteConfirmText.trim(),
        password: deletePassword,
      });
      toast.success('Account deactivated. Signing out...');
      setDeleteModalOpen(false);
      setTimeout(async () => {
        await logout();
        navigate('/login');
      }, 1200);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to delete account');
      setDeleting(false);
    }
  };

  const copyToClipboard = (text, label) => {
    navigator.clipboard.writeText(text);
    toast.success(`${label} copied to clipboard`);
  };

  if (loading) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center">
        <div className="w-8 h-8 border-3 border-[#2563EB] border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-sm font-medium text-surface-500">Loading Account Settings Center...</p>
      </div>
    );
  }

  const primaryRole = (settings.account.role || 'CANDIDATE').toUpperCase();
  const currentNav = SECTIONS.find((s) => s.id === activeSection) || SECTIONS[0];

  return (
    <div className="max-w-6xl mx-auto space-y-6 pb-12">
      {/* Page Title & Breadcrumb Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-surface-200 dark:border-surface-800 pb-5">
        <div>
          <div className="flex items-center gap-2 text-xs text-surface-500 mb-1">
            <Link to="/dashboard" className="hover:text-[#2563EB] transition-colors">
              Dashboard
            </Link>
            <ChevronRight className="w-3 h-3 text-surface-400" />
            <span className="text-[#172033] dark:text-white font-medium">Settings</span>
            <ChevronRight className="w-3 h-3 text-surface-400" />
            <span className="text-[#2563EB] font-semibold">{currentNav.label}</span>
          </div>
          <h1 className="text-2xl font-bold text-[#172033] dark:text-white tracking-tight">
            Account Settings Center
          </h1>
          <p className="text-sm text-surface-600 dark:text-surface-400 mt-0.5">
            Manage your personal credentials, communication rules, appearance, and privacy controls.
          </p>
        </div>

        {/* Profile Link Shortcut */}
        <div className="flex items-center gap-2">
          <Link
            to="/profile"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-surface-700 dark:text-surface-300 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 rounded-xl hover:bg-surface-50 dark:hover:bg-surface-700/60 transition-colors shadow-2xs"
          >
            <User className="w-3.5 h-3.5 text-[#2563EB]" />
            <span>View Public Profile</span>
          </Link>
        </div>
      </div>

      {/* Main Grid: Left Settings Navigation + Right Content Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Left Side Navigation Menu */}
        <div className="lg:col-span-1 bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-2.5 shadow-xs sticky top-20">
          <div className="px-3 py-2 border-b border-surface-100 dark:border-surface-800/80 mb-1.5">
            <span className="text-[11px] font-bold text-surface-400 uppercase tracking-wider">
              Settings Menu
            </span>
          </div>

          <nav className="space-y-1" aria-label="Settings categories">
            {SECTIONS.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => handleSelectSection(sec.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-left text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-blue-50 text-[#2563EB] dark:bg-blue-950/40 dark:text-blue-300 border border-blue-200/60 dark:border-blue-900/50 shadow-2xs'
                      : 'text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800/60 hover:text-surface-900 dark:hover:text-white border border-transparent'
                  }`}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-[#2563EB] dark:text-blue-300' : 'text-surface-400'}`} />
                  <span className="truncate">{sec.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Quick Account Summary in Sidebar */}
          <div className="mt-4 pt-3 border-t border-surface-100 dark:border-surface-800 px-3 pb-1">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-[11px] font-medium text-surface-500 dark:text-surface-400 truncate">
                {settings.account.email}
              </span>
            </div>
            <div className="mt-1">
              <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-bold bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-300">
                {primaryRole}
              </span>
            </div>
          </div>
        </div>

        {/* Right Content Area */}
        <div className="lg:col-span-3 space-y-6">
          {/* ========================================================================= */}
          {/* SECTION 1: ACCOUNT SETTINGS */}
          {/* ========================================================================= */}
          {activeSection === 'account' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Account Basic Info Form */}
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <User className="w-4 h-4 text-[#2563EB]" />
                    Personal & Account Information
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Update your display name, primary contact number, and view your verified platform credentials.
                  </p>
                </div>

                <form onSubmit={handleSaveAccount} className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {/* Display Name */}
                    <div>
                      <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                        Full Name / Display Name
                      </label>
                      <input
                        type="text"
                        value={settings.account.name}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            account: { ...settings.account, name: e.target.value },
                          })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                        placeholder="e.g. Alex Mercer"
                        required
                      />
                    </div>

                    {/* Email Address (Read-only + Verified Badge) */}
                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 uppercase tracking-wider">
                          Email Address
                        </label>
                        <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="w-3 h-3" />
                          Verified
                        </span>
                      </div>
                      <div className="relative">
                        <input
                          type="email"
                          value={settings.account.email}
                          disabled
                          className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/50 text-sm text-surface-500 dark:text-surface-400 cursor-not-allowed"
                        />
                        <Mail className="w-4 h-4 text-surface-400 absolute right-3.5 top-3" />
                      </div>
                      <p className="text-[11px] text-surface-400 mt-1">
                        Email is managed via Supabase Authentication credentials.
                      </p>
                    </div>
                  </div>

                  {/* Phone Number */}
                  <div className="max-w-md">
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Contact Phone Number
                    </label>
                    <div className="relative">
                      <input
                        type="tel"
                        value={settings.account.phone}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            account: { ...settings.account, phone: e.target.value },
                          })
                        }
                        className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                        placeholder="e.g. +1 (555) 019-2834"
                      />
                      <Phone className="w-4 h-4 text-surface-400 absolute right-3.5 top-3" />
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-3 pt-4 border-t border-surface-100 dark:border-surface-800">
                    <button
                      type="submit"
                      disabled={saving}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" />
                      {saving ? 'Saving...' : 'Save Account Changes'}
                    </button>
                  </div>
                </form>
              </div>

              {/* Account Metadata & Identity Card */}
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <h3 className="text-xs font-bold text-surface-500 uppercase tracking-wider mb-4">
                  Account Credentials & Metadata
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
                  <div className="p-3.5 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-100 dark:border-surface-800">
                    <span className="text-surface-400 block text-[11px]">Primary Role</span>
                    <span className="font-bold text-[#172033] dark:text-white text-sm mt-0.5 inline-block">
                      {primaryRole}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-100 dark:border-surface-800">
                    <span className="text-surface-400 block text-[11px]">Member Since</span>
                    <span className="font-bold text-[#172033] dark:text-white text-sm mt-0.5 inline-block">
                      {settings.account.createdAt
                        ? new Date(settings.account.createdAt).toLocaleDateString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                          })
                        : 'Active Member'}
                    </span>
                  </div>

                  <div className="p-3.5 rounded-xl bg-surface-50 dark:bg-surface-800/40 border border-surface-100 dark:border-surface-800">
                    <div className="flex items-center justify-between">
                      <span className="text-surface-400 text-[11px]">Account ID</span>
                      <button
                        type="button"
                        onClick={() => copyToClipboard(settings.account.uuid || settings.account.id, 'User ID')}
                        className="text-surface-400 hover:text-[#2563EB]"
                        title="Copy User ID"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <span className="font-mono text-[11px] text-surface-700 dark:text-surface-300 mt-1 block truncate">
                      {settings.account.uuid || settings.account.id}
                    </span>
                  </div>
                </div>

                {/* Role-Specific Quick Action Banner */}
                {primaryRole === 'CANDIDATE' && (
                  <div className="mt-4 p-4 rounded-xl bg-blue-50/60 dark:bg-blue-950/20 border border-blue-100 dark:border-blue-900/40 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="font-bold text-blue-900 dark:text-blue-300 block">Candidate Career Profile</span>
                      <span className="text-blue-700/80 dark:text-blue-400 text-[11px]">
                        Looking to update your technical skills, headline, or resume? Visit your public profile page.
                      </span>
                    </div>
                    <Link
                      to="/profile"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] text-white hover:bg-blue-700 shrink-0"
                    >
                      <span>Edit Profile</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {primaryRole === 'RECRUITER' && (
                  <div className="mt-4 p-4 rounded-xl bg-amber-50/60 dark:bg-amber-950/20 border border-amber-100 dark:border-amber-900/40 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="font-bold text-amber-900 dark:text-amber-300 block">Recruiter Verification Status</span>
                      <span className="text-amber-700/80 dark:text-amber-400 text-[11px]">
                        Manage your company credentials and job posting verification documents.
                      </span>
                    </div>
                    <Link
                      to="/recruiter/onboarding"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-amber-600 text-white hover:bg-amber-700 shrink-0"
                    >
                      <span>Verification Details</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}

                {primaryRole === 'ADMIN' && (
                  <div className="mt-4 p-4 rounded-xl bg-purple-50/60 dark:bg-purple-950/20 border border-purple-100 dark:border-purple-900/40 flex items-center justify-between gap-3">
                    <div className="text-xs">
                      <span className="font-bold text-purple-900 dark:text-purple-300 block">Platform Governance Portal</span>
                      <span className="text-purple-700/80 dark:text-purple-400 text-[11px]">
                        Manage platform maintenance, recruiter queues, and system telemetry in Admin Settings.
                      </span>
                    </div>
                    <Link
                      to="/admin/settings"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-purple-600 text-white hover:bg-purple-700 shrink-0"
                    >
                      <span>Platform Settings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 2: SECURITY & ACCESS */}
          {/* ========================================================================= */}
          {activeSection === 'security' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Change Password Card */}
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <KeyRound className="w-4 h-4 text-[#2563EB]" />
                    Password & Authentication Credentials
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Ensure your account is protected with a strong, unique password.
                  </p>
                </div>

                <form onSubmit={handleChangePassword} className="space-y-4 max-w-md">
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Current Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.currentPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, currentPassword: e.target.value })}
                      placeholder="Enter current password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Confirm New Password
                    </label>
                    <input
                      type="password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })}
                      placeholder="Re-enter new password"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-sm text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB] focus:ring-1 focus:ring-[#2563EB]"
                      required
                    />
                  </div>

                  <div className="pt-2">
                    <button
                      type="submit"
                      disabled={passwordChanging}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                    >
                      <Lock className="w-4 h-4" />
                      {passwordChanging ? 'Updating...' : 'Update Password'}
                    </button>
                  </div>
                </form>

                {/* Password Reset via Email Option */}
                <div className="mt-6 pt-5 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between">
                  <div className="text-xs">
                    <span className="font-semibold text-[#172033] dark:text-white block">Forgot your existing password?</span>
                    <span className="text-surface-500 text-[11px]">Send a secure password reset link to {settings.account.email}.</span>
                  </div>
                  <button
                    type="button"
                    onClick={handleSendPasswordReset}
                    className="px-3.5 py-1.5 rounded-xl border border-surface-200 dark:border-surface-700 text-xs font-semibold text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                  >
                    Send Reset Link
                  </button>
                </div>
              </div>

              {/* Active Sessions & Security Guidance */}
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <h3 className="text-xs font-bold text-surface-500 uppercase tracking-wider mb-4">
                  Session Management & Device Activity
                </h3>

                <div className="divide-y divide-surface-100 dark:divide-surface-800">
                  <div className="py-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-[#2563EB] flex items-center justify-center">
                        <Monitor className="w-5 h-5" />
                      </div>
                      <div>
                        <p className="text-xs font-bold text-[#172033] dark:text-white">
                          Current Web Session (Active)
                        </p>
                        <p className="text-[11px] text-surface-400">
                          {typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 55) + '...' : 'Browser Session'}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/50">
                      <div className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                      This Device
                    </span>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-surface-100 dark:border-surface-800 flex items-center justify-between">
                  <p className="text-xs text-surface-500">
                    Sign out to terminate your current session or clear credentials on shared devices.
                  </p>
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      navigate('/login');
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-rose-600 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 rounded-xl hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out Current Session</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 3: NOTIFICATIONS */}
          {/* ========================================================================= */}
          {activeSection === 'notifications' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#2563EB]" />
                    Notification Channels & Frequency
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Control how and when MaVi AI Interview alerts you regarding upcoming sessions, feedback, and platform events.
                  </p>
                </div>

                {/* Notification Items */}
                <div className="space-y-5">
                  {/* Interview Reminders */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        AI Interview Reminders & Assessment Readiness
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Receive 15-minute reminders before booked interviews and score evaluations when ready.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.emailInterviewReminders}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                emailInterviewReminders: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>Email</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.inAppInterviewReminders}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                inAppInterviewReminders: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>In-App</span>
                      </label>
                    </div>
                  </div>

                  {/* Expert Interviewer Bookings */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Expert Interviewer Booking Confirmations
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Alerts when an expert interviewer accepts, reschedules, or joins your mock interview room.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.emailInterviewerBooking}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                emailInterviewerBooking: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>Email</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.inAppInterviewerBooking}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                inAppInterviewerBooking: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>In-App</span>
                      </label>
                    </div>
                  </div>

                  {/* Community Activity */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Community Discussions & Comments
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Notifications when candidates answer your community questions or like your preparation posts.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.emailCommunityActivity}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                emailCommunityActivity: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>Email</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.inAppCommunityActivity}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                inAppCommunityActivity: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>In-App</span>
                      </label>
                    </div>
                  </div>

                  {/* Recruiter Notifications */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Recruiter Outreach & Direct Inquiries
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Alerts when verified talent recruiters view your profile or request an interview introduction.
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.emailRecruiterUpdates}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                emailRecruiterUpdates: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>Email</span>
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-medium text-surface-700 dark:text-surface-300">
                        <input
                          type="checkbox"
                          checked={settings.notifications.inAppRecruiterUpdates}
                          onChange={(e) =>
                            setSettings({
                              ...settings,
                              notifications: {
                                ...settings.notifications,
                                inAppRecruiterUpdates: e.target.checked,
                              },
                            })
                          }
                          className="rounded text-[#2563EB] focus:ring-[#2563EB]"
                        />
                        <span>In-App</span>
                      </label>
                    </div>
                  </div>

                  {/* Digest Frequency */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Summary Digest Email Frequency
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Consolidate platform activity, streak statistics, and skill gap insights into scheduled digests.
                      </p>
                    </div>
                    <select
                      value={settings.notifications.digestFrequency}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          notifications: {
                            ...settings.notifications,
                            digestFrequency: e.target.value,
                          },
                        })
                      }
                      className="px-3 py-2 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="instant">Instant Real-time Alerts</option>
                      <option value="daily">Daily Digest (Recommended)</option>
                      <option value="weekly">Weekly Recap</option>
                      <option value="never">Do Not Send Digest</option>
                    </select>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-5 border-t border-surface-100 dark:border-surface-800 mt-6">
                  <button
                    type="button"
                    onClick={() => handleSaveSettings('notifications', 'Notification preferences saved')}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save Notification Preferences'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 4: APPEARANCE */}
          {/* ========================================================================= */}
          {activeSection === 'appearance' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <Palette className="w-4 h-4 text-[#2563EB]" />
                    Appearance & Theme Settings
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Select your preferred visual style across all dashboards, interview rooms, and evaluation reports.
                  </p>
                </div>

                {/* 3 Theme Options */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  {/* Light Theme */}
                  <button
                    type="button"
                    onClick={() => handleThemeChange('light')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      theme === 'light'
                        ? 'border-[#2563EB] bg-blue-50/40 dark:bg-blue-950/20 shadow-sm ring-2 ring-blue-500/20'
                        : 'border-surface-200 dark:border-surface-800 hover:border-surface-300 dark:hover:border-surface-700 bg-white dark:bg-surface-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                        <Sun className="w-4 h-4" />
                      </div>
                      {theme === 'light' && <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                    <span className="text-xs font-bold text-[#172033] dark:text-white block">Light Theme</span>
                    <span className="text-[11px] text-surface-500 mt-1 block">
                      Enterprise Zeal ERP Learner Portal aesthetic. Crisp slate and navy contrast.
                    </span>
                  </button>

                  {/* Dark Theme */}
                  <button
                    type="button"
                    onClick={() => handleThemeChange('dark')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      theme === 'dark'
                        ? 'border-[#2563EB] bg-blue-50/40 dark:bg-blue-950/20 shadow-sm ring-2 ring-blue-500/20'
                        : 'border-surface-200 dark:border-surface-800 hover:border-surface-300 dark:hover:border-surface-700 bg-white dark:bg-surface-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-8 h-8 rounded-xl bg-slate-800 text-blue-400 flex items-center justify-center">
                        <Moon className="w-4 h-4" />
                      </div>
                      {theme === 'dark' && <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                    <span className="text-xs font-bold text-[#172033] dark:text-white block">Dark Theme</span>
                    <span className="text-[11px] text-surface-500 mt-1 block">
                      Deep slate surface-900 contrast. Comfortable for low-light coding and practice.
                    </span>
                  </button>

                  {/* System Default */}
                  <button
                    type="button"
                    onClick={() => handleThemeChange('system')}
                    className={`p-4 rounded-2xl border-2 text-left transition-all ${
                      theme === 'system'
                        ? 'border-[#2563EB] bg-blue-50/40 dark:bg-blue-950/20 shadow-sm ring-2 ring-blue-500/20'
                        : 'border-surface-200 dark:border-surface-800 hover:border-surface-300 dark:hover:border-surface-700 bg-white dark:bg-surface-800'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-3">
                      <div className="w-8 h-8 rounded-xl bg-surface-100 dark:bg-surface-700 text-surface-700 dark:text-surface-300 flex items-center justify-center">
                        <Monitor className="w-4 h-4" />
                      </div>
                      {theme === 'system' && <CheckCircle2 className="w-4 h-4 text-[#2563EB]" />}
                    </div>
                    <span className="text-xs font-bold text-[#172033] dark:text-white block">System Default</span>
                    <span className="text-[11px] text-surface-500 mt-1 block">
                      Automatically syncs with your operating system light / dark mode preference.
                    </span>
                  </button>
                </div>

                {/* UI Density Selector */}
                <div className="mt-8 pt-5 border-t border-surface-100 dark:border-surface-800">
                  <h3 className="text-xs font-bold text-surface-500 uppercase tracking-wider mb-3">
                    Interface Density
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {['normal', 'compact', 'large'].map((density) => (
                      <button
                        key={density}
                        type="button"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            appearance: { ...settings.appearance, fontSize: density },
                          })
                        }
                        className={`p-3 rounded-xl border text-left text-xs capitalize font-semibold transition-all ${
                          settings.appearance.fontSize === density
                            ? 'border-[#2563EB] bg-blue-50/50 dark:bg-blue-950/30 text-[#2563EB] dark:text-blue-300'
                            : 'border-surface-200 dark:border-surface-800 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800'
                        }`}
                      >
                        {density} Density
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-5 border-t border-surface-100 dark:border-surface-800 mt-6">
                  <button
                    type="button"
                    onClick={() => handleSaveSettings('appearance', 'Appearance settings saved')}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save Appearance'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 5: PREFERENCES */}
          {/* ========================================================================= */}
          {activeSection === 'preferences' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <Sliders className="w-4 h-4 text-[#2563EB]" />
                    Regional & Functional Preferences
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Configure your display language, timezone, date formatting, and default interview practice mode.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  {/* Language */}
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Language
                    </label>
                    <select
                      value={settings.preferences.language}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          preferences: { ...settings.preferences, language: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="en-US">English (United States)</option>
                      <option value="en-GB">English (United Kingdom)</option>
                      <option value="es">Español (Spanish)</option>
                      <option value="fr">Français (French)</option>
                      <option value="de">Deutsch (German)</option>
                      <option value="hi">हिन्दी (Hindi)</option>
                    </select>
                  </div>

                  {/* Timezone */}
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Timezone
                    </label>
                    <select
                      value={settings.preferences.timezone}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          preferences: { ...settings.preferences, timezone: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="UTC">UTC (Coordinated Universal Time)</option>
                      <option value="America/New_York">America/New York (Eastern Time)</option>
                      <option value="America/Chicago">America/Chicago (Central Time)</option>
                      <option value="America/Los_Angeles">America/Los Angeles (Pacific Time)</option>
                      <option value="Europe/London">Europe/London (GMT/BST)</option>
                      <option value="Europe/Paris">Europe/Paris (CET)</option>
                      <option value="Asia/Kolkata">Asia/Kolkata (IST +5:30)</option>
                      <option value="Asia/Singapore">Asia/Singapore (SGT)</option>
                      <option value="Asia/Tokyo">Asia/Tokyo (JST)</option>
                      <option value="Australia/Sydney">Australia/Sydney (AEST)</option>
                    </select>
                  </div>

                  {/* Date Format */}
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Date Format
                    </label>
                    <select
                      value={settings.preferences.dateFormat}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          preferences: { ...settings.preferences, dateFormat: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="MM/DD/YYYY">MM/DD/YYYY (e.g. 11/09/2026)</option>
                      <option value="DD/MM/YYYY">DD/MM/YYYY (e.g. 09/11/2026)</option>
                      <option value="YYYY-MM-DD">YYYY-MM-DD (e.g. 2026-11-09)</option>
                    </select>
                  </div>

                  {/* Time Format */}
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                      Time Format
                    </label>
                    <select
                      value={settings.preferences.timeFormat}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          preferences: { ...settings.preferences, timeFormat: e.target.value },
                        })
                      }
                      className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                    >
                      <option value="12h">12-hour format (e.g. 08:30 PM)</option>
                      <option value="24h">24-hour format (e.g. 20:30)</option>
                    </select>
                  </div>
                </div>

                {/* Default Interview Practice Mode */}
                <div className="mt-5 pt-4 border-t border-surface-100 dark:border-surface-800">
                  <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-1.5 uppercase tracking-wider">
                    Default Interview Mode Preference
                  </label>
                  <p className="text-[11px] text-surface-400 mb-2">
                    Pre-selects your preferred assessment mode when opening the interview workspace.
                  </p>
                  <select
                    value={settings.preferences.defaultInterviewType}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        preferences: { ...settings.preferences, defaultInterviewType: e.target.value },
                      })
                    }
                    className="max-w-md w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-semibold text-[#172033] dark:text-white focus:outline-none focus:border-[#2563EB]"
                  >
                    <option value="technical">Technical Coding & Concepts (Gemini Pro)</option>
                    <option value="behavioral">Behavioral Competencies (STAR Method)</option>
                    <option value="hr">HR & Cultural Fit Simulation</option>
                    <option value="system_design">System Architecture & Scalability</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-3 pt-5 border-t border-surface-100 dark:border-surface-800 mt-6">
                  <button
                    type="button"
                    onClick={() => handleSaveSettings('preferences', 'Preferences saved successfully')}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save Preferences'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 6: PRIVACY CONTROLS */}
          {/* ========================================================================= */}
          {activeSection === 'privacy' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#2563EB]" />
                    Profile Visibility & Privacy Controls
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Control how your profile, skill analytics, and interview statistics appear to other members and recruiters.
                  </p>
                </div>

                <div className="space-y-5">
                  {/* Profile Visibility */}
                  <div>
                    <label className="block text-xs font-semibold text-[#172033] dark:text-surface-200 mb-2 uppercase tracking-wider">
                      Public Profile Visibility
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {[
                        { id: 'public', label: 'Public (Recommended)', desc: 'Visible to all candidates, mentors, and hiring managers.' },
                        { id: 'recruiters_only', label: 'Verified Recruiters Only', desc: 'Hidden from general candidates; open only to vetted employers.' },
                        { id: 'private', label: 'Private (Hidden)', desc: 'Only you can view your profile and performance records.' },
                      ].map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            setSettings({
                              ...settings,
                              privacy: { ...settings.privacy, profileVisibility: item.id },
                            })
                          }
                          className={`p-3.5 rounded-xl border text-left transition-all ${
                            settings.privacy.profileVisibility === item.id
                              ? 'border-[#2563EB] bg-blue-50/50 dark:bg-blue-950/30 ring-1 ring-blue-500'
                              : 'border-surface-200 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/60'
                          }`}
                        >
                          <span className="text-xs font-bold text-[#172033] dark:text-white block">
                            {item.label}
                          </span>
                          <span className="text-[11px] text-surface-500 mt-1 block">
                            {item.desc}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Community Stats Privacy */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Display Interview Scores in Community
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Shows your completed interview count and practice score badges next to your community posts.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={settings.privacy.showStatsInCommunity}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            privacy: { ...settings.privacy, showStatsInCommunity: e.target.checked },
                          })
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-surface-200 peer-focus:outline-none rounded-full peer dark:bg-surface-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]"></div>
                    </label>
                  </div>

                  {/* Anonymous Community Posting */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        Default Anonymous Community Posting
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Mask your full name and display "Anonymous Candidate" when submitting questions in Community.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={settings.privacy.anonymousCommunity}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            privacy: { ...settings.privacy, anonymousCommunity: e.target.checked },
                          })
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-surface-200 peer-focus:outline-none rounded-full peer dark:bg-surface-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]"></div>
                    </label>
                  </div>

                  {/* Anonymized Telemetry */}
                  <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-xs font-bold text-[#172033] dark:text-white">
                        AI Quality & Telemetry Improvements
                      </h4>
                      <p className="text-[11px] text-surface-500 mt-0.5">
                        Permit anonymized rubric evaluation metrics to help fine-tune question relevance and scoring reliability.
                      </p>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer shrink-0">
                      <input
                        type="checkbox"
                        checked={settings.privacy.allowAnalytics}
                        onChange={(e) =>
                          setSettings({
                            ...settings,
                            privacy: { ...settings.privacy, allowAnalytics: e.target.checked },
                          })
                        }
                        className="sr-only peer"
                      />
                      <div className="w-11 h-6 bg-surface-200 peer-focus:outline-none rounded-full peer dark:bg-surface-700 peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#2563EB]"></div>
                    </label>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-3 pt-5 border-t border-surface-100 dark:border-surface-800 mt-6">
                  <button
                    type="button"
                    onClick={() => handleSaveSettings('privacy', 'Privacy settings saved')}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs disabled:opacity-50"
                  >
                    <Check className="w-4 h-4" />
                    {saving ? 'Saving...' : 'Save Privacy Controls'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* SECTION 7: DATA & ACCOUNT MANAGEMENT */}
          {/* ========================================================================= */}
          {activeSection === 'data' && (
            <div className="space-y-6 animate-in fade-in duration-200">
              {/* Data Export Card */}
              <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-surface-100 dark:border-surface-800 pb-4 mb-5">
                  <h2 className="text-base font-bold text-[#172033] dark:text-white flex items-center gap-2">
                    <Download className="w-4 h-4 text-[#2563EB]" />
                    Export Account Data & Archives
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Download a comprehensive JSON archive of your personal credentials, interview sessions, scores, and evaluations.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-surface-50/70 dark:bg-surface-800/30 border border-surface-100 dark:border-surface-800 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="text-xs">
                    <span className="font-bold text-[#172033] dark:text-white block">
                      GDPR & Data Portability Package
                    </span>
                    <span className="text-surface-500 text-[11px]">
                      Includes your public profile, interview transcripts, AI rubric scores, resume analyses, and settings.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleExportData}
                    disabled={exporting}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#2563EB] text-white hover:bg-blue-700 transition-colors shadow-2xs shrink-0 disabled:opacity-50"
                  >
                    <Download className="w-4 h-4" />
                    {exporting ? 'Generating Archive...' : 'Download JSON Export'}
                  </button>
                </div>
              </div>

              {/* Account Deletion (Danger Zone) */}
              <div className="bg-white dark:bg-surface-900 border border-rose-200 dark:border-rose-900/50 rounded-2xl p-6 shadow-xs">
                <div className="border-b border-rose-100 dark:border-rose-900/30 pb-4 mb-5">
                  <h2 className="text-base font-bold text-rose-600 dark:text-rose-400 flex items-center gap-2">
                    <Trash2 className="w-4 h-4" />
                    Danger Zone: Account Deactivation & Purge
                  </h2>
                  <p className="text-xs text-surface-500 mt-1">
                    Permanently deactivate your MaVi AI candidate account and remove your session history.
                  </p>
                </div>

                <div className="p-4 rounded-xl bg-rose-50/40 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30 text-xs text-rose-800 dark:text-rose-300 space-y-2">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-500" />
                    Warning: This action is irreversible.
                  </p>
                  <p className="text-[11px] leading-relaxed">
                    Deactivating your account will invalidate all active login sessions, delete your interview evaluation transcripts, purge your practice streak records, and unpublish your public profile.
                  </p>
                </div>

                <div className="mt-5 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      setDeleteConfirmText('');
                      setDeletePassword('');
                      setDeleteModalOpen(true);
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors shadow-2xs"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Request Account Deletion</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Account Deletion */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white dark:bg-surface-900 border border-surface-200 dark:border-surface-800 rounded-3xl p-6 max-w-md w-full shadow-2xl space-y-5 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-[#172033] dark:text-white">
                  Confirm Account Deletion
                </h3>
                <p className="text-xs text-surface-500">
                  Verify your intent to permanently delete your account.
                </p>
              </div>
            </div>

            <p className="text-xs text-surface-600 dark:text-surface-300 leading-relaxed">
              To confirm, type <strong className="text-rose-600 font-mono">DELETE MY ACCOUNT</strong> in the field below:
            </p>

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE MY ACCOUNT"
              className="w-full px-3.5 py-2.5 rounded-xl border border-surface-200 dark:border-surface-700 bg-white dark:bg-surface-800 text-xs font-mono text-[#172033] dark:text-white focus:outline-none focus:border-rose-500 focus:ring-1 focus:ring-rose-500"
            />

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-surface-100 dark:border-surface-800">
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="px-4 py-2 rounded-xl text-xs font-semibold text-surface-600 dark:text-surface-400 hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteAccount}
                disabled={deleting || deleteConfirmText.trim() !== 'DELETE MY ACCOUNT'}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 transition-colors disabled:opacity-40"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {deleting ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
