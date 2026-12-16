import TrackedLink from './TrackedLink';
import { Avatar, Footer, resumeUrl, sectionOf, themeClass, themeStyle } from './shared';
import Heatmap from '../charts/Heatmap';
import { langColor } from '@/lib/format';

/** MINIMAL — editorial: serif headings, generous white space, hairline rules, single column. */
export default function Minimal({ data, preview = false }) {
  const slug = preview ? null : data.slug;
  const exp = sectionOf(data, 'EXPERIENCE');
  const edu = sectionOf(data, 'EDUCATION');
  const ach = sectionOf(data, 'ACHIEVEMENT');
  const skills = sectionOf(data, 'SKILLS');
  const links = sectionOf(data, 'LINKS');
  return (
    <div className={themeClass('minimal', data.theme)} style={themeStyle(data.theme)}>
      <div className="m-wrap">
        <header className="m-hero">
          <Avatar src={data.avatarUrl} name={data.name} size={84} />
          <div>
            <h1 className="m-name">{data.name}</h1>
            {data.headline && <p className="m-headline">{data.headline}</p>}
            <p className="m-meta">
              {data.location && <span>{data.location}</span>}
              {data.githubUrl && <a href={data.githubUrl} target="_blank" rel="noopener noreferrer">GitHub</a>}
              {data.website && <a href={data.website} target="_blank" rel="noopener noreferrer">Website</a>}
              {data.email && <a href={`mailto:${data.email}`}>Email</a>}
              {links?.items.map((l) => l.url && <a key={l.url} href={l.url} target="_blank" rel="noopener noreferrer">{l.title || 'Link'}</a>)}
            </p>
          </div>
        </header>

        {data.bio && (
          <section className="m-section">
            <h2>About</h2>
            <p className="m-bio">{data.bio}</p>
          </section>
        )}

        <section className="m-section">
          <h2>Selected work</h2>
          {data.featured.length === 0 && <p className="m-empty">No projects yet — add one in the editor.</p>}
          <ol className="m-projects">
            {data.featured.map((p, i) => (
              <li key={p.id} className="m-project">
                <span className="m-index">{String(i + 1).padStart(2, '0')}</span>
                <div>
                  <h3>{p.title}</h3>
                  <p>{p.description}</p>
                  <div className="m-tags">{p.tags.map((t) => <span key={t}>{t}</span>)}</div>
                  <div className="m-links">
                    <TrackedLink slug={slug} projectId={p.id} href={p.liveUrl}>Live ↗</TrackedLink>
                    <TrackedLink slug={slug} projectId={p.id} href={p.repoUrl}>Source ↗</TrackedLink>
                    {p.stars > 0 && <span className="m-stars">★ {p.stars}</span>}
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </section>

        {data.otherProjects.length > 0 && (
          <section className="m-section">
            <h2>Other projects</h2>
            <ul className="m-other">
              {data.otherProjects.map((p) => (
                <li key={p.id}>
                  <TrackedLink slug={slug} projectId={p.id} href={p.repoUrl || p.liveUrl}>{p.title}</TrackedLink>
                  {!p.repoUrl && !p.liveUrl && <span>{p.title}</span>}
                  <span className="m-other-desc">{p.description}</span>
                </li>
              ))}
            </ul>
          </section>
        )}

        {data.privateProjects?.length > 0 && (
          <section className="m-section">
            <h2>Private work</h2>
            <ul className="m-other m-private">
              {data.privateProjects.map((p) => (
                <li key={p.id}>
                  <span className="m-private-name">🔒 {p.title}</span>
                  <span className="m-other-desc">{p.description || [p.language, 'Private repository'].filter(Boolean).join(' · ')}</span>
                </li>
              ))}
            </ul>
            <p className="m-private-note">Private repositories — code available on request.</p>
          </section>
        )}

        {data.languages.length > 0 && (
          <section className="m-section">
            <h2>Languages</h2>
            <div className="m-langbar" role="img" aria-label={data.languages.map((l) => `${l.name} ${l.pct}%`).join(', ')}>
              {data.languages.map((l, i) => <span key={l.name} style={{ width: `${l.pct}%`, background: langColor(l.name, i) }} />)}
            </div>
            <ul className="m-langs">
              {data.languages.map((l, i) => (
                <li key={l.name}><i style={{ background: langColor(l.name, i) }} />{l.name} <span>{l.pct}%</span></li>
              ))}
            </ul>
            {skills && <p className="m-skills">Also: {skills.items.map((s) => s.title).join(' · ')}</p>}
          </section>
        )}

        {data.contributions && (
          <section className="m-section">
            <h2>{data.contributions.total} contributions this year{data.privateStats?.contributions ? ` (+${data.privateStats.contributions} private)` : ''}</h2>
            <Heatmap contributions={data.contributions} accent={data.theme?.accent} />
          </section>
        )}

        {[exp, edu, ach].filter(Boolean).map((s) => (
          <section key={s.type} className="m-section">
            <h2>{s.title || s.type.charAt(0) + s.type.slice(1).toLowerCase()}</h2>
            <ul className="m-timeline">
              {s.items.map((it, i) => (
                <li key={i}>
                  <div className="m-tl-head"><strong>{it.title}</strong>{it.subtitle && <span> — {it.subtitle}</span>}<em>{it.period}</em></div>
                  {it.description && <p>{it.description}</p>}
                </li>
              ))}
            </ul>
          </section>
        ))}

        <footer className="m-cta">
          <TrackedLink slug={slug} type="RESUME_DOWNLOAD" href={resumeUrl(data.slug)} className="m-btn" download>Download resume</TrackedLink>
          <Footer data={data} />
        </footer>
      </div>
    </div>
  );
}
