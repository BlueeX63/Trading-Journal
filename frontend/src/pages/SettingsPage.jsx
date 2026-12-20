import { useState } from 'react';
import { Save, Download, Plus, Trash2, Database } from 'lucide-react';
import { apiRequest, downloadFile } from '../services/api.js';
import { useApp } from '../hooks/useApp.jsx';

export default function SettingsPage() {
  const {
    settings,
    setSettings,
    accounts,
    instruments,
    loadBootstrap,
    notify,
    triggerRefresh,
    storageMode,
  } = useApp();

  const [form, setForm] = useState({ ...settings });
  const [savingSettings, setSavingSettings] = useState(false);
  const [newAcc, setNewAcc] = useState({
    name: '',
    broker: '',
    account_type: 'live',
    currency: 'USD',
    starting_balance: 10000,
    leverage: '1:100',
    is_default: false,
  });
  const [newInst, setNewInst] = useState({
    symbol: '',
    display_name: '',
    asset_class: 'forex',
    contract_size: 100000,
    tick_size: 0.00001,
    tick_value: 1,
    pip_size: 0.0001,
    digits: 5,
    quote_currency: 'USD',
    conversion_rate_to_account: 1,
  });

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await apiRequest('/api/settings', {
        method: 'PUT',
        body: JSON.stringify({
          account_currency: form.account_currency,
          starting_balance: Number(form.starting_balance),
          default_risk_percent: Number(form.default_risk_percent),
          default_instrument: String(form.default_instrument || 'XAUUSD').toUpperCase(),
          default_commission: Number(form.default_commission || 0),
          timezone: form.timezone,
          date_format: form.date_format,
          theme: form.theme || 'obsidian',
        }),
      });
      setSettings(res.data);
      triggerRefresh();
      notify('Workspace settings saved');
    } catch (err) {
      notify(err.message || 'Failed to save settings', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  const handleAddAccount = async (e) => {
    e.preventDefault();
    if (!newAcc.name.trim()) return;
    try {
      await apiRequest('/api/accounts', {
        method: 'POST',
        body: JSON.stringify({ ...newAcc, starting_balance: Number(newAcc.starting_balance) }),
      });
      setNewAcc({
        name: '', broker: '', account_type: 'live', currency: 'USD', starting_balance: 10000, leverage: '1:100', is_default: false,
      });
      await loadBootstrap();
      notify('Trading account added');
    } catch (err) {
      notify(err.message || 'Failed to add account', 'error');
    }
  };

  const handleDeleteAccount = async (id) => {
    try {
      await apiRequest(`/api/accounts/${id}`, { method: 'DELETE' });
      await loadBootstrap();
      notify('Account removed');
    } catch (err) {
      notify(err.message || 'Could not remove account', 'error');
    }
  };

  const handleAddInstrument = async (e) => {
    e.preventDefault();
    if (!newInst.symbol.trim() || !newInst.display_name.trim()) return;
    try {
      await apiRequest('/api/instruments', {
        method: 'POST',
        body: JSON.stringify({
          ...newInst,
          contract_size: Number(newInst.contract_size),
          tick_size: Number(newInst.tick_size),
          tick_value: Number(newInst.tick_value),
          pip_size: Number(newInst.pip_size),
          digits: Number(newInst.digits),
          conversion_rate_to_account: Number(newInst.conversion_rate_to_account),
        }),
      });
      setNewInst({
        symbol: '', display_name: '', asset_class: 'forex', contract_size: 100000,
        tick_size: 0.00001, tick_value: 1, pip_size: 0.0001, digits: 5,
        quote_currency: 'USD', conversion_rate_to_account: 1,
      });
      await loadBootstrap();
      triggerRefresh();
      notify('Instrument specification saved');
    } catch (err) {
      notify(err.message || 'Failed to save instrument', 'error');
    }
  };

  const handleDeleteInstrument = async (id) => {
    try {
      await apiRequest(`/api/instruments/${id}`, { method: 'DELETE' });
      await loadBootstrap();
      triggerRefresh();
      notify('Instrument removed');
    } catch (err) {
      notify(err.message || 'Could not remove instrument', 'error');
    }
  };

  const handleExport = async (type) => {
    try {
      const dateStr = new Date().toISOString().slice(0, 10);
      await downloadFile(
        `/api/export/${type}`,
        `edge-journal-${type === 'json' ? 'backup' : 'trades'}-${dateStr}.${type}`
      );
      notify(`${type.toUpperCase()} export downloaded`);
    } catch (err) {
      notify(err.message || 'Export failed', 'error');
    }
  };

  const handleLoadDemo = async () => {
    try {
      const res = await apiRequest('/api/demo/load', { method: 'POST' });
      triggerRefresh();
      notify(`Loaded ${res.data.loaded_count} isolated DEMO trades`);
    } catch (err) {
      notify(err.message || 'Could not load demo data', 'error');
    }
  };

  const handleClearDemo = async () => {
    try {
      await apiRequest('/api/demo/clear', { method: 'DELETE' });
      triggerRefresh();
      notify('Isolated DEMO trades removed');
    } catch (err) {
      notify(err.message || 'Could not clear demo data', 'error');
    }
  };

  return (
    <div className="space-y-8 max-w-5xl">
      <div className="border-b border-line pb-4">
        <h1 className="text-[20px] font-medium tracking-[-0.02em] text-ink">Settings</h1>
        <p className="text-[12px] text-muted mt-0.5">
          Account defaults, instrument contract specs, backup exports, and persistence status.
        </p>
      </div>

      {/* General Account & Risk Defaults */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          Journal Defaults
        </h2>
        <form onSubmit={handleSaveSettings} className="border border-line bg-surface/40 p-4 rounded-xs space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            <div>
              <label className="ej-label">Account Currency</label>
              <select
                value={form.account_currency}
                onChange={(e) => setForm((f) => ({ ...f, account_currency: e.target.value }))}
                className="ej-select"
              >
                <option value="USD">USD ($)</option>
                <option value="EUR">EUR (€)</option>
                <option value="GBP">GBP (£)</option>
                <option value="JPY">JPY (¥)</option>
              </select>
            </div>
            <div>
              <label className="ej-label">Starting Balance</label>
              <input
                type="number"
                step="any"
                value={form.starting_balance}
                onChange={(e) => setForm((f) => ({ ...f, starting_balance: e.target.value }))}
                className="ej-input font-fin"
              />
            </div>
            <div>
              <label className="ej-label">Default Risk (%)</label>
              <input
                type="number"
                step="0.1"
                value={form.default_risk_percent}
                onChange={(e) => setForm((f) => ({ ...f, default_risk_percent: e.target.value }))}
                className="ej-input font-fin"
              />
            </div>
            <div>
              <label className="ej-label">Default Instrument</label>
              <input
                type="text"
                value={form.default_instrument}
                onChange={(e) => setForm((f) => ({ ...f, default_instrument: e.target.value.toUpperCase() }))}
                className="ej-input font-mono uppercase"
              />
            </div>
            <div>
              <label className="ej-label">Default Commission</label>
              <input
                type="number"
                step="any"
                value={form.default_commission}
                onChange={(e) => setForm((f) => ({ ...f, default_commission: e.target.value }))}
                className="ej-input font-fin"
              />
            </div>
            <div>
              <label className="ej-label">Timezone</label>
              <input
                type="text"
                value={form.timezone}
                onChange={(e) => setForm((f) => ({ ...f, timezone: e.target.value }))}
                className="ej-input font-mono"
              />
            </div>
            <div>
              <label className="ej-label">Date Format</label>
              <select
                value={form.date_format}
                onChange={(e) => setForm((f) => ({ ...f, date_format: e.target.value }))}
                className="ej-select font-mono"
              >
                <option value="yyyy-MM-dd">yyyy-MM-dd</option>
                <option value="dd/MM/yyyy">dd/MM/yyyy</option>
                <option value="MM/dd/yyyy">MM/dd/yyyy</option>
              </select>
            </div>
            <div>
              <label className="ej-label">Theme</label>
              <select
                value={form.theme || 'obsidian'}
                onChange={(e) => setForm((f) => ({ ...f, theme: e.target.value }))}
                className="ej-select"
              >
                <option value="obsidian">Obsidian Dark</option>
                <option value="slate">Institutional Slate</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end">
            <button type="submit" disabled={savingSettings} className="ej-btn-primary">
              <Save className="w-3.5 h-3.5" />
              {savingSettings ? 'Saving…' : 'Save Defaults'}
            </button>
          </div>
        </form>
      </section>

      {/* Trading Accounts */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          Trading Accounts ({accounts.length})
        </h2>
        <div className="border border-line rounded-xs overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase text-muted">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Name</th>
                <th className="text-left px-3 py-2 font-medium">Broker</th>
                <th className="text-left px-3 py-2 font-medium">Type</th>
                <th className="text-right px-3 py-2 font-medium">Starting Bal.</th>
                <th className="text-left px-3 py-2 font-medium">Leverage</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60">
              {accounts.map((a) => (
                <tr key={a.id}>
                  <td className="px-3 py-2 font-medium text-ink">
                    {a.name}
                    {a.is_default && (
                      <span className="ml-2 text-[9px] font-mono uppercase px-1 py-0.5 border border-gold/40 text-gold rounded-xs">
                        Default
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-muted">{a.broker || '—'}</td>
                  <td className="px-3 py-2 font-mono text-[11px] uppercase text-muted">{a.account_type}</td>
                  <td className="px-3 py-2 text-right font-fin text-ink">
                    {a.currency} {Number(a.starting_balance).toLocaleString()}
                  </td>
                  <td className="px-3 py-2 font-mono text-muted">{a.leverage || '—'}</td>
                  <td className="px-2 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => handleDeleteAccount(a.id)}
                      className="text-muted hover:text-loss p-1"
                      title="Delete account"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleAddAccount} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <input placeholder="Account name" value={newAcc.name} onChange={(e) => setNewAcc((a) => ({ ...a, name: e.target.value }))} className="ej-input col-span-2 sm:col-span-2" />
          <input placeholder="Broker" value={newAcc.broker} onChange={(e) => setNewAcc((a) => ({ ...a, broker: e.target.value }))} className="ej-input" />
          <select value={newAcc.account_type} onChange={(e) => setNewAcc((a) => ({ ...a, account_type: e.target.value }))} className="ej-select">
            <option value="live">Live</option>
            <option value="funded">Funded</option>
            <option value="evaluation">Evaluation</option>
            <option value="demo">Demo</option>
          </select>
          <input type="number" placeholder="Balance" value={newAcc.starting_balance} onChange={(e) => setNewAcc((a) => ({ ...a, starting_balance: e.target.value }))} className="ej-input font-fin" />
          <button type="submit" className="ej-btn-secondary h-[31px]">
            <Plus className="w-3.5 h-3.5" />
            Add
          </button>
        </form>
      </section>

      {/* Instrument Contract Specifications */}
      <section className="space-y-3">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          Instrument Contract Specifications ({instruments.length})
        </h2>
        <div className="border border-line rounded-xs overflow-x-auto max-h-[340px] overflow-y-auto">
          <table className="w-full text-[11.5px]">
            <thead className="bg-surface border-b border-line text-[10px] font-mono uppercase text-muted sticky top-0">
              <tr>
                <th className="text-left px-3 py-2 font-medium">Symbol</th>
                <th className="text-left px-3 py-2 font-medium">Class</th>
                <th className="text-right px-3 py-2 font-medium">Contract</th>
                <th className="text-right px-3 py-2 font-medium">Tick Size</th>
                <th className="text-right px-3 py-2 font-medium">Tick Value</th>
                <th className="text-right px-3 py-2 font-medium">Pip Size</th>
                <th className="text-right px-3 py-2 font-medium">Conv. Rate</th>
                <th className="w-10" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line/60 font-fin">
              {instruments.map((inst) => (
                <tr key={inst.id || inst.symbol}>
                  <td className="px-3 py-1.5 font-mono font-medium text-ink">{inst.symbol}</td>
                  <td className="px-3 py-1.5 font-sans text-muted capitalize">{inst.asset_class}</td>
                  <td className="px-3 py-1.5 text-right text-ink">{inst.contract_size}</td>
                  <td className="px-3 py-1.5 text-right text-muted">{inst.tick_size}</td>
                  <td className="px-3 py-1.5 text-right text-ink">{inst.tick_value}</td>
                  <td className="px-3 py-1.5 text-right text-muted">{inst.pip_size}</td>
                  <td className="px-3 py-1.5 text-right text-muted">{inst.conversion_rate_to_account}</td>
                  <td className="px-2 py-1.5 text-right">
                    {!inst.is_system_default && (
                      <button
                        type="button"
                        onClick={() => handleDeleteInstrument(inst.id)}
                        className="text-muted hover:text-loss p-1"
                        title="Remove"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <form onSubmit={handleAddInstrument} className="grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
          <input placeholder="Symbol (e.g. XAGUSD)" value={newInst.symbol} onChange={(e) => setNewInst((i) => ({ ...i, symbol: e.target.value.toUpperCase() }))} className="ej-input font-mono uppercase" />
          <input placeholder="Display Name" value={newInst.display_name} onChange={(e) => setNewInst((i) => ({ ...i, display_name: e.target.value }))} className="ej-input" />
          <input type="number" step="any" placeholder="Tick Size" value={newInst.tick_size} onChange={(e) => setNewInst((i) => ({ ...i, tick_size: e.target.value }))} className="ej-input font-fin" />
          <input type="number" step="any" placeholder="Tick Value" value={newInst.tick_value} onChange={(e) => setNewInst((i) => ({ ...i, tick_value: e.target.value }))} className="ej-input font-fin" />
          <input type="number" step="any" placeholder="Pip Size" value={newInst.pip_size} onChange={(e) => setNewInst((i) => ({ ...i, pip_size: e.target.value }))} className="ej-input font-fin" />
          <button type="submit" className="ej-btn-secondary h-[31px]">
            <Plus className="w-3.5 h-3.5" />
            Save Spec
          </button>
        </form>
      </section>

      {/* Data Backup, Exports & Isolated Demo Management */}
      <section className="space-y-3 border-t border-line pt-6">
        <h2 className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted">
          Data Management & Backup
        </h2>
        <div className="border border-line bg-surface/40 rounded-xs p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 text-[12px]">
            <Database className="w-4 h-4 text-gold" />
            <div>
              <div className="text-ink font-medium">
                Active Backend: <span className="font-mono uppercase">{storageMode}</span>
              </div>
              <div className="text-muted text-[11px]">
                Export your entire trading ledger, reviews, and instrument specs anytime.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => handleExport('csv')} className="ej-btn-secondary">
              <Download className="w-3.5 h-3.5" />
              Export CSV
            </button>
            <button type="button" onClick={() => handleExport('json')} className="ej-btn-secondary">
              <Download className="w-3.5 h-3.5" />
              Full JSON Backup
            </button>
          </div>
        </div>

        <div className="border border-line bg-surface/40 rounded-xs p-4 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-[12px] font-medium text-ink">Isolated Demo Dataset</div>
            <div className="text-[11px] text-muted">
              Optional 12-trade SMC sample pack tagged <span className="font-mono text-gold">DEMO</span> for previewing charts. Never mixed silently with real data.
            </div>
          </div>
          <div className="flex gap-2">
            <button type="button" onClick={handleLoadDemo} className="ej-btn-secondary">
              Load Demo Data
            </button>
            <button type="button" onClick={handleClearDemo} className="ej-btn-danger">
              Clear Demo Data
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
