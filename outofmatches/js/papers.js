// The sheets of paper: about us, sources, the true story, chapters and "not out yet". All words come from content.json.
const e = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])
const out = (url, t) => url ? `<a href="${e(url)}" target="_blank" rel="noopener">${t}</a>` : t
const secs = t => t.split(':').reduce((a, b) => a * 60 + +b, 0)
export function paper(name, C) {
  const s = C.stories.find(q => q.id === 'arctic'), soon = C.stories.filter(q => q.status === 'COMING SOON')
  if (name === 'about') return [`<h2 id="pt">About us</h2><p class="lead">${e(C.about.opening)}</p><p>${e(C.about.text)}</p><p>${e(C.about.line)}</p><h3>Next stories</h3><ul>${soon.map(q => `<li>${e(q.title)}<br><span class="stamp">COMING SOON</span></li>`).join('')}</ul>`]
  if (name === 'stories') return [`<h2 id="pt">Stories</h2><ul>${C.stories.map(q => `<li>${q.status === 'COMING SOON' ? e(q.title) + '<br><span class="stamp">COMING SOON</span>' : `<a href="#${q.id}">${e(q.title)}</a>`}</li>`).join('')}</ul>`]
  if (name === 'sources') return [`<h2 id="pt">Sources</h2><p>For “${e(s.title)}”.</p><ul>${s.sources.map(q => `<li>${out(q.url, e(q.text))}${q.main ? '<br><span class="note">Our main source: his own account.</span>' : ''}</li>`).join('')}</ul><h3>Where the accounts differ</h3><ul>${s.whereAccountsDiffer.map(q => `<li><strong>${e(q.q)}</strong><br>${e(q.a)}</li>`).join('')}</ul>`]
  if (name === 'story') return [`<h2 id="pt">The true story</h2><p class="lead">${e(s.summary)}</p>${s.notes.map(n => `<p class="note">${e(n)}</p>`).join('')}<p><a href="#map">Follow them on the map</a></p><p><a href="#sources">See the sources</a></p>`]
  if (name === 'chapters') return [`<h2 id="pt">Chapters</h2><ol class="ch">${s.chapters.map(([t, n]) => `<li><b>${t}</b><span>${s.youtubeUrl ? out(s.youtubeUrl + (s.youtubeUrl.includes('?') ? '&' : '?') + 't=' + secs(t), e(n)) : e(n)}</span></li>`).join('')}</ol>${s.youtubeUrl ? '' : '<p class="note">The video isn’t out yet.</p>'}`]
  if (name === 'watch') return [`<h2 id="pt">Not out yet</h2><p>This video isn’t public yet. It will be on YouTube, at ${e(C.about.youtubeHandle)}.</p>`, 'small']
  return null
}
