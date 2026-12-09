'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Nav from '@/components/ui/Nav';
import TemplateThumb from '@/components/TemplateThumb';
import { SAMPLE, TEMPLATE_INFO } from '@/lib/sample';
import { api } from '@/lib/api';
import { initials } from '@/lib/format';

const USERNAME_RE = /^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$/;

const STEPS = [
  ['01', 'Type a username', 'Any public GitHub account — or sign in with GitHub to claim yours.'],
  ['02', 'We fetch & rank', 'Profile, repos and READMEs are fetched once, cached, and scored to pick your best 6.'],
  ['03', 'AI writes the copy', 'Crisp 2-line project descriptions, tech tags and a bio — validated, with fallbacks.'],
  ['04', 'Publish & share', 'Live at /u/you with OG previews, a one-page resume PDF, and one-click sync.'],
];

const FAQ = [
  ['Is it free?', 'Yes. It uses public GitHub data only and free AI tiers.'],
  ['Will sync overwrite my edits?', 'Never. Every field you edit is flagged, and sync merges around it. New repos land at the bottom, hidden.'],
  ['How do you avoid GitHub rate limits?', 'Snapshots are cached for 24h (a repeat generation makes zero API calls), READMEs are fetched only for the top 12 candidates, and syncs use ETags so unchanged data costs nothing.'],
  ['What if the AI is down?', 'Your portfolio still generates. Gemini → Groq → our built-in writer, so descriptions are always filled.'],
  ['Can I add projects that are not on GitHub?', 'Yes — add custom projects, experience, education, achievements and links in the editor.'],
];

export default function Landing() {
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [error, setError] = useState('');
  const [showcase, setShowcase] = useState(null);

  useEffect(() => {
    api('/public/portfolios', { auth: false }).then(({ data }) => setShowcase(data)).catch(() => setShowcase([]));
  }, []);

  const submit = (e) => {
    e.preventDefault();
    const u = username.trim().replace(/^@/, '').replace(/^https?:\/\/github\.com\//i, '').replace(/\/$/, '');
    if (!u) return setError('Enter a GitHub username');
    if (!USERNAME_RE.test(u)) return setError('That does not look like a GitHub username');
    router.push(`/preview/${encodeURIComponent(u)}`);
  };

  return (
    <>
      <Nav />
      <main>
        <section className="hero">
          <div className="hero-glow" />
          <div className="container" style={{ position: 'relative' }}>
            <span className="badge badge-indigo" style={{ marginBottom: 18 }}>✦ GitHub → Portfolio + Resume in ~20s</span>
            <h1 className="h1">Your GitHub, turned into a<br /><span>portfolio people remember.</span></h1>
            <p className="lead">Type a username. Get a beautiful live portfolio and an ATS-friendly resume PDF — written by AI, designed by us, and kept in sync with your repos.</p>
            <form className="gen-box" onSubmit={submit} noValidate>
              <span className="prefix">github.com/</span>
              <label htmlFor="hero-username" className="sr-only">GitHub username</label>
              <input id="hero-username" placeholder="torvalds" value={username} onChange={(e) => { setUsername(e.target.value); setError(''); }} autoComplete="off" spellCheck="false" aria-invalid={!!error} aria-describedby="hero-err" />
              <button className="btn btn-lime btn-lg" type="submit">Generate →</button>
            </form>
            <div id="hero-err" className="field-error" style={{ minHeight: 20, marginTop: 8 }}>{error}</div>
            <div className="stat-strip">
              <span><b>3</b> distinct templates</span><span><b>0</b> GitHub calls on repeat</span><span><b>1</b>-page resume PDF</span><span><b>100%</b> your edits kept on sync</span>
            </div>
          </div>
        </section>

        <section id="how" className="section">
          <div className="container">
            <div className="section-title"><h2 className="h2">How it works</h2><p>Four steps, one minute, zero design skills.</p></div>
            <div className="grid steps-grid">
              {STEPS.map(([n, t, d]) => (
                <div className="card step-card" key={n}><div className="num">{n}</div><h3 className="h3" style={{ margin: '8px 0 6px' }}>{t}</h3><p className="muted" style={{ margin: 0, fontSize: 14 }}>{d}</p></div>
              ))}
            </div>
          </div>
        </section>

        <section id="templates" className="section" style={{ paddingTop: 20 }}>
          <div className="container">
            <div className="section-title"><h2 className="h2">Three templates. Same data. Totally different vibes.</h2><p>Switch any time in the editor — nothing you wrote is lost.</p></div>
            <div className="grid tpl-gallery">
              {TEMPLATE_INFO.map((t) => (
                <div key={t.key} className="card" style={{ padding: 12 }}>
                  <TemplateThumb data={SAMPLE} templateId={t.key} theme={t.theme} />
                  <div style={{ padding: '12px 4px 2px' }}><h3 className="h3">{t.name}</h3><p className="muted" style={{ margin: '4px 0 0', fontSize: 14 }}>{t.blurb}</p></div>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="section" style={{ paddingTop: 20 }}>
          <div className="container">
            <div className="section-title"><h2 className="h2">Made with FolioForge</h2><p>Real portfolios published on this instance.</p></div>
            {showcase === null && <div className="grid tpl-gallery">{[1, 2, 3].map((i) => <div key={i} className="skeleton" style={{ height: 120 }} />)}</div>}
            {showcase?.length === 0 && <div className="empty"><p className="h3">No published portfolios yet</p><p>Be the first — generate yours above.</p></div>}
            {showcase?.length > 0 && (
              <div className="grid tpl-gallery">
                {showcase.map((s) => (
                  <Link key={s.slug} href={`/u/${s.slug}`} className="card row" style={{ gap: 14, alignItems: 'center' }}>
                    <div className="logo-mark" style={{ width: 48, height: 48, borderRadius: 14, background: s.accent, color: '#fff', fontSize: 17 }}>{initials(s.name)}</div>
                    <div style={{ minWidth: 0 }}>
                      <div className="h3">{s.name}</div>
                      <div className="muted" style={{ fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.headline}</div>
                      <div className="row" style={{ gap: 6, marginTop: 6 }}><span className="badge">{s.templateId}</span>{s.topLanguage && <span className="badge">{s.topLanguage}</span>}</div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="section faq" style={{ paddingTop: 20 }}>
          <div className="container" style={{ maxWidth: 760 }}>
            <div className="section-title"><h2 className="h2">FAQ</h2></div>
            {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
          </div>
        </section>

        <section className="section" style={{ textAlign: 'center' }}>
          <div className="container card" style={{ padding: '48px 20px', background: 'linear-gradient(135deg, #1e1b4b, #151922 60%)' }}>
            <h2 className="h2">Stop meaning to make a portfolio.</h2>
            <p className="muted">It takes less time than reading this sentence twice.</p>
            <Link href="/signup" className="btn btn-lime btn-lg" style={{ marginTop: 10 }}>Create my portfolio</Link>
          </div>
        </section>
      </main>
      <footer className="footer"><div className="container row between wrap"><span>© {new Date().getFullYear()} FolioForge · PS-01</span><span>Generated from public GitHub data · <a href="/sitemap.xml">Sitemap</a></span></div></footer>
    </>
  );
}
