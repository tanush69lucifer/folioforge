import TrackedLink from './TrackedLink';
import { Avatar, Footer, resumeUrl, sectionOf, themeClass, themeStyle } from './shared';
import Donut, { Legend } from '../charts/Donut';
import Heatmap from '../charts/Heatmap';

/** BENTO — grid of rounded cards, gradients, big stats. */
export default function Bento({ data, preview = false }) {
  const slug = preview ? null : data.slug;
  const exp = sectionOf(data, 'EXPERIENCE');
  const edu = sectionOf(data, 'EDUCATION');
  const ach = sectionOf(data, 'ACHIEVEMENT');
  const skills = sectionOf(data, 'SKILLS');
  const totalStars = [...data.featured, ...data.otherProjects].reduce((s, p) => s + (p.stars || 0), 0);
  return (
    <div className={themeClass('bento', data.theme)} style={themeStyle(data.theme)}>
      <div className="b-wrap">
        <div className="b-grid">
          <section className="b-card b-hero">
            <div className="b-hero-top">
              <Avatar src={data.avatarUrl} name={data.name} size={72} />
              <span className="b-pill"><i className="b-live" /> Open to opportunities</span>
            </div>
            <h1>{data.name}</h1>
            {data.headline && <p className="b-headline">{data.headline}</p>}
            <div className="b-actions">
              <TrackedLink slug={slug} type="RESUME_DOWNLOAD" href={resumeUrl(data.slug)} className="b-btn" download>Download resume</TrackedLink>
              {data.githubUrl && <a className="b-btn ghost" href={data.githubUrl} target="_blank" rel="noopener noreferrer">GitHub ↗</a>}
              {data.email && <a className="b-btn ghost" href={`mailto:${data.email}`}>Email</a>}
            </div>
          </section>

          <section className="b-card b-about">
            <h2>About</h2>
            <p>{data.bio || 'Developer building in public.'}</p>
            {data.location && <p className="b-loc">📍 {data.location}</p>}
          </section>

          <section className="b-card b-stat"><span className="b-num">{data.publicRepos}</span><span>public repos{data.privateStats?.totalPrivate ? ` · +${data.privateStats.totalPrivate} private` : ''}</span></section>
          <section className="b-card b-stat b-stat-accent"><span className="b-num">{totalStars}</span><span>stars earned</span></section>
          <section className="b-card b-stat"><span className="b-num">{data.followers}</span><span>followers</span></section>

          <section className="b-card b-langs">
            <h2>Languages</h2>
            <div className="b-langs-row">
              <Donut data={data.languages} size={140} stroke={18} />
              <Legend data={data.languages} />
            </div>
          </section>

          {data.featured.map((p, i) => (
            <article key={p.id} className={`b-card b-project ${i === 0 ? 'b-project-wide' : ''}`}>
              <div className="b-project-top">
                <span className="b-lang">{p.language || 'Project'}</span>
                {p.stars > 0 && <span className="b-stars">★ {p.stars}</span>}
              </div>
              <h3>{p.title}</h3>
              <p>{p.description}</p>
              <div className="b-tags">{p.tags.map((t) => <span key={t}>{t}</span>)}</div>
              <div className="b-project-links">
                <TrackedLink slug={slug} projectId={p.id} href={p.liveUrl} className="b-link">Live demo ↗</TrackedLink>
                <TrackedLink slug={slug} projectId={p.id} href={p.repoUrl} className="b-link">Code ↗</TrackedLink>
              </div>
            </article>
          ))}
          {data.featured.length === 0 && <section className="b-card b-project-wide"><h3>No projects yet</h3><p>Add projects in the editor.</p></section>}

          {data.privateProjects?.length > 0 && (
            <section className="b-card b-other b-private">
              <h2>🔒 Private work</h2>
              <div className="b-other-grid">
                {data.privateProjects.map((p) => (
                  <div key={p.id} className="b-mini b-mini-private">
                    <strong>{p.title}</strong>
                    <span>{p.description || 'Private repository'}</span>
                    {p.language && <em>{p.language}</em>}
                  </div>
                ))}
              </div>
              <p className="b-private-note">Code available on request.</p>
            </section>
          )}

          {data.contributions && (
            <section className="b-card b-heat">
              <h2>{data.contributions.total} contributions in the last year{data.privateStats?.contributions ? ` (+${data.privateStats.contributions} private)` : ''}</h2>
              <Heatmap contributions={data.contributions} accent={data.theme?.accent} />
            </section>
          )}

          {[exp, edu, ach].filter(Boolean).map((s) => (
            <section key={s.type} className="b-card b-list">
              <h2>{s.title || s.type.toLowerCase()}</h2>
              {s.items.map((it, i) => (
                <div key={i} className="b-item">
                  <strong>{it.title}</strong>
                  <span>{[it.subtitle, it.period].filter(Boolean).join(' · ')}</span>
                  {it.description && <p>{it.description}</p>}
                </div>
              ))}
            </section>
          ))}

          {skills && (
            <section className="b-card b-list">
              <h2>Toolbox</h2>
              <div className="b-tags">{skills.items.map((s) => <span key={s.title}>{s.title}</span>)}</div>
            </section>
          )}

          {data.otherProjects.length > 0 && (
            <section className="b-card b-other">
              <h2>More on GitHub</h2>
              <div className="b-other-grid">
                {data.otherProjects.map((p) => (
                  <TrackedLink key={p.id} slug={slug} projectId={p.id} href={p.repoUrl || p.liveUrl} className="b-mini">
                    <strong>{p.title}</strong>
                    <span>{p.description}</span>
                  </TrackedLink>
                ))}
              </div>
            </section>
          )}
        </div>
        <Footer data={data} />
      </div>
    </div>
  );
}
