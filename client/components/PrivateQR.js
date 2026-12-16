'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { api } from '@/lib/api';

const POLL_MS = 3000;

function QR({ text, size = 180 }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(text, { width: size * 2, margin: 1, color: { dark: '#0b0d12', light: '#ffffff' } }).then(setSrc).catch(() => setSrc(''));
  }, [text, size]);
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} width={size} height={size} alt={`QR code for ${text}`} style={{ borderRadius: 12, background: '#fff', padding: 8 }} /> : <div className="skeleton" style={{ width: size, height: size }} />;
}

/**
 * "Scan with your phone" card. The owner of `username` scans, enters the code on GitHub and approves.
 * Their private repos are added automatically. onDone(render) is called when finished.
 */
export default function PrivateQR({ username, onDone, onClose }) {
  const [s, setS] = useState(null); // session view from the API
  const [error, setError] = useState(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  const live = useRef(true);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const begin = useCallback(async () => {
    setError(null); setS(null);
    try {
      const { data } = await api('/private/device', { method: 'POST', body: { username } });
      setS(data);
      if (data.status === 'done') doneRef.current?.(data.render, data.count);
    } catch (e) {
      setError(e.message);
    }
  }, [username]);

  useEffect(() => { live.current = true; begin(); return () => { live.current = false; clearTimeout(timer.current); }; }, [begin]);

  useEffect(() => {
    if (!s || !['waiting', 'needs_install'].includes(s.status)) return undefined;
    timer.current = setTimeout(async () => {
      try {
        const { data } = await api(`/private/device/${s.id}`);
        if (!live.current) return;
        setS(data);
        if (data.status === 'done') doneRef.current?.(data.render, data.count);
      } catch (e) {
        if (live.current) setError(e.message);
      }
    }, POLL_MS);
    return () => clearTimeout(timer.current);
  }, [s]);

  const cancel = async () => {
    clearTimeout(timer.current);
    if (s && ['waiting', 'needs_install'].includes(s.status)) await api(`/private/device/${s.id}`, { method: 'DELETE' }).catch(() => {});
    onClose?.();
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(s.userCode); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* ignore */ }
  };

  const mins = s ? Math.max(0, Math.round((new Date(s.expiresAt) - Date.now()) / 60000)) : 0;

  return (
    <div className="card pqr">
      <div className="row between">
        <h2 className="h3">🔒 Add @{username}&apos;s private repos</h2>
        {onClose && <button type="button" className="btn btn-ghost btn-sm" onClick={cancel}>Close</button>}
      </div>

      {error && (
        <div className="alert alert-error" style={{ marginTop: 12 }} role="alert">
          <div>{error} <button type="button" className="btn btn-ghost btn-sm" onClick={begin} style={{ marginLeft: 8 }}>Try again</button></div>
        </div>
      )}

      {!s && !error && <div className="row" style={{ marginTop: 16 }}><span className="spinner" /> Getting a code from GitHub…</div>}

      {s?.status === 'waiting' && s.scanUrl && (
        <div className="pqr-body">
          <QR text={s.scanUrl} size={200} />
          <div className="pqr-steps">
            {s.installMode ? (
              <>
                <p style={{ fontSize: 18, margin: '4px 0 10px' }}><b>@{username}</b>: scan with your phone camera.</p>
                <p className="muted" style={{ margin: 0 }}>First time: tap <b>Install</b> once. After that: nothing. Repos appear here by themselves.</p>
              </>
            ) : (
              <>
                <p style={{ fontSize: 18, margin: '4px 0 10px' }}><b>@{username}</b>: scan with your phone camera, then tap <b>Authorize</b>.</p>
                <p className="muted" style={{ margin: 0 }}>That&apos;s it. Repos appear here by themselves.</p>
              </>
            )}
            <div className="row hint" style={{ marginTop: 12 }}>
              <span className="spinner" style={{ width: 16, height: 16 }} />
              {s.phoneOpened ? `Opened on the phone · waiting for ${s.installMode ? 'GitHub' : 'Authorize'}…` : `Waiting for scan · expires in ${mins} min`}
            </div>
            {s.userCode && (
              <details style={{ marginTop: 12 }}>
                <summary className="hint" style={{ cursor: 'pointer' }}>Can&apos;t scan? Use a code instead</summary>
                <p className="hint" style={{ margin: '8px 0 4px' }}>Open <a href={s.verificationUri} target="_blank" rel="noopener noreferrer">{s.verificationUri.replace('https://', '')}</a> and enter:</p>
                <button type="button" className="pqr-code" onClick={copy} title="Copy code">{s.userCode}</button>
                {copied && <span className="hint"> Copied ✓</span>}
              </details>
            )}
          </div>
        </div>
      )}

      {s?.status === 'waiting' && !s.scanUrl && (
        <div className="pqr-body">
          <QR text={s.verificationUri} />
          <div className="pqr-steps">
            <ol>
              <li><b>@{username}</b> scans this with their phone camera</li>
              <li>Enters this code on GitHub:</li>
            </ol>
            <button type="button" className="pqr-code" onClick={copy} title="Copy code">{s.userCode}</button>
            <span className="hint">{copied ? 'Copied ✓' : 'Tap to copy · '}{!copied && <>or open <a href={s.verificationUri} target="_blank" rel="noopener noreferrer">{s.verificationUri.replace('https://', '')}</a></>}</span>
            <ol start={3}><li>Taps <b>Authorize</b>. Repos appear here by themselves.</li></ol>
            <div className="row hint" style={{ marginTop: 8 }}><span className="spinner" style={{ width: 16, height: 16 }} /> Waiting for approval · code expires in {mins} min</div>
          </div>
        </div>
      )}

      {s?.status === 'needs_install' && s.scanUrl && s.phoneOpened && (
        <div className="alert alert-info" style={{ marginTop: 12 }}>
          <div>
            <b>Approved ✓</b> First time only: on the phone, choose <b>Only select repositories</b>, pick the ones to show and tap <b>Install</b>.
            <div className="row hint" style={{ marginTop: 8 }}><span className="spinner" style={{ width: 16, height: 16 }} /> Waiting for install…</div>
          </div>
        </div>
      )}

      {s?.status === 'needs_install' && !(s.scanUrl && s.phoneOpened) && (
        <div className="pqr-body">
          <QR text={s.installUrl} />
          <div className="pqr-steps">
            <p><b>Approved ✓</b> One more step, first time only:</p>
            <ol>
              <li>Scan this (or <a href={s.installUrl} target="_blank" rel="noopener noreferrer">open the link</a>)</li>
              <li>Choose <b>Only select repositories</b> and pick the ones to show</li>
              <li>Tap <b>Install</b></li>
            </ol>
            <div className="row hint" style={{ marginTop: 8 }}><span className="spinner" style={{ width: 16, height: 16 }} /> Waiting for install…</div>
          </div>
        </div>
      )}

      {s?.status === 'done' && (
        <div className="alert alert-success" style={{ marginTop: 12 }}>
          <div><b>✅ {s.count} private repo{s.count === 1 ? '' : 's'} {s.auto ? 'refreshed from your GitHub (no scan needed)' : 'added'}.</b> Hide any of them from the Private repos page.</div>
        </div>
      )}

      {['wrong_account', 'denied', 'expired', 'error', 'cancelled'].includes(s?.status) && (
        <div className={`alert ${s.status === 'wrong_account' || s.status === 'error' ? 'alert-error' : 'alert-warn'}`} style={{ marginTop: 12 }} role="alert">
          <div>
            {s.status === 'wrong_account' && (s.message || 'That is a different GitHub account. Nothing was saved.')}
            {s.status === 'denied' && 'Approval was cancelled on GitHub. Nothing was read or saved.'}
            {s.status === 'expired' && 'The code expired.'}
            {s.status === 'error' && (s.message || 'GitHub did not respond.')}
            {s.status === 'cancelled' && 'Cancelled.'}
            {' '}<button type="button" className="btn btn-ghost btn-sm" onClick={begin}>New code</button>
          </div>
        </div>
      )}

      <p className="hint" style={{ marginTop: 12 }}>Read-only: names, language, stars and dates. Never code. Remove access anytime on GitHub (Settings → Applications). The public portfolio works the same with or without this.</p>
    </div>
  );
}
