"use client";

import { useState, useEffect, useCallback } from "react";
import { Card, Button, Input, Modal, CardSkeleton, Toggle, ConfirmModal } from "@/shared/components";
import { useCopyToClipboard } from "@/shared/hooks/useCopyToClipboard";
import useSettingsStore from "@/store/settingsStore";

export default function EndpointPageClient() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showAddModal, setShowAddModal] = useState(false);
  const [newKeyName, setNewKeyName] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createdKey, setCreatedKey] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [requireApiKey, setRequireApiKey] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [pendingKeys, setPendingKeys] = useState(new Set());
  const [visibleKeys, setVisibleKeys] = useState(new Set());
  const [baseUrl, setBaseUrl] = useState("/v1");
  const [isRemoteHost, setIsRemoteHost] = useState(false);
  const { copied, copy } = useCopyToClipboard();

  const fetchKeys = useCallback(async () => {
    const res = await fetch("/api/keys");
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Failed to load API keys. Please try again.");
    setKeys(data.keys || []);
    return data.keys || [];
  }, []);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [keysResult, settingsResult] = await Promise.allSettled([
          fetchKeys(),
          useSettingsStore.getState().fetchSettings(),
        ]);
        if (cancelled) return;
        setBaseUrl(`${window.location.origin}/v1`);
        setIsRemoteHost(!["localhost", "127.0.0.1", "[::1]", "::1"].includes(window.location.hostname));
        const settings = settingsResult.status === "fulfilled" ? settingsResult.value : null;
        if (settings) {
          setRequireApiKey(settings.requireApiKey || false);
          setSettingsLoaded(true);
        } else {
          setError("Unable to load authentication settings. Refresh the page to try again.");
        }
        if (keysResult.status === "rejected") throw keysResult.reason;
        // Preserve first-run provisioning, but never create a key after a failed read.
        if (keysResult.value.length === 0) {
          const res = await fetch("/api/keys", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name: "Default Key" }),
          });
          if (!res.ok) throw new Error("Unable to create the default API key. You can create one below.");
          await fetchKeys();
        }
      } catch (err) {
        if (!cancelled) setError(err.message || "Failed to load API keys.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => { cancelled = true; };
  }, [fetchKeys]);

  const handleRequireApiKey = async (value) => {
    setSavingSettings(true);
    setError("");
    try {
      const updated = await useSettingsStore.getState().patchSettings({ requireApiKey: value });
      if (!updated) throw new Error("Unable to update authentication. Please try again.");
      setRequireApiKey(value);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingSettings(false);
    }
  };

  const handleCreateKey = async (event) => {
    event.preventDefault();
    if (!newKeyName.trim() || creating) return;
    setCreating(true);
    setCreateError("");
    try {
      const res = await fetch("/api/keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newKeyName.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to create API key.");
      setCreatedKey(data.key);
      setNewKeyName("");
      setShowAddModal(false);
      await fetchKeys();
    } catch (err) {
      if (showAddModal) setCreateError(err.message);
      setError(err.message);
    } finally {
      setCreating(false);
    }
  };

  const updateKey = async (id, patch) => {
    setPendingKeys((prev) => new Set(prev).add(id));
    setError("");
    try {
      const res = await fetch(`/api/keys/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update API key.");
      setKeys((prev) => prev.map((key) => key.id === id ? { ...key, ...patch, ...data.key } : key));
    } catch (err) {
      setError(err.message);
    } finally {
      setPendingKeys((prev) => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    }
  };

  const handleDeleteKey = (key) => {
    setConfirmState({
      title: "Delete API Key",
      message: `Delete API key "${key.name}"?\n\nApplications using this key will lose access. This cannot be undone.`,
      onConfirm: async () => {
        setConfirmState(null);
        setPendingKeys((prev) => new Set(prev).add(key.id));
        setError("");
        try {
          const res = await fetch(`/api/keys/${key.id}`, { method: "DELETE" });
          if (!res.ok) throw new Error("Unable to delete API key. Please try again.");
          setKeys((prev) => prev.filter((item) => item.id !== key.id));
          setVisibleKeys((prev) => {
            const next = new Set(prev);
            next.delete(key.id);
            return next;
          });
        } catch (err) {
          setError(err.message);
        } finally {
          setPendingKeys((prev) => {
            const next = new Set(prev);
            next.delete(key.id);
            return next;
          });
        }
      },
    });
  };

  const toggleKeyVisibility = (keyId) => {
    setVisibleKeys((prev) => {
      const next = new Set(prev);
      if (next.has(keyId)) next.delete(keyId);
      else next.add(keyId);
      return next;
    });
  };

  const maskKey = (key) => {
    if (!key || key.length <= 10) return "••••••••••••";
    return `${key.slice(0, 6)}${"•".repeat(16)}${key.slice(-4)}`;
  };

  const openCreateModal = () => {
    setCreateError("");
    setShowAddModal(true);
  };

  const closeCreateModal = () => {
    if (creating) return;
    setShowAddModal(false);
    setNewKeyName("");
    setCreateError("");
  };

  const activeKeys = keys.filter((key) => key.isActive !== false).length;
  const restrictedKeys = keys.filter((key) => key.access?.restricted).length;

  if (loading) {
    return <div className="flex min-w-0 flex-col gap-5"><CardSkeleton /><CardSkeleton /><CardSkeleton /></div>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-5 px-1 sm:px-0">
      <Card className="overflow-hidden bg-gradient-to-br from-surface via-surface to-primary/5">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="mb-2 flex items-center gap-2 text-xs text-text-muted">
              <span className="material-symbols-outlined text-[16px] text-primary">api</span>
              Developer access
            </div>
            <h2 className="text-xl font-semibold text-text-main">One endpoint. All your models.</h2>
            <p className="mt-1 text-sm leading-6 text-text-muted">
              Connect your apps to Orbit Router and control access with dedicated API keys.
            </p>
          </div>
          <Button icon="add" onClick={openCreateModal} className="w-full lg:w-auto">Create API key</Button>
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-3">
        {[
          { icon: "vpn_key", label: "Active keys", value: activeKeys, detail: `${keys.length} total`, tone: "bg-primary/10 text-primary" },
          { icon: "shield", label: "Authentication", value: settingsLoaded ? (requireApiKey ? "Required" : "Optional") : "Unavailable", detail: settingsLoaded ? (requireApiKey ? "Valid key needed" : "Keyless requests allowed") : "Settings could not be loaded", tone: requireApiKey ? "bg-success/10 text-success" : "bg-warning/10 text-warning" },
          { icon: "admin_panel_settings", label: "Restricted keys", value: restrictedKeys, detail: "Model-level access", tone: "bg-primary/10 text-primary" },
        ].map((stat) => (
          <Card key={stat.label} padding="sm">
            <div className="flex items-center gap-3">
              <span className={`flex size-10 shrink-0 items-center justify-center rounded-xl ${stat.tone}`}>
                <span className="material-symbols-outlined text-[20px]">{stat.icon}</span>
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-text-muted">{stat.label}</p>
                <p className="mt-0.5 text-lg font-semibold text-text-main">{stat.value}</p>
              </div>
              <span className="text-right text-[11px] text-text-muted">{stat.detail}</span>
            </div>
          </Card>
        ))}
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/20 bg-danger/5 p-4 text-sm text-danger">
          <span className="material-symbols-outlined shrink-0 text-[20px]">error</span>
          <p className="min-w-0 flex-1">{error}</p>
          <button type="button" onClick={() => setError("")} aria-label="Dismiss error" className="rounded p-0.5 hover:bg-danger/10">
            <span className="material-symbols-outlined text-[18px]">close</span>
          </button>
        </div>
      )}

      <Card padding="none" className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle px-5 py-4">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]">api</span>
            </span>
            <h3 className="font-semibold text-text-main">API endpoint</h3>
          </div>
          <span className="rounded-md border border-border-subtle bg-surface-2/60 px-2.5 py-1 text-[11px] font-medium text-text-muted">OpenAI compatible</span>
        </div>
        <div className="px-5 py-5">
          <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 rounded-xl border border-border-subtle bg-bg/70 px-4 py-3.5">
              <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-[18px] text-text-muted">link</span>
              <code aria-label="API endpoint URL" tabIndex={0} className="min-w-0 select-all break-all font-mono text-sm leading-6 text-text-main focus-visible:rounded focus-visible:outline-2 focus-visible:outline-primary">{baseUrl}</code>
            </div>
            <Button
              variant="secondary"
              icon={copied === "endpoint" ? "check" : "content_copy"}
              onClick={() => copy(baseUrl, "endpoint")}
              className={`h-12 shrink-0 !rounded-xl sm:px-5 ${copied === "endpoint" ? "!border-success/25 !bg-success/10 !text-success" : ""}`}
            >
              {copied === "endpoint" ? "Copied!" : "Copy endpoint"}
            </Button>
          </div>
        </div>
      </Card>

      <Card id="require-api-key" padding="none" className="overflow-hidden">
        <div className="flex flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary/10 text-primary">
              <span className="material-symbols-outlined text-[20px]">vpn_key</span>
            </span>
            <div>
              <h3 className="font-semibold text-text-main">API Keys <span className="ml-1 text-xs font-normal text-text-muted">{keys.length}</span></h3>
              <p className="mt-0.5 text-xs text-text-muted">Separate credentials for each app and environment.</p>
            </div>
          </div>
        </div>

        <div className="border-t border-border-subtle px-5 py-3.5">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-medium text-text-main">Require API key</p>
              <p className="mt-1 text-xs leading-5 text-text-muted">Requests without a valid key will be rejected.</p>
            </div>
            <Toggle checked={requireApiKey} onChange={handleRequireApiKey} disabled={!settingsLoaded || savingSettings} label="Require key" className="[&>div]:sr-only" />
          </div>
          {isRemoteHost && settingsLoaded && !requireApiKey && (
            <p role="status" className="mt-3 flex items-start gap-2 border-t border-border-subtle pt-3 text-xs leading-5 text-warning">
              <span className="material-symbols-outlined shrink-0 text-[16px]">warning</span>
              Endpoint is exposed without an API key. Enable authentication to protect access.
            </p>
          )}
        </div>

        {keys.length === 0 ? (
          <div className="px-5 py-12 text-center">
            <span className="mb-3 inline-flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <span className="material-symbols-outlined text-[26px]">vpn_key</span>
            </span>
            <p className="text-sm font-medium text-text-main">No API keys yet</p>
            <p className="mt-1 text-xs text-text-muted">Create your first API key to connect an app.</p>
            <Button className="mt-4" variant="secondary" size="sm" icon="add" onClick={openCreateModal}>
              Create Key
            </Button>
          </div>
        ) : (
          <div>
            <div className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_110px_88px] items-center gap-4 border-b border-border-subtle bg-surface-2/40 px-5 py-3 text-[10px] font-semibold uppercase tracking-wider text-text-muted xl:grid">
              <span>Name</span>
              <span>Secret key</span>
              <span>Created</span>
              <span className="text-right">Actions</span>
            </div>
            <div className="divide-y divide-border-subtle">
              {keys.map((key) => {
                const active = key.isActive !== false;
                return (
                  <div key={key.id} className="grid min-w-0 grid-cols-2 items-center gap-x-5 gap-y-3 px-5 py-4 transition-colors hover:bg-surface-2/25 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_110px_88px]">
                      <div className="col-span-2 flex min-w-0 items-center gap-3 xl:col-span-1">
                        <span role="img" aria-label={active ? "Active key" : "Paused key"} title={active ? "Active key" : "Paused key"} className={`flex size-10 shrink-0 items-center justify-center rounded-xl border ${active ? "border-success/20 bg-success/10 text-success" : "border-danger/20 bg-danger/10 text-danger"}`}>
                          <span aria-hidden="true" className="material-symbols-outlined text-[21px]">key</span>
                        </span>
                        <p className="truncate text-sm font-semibold text-text-main" title={key.name}>{key.name}</p>
                      </div>
                      <div className="col-span-2 flex min-w-0 flex-wrap items-center gap-2 xl:col-span-1 sm:flex-nowrap">
                        <div className="flex min-w-0 flex-1 items-center overflow-hidden rounded-lg border border-border-subtle bg-bg/70 focus-within:border-primary/40 focus-within:ring-2 focus-within:ring-primary/10">
                          <code className={`min-w-0 flex-1 px-3 py-2.5 font-mono text-xs text-text-muted ${visibleKeys.has(key.id) ? "overflow-x-auto whitespace-nowrap" : "truncate"}`} tabIndex={visibleKeys.has(key.id) ? 0 : undefined} aria-label={visibleKeys.has(key.id) ? `Secret key for ${key.name}` : `Masked key for ${key.name}`}>
                            {visibleKeys.has(key.id) ? key.key : maskKey(key.key)}
                          </code>
                          <button type="button" onClick={() => toggleKeyVisibility(key.id)} aria-label={visibleKeys.has(key.id) ? `Hide key ${key.name}` : `Show key ${key.name}`} aria-pressed={visibleKeys.has(key.id)} title={visibleKeys.has(key.id) ? "Hide key" : "Show key"} className={`flex h-9 w-10 shrink-0 items-center justify-center border-l border-border-subtle transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${visibleKeys.has(key.id) ? "bg-primary/10 text-primary" : "text-text-muted hover:bg-surface-2 hover:text-text-main"}`}>
                            <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{visibleKeys.has(key.id) ? "visibility_off" : "visibility"}</span>
                          </button>
                        </div>
                        <Button variant="secondary" size="md" onClick={() => copy(key.key, key.id)} aria-label={`Copy key ${key.name}`} title="Copy key" icon={copied === key.id ? "check" : "content_copy"} className={`shrink-0 !rounded-lg !px-3 !text-xs ${copied === key.id ? "!border-success/25 !bg-success/10 !text-success" : ""}`}>
                          {copied === key.id ? "Copied" : "Copy"}
                        </Button>
                      </div>
                      <time dateTime={key.createdAt} className="text-[11px] text-text-muted">
                        <span className="xl:hidden">Created </span>
                        {new Date(key.createdAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}
                      </time>
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" icon={active ? "pause" : "play_arrow"} loading={pendingKeys.has(key.id)} disabled={pendingKeys.has(key.id)} aria-label={`${active ? "Pause" : "Resume"} key ${key.name}`} title={active ? "Pause key" : "Resume key"} className="w-8 px-0 [&>span]:text-[17px]" onClick={() => {
                          if (active) {
                            setConfirmState({
                              title: "Pause API Key",
                              message: `Pause API key "${key.name}"?\n\nThis key will stop working immediately but can be resumed later.`,
                              onConfirm: () => { setConfirmState(null); updateKey(key.id, { isActive: false }); },
                            });
                          } else {
                            updateKey(key.id, { isActive: true });
                          }
                        }} />
                        <span className="mx-1 h-3 w-px bg-border-subtle" />
                        <Button variant="ghost" size="sm" icon="delete" className="w-8 px-0 hover:bg-danger/10 hover:text-danger [&>span]:text-[17px]" disabled={pendingKeys.has(key.id)} onClick={() => handleDeleteKey(key)} aria-label={`Delete key ${key.name}`} title="Delete key" />
                      </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </Card>

      <Modal isOpen={showAddModal} title="Create API Key" onClose={closeCreateModal}>
        <form aria-label="Create API key" onSubmit={handleCreateKey} className="flex flex-col gap-5">
          <p className="text-sm leading-6 text-text-muted">Give your key a recognizable name for the app or environment that will use it.</p>
          <Input id="new-api-key-name" label="Key Name" value={newKeyName} onChange={(event) => setNewKeyName(event.target.value)} placeholder="Production Key" autoFocus disabled={creating} />
          {createError && <p role="alert" className="text-sm text-danger">{createError}</p>}
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button type="button" onClick={closeCreateModal} variant="ghost" disabled={creating}>Cancel</Button>
            <Button type="submit" icon="add" loading={creating} disabled={!newKeyName.trim()}>Create Key</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!createdKey} title="API Key Created" onClose={() => setCreatedKey(null)}>
        <div className="flex flex-col gap-5">
          <div className="flex items-start gap-3 rounded-xl border border-success/20 bg-success/5 p-4">
            <span className="material-symbols-outlined text-[20px] text-success">check_circle</span>
            <div>
              <p className="text-sm font-medium text-text-main">Your key is ready to use</p>
              <p className="mt-1 text-sm leading-6 text-text-muted">Store this key securely. You can view or copy it later from the API Keys list.</p>
            </div>
          </div>
          <Input id="created-api-key" label="API key" value={createdKey || ""} readOnly inputClassName="font-mono text-xs" />
          <div className="flex justify-end gap-2 border-t border-border-subtle pt-4">
            <Button variant="secondary" icon={copied === "created_key" ? "check" : "content_copy"} onClick={() => copy(createdKey, "created_key")}>{copied === "created_key" ? "Copied!" : "Copy key"}</Button>
            <Button onClick={() => setCreatedKey(null)}>Done</Button>
          </div>
        </div>
      </Modal>

      <ConfirmModal isOpen={!!confirmState} onClose={() => setConfirmState(null)} onConfirm={confirmState?.onConfirm} title={confirmState?.title || "Confirm"} message={confirmState?.message} variant="danger" />
    </div>
  );
}
