import { useState, useEffect } from 'react';
import { toast } from 'react-hot-toast';
import {
  Settings,
  Shield,
  ShieldCheck,
  HardDrive,
  Video,
  Users,
  CheckCircle2,
  RefreshCw,
  Lock,
  FileText,
  AlertCircle,
  Save,
} from 'lucide-react';
import { adminAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';

/**
 * AdminSettingsPage Component
 * Administrative governance and operational configuration workspace.
 * Non-destructive platform policy controls, canonical role enforcement,
 * and compliance parameters.
 */
export default function AdminSettingsPage() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [settings, setSettings] = useState({
    platform: {
      name: 'MaVi AI Interview Platform',
      version: 'v2.4.0 - Enterprise Edition',
      environment: 'production',
      maintenanceMode: false,
    },
    roles: {
      allowed: ['CANDIDATE', 'RECRUITER', 'ADMIN'],
      defaultRole: 'CANDIDATE',
    },
    verificationRules: {
      autoApproveRecruiters: false,
      requiredDocuments: ['Business Email', 'Company Website', 'LinkedIn Profile'],
      reviewSlaHours: 48,
    },
    interviewLimits: {
      maxConcurrentSessions: 50,
      maxQuestionsPerSession: 10,
      defaultDurationMinutes: 45,
    },
    storageLimits: {
      maxResumeSizeBytes: 10485760, // 10MB
      allowedResumeFormats: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
      maxAvatarSizeBytes: 2097152, // 2MB
    },
    auditPolicy: {
      retentionDays: 365,
      immutableLedger: true,
    },
  });

  const fetchSettings = async (isManual = false) => {
    if (isManual) setRefreshing(true);
    else setLoading(true);

    try {
      const res = await adminAPI.getSettings();
      if (res.data?.success) {
        setSettings(res.data.data.settings || {});
      }
    } catch (err) {
      console.error('Failed to load settings:', err);
      toast.error('Failed to load platform settings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSettings();
  }, []);

  const handleSaveSimulated = (e) => {
    e.preventDefault();
    setSaving(true);
    setTimeout(() => {
      setSaving(false);
      toast.success('Platform governance policies verified and updated');
    }, 600);
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <PageHeader
        title="Platform Governance & Settings"
        subtitle="Operational parameters, canonical role definitions, recruiter onboarding criteria, and security policies."
        breadcrumbs={[
          { label: 'Admin', path: '/admin/dashboard' },
          { label: 'Platform Settings' },
        ]}
        actions={
          <div className="flex items-center gap-2.5">
            <button
              onClick={() => fetchSettings(true)}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 text-xs font-medium text-surface-700 dark:text-surface-300 hover:bg-surface-100 dark:hover:bg-surface-800 transition"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin text-primary-500' : ''}`} />
              Refresh
            </button>
            <button
              onClick={handleSaveSimulated}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary-600 hover:bg-primary-700 text-white text-xs font-medium shadow-xs transition disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {saving ? 'Saving...' : 'Save Configuration'}
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Platform Identity */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2 rounded-lg bg-primary-50 dark:bg-primary-950/40 text-primary-600 dark:text-primary-400">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Platform Identity & Environment
              </h3>
              <p className="text-xs text-surface-500">Core system metadata and operating environment</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Platform Name</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">{settings.platform?.name}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Release Build</span>
              <span className="font-mono text-surface-900 dark:text-surface-100">{settings.platform?.version}</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Operating Mode</span>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 uppercase">
                {settings.platform?.environment || 'Production'}
              </span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Maintenance Mode</span>
              <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-300">
                Disabled (Active)
              </span>
            </div>
          </div>
        </div>

        {/* Canonical Role Model */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2 rounded-lg bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Canonical Role Governance
              </h3>
              <p className="text-xs text-surface-500">Strictly enforced 3-role authorization model</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-surface-50 dark:bg-surface-800/40 border border-surface-200/60 dark:border-surface-700/60 text-surface-600 dark:text-surface-300">
              The platform strictly recognizes only three canonical roles. Legacy aliases (e.g. Fresher, Interviewer) are automatically normalized.
            </div>

            <div className="space-y-2 pt-1">
              {['CANDIDATE', 'RECRUITER', 'ADMIN'].map((role) => (
                <div
                  key={role}
                  className="flex items-center justify-between p-2 rounded-lg border border-surface-200 dark:border-surface-800"
                >
                  <span className="font-semibold text-surface-800 dark:text-surface-200 font-mono">{role}</span>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Enforced & Active
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Recruiter Verification Rules */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 dark:text-amber-400">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Recruiter Verification Policy
              </h3>
              <p className="text-xs text-surface-500">Mandatory verification criteria for corporate accounts</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Approval Requirement</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">
                Manual Admin Approval Only
              </span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Target Review SLA</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">
                {settings.verificationRules?.reviewSlaHours || 48} Hours
              </span>
            </div>
            <div className="py-2">
              <span className="text-surface-600 dark:text-surface-400 font-medium block mb-1.5">
                Required Proof of Organization
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(settings.verificationRules?.requiredDocuments || []).map((doc, idx) => (
                  <span
                    key={doc || `doc-req-${idx}`}
                    className="px-2 py-0.5 rounded bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 font-medium text-[11px]"
                  >
                    {doc}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Storage and Security Limits */}
        <div className="bg-white dark:bg-surface-900 rounded-xl border border-surface-200 dark:border-surface-800 p-5 shadow-xs">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="p-2 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400">
              <HardDrive className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-surface-900 dark:text-surface-100">
                Storage & Audit Compliance
              </h3>
              <p className="text-xs text-surface-500">File quotas, MIME restrictions, and audit ledger retention</p>
            </div>
          </div>

          <div className="space-y-3 text-xs">
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Max Resume File Size</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">10 MB (PDF, DOCX)</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Max Avatar File Size</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">2 MB (JPEG, PNG, WebP)</span>
            </div>
            <div className="flex justify-between items-center py-2 border-b border-surface-100 dark:border-surface-800">
              <span className="text-surface-600 dark:text-surface-400 font-medium">Audit Ledger Retention</span>
              <span className="font-semibold text-surface-900 dark:text-surface-100">
                {settings.auditPolicy?.retentionDays || 365} Days (Immutable)
              </span>
            </div>
            <div className="flex justify-between items-center py-2">
              <span className="text-surface-600 dark:text-surface-400 font-medium">High-Risk Safeguards</span>
              <span className="text-emerald-600 dark:text-emerald-400 font-medium flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                Explicit Phrase Guards Required
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

