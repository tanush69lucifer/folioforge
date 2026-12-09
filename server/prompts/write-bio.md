Also write, for the developer as a whole:
- "headline": max 80 characters, e.g. "Full-stack developer building fast, accessible web apps".
- "bio": exactly 3 short lines joined by spaces, max 380 characters, first person, confident but honest.
  Base it on their GitHub bio, location, top languages and the projects above. No markdown, no HTML, no emojis.

Return ONLY valid JSON with this exact shape:
{ "headline": string, "bio": string, "projects": [ { "name": string, "description": string, "tags": string[] } ] }
