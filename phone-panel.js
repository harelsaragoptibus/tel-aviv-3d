// The page around the map on phones: menu, language, map buttons, tour, weather text, labels of streets and neighbourhoods, error screen.
// Everything here works on the elements index.html already has; what the phone edition does not offer is hidden, never left dead.
import { WORDS, HOODS, ORIGIN, DEGREE, COUNTS } from './phone-words.js?v=142';
import { placeOf, placeDistance, englishStreet } from './find.js?v=142';
const $ = (id) => document.getElementById(id), PLACE_HE = { Rothschild: 'שדרות רוטשילד', Azrieli: 'עזריאלי', 'Old Jaffa': 'יפו העתיקה', Florentin: 'פלורנטין', 'Dizengoff Sq.': 'כיכר דיזנגוף', 'Old Port': 'נמל תל אביב', 'Yarkon Park': 'פארק הירקון', 'Ramat Aviv': 'רמת אביב', 'Savidor station': 'תחנת סבידור' };

export function firstLanguage(params) { const l = params.get('l'); if (l === 'he' || l === 'en') return l; try { const v = localStorage.getItem('tlv3d-lang'); if (v === 'he' || v === 'en') return v; } catch {} return (navigator.language || '').toLowerCase().startsWith('he') ? 'he' : 'en'; }

// A screen that says what went wrong and offers a way on. It needs no three.js, so it also works when three.js is what failed.
export function trouble(lang, kind, retry) {
  const W = WORDS[lang] || WORDS.en; let el = $('phone-error'); if (!el) { el = document.createElement('div'); el.id = 'phone-error'; el.setAttribute('role', 'alertdialog'); document.body.append(el); }
  el.dir = lang === 'he' ? 'rtl' : 'ltr'; el.innerHTML = '<div><b></b><p></p><button type="button"></button></div>'; el.querySelector('b').textContent = W.errT; el.querySelector('p').textContent = W[kind] || W.errNet; const b = el.querySelector('button'); b.textContent = W.retry; b.onclick = () => { b.disabled = true; retry(); }; el.hidden = false; $('loading')?.classList.add('navigable'); const s = $('preview-status'); if (s) s.hidden = true;
}
export const calm = () => { const el = $('phone-error'); if (el) el.hidden = true; };

export function panels(api) { // api: lang, setLang, setTod, tod, flyTo, dist, camera, places, layers(name, on), say, share, shot, buses(), weather(w, on), emit
  let lang = api.lang; const W = () => WORDS[lang], t = (k, v) => { let x = W()[k] ?? k; if (v) for (const [a, b] of Object.entries(v)) x = x.replace(`{${a}}`, b); return x; }, nf = (n) => Number(n).toLocaleString(lang === 'en' ? 'en-US' : 'he-IL');
  const hide = (el) => { if (el) el.hidden = true; };
  // not part of the phone edition: photographic view, colouring by era, estimates, speeds, shops, generated trees
  for (const id of ['b-photo', 'speed-legend', 'age-legend', 'hint', 'ph-attr']) hide($(id)); for (const id of ['t-speed', 't-age', 't-est', 't-pois', 't-gen']) hide($(id)?.closest('label'));

  // ---- menu
  const panel = $('panel'), min = (m) => { panel.classList.toggle('min', m); $('collapse').textContent = m ? '+' : '–'; $('collapse').setAttribute('aria-label', m ? t('menu') : t('closeP')); $('collapse').title = m ? t('menu') : t('closeP'); $('panel-more').setAttribute('aria-expanded', String(!m)); };
  $('collapse').onclick = () => { min(!panel.classList.contains('min')); }; $('panel-more').onclick = () => min(false);
  document.querySelectorAll('#tod button').forEach((b) => { b.onclick = () => { api.setTod(b.dataset.v); tod(); }; }); const tod = () => document.querySelectorAll('#tod button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === api.tod())));
  for (const [id, name] of [['t-buses', 'buses'], ['t-labels', 'labels'], ['t-trees', 'trees'], ['t-hoods', 'names'], ['t-weather', 'weather']]) $(id).onchange = (e) => api.layers(name, e.target.checked);
  const more = document.createElement('p'); more.className = 'foot'; more.innerHTML = '<span></span> <a></a>'; panel.querySelector('p.foot').after(more); more.querySelector('a').href = '?full=1' + location.hash; more.querySelector('a').style.color = 'var(--accent)'; more.querySelector('a').addEventListener('click', (e) => { e.currentTarget.href = '?full=1' + location.hash; });

  // ---- info sheet: while something is selected the map buttons make room and the sheet has its own close button
  const info = $('info'); new MutationObserver(() => { const on = !info.hidden; document.body.classList.toggle('has-info', on); if (on) min(true); if (on && !$('info-x')) { const b = document.createElement('button'); b.id = 'info-x'; b.type = 'button'; b.textContent = '✕'; b.setAttribute('aria-label', t('closeP')); info.prepend(b); } }).observe(info, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  info.addEventListener('click', (e) => { if (e.target.id === 'info-x') { info.hidden = true; api.emit('close'); } });

  // ---- buttons
  $('b-north').onclick = () => { stop(); api.north(); }; $('b-share').onclick = api.share; $('b-shot').onclick = api.shot; $('b-help').onclick = () => { $('help').hidden = !$('help').hidden; }; $('help').onclick = () => hide($('help'));
  $('b-locate').onclick = () => { stop(); if (!navigator.geolocation) return api.say(t('geoFail')); navigator.geolocation.getCurrentPosition((p) => { const x = (p.coords.longitude - ORIGIN[0]) * DEGREE[0], y = (p.coords.latitude - ORIGIN[1]) * DEGREE[1]; if (Math.abs(x) > 6800 || Math.abs(y) > 7600) return api.say(t('outside')); api.here(x, y); api.say(t('youHere'), 4000); }, () => api.say(t('geoFail')), { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }); };
  let on = false, timer = 0, at = 0; function stop() { if (!on) return; on = false; clearTimeout(timer); $('b-tour').setAttribute('aria-pressed', 'false'); api.touring(false); }
  const step = () => { if (!on) return; const p = api.places[at++ % api.places.length], pl = placeOf(p.p); api.flyTo(pl.p[0], pl.p[1], placeDistance(pl, api.camera.aspect), pl.v[1] + Math.random() * .8 - .4, pl.v[2]); api.say(lang === 'en' ? p.n : PLACE_HE[p.n] || p.n, 4500); timer = setTimeout(step, 9000); };
  $('b-tour').onclick = () => { if (on) return stop(); on = true; at = 0; $('b-tour').setAttribute('aria-pressed', 'true'); api.touring(true); step(); };
  $('lang').onclick = () => { lang = lang === 'en' ? 'he' : 'en'; words(); api.setLang(lang); };

  // ---- weather: only a line of text and the colour of the sky
  let wx = null; const wxLine = () => { let best = 0; if (wx) for (const k of Object.keys(W().wx).map(Number)) if (wx.weather_code >= k) best = k; $('weather').textContent = wx ? `${Math.round(wx.temperature_2m)}° · ${W().wx[best]} · ${t('wind', { v: Math.round(wx.wind_speed_10m) })}` : ''; };
  async function weather() { if (document.hidden) return; try { const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=32.08&longitude=34.78&current=temperature_2m,precipitation,cloud_cover,wind_speed_10m,wind_direction_10m,weather_code'); wx = (await r.json()).current || wx; } catch {} wxLine(); api.weather(wx); }

  function words() {
    document.documentElement.lang = lang; document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'; document.title = t('title');
    document.querySelectorAll('[data-i18n]').forEach((el) => { const v = W()[el.dataset.i18n]; if (typeof v === 'string') el.textContent = v; }); $('lang').textContent = lang === 'en' ? 'עב' : 'EN';
    for (const [id, k] of [['b-north', 'north'], ['b-locate', 'locate'], ['b-share', 'share'], ['b-shot', 'shot'], ['b-tour', 'tour'], ['b-help', 'helpT']]) { const s = t(k).replace(/ \(.\)$/, ''); $(id).title = s; $(id).setAttribute('aria-label', s); }
    $('help').innerHTML = `<h2>${t('touchTitle')}</h2><dl>${W().touchKeys.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`; more.firstChild.textContent = t('edition'); more.lastChild.textContent = t('full');
    $('stats').innerHTML = [['sBuildings', COUNTS.buildings], ['sRoads', COUNTS.roads], ['sStops', COUNTS.busStops], ['sTrees', COUNTS.treesSurvey + COUNTS.treesOsm], ['sTreesGen', COUNTS.treesGenerated]].map(([k, v]) => `<dt>${t(k)}</dt><dd>${nf(v)}</dd>`).join('');
    min(panel.classList.contains('min')); wxLine(); try { localStorage.setItem('tlv3d-lang', lang); } catch {}
  }

  // ---- names on the map: neighbourhoods from high up, streets lower down. A few HTML labels, moved with the picture.
  let shown = [], streets = []; const pool = []; const order = HOODS.slice().sort((a, b) => b[4] - a[4]);
  function choose(project, height, dist, names, W_, H_) { // which labels have room; four times a second at most
    shown = []; if (!names || dist < 1100) return; const high = true, list = high ? order : streets, gapX = high ? 104 : 120, gapY = high ? 34 : 62, max = high ? 14 : dist < 90 ? 3 : 6; if (dist > 15000) return; const used = new Set();
    for (const s of list) { const p = project(s[0] ?? s.x, s[1] ?? s.y, 25 + height(s[0], s[1])); if (!p || !high && p.w > Math.max(330, dist * 1.9) || p.x < 46 || p.x > W_ - 46 || p.y < 74 || p.y > H_ - 40) continue; const he = high ? s[2] : s.he, en = high ? s[3] : englishStreet(s.he, s.en), name = lang === 'he' ? he : en || he; if (!name || used.has(name) || shown.some((q) => Math.abs(q.px - p.x) < gapX && Math.abs(q.py - p.y) < gapY)) continue; used.add(name); shown.push({ x: s[0] ?? s.x, y: s[1] ?? s.y, h: 25 + height(s[0], s[1]), name, px: p.x, py: p.y, high }); if (shown.length >= max) break; }
  }
  function place(project, height) { let n = 0; for (const s of shown) { const p = project(s.x, s.y, s.h); if (!p) continue; let el = pool[n]; if (!el) { el = document.createElement('div'); pool.push(el); $('hoods').append(el); } n++; const c = 'hood' + (s.high ? '' : ' street'); if (el.className !== c) el.className = c; if (el.textContent !== s.name) el.textContent = s.name; el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`; el.style.display = ''; } for (; n < pool.length; n++) pool[n].style.display = 'none'; }
  function status() { const b = api.buses(), badge = $('bus-badge'); let n = 0; try { n = b?.count?.() || 0; } catch {} if (b === undefined) return; if (b?.ownsStatus) return; badge.className = 'badge ' + (n ? 'live' : ''); badge.textContent = n ? t('live') : t('offline'); $('bus-count').textContent = n ? t('onMap', { n: nf(n) }) : ''; if (!b) $('bus-note').textContent = t('noBus'); $('bus-clock').textContent = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit' }).format(new Date()); }
  words(); tod(); min(true); setTimeout(weather, 2500); setInterval(weather, 600e3); setInterval(() => { if (!document.hidden) status(); }, 5000);
  return { t, stop, choose, place, status, streets(s) { streets = s; }, get touring() { return on; } };
}
