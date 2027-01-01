import { useState, useEffect, useCallback } from 'react';
import { opportunitiesAPI } from '../api';
import PageHeader from '../components/layout/PageHeader';
import Card, { CardContent } from '../components/ui/Card';
import Button from '../components/ui/Button';
import Badge from '../components/ui/Badge';
import Modal from '../components/ui/Modal';
import toast from 'react-hot-toast';
import {
  Plus,
  RefreshCw,
  Upload,
  CheckCircle2,
  AlertTriangle,
  CopyCheck,
  ShieldCheck,
} from 'lucide-react';

const STATUS_BADGE = {
  connected: 'success',
  healthy: 'success',
  syncing: 'info',
  pending_authorization: 'warning',
  partner_approval_required: 'warning',
  partner_access_required: 'warning',
  not_configured: 'warning',
  temporarily_unavailable: 'error',
  degraded: 'warning',
  error: 'error',
  disabled: 'neutral',
  completed: 'success',
  partial: 'warning',
  failed: 'error',
  rate_limited: 'warning',
  skipped_locked: 'neutral',
};

export default function AdminOpportunitiesPage() {
  const [tab, setTab] = useState('sources');
  const [loading, setLoading] = useState(true);

  const [sources, setSources] = useState([]);
  const [logs, setLogs] = useState([]);
  const [duplicates, setDuplicates] = useState([]);
  const [listings, setListings] = useState([]);

  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [sourceForm, setSourceForm] = useState({
    name: '',
    providerKey: '',
    providerPlatform: 'Greenhouse',
    adapterType: 'greenhouse',
    endpointUrl: '',
    boardToken: '',
    siteName: '',
    jobBoardName: '',
    companyDisplayName: '',
    countryCode: 'in',
    regionalHost: 'in.jooble.org',
    searchKeywords: 'software developer intern',
    searchLocation: 'India',
    categoryTag: '',
    appIdEnvKeyName: '',
    licenseReference: 'Employer public job board API authorized for candidate discovery',
    allowedToFetch: true,
    allowedToStore: true,
    allowedToDisplay: true,
    authEnvKeyName: '',
    autoSyncEnabled: true,
    pollIntervalMinutes: 360,
    rateLimitPerHour: 30,
    dailyQuotaLimit: 100,
  });

  const [configSourceModal, setConfigSourceModal] = useState({ open: false, source: null });

  const [importOpen, setImportOpen] = useState(false);
  const [importSourceName, setImportSourceName] = useState('Institutional Partner Feed');
  const [importJsonText, setImportJsonText] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [sRes, lRes, dRes, listRes] = await Promise.all([
        opportunitiesAPI.listAdminSources(),
        opportunitiesAPI.listSyncLogs(),
        opportunitiesAPI.listDuplicates(),
        opportunitiesAPI.listAdminListings({ limit: 30 }),
      ]);
      setSources(sRes.data?.data?.sources || []);
      setLogs(lRes.data?.data?.logs || []);
      setDuplicates(dRes.data?.data?.duplicates || []);
      setListings(listRes.data?.data?.items || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Opportunity Hub admin controls.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadAll();
    }, 0);
    return () => clearTimeout(timer);
  }, [loadAll]);

  const handleCreateSource = async (e) => {
    e.preventDefault();
    try {
      await opportunitiesAPI.createAdminSource({
        name: sourceForm.name,
        providerKey: sourceForm.providerKey,
        providerPlatform: sourceForm.providerPlatform,
        adapterType: sourceForm.adapterType,
        endpointUrl: sourceForm.endpointUrl,
        authEnvKeyName: sourceForm.authEnvKeyName,
        autoSyncEnabled: Boolean(sourceForm.autoSyncEnabled),
        pollIntervalMinutes: Number(sourceForm.pollIntervalMinutes) || 360,
        rateLimitPerHour: Number(sourceForm.rateLimitPerHour) || 30,
        dailyQuotaLimit: Number(sourceForm.dailyQuotaLimit) || 100,
        providerConfig: {
          boardSlug: sourceForm.boardToken,
          siteName: sourceForm.siteName,
          jobBoardName: sourceForm.jobBoardName,
          companyDisplayName: sourceForm.companyDisplayName,
          countryCode: sourceForm.countryCode,
          regionalHost: sourceForm.regionalHost,
          searchKeywords: sourceForm.searchKeywords,
          searchLocation: sourceForm.searchLocation,
          categoryTag: sourceForm.categoryTag,
          appIdEnvKeyName: sourceForm.appIdEnvKeyName,
        },
        dataUsagePermissions: {
          allowedToFetch: sourceForm.allowedToFetch,
          allowedToStore: sourceForm.allowedToStore,
          allowedToDisplay: sourceForm.allowedToDisplay,
          licenseReference: sourceForm.licenseReference,
        },
      });
      toast.success('External connector registered cleanly.');
      setAddSourceOpen(false);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Unable to register source connector.');
    }
  };

  const handleToggleSourceEnabled = async (src) => {
    try {
      await opportunitiesAPI.updateAdminSource(src._id, { enabled: !src.enabled });
      toast.success(`${src.name} ${src.enabled ? 'disabled' : 'enabled'}.`);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to update source state.');
    }
  };

  const handleUpdateSourceConfig = async (e) => {
    e.preventDefault();
    const s = configSourceModal.source;
    if (!s) return;
    try {
      await opportunitiesAPI.updateAdminSource(s._id, {
        endpointUrl: s.endpointUrlDraft,
        autoSyncEnabled: Boolean(s.autoSyncEnabled),
        pollIntervalMinutes: Number(s.pollIntervalMinutes) || 360,
        dailyQuotaLimit: Number(s.dailyQuotaLimit) || 100,
        authEnvKeyName: s.authEnvKeyName,
        approvalStatus: s.approvalStatus,
        providerConfig: s.providerConfig,
        dataUsagePermissions: s.dataUsagePermissions,
      });
      toast.success('Connector settings and data permissions updated.');
      setConfigSourceModal({ open: false, source: null });
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to save connector configuration.');
    }
  };

  const handleTestConnection = async (sourceId) => {
    try {
      const res = await opportunitiesAPI.testAdminSource(sourceId);
      const data = res.data?.data;
      if (data?.passed) {
        toast.success(data.reason || 'Connection test passed.');
      } else {
        toast.error(data?.reason || 'Connection test failed.');
      }
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Connection test error.');
    }
  };

  const handleTriggerSync = async (sourceId) => {
    try {
      const res = await opportunitiesAPI.triggerAdminSync(sourceId);
      const log = res.data?.data?.syncLog;
      toast.success(`Sync completed with status: ${log?.status || 'done'}`);
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Synchronization failed.');
    }
  };

  const handleImportJson = async (e) => {
    e.preventDefault();
    try {
      const parsed = JSON.parse(importJsonText);
      const records = Array.isArray(parsed) ? parsed : parsed.items || parsed.opportunities || [];
      await opportunitiesAPI.importApprovedFeed({ sourceName: importSourceName, records });
      toast.success('Approved partner feed imported safely.');
      setImportOpen(false);
      setImportJsonText('');
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || err.message || 'Invalid JSON feed payload.');
    }
  };

  const handleResolveDuplicate = async (oppId, resolution) => {
    try {
      await opportunitiesAPI.resolveDuplicate(oppId, resolution);
      toast.success('Duplicate resolution applied.');
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not resolve duplicate.');
    }
  };

  const handleModerateListing = async (oppId, updates) => {
    try {
      await opportunitiesAPI.updateListingGovernance(oppId, updates);
      toast.success('Listing governance updated.');
      await loadAll();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Moderation update failed.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Opportunity Hub Administration"
        subtitle="Manage authorized external source connectors, inspect sync logs, review cross-source duplicates, and govern active listings."
        actions={
          <div className="flex items-center gap-2 flex-wrap">
            <Button variant="outline" size="sm" icon={Upload} onClick={() => setImportOpen(true)}>
              Approved JSON Import
            </Button>
            <Button variant="primary" size="sm" icon={Plus} onClick={() => setAddSourceOpen(true)}>
              Add External Source
            </Button>
            <Button variant="secondary" size="sm" icon={RefreshCw} onClick={loadAll} loading={loading}>
              Refresh
            </Button>
          </div>
        }
      />

      <div className="flex items-center gap-2 border-b border-[var(--border-color)] overflow-x-auto">
        {[
          { key: 'sources', label: `Sources (${sources.length})` },
          { key: 'logs', label: `Sync History (${logs.length})` },
          { key: 'duplicates', label: `Duplicates (${duplicates.length})` },
          { key: 'listings', label: `All Listings (${listings.length})` },
        ].map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`px-4 py-2.5 text-xs font-medium border-b-2 whitespace-nowrap ${
              tab === t.key
                ? 'border-[var(--accent-primary)] text-[var(--accent-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'sources' && (
        <div className="space-y-4">
          <Card>
            <CardContent className="p-4 text-xs text-[var(--text-secondary)]">
              <strong className="text-[var(--text-primary)]">Credential Policy:</strong> API tokens are referenced strictly by environment variable name (e.g., <code>PARTNER_JOBS_API_KEY</code>) and never stored in MongoDB or sent to frontend clients. Unconfigured connectors remain transparently marked <code>unconfigured</code>.
            </CardContent>
          </Card>

          {sources.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-[var(--text-secondary)]">
                No external opportunity connectors are configured yet. Internal MaVi recruiter opportunities remain active.
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sources.map((src) => (
                <Card key={src._id}>
                  <CardContent className="p-4 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-semibold text-[var(--text-primary)]">{src.name}</h3>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          Platform: {src.providerPlatform || src.name} · Adapter: {src.adapterType} · Mode: {src.integrationMode}
                        </p>
                      </div>
                      <Badge variant={STATUS_BADGE[src.connectionStatus] || 'neutral'} size="sm">
                        {src.registryStatus || src.connectionStatusLabel || src.connectionStatus}
                      </Badge>
                    </div>
                    <p className="text-[var(--text-secondary)]">{src.configurationStatusReason}</p>
                    <div className="grid grid-cols-2 gap-2 text-[11px] text-[var(--text-muted)]">
                      <span>Auth Status: {src.approvalStatus}</span>
                      <span>Config: {src.apiConfigurationStatus}</span>
                      <span>
                        Identifier:{' '}
                        {src.providerConfig?.boardSlug ||
                          src.providerConfig?.siteName ||
                          src.providerConfig?.jobBoardName ||
                          src.authEnvKeyName ||
                          'Manual Link / Partner Gated'}
                      </span>
                      <span>Quota Today: {src.requestsToday || 0} / {src.dailyQuotaLimit || 100}</span>
                      <span>Auto-Sync: {src.autoSyncEnabled ? `Every ${src.pollIntervalMinutes}m` : 'Manual Only'}</span>
                      <span>
                        Next Sync:{' '}
                        {src.nextScheduledSyncAt ? new Date(src.nextScheduledSyncAt).toLocaleString() : 'Not scheduled'}
                      </span>
                      <span>
                        Last Success:{' '}
                        {src.lastSuccessAt ? new Date(src.lastSuccessAt).toLocaleDateString() : 'Never synced'}
                      </span>
                      <span>Last Test: {src.lastTestStatus || 'Untested'}</span>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] px-2.5 py-1.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-color)] text-[var(--text-secondary)]">
                      <span>Imported: <strong>{src.stats?.totalFetched || 0}</strong></span>
                      <span>· New: <strong>{src.stats?.totalCreated || 0}</strong></span>
                      <span>· Updated: <strong>{src.stats?.totalUpdated || 0}</strong></span>
                      <span>· Expired: <strong>{src.stats?.totalExpired || 0}</strong></span>
                      <span>· Active: <strong>{src.stats?.totalActive || 0}</strong></span>
                    </div>
                    {src.dataUsagePermissions?.licenseReference && (
                      <p className="text-[11px] text-[var(--text-muted)] truncate">
                        License/Terms: {src.dataUsagePermissions.licenseReference}
                      </p>
                    )}
                    {src.lastError && (
                      <p className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-50/50 dark:bg-amber-950/20 p-2 rounded border border-amber-200 dark:border-amber-800/40">
                        Last Notice/Error: {src.lastError}
                      </p>
                    )}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-color)] flex-wrap">
                      <div className="flex items-center gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => handleToggleSourceEnabled(src)}>
                          {src.enabled ? 'Disable' : 'Enable'}
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setConfigSourceModal({
                              open: true,
                              source: {
                                ...src,
                                endpointUrlDraft: '',
                                providerConfig: { ...(src.providerConfig || {}) },
                                dataUsagePermissions: { ...(src.dataUsagePermissions || {}) },
                              },
                            })
                          }
                        >
                          Configure
                        </Button>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Button variant="outline" size="sm" onClick={() => handleTestConnection(src._id)}>
                          Test Connection
                        </Button>
                        <Button variant="secondary" size="sm" icon={RefreshCw} onClick={() => handleTriggerSync(src._id)}>
                          Run Sync Now
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'logs' && (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-[var(--surface-subtle)] border-b border-[var(--border-color)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-3 font-medium">Source</th>
                  <th className="px-4 py-3 font-medium">Trigger</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Fetched / Created / Updated</th>
                  <th className="px-4 py-3 font-medium">Dups / Unavail / Errs</th>
                  <th className="px-4 py-3 font-medium">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-color)]">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-[var(--text-muted)]">
                      No synchronization runs recorded yet.
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l._id}>
                      <td className="px-4 py-3 font-medium">{l.sourceName}</td>
                      <td className="px-4 py-3 capitalize">{l.triggerType}</td>
                      <td className="px-4 py-3">
                        <Badge variant={STATUS_BADGE[l.status] || 'neutral'} size="sm">
                          {l.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3">
                        {l.fetchedCount} / {l.createdCount} / {l.updatedCount}
                      </td>
                      <td className="px-4 py-3">
                        {l.duplicateSkippedCount} / {l.unavailableCount} / {l.errors?.length || 0}
                      </td>
                      <td className="px-4 py-3 text-[var(--text-muted)]">
                        {new Date(l.startedAt).toLocaleString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}

      {tab === 'duplicates' && (
        <div className="space-y-3">
          {duplicates.length === 0 ? (
            <Card>
              <CardContent className="p-8 text-center text-xs text-[var(--text-secondary)]">
                <CopyCheck className="w-7 h-7 text-emerald-500 mx-auto mb-2" />
                No suspected cross-source duplicates pending review.
              </CardContent>
            </Card>
          ) : (
            duplicates.map((d) => (
              <Card key={d._id}>
                <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <AlertTriangle className="w-4 h-4 text-amber-500" />
                      <span className="font-semibold text-[var(--text-primary)]">{d.title}</span>
                      <Badge variant="warning" size="sm">
                        Suspected Duplicate
                      </Badge>
                    </div>
                    <p className="text-[var(--text-secondary)]">
                      {d.companyName} · Source: {d.sourceName}
                    </p>
                    {d.duplicateClusterId && (
                      <p className="text-[11px] text-[var(--text-muted)] mt-1">
                        Primary match: {d.duplicateClusterId.title} ({d.duplicateClusterId.sourceName})
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleResolveDuplicate(d._id, 'confirm_distinct')}
                    >
                      Confirm Distinct
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleResolveDuplicate(d._id, 'merge_into_primary')}
                    >
                      Merge Attribution
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {tab === 'listings' && (
        <div className="space-y-3">
          {listings.map((item) => (
            <Card key={item._id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant={item.sourceCategory === 'internal' ? 'primary' : 'info'} size="sm">
                      {item.sourceCategory}
                    </Badge>
                    <Badge variant={item.status === 'active' ? 'success' : 'neutral'} size="sm">
                      {item.status}
                    </Badge>
                    <Badge variant={item.verificationStatus === 'verified' ? 'success' : 'warning'} size="sm">
                      {item.verificationStatus}
                    </Badge>
                  </div>
                  <p className="font-semibold text-[var(--text-primary)]">
                    {item.title} — {item.companyName}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {item.verificationStatus !== 'verified' && (
                    <Button
                      variant="primary"
                      size="sm"
                      icon={ShieldCheck}
                      onClick={() =>
                        handleModerateListing(item._id, { status: 'active', verificationStatus: 'verified' })
                      }
                    >
                      Verify & Activate
                    </Button>
                  )}
                  {item.status === 'active' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleModerateListing(item._id, { status: 'unavailable' })}
                    >
                      Mark Unavailable
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      size="sm"
                      icon={CheckCircle2}
                      onClick={() => handleModerateListing(item._id, { status: 'active' })}
                    >
                      Reactivate
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Register External Source Modal */}
      <Modal
        isOpen={addSourceOpen}
        onClose={() => setAddSourceOpen(false)}
        title="Register Authorized External Connector"
        size="xl"
      >
        <form onSubmit={handleCreateSource} className="space-y-3 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-medium mb-1">Provider Integration Type</label>
              <select
                value={sourceForm.adapterType}
                onChange={(e) => {
                  const type = e.target.value;
                  const platformMap = {
                    greenhouse: 'Greenhouse',
                    lever: 'Lever',
                    ashby: 'Ashby',
                    jooble: 'Jooble',
                    adzuna: 'Adzuna',
                    official_api: 'Official API',
                    partner_feed: 'Partner Feed',
                    rss_feed: 'RSS Feed',
                    linkedin_partner: 'LinkedIn',
                    unstop_partner: 'Unstop',
                  };
                  setSourceForm((p) => ({
                    ...p,
                    adapterType: type,
                    providerPlatform: platformMap[type] || p.providerPlatform,
                    authEnvKeyName: type === 'jooble' ? 'JOOBLE_API_KEY' : type === 'adzuna' ? 'ADZUNA_API_KEY' : p.authEnvKeyName,
                    appIdEnvKeyName: type === 'adzuna' ? 'ADZUNA_APP_ID' : p.appIdEnvKeyName,
                    allowedToFetch: !['linkedin_partner', 'unstop_partner'].includes(type),
                    allowedToStore: !['linkedin_partner', 'unstop_partner'].includes(type),
                    allowedToDisplay: !['linkedin_partner', 'unstop_partner'].includes(type),
                  }));
                }}
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              >
                <option value="greenhouse">Greenhouse Public Job Board API (v1)</option>
                <option value="lever">Lever Public Postings API (v0)</option>
                <option value="ashby">Ashby Public Job Board API</option>
                <option value="jooble">Jooble Regional REST API</option>
                <option value="adzuna">Adzuna Search API (v1)</option>
                <option value="official_api">Official JSON API</option>
                <option value="partner_feed">Authorized Partner JSON Feed</option>
                <option value="rss_feed">Permitted RSS / Atom Feed</option>
                <option value="linkedin_partner">LinkedIn (Partner Access Required)</option>
                <option value="unstop_partner">Unstop (Partner Access Required)</option>
              </select>
            </div>
            <div>
              <label className="block font-medium mb-1">Display Name *</label>
              <input
                required
                value={sourceForm.name}
                onChange={(e) => setSourceForm((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g., Acme Engineering Greenhouse"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div>
              <label className="block font-medium mb-1">Provider Key (lowercase slug) *</label>
              <input
                required
                pattern="[a-z0-9-_]+"
                value={sourceForm.providerKey}
                onChange={(e) => setSourceForm((p) => ({ ...p, providerKey: e.target.value }))}
                placeholder="e.g., acme-greenhouse"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            {sourceForm.adapterType === 'greenhouse' && (
              <div>
                <label className="block font-medium mb-1">Greenhouse Board Token *</label>
                <input
                  required
                  value={sourceForm.boardToken}
                  onChange={(e) => setSourceForm((p) => ({ ...p, boardToken: e.target.value }))}
                  placeholder="e.g., stripe"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
              </div>
            )}

            {sourceForm.adapterType === 'lever' && (
              <div>
                <label className="block font-medium mb-1">Lever Company Site Name *</label>
                <input
                  required
                  value={sourceForm.siteName}
                  onChange={(e) => setSourceForm((p) => ({ ...p, siteName: e.target.value }))}
                  placeholder="e.g., company-slug"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
              </div>
            )}

            {sourceForm.adapterType === 'ashby' && (
              <div>
                <label className="block font-medium mb-1">Ashby Job Board Name *</label>
                <input
                  required
                  value={sourceForm.jobBoardName}
                  onChange={(e) => setSourceForm((p) => ({ ...p, jobBoardName: e.target.value }))}
                  placeholder="e.g., company-board"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
              </div>
            )}

            <div>
              <label className="block font-medium mb-1">Employer / Organization Display Name</label>
              <input
                value={sourceForm.companyDisplayName}
                onChange={(e) => setSourceForm((p) => ({ ...p, companyDisplayName: e.target.value }))}
                placeholder="e.g., Acme Systems Inc."
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>

            {['jooble', 'adzuna'].includes(sourceForm.adapterType) && (
              <>
                <div>
                  <label className="block font-medium mb-1">
                    {sourceForm.adapterType === 'jooble' ? 'Regional Host (e.g. in.jooble.org)' : 'Country Code (e.g. in, us, gb)'}
                  </label>
                  <input
                    value={sourceForm.adapterType === 'jooble' ? sourceForm.regionalHost : sourceForm.countryCode}
                    onChange={(e) =>
                      setSourceForm((p) =>
                        sourceForm.adapterType === 'jooble'
                          ? { ...p, regionalHost: e.target.value }
                          : { ...p, countryCode: e.target.value }
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                  />
                </div>
                {sourceForm.adapterType === 'adzuna' && (
                  <div>
                    <label className="block font-medium mb-1">Adzuna App ID Env Key Name</label>
                    <input
                      value={sourceForm.appIdEnvKeyName}
                      onChange={(e) => setSourceForm((p) => ({ ...p, appIdEnvKeyName: e.target.value }))}
                      placeholder="ADZUNA_APP_ID"
                      className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                    />
                  </div>
                )}
                <div>
                  <label className="block font-medium mb-1">Default Search Keywords</label>
                  <input
                    value={sourceForm.searchKeywords}
                    onChange={(e) => setSourceForm((p) => ({ ...p, searchKeywords: e.target.value }))}
                    placeholder="software developer intern"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                  />
                </div>
                <div>
                  <label className="block font-medium mb-1">Search Location</label>
                  <input
                    value={sourceForm.searchLocation}
                    onChange={(e) => setSourceForm((p) => ({ ...p, searchLocation: e.target.value }))}
                    placeholder="India"
                    className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                  />
                </div>
              </>
            )}

            {!['greenhouse', 'lever', 'ashby'].includes(sourceForm.adapterType) && (
              <div>
                <label className="block font-medium mb-1">Server Env Key Name (Never paste raw secret!)</label>
                <input
                  value={sourceForm.authEnvKeyName}
                  onChange={(e) => setSourceForm((p) => ({ ...p, authEnvKeyName: e.target.value }))}
                  placeholder="e.g., PARTNER_JOBS_API_KEY"
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
              </div>
            )}
          </div>

          {!['greenhouse', 'lever', 'ashby', 'jooble', 'adzuna'].includes(sourceForm.adapterType) && (
            <div>
              <label className="block font-medium mb-1">Authorized HTTPS Endpoint URL</label>
              <input
                type="url"
                value={sourceForm.endpointUrl}
                onChange={(e) => setSourceForm((p) => ({ ...p, endpointUrl: e.target.value }))}
                placeholder="https://api.partner.example.com/v1/opportunities"
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
          )}

          <div className="p-3 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-color)] space-y-2">
            <span className="font-semibold block text-[var(--text-primary)]">Data Usage & Redistribution Permissions</span>
            <div className="flex flex-wrap gap-4">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={sourceForm.allowedToFetch}
                  onChange={(e) => setSourceForm((p) => ({ ...p, allowedToFetch: e.target.checked }))}
                />
                <span>Allowed to Retrieve</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={sourceForm.allowedToStore}
                  onChange={(e) => setSourceForm((p) => ({ ...p, allowedToStore: e.target.checked }))}
                />
                <span>Allowed to Store Cache</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={sourceForm.allowedToDisplay}
                  onChange={(e) => setSourceForm((p) => ({ ...p, allowedToDisplay: e.target.checked }))}
                />
                <span>Allowed to Display with Attribution</span>
              </label>
            </div>
            <input
              value={sourceForm.licenseReference}
              onChange={(e) => setSourceForm((p) => ({ ...p, licenseReference: e.target.value }))}
              placeholder="Permission / License Reference (e.g., Official Public Board API Terms)"
              className="w-full px-3 py-1.5 rounded border border-[var(--border-color)] bg-[var(--surface-bg)]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="ghost" size="sm" onClick={() => setAddSourceOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Save Connector
            </Button>
          </div>
        </form>
      </Modal>

      {/* Configure Existing Connector Modal */}
      <Modal
        isOpen={configSourceModal.open}
        onClose={() => setConfigSourceModal({ open: false, source: null })}
        title={`Configure ${configSourceModal.source?.name || 'Source'}`}
        size="lg"
      >
        {configSourceModal.source && (
          <form onSubmit={handleUpdateSourceConfig} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-medium mb-1">Authorization Status</label>
                <select
                  value={configSourceModal.source.approvalStatus}
                  onChange={(e) =>
                    setConfigSourceModal((prev) => ({
                      ...prev,
                      source: { ...prev.source, approvalStatus: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                >
                  <option value="approved">Approved</option>
                  <option value="pending_authorization">Pending Authorization</option>
                  <option value="partner_approval_required">Partner Approval Required</option>
                  <option value="revoked">Revoked</option>
                </select>
              </div>
              <div>
                <label className="block font-medium mb-1">Sync Frequency (minutes)</label>
                <input
                  type="number"
                  min={15}
                  max={10080}
                  value={configSourceModal.source.pollIntervalMinutes}
                  onChange={(e) =>
                    setConfigSourceModal((prev) => ({
                      ...prev,
                      source: { ...prev.source, pollIntervalMinutes: e.target.value },
                    }))
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
                />
              </div>
            </div>
            <div>
              <label className="block font-medium mb-1">License / Agreement Reference</label>
              <input
                value={configSourceModal.source.dataUsagePermissions?.licenseReference || ''}
                onChange={(e) =>
                  setConfigSourceModal((prev) => ({
                    ...prev,
                    source: {
                      ...prev.source,
                      dataUsagePermissions: {
                        ...prev.source.dataUsagePermissions,
                        licenseReference: e.target.value,
                      },
                    },
                  }))
                }
                className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
              />
            </div>
            <div className="flex flex-wrap gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(configSourceModal.source.dataUsagePermissions?.allowedToFetch)}
                  onChange={(e) =>
                    setConfigSourceModal((prev) => ({
                      ...prev,
                      source: {
                        ...prev.source,
                        dataUsagePermissions: {
                          ...prev.source.dataUsagePermissions,
                          allowedToFetch: e.target.checked,
                        },
                      },
                    }))
                  }
                />
                <span>Allowed to Fetch</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(configSourceModal.source.dataUsagePermissions?.allowedToDisplay)}
                  onChange={(e) =>
                    setConfigSourceModal((prev) => ({
                      ...prev,
                      source: {
                        ...prev.source,
                        dataUsagePermissions: {
                          ...prev.source.dataUsagePermissions,
                          allowedToDisplay: e.target.checked,
                        },
                      },
                    }))
                  }
                />
                <span>Allowed to Display</span>
              </label>
              <label className="inline-flex items-center gap-1.5">
                <input
                  type="checkbox"
                  checked={Boolean(configSourceModal.source.autoSyncEnabled)}
                  onChange={(e) =>
                    setConfigSourceModal((prev) => ({
                      ...prev,
                      source: { ...prev.source, autoSyncEnabled: e.target.checked },
                    }))
                  }
                />
                <span>Scheduled Auto-Sync Enabled</span>
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="ghost" size="sm" onClick={() => setConfigSourceModal({ open: false, source: null })}>
                Cancel
              </Button>
              <Button variant="primary" size="sm" type="submit">
                Save Configuration
              </Button>
            </div>
          </form>
        )}
      </Modal>

      {/* Approved JSON Import Modal */}
      <Modal
        isOpen={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Approved Partner JSON Feed"
        size="xl"
      >
        <form onSubmit={handleImportJson} className="space-y-3 text-xs">
          <div>
            <label className="block font-medium mb-1">Source Attribution Name</label>
            <input
              required
              value={importSourceName}
              onChange={(e) => setImportSourceName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)]"
            />
          </div>
          <div>
            <label className="block font-medium mb-1">JSON Array of Authorized Listings</label>
            <textarea
              required
              rows={8}
              value={importJsonText}
              onChange={(e) => setImportJsonText(e.target.value)}
              placeholder='[{"externalId": "ext-101", "title": "Backend Intern", "companyName": "Acme Partner", "description": "...", "url": "https://partner.example.com/jobs/101", "skills": ["Node.js", "SQL"]}]'
              className="w-full px-3 py-2 rounded-lg border border-[var(--border-color)] bg-[var(--surface-bg)] font-mono text-[11px]"
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" size="sm" onClick={() => setImportOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" size="sm" type="submit">
              Import & Normalize Records
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
