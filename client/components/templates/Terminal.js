import TrackedLink from './TrackedLink';
import { Footer, resumeUrl, sectionOf, themeClass, themeStyle } from './shared';
import Heatmap from '../charts/Heatmap';

const bar = (pct) => '█'.repeat(Math.max(1, Math.round(pct / 4))) + '░'.repeat(Math.max(0, 25 - Math.round(pct / 4)));

/** TERMINAL — monospace shell session with a typed hero. */
export default function Terminal({ data, preview = false }) {
  const slug = preview ? null : data.slug;
  const user = (data.githubUsername || 'dev').toLowerCase();
  const prompt = <span className="t-prompt">{user}@folio:~$</span>;
  const exp = sectionOf(data, 'EXPERIENCE');
  const edu = sectionOf(data, 'EDUCATION');
  const ach = sectionOf(data, 'ACHIEVEMENT');
  const skills = sectionOf(data, 'SKILLS');
  return (
    <div className={themeClass('terminal', data.theme)} style={themeStyle(data.theme)}>
      <div className="t-window">
        <div className="t-bar"><i /><i /><i /><span>{user} — zsh — 120×40</span></div>
        <div className="t-body">
          <p>{prompt} whoami</p>
          <h1 className="t-typed" style={{ '--chars': Math.min(40, (data.name || '').length) }}>{data.name}</h1>
          {data.headline && <p className="t-out t-accent">{`> ${data.headline}`}</p>}
          <p className="t-out t-dim">{[data.location && `📍 ${data.location}`, `${data.publicRepos} repos${data.privateStats?.totalPrivate ? ` (+${data.privateStats.totalPrivate} private)` : ''}`, `${data.followers} followers`].filter(Boolean).join('  ·  ')}</p>

          <p>{prompt} cat about.md</p>
          <p className="t-out">{data.bio || 'Building things.'}</p>

          <p>{prompt} ls -la ./projects --sort=score</p>
          <div className="t-projects">
            {data.featured.length === 0 && <p className="t-out t-dim">total 0 — add projects in the editor</p>}
            {data.featured.map((p) => (
              <div key={p.id} className="t-project">
                <div className="t-project-head">
                  <span className="t-perm">drwxr-xr-x</span>
                  <strong>{p.title}/</strong>
                  {p.stars > 0 && <span className="t-dim">★{p.stars}</span>}
                  <span className="t-dim">[{p.language || 'misc'}]</span>
                </div>
                <p className="t-desc"># {p.description}</p>
                <p className="t-tags">{p.tags.map((t) => `#${t.replace(/\s+/g, '-').toLowerCase()}`).join(' ')}</p>
                <p className="t-links">
                  <TrackedLink slug={slug} projectId={p.id} href={p.liveUrl}>[open live]</TrackedLink>{' '}
                  <TrackedLink slug={slug} projectId={p.id} href={p.repoUrl}>[git clone]</TrackedLink>
                </p>
              </div>
            ))}
          </div>

          {data.otherProjects.length > 0 && (
            <>
              <p>{prompt} ls ./archive</p>
              <p className="t-out t-wrap">
                {data.otherProjects.map((p) => (
                  <TrackedLink key={p.id} slug={slug} projectId={p.id} href={p.repoUrl || p.liveUrl} className="t-file">{p.title}</TrackedLink>
                ))}
              </p>
            </>
          )}

          {data.privateProjects?.length > 0 && (
            <>
              <p>{prompt} ls ./private</p>
              <div className="t-projects">
                {data.privateProjects.map((p) => (
                  <div key={p.id} className="t-project t-private">
                    <div className="t-project-head">
                      <span className="t-perm">drwx------</span>
                      <strong>{p.title}/</strong>
                      <span className="t-dim">[{p.language || 'misc'}]</span>
                    </div>
                    {p.description && <p className="t-desc"># {p.description}</p>}
                  </div>
                ))}
              </div>
              <p className="t-out t-dim"># private repositories — code available on request</p>
            </>
          )}

          {data.languages.length > 0 && (
            <>
              <p>{prompt} gh-stats --languages</p>
              <pre className="t-pre" aria-label="Language breakdown">
                {data.languages.map((l) => `${l.name.padEnd(18).slice(0, 18)} ${bar(l.pct)} ${String(l.pct).padStart(5)}%`).join('\n')}
              </pre>
              {skills && <p className="t-out t-dim">also: {skills.items.map((s) => s.title).join(', ')}</p>}
            </>
          )}

          {data.contributions && (
            <>
              <p>{prompt} git log --since=&quot;1 year&quot; | wc -l</p>
              <p className="t-out t-accent">{data.contributions.total}{data.privateStats?.contributions ? <span className="t-dim"> (+{data.privateStats.contributions} private)</span> : null}</p>
              <Heatmap contributions={data.contributions} accent={data.theme?.accent} empty="rgba(255,255,255,.07)" />
            </>
          )}

          {[exp, edu, ach].filter(Boolean).map((s) => (
            <div key={s.type}>
              <p>{prompt} cat {s.type.toLowerCase()}.log</p>
              {s.items.map((it, i) => (
                <p key={i} className="t-out">
                  <span className="t-accent">[{it.period || '—'}]</span> {it.title}{it.subtitle ? ` @ ${it.subtitle}` : ''}
                  {it.description && <span className="t-dim"> — {it.description}</span>}
                </p>
              ))}
            </div>
          ))}

          <p>{prompt} ./contact.sh</p>
          <p className="t-out t-links">
            <TrackedLink slug={slug} type="RESUME_DOWNLOAD" href={resumeUrl(data.slug)} download>[download resume.pdf]</TrackedLink>{' '}
            {data.githubUrl && <a href={data.githubUrl} target="_blank" rel="noopener noreferrer">[github]</a>}{' '}
            {data.email && <a href={`mailto:${data.email}`}>[email]</a>}{' '}
            {data.website && <a href={data.website} target="_blank" rel="noopener noreferrer">[website]</a>}
          </p>
          <p>{prompt} <span className="t-cursor" aria-hidden="true">▋</span></p>
        </div>
      </div>
      <Footer data={data} />
    </div>
  );
}
