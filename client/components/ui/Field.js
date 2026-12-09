'use client';
import { useState } from 'react';

export function Field({ label, error, hint, children, id }) {
  return (
    <div className="field">
      {label && <label className="label" htmlFor={id}>{label}</label>}
      {children}
      {error ? <div className="field-error" role="alert">{error}</div> : hint ? <div className="hint" style={{ marginTop: 5 }}>{hint}</div> : null}
    </div>
  );
}

export function PasswordInput({ id, value, onChange, invalid, autoComplete = 'current-password' }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input id={id} className={`input ${invalid ? 'invalid' : ''}`} type={show ? 'text' : 'password'} value={value} onChange={onChange} autoComplete={autoComplete} style={{ paddingRight: 60 }} aria-invalid={invalid || undefined} />
      <button type="button" className="pw-toggle" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>{show ? 'Hide' : 'Show'}</button>
    </div>
  );
}
