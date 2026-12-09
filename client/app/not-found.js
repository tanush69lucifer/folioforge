import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="auth-wrap" style={{ minHeight: '100vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="mono" style={{ color: 'var(--lime)', fontSize: 64, fontWeight: 800 }}>404</div>
        <h1 className="h2">This portfolio isn&apos;t here</h1>
        <p className="muted">It may be unpublished, renamed, or never existed.</p>
        <Link href="/" className="btn btn-primary" style={{ marginTop: 10 }}>Make your own in 20 seconds</Link>
      </div>
    </div>
  );
}
