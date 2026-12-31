// Nikke Library — raids: Union Raid, Solo Raid, Interception, Simulation Room Overclock, Raid Rush and the Solo Raid Museum.
// A Union/Solo boss page shows every difficulty and tier of that boss in its season.
const Raids = (() => {
  const r = {
    catalogue: null,
    kind: store.get('raidKind', 'union'), // 'union' | 'solo' | 'intercept' | 'overclock' | 'raidrush' | 'museum'
    current: null,
  };
  const KINDS = ['union', 'solo', 'intercept', 'overclock', 'raidrush', 'museum'];
  const seasonal = (kind) => kind === 'union' || kind === 'solo';
  const href = (kind, boss, season) => (seasonal(kind) ? `#/raid/${kind}/${season}/${boss}` : `#/raid/${kind}/${boss}`);
  // Overclock seasons carry their own label (max OC level) instead of a level range.
  const levelRange = (b) => b.meta || (b.lvMin === b.lvMax ? `Lv ${b.lvMin}` : `Lv ${b.lvMin}–${b.lvMax}`);
  const diffTag = (d) => (d === 'Normal' ? '' : `<span class="tag diff-${d.toLowerCase()}">${d.toUpperCase()}</span>`);
  const gradeClass = (g) => `grade-${String(g || '').toLowerCase()}`;

  async function enter() {
    if (!r.catalogue) r.catalogue = await (await apiFetch('/api/raids')).json();
    renderTabs();
    renderTree();
  }

  function renderTabs() {
    $('#cat-tabs').innerHTML = KINDS.filter((k) => r.catalogue[k]).map((kind) => {
      const c = r.catalogue[kind];
      const n = seasonal(kind) ? c.seasons.length : c.seasons.reduce((s, g) => s + g.bosses.length, 0);
      return `<button class="cat-tab ${r.kind === kind ? 'active' : ''}" data-kind="${kind}">${esc(c.label)}<span class="n">${n}</span></button>`;
    }).join('');
    $('#cat-tabs').querySelectorAll('[data-kind]').forEach((b) => b.onclick = () => {
      r.kind = b.dataset.kind; store.set('raidKind', r.kind); renderTabs(); renderTree();
    });
  }

  // Groups are seasons (Union/Solo, newest first), interception tiers or museum halls.
  function renderTree() {
    const f = state.filter;
    const groups = r.catalogue[r.kind].seasons;
    const html = groups.map((g, i) => {
      const hit = !f || g.title.toLowerCase().includes(f);
      const bosses = hit ? g.bosses : g.bosses.filter((b) => b.name.toLowerCase().includes(f));
      if (!bosses.length) return '';
      const isCurrent = r.current && r.current.kind === r.kind && (seasonal(r.kind) ? r.current.season.id === g.id : g.bosses.some((b) => b.key === r.current.boss.key));
      const open = isCurrent || (f && !hit) || !seasonal(r.kind) || (!r.current && i === 0);
      return `<details class="group" ${open ? 'open' : ''}>
        <summary>${esc(g.title)}<span class="count">${bosses.length}</span></summary>
        ${bosses.map((b) => {
          const active = r.current && r.current.kind === r.kind && r.current.boss.key === b.key && (!seasonal(r.kind) || r.current.season.id === g.id);
          const tags = b.difficulties ? b.difficulties.map((d) => diffTag(d.difficulty)).join('') : '';
          return `<a class="scene-link ${active ? 'active' : ''}" href="${href(r.kind, b.key, g.id)}">
            <span>${b.slot ? `${b.slot} · ` : ''}${esc(b.short || b.name)}${tags}</span><span class="lines">${levelRange(b)}</span></a>`;
        }).join('')}
      </details>`;
    }).join('');
    $('#tree').innerHTML = html || '<p class="key" style="padding:12px">No matches.</p>';
    $('#tree .scene-link.active')?.scrollIntoView({ block: 'nearest' });
  }

  async function route() {
    const h = location.hash;
    let m;
    if ((m = h.match(/^#\/raid\/(union|solo)\/(\d+)$/))) {
      // Old per-tier link: find its boss page.
      const res = await apiFetch(`/api/raid?kind=${m[1]}&id=${m[2]}`);
      if (res.ok) { const b = await res.json(); location.replace(href(m[1], b.boss, b.season)); return; }
    }
    let url = null;
    if ((m = h.match(/^#\/raid\/(union|solo)\/(\d+)\/([\w-]+)/))) url = `/api/raid?kind=${m[1]}&season=${m[2]}&boss=${m[3]}`;
    else if ((m = h.match(/^#\/raid\/(intercept|museum|overclock|raidrush)\/([\w-]+)/))) url = `/api/raid?kind=${m[1]}&boss=${m[2]}`;
    if (!url) {
      r.current = null;
      m = h.match(/^#\/raids\/(union|solo|overclock)(?:\/(\d+))?/);
      if (m && m[1] !== r.kind) { r.kind = m[1]; store.set('raidKind', r.kind); renderTabs(); }
      renderTree();
      $('#reader').scrollTop = 0;
      if (m?.[1] === 'overclock') return overclockHub();
      return m ? (m[2] ? seasonHub(m[1], Number(m[2])) : seasonsHub(m[1])) : overview();
    }
    const res = await apiFetch(url);
    if (!res.ok) { $('#reader').innerHTML = '<div class="error">Raid not found.</div>'; return; }
    r.current = await res.json();
    if (r.current.kind !== r.kind) { r.kind = r.current.kind; store.set('raidKind', r.kind); renderTabs(); }
    renderTree();
    ({ union: bossPage, solo: bossPage, intercept: interceptPage, overclock: overclockPage, raidrush: raidRushPage, museum: museumPage })[r.current.kind]();
    $('#reader').scrollTop = 0;
  }

  // Landing hubs: the section, all seasons of a kind, one season's bosses.
  const artSrc = (b) => (b.art ? `img/icons-monster/${b.art.toLowerCase()}.webp` : null);
  const diffText = (b) => (b.difficulties || []).map((d) => d.difficulty).filter((d) => d !== 'Normal').join(', ');
  const bossCard = (kind, b, season, text) => ({
    href: href(kind, b.key, season), title: b.short || b.name, img: artSrc(b),
    text: [text, levelRange(b), diffText(b)].filter(Boolean).join(' · '),
  });
  const SOLO_LATEST = 8;

  function overview() {
    const c = r.catalogue;
    const [union, solo] = [c.union.seasons[0], c.solo.seasons];
    const count = (k) => c[k]?.seasons.reduce((s, g) => s + g.bosses.length, 0) || 0;
    $('#reader').innerHTML = hubHtml({
      title: 'Raids',
      text: `${c.union.seasons.length} Union Raid seasons, ${solo.length} Solo Raid seasons, ${count('intercept')} Interception bosses, ${count('overclock')} Overclock seasons, Raid Rush and ${count('museum')} Museum bosses.`,
      groups: [
        { title: `Union Raid · latest (${union.title})`, cards: union.bosses.map((b) => bossCard('union', b, union.id, b.slot ? `Boss ${b.slot}` : null)) },
        { title: 'Solo Raid · latest seasons', cards: solo.slice(0, SOLO_LATEST).flatMap((s) => s.bosses.map((b) => bossCard('solo', b, s.id, s.title))) },
        ...(c.raidrush?.seasons || []).map((g) => ({ title: g.title, cards: g.bosses.map((b) => (b.meta
          ? { href: href('raidrush', b.key), title: b.name, n: `${g.bosses.length - 1} bosses`, text: 'Rush Point rewards, union ranking and trophies.' }
          : bossCard('raidrush', b, null, [b.element, b.soloSeason ? `Solo S${b.soloSeason}` : null].filter(Boolean).join(' · ')))) })),
        { title: 'All seasons', cards: ['union', 'solo'].map((k) => ({
          href: `#/raids/${k}`, title: c[k].label, n: `${c[k].seasons.length} seasons`, img: artSrc(c[k].seasons[0].bosses[0]),
          text: `Every ${c[k].label} season, newest first.` })) },
        ...c.intercept.seasons.map((g) => ({ title: g.title, cards: g.bosses.map((b) => bossCard('intercept', b, null, null)) })),
        { title: 'Simulation Room Overclock · latest seasons', cards: [...ocCards(c.overclock.seasons[0].bosses.slice(0, 4)),
          { href: '#/raids/overclock', title: 'All Overclock seasons', n: `${count('overclock')} seasons`, text: 'Penalties, OC levels and stage pools.' }] },
        ...c.museum.seasons.map((g) => ({
          title: `${c.museum.label} · ${g.title}`,
          cards: g.bosses.map((b) => bossCard('museum', b, null, b.soloSeason ? `Solo S${b.soloSeason}` : null)),
        })),
      ],
    });
  }

  const ocCards = (seasons) => seasons.map((s) => ({
    href: href('overclock', s.key), title: s.name, img: artSrc(s), n: s.meta,
    text: [s.bossName, `${s.battles} battles`].filter(Boolean).join(' · '),
  }));

  function overclockHub() {
    const c = r.catalogue.overclock;
    $('#reader').innerHTML = hubHtml({
      title: 'Simulation Room Overclock',
      text: 'Every Overclock season: its penalty options, OC levels and stage pool (bosses and battles). Newest first.',
      groups: c.seasons.map((g) => ({ title: g.title, cards: ocCards(g.bosses) })),
    });
  }

  function seasonsHub(kind) {
    const c = r.catalogue[kind];
    $('#reader').innerHTML = hubHtml({
      title: c.label,
      text: `${c.seasons.length} seasons, newest first.`,
      groups: [{ cards: c.seasons.map((s) => ({
        // A one-boss season (Solo Raid) goes straight to the boss.
        href: s.bosses.length === 1 ? href(kind, s.bosses[0].key, s.id) : `#/raids/${kind}/${s.id}`, title: s.title, img: artSrc(s.bosses[0]),
        n: `${s.bosses.length} boss${s.bosses.length > 1 ? 'es' : ''}`, text: s.bosses.map((b) => b.name).join(', '),
      })) }],
    });
  }

  function seasonHub(kind, seasonId) {
    const c = r.catalogue[kind];
    const s = c.seasons.find((x) => x.id === seasonId);
    if (!s) { $('#reader').innerHTML = '<div class="error">Season not found.</div>'; return; }
    $('#reader').innerHTML = hubHtml({
      title: `${c.label} · ${s.title}`,
      groups: [{ cards: s.bosses.map((b) => bossCard(kind, b, s.id, b.slot ? `Boss ${b.slot}` : null)) },
        { cards: [{ href: `#/raids/${kind}`, title: `All ${c.label} seasons`, n: c.seasons.length }] }],
    });
  }

  const head = (crumb, title, desc, badges = '') => `<div class="scene-head">
      <div class="crumb">${crumb.filter(Boolean).map(esc).join(' · ')}</div>
      <div class="scene-title">${title}</div>
      ${desc ? `<p class="album-desc">${esc(desc)}</p>` : ''}
      ${badges ? `<div class="toolbar">${badges}</div>` : ''}</div>`;
  const badge = (t) => `<span class="badge">${t}</span>`;

  const rewardList = (reward) => !reward ? '<span class="key">—</span>'
    : [...(reward.userExp ? [{ name: 'Commander EXP', amount: reward.userExp }] : []), ...reward.items]
      .map((i) => `<div>${esc(i.name)} <span class="reward-amt">×${fmtNum(i.amount)}</span>${i.chance < 100 ? ` <span class="chance">${fmtPct(i.chance, 2)}</span>` : ''}${boxToggle(i)}</div>`).join('');

  // Enemy roster. When the wave is used at several tiers, stats show at the lowest
  // and highest of them, each in its own column.
  function rosterRange(b) {
    const targets = new Set(b.targets.map((t) => t.id));
    const two = b.lvHi !== b.lvLo;
    const statHead = (lv) => ['HP', 'ATK', 'DEF'].map((s) => `<th class="num">${s}${two ? ` <span class="key">Lv ${lv}</span>` : ''}</th>`).join('');
    const statCells = (st) => `<td class="num">${fmtShort(st.hp)}</td><td class="num">${fmtShort(st.atk)}</td><td class="num">${fmtShort(st.def)}</td>`;
    return `<div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th>Enemy</th><th>Grade</th><th>Element</th>
      ${statHead(b.lvLo)}${two ? statHead(b.lvHi) : ''}</tr></thead><tbody>
      ${[...b.enemies].sort((x, y) => (y.statsHi?.hp ?? 0) - (x.statsHi?.hp ?? 0)).map((e) => `<tr class="${targets.has(e.id) ? 'is-target' : ''}">
        <td><div class="roster-name">${gameImg('icons-monster', e.art, 'roster-art')}<span>${esc(e.name)}${targets.has(e.id) ? ' <span class="tag target">TARGET</span>' : ''}</span></div></td>
        <td><span class="grade ${gradeClass(e.grade)}">${esc(e.grade || '—')}</span></td><td>${esc((e.element || []).join(', ') || '—')}</td>
        ${e.stats ? statCells(e.stats) + (two ? statCells(e.statsHi) : '')
          : `<td class="num key" colspan="${two ? 6 : 3}">no stat data</td>`}</tr>`).join('')}
      </tbody></table></div>`;
  }

  // HP stages: each step's HP is its damage window; the boss's level (and stats)
  // can rise as steps pass. Steps where the level goes up are marked.
  function hpStagesTable(stages, { rewards = false } = {}) {
    const bonusCols = rewards ? Math.max(0, ...stages.map((s) => (s.bonus || []).length)) : 0;
    return `<div class="table-scroll"><table class="roster keep-cols sticky-first hp-stages"><thead><tr>
      <th class="num">Stage</th><th class="num">From dmg</th><th class="num">Stage HP</th><th class="num">Lv</th><th class="num">ATK</th><th class="num">DEF</th>
      ${rewards ? `<th>Rewards</th>${Array.from({ length: bonusCols }, (_, i) => `<th>Bonus${bonusCols > 1 ? ` ${i + 1}` : ''}</th>`).join('')}` : ''}</tr></thead><tbody>
      ${stages.map((s, i) => {
        const up = i > 0 && s.lv > stages[i - 1].lv;
        return `<tr><td class="num">${s.step}</td>
          <td class="num">${fmtShort(s.from)}</td>
          <td class="num">${s.hp != null ? fmtShort(s.hp) : '∞'}</td>
          <td class="num">${s.lv}${up ? ' <span class="lv-up" title="Boss level rises at this stage">▲</span>' : ''}</td>
          <td class="num">${fmtShort(s.atk)}</td><td class="num">${fmtShort(s.def)}</td>
          ${rewards ? `<td class="obtain">${rewardList(s.reward)}</td>${Array.from({ length: bonusCols }, (_, j) =>
            `<td class="obtain">${rewardList(s.bonus?.[j])}</td>`).join('')}` : ''}</tr>`;
      }).join('')}
      </tbody></table></div>`;
  }
  const hpNote = (rewards) => `<p class="key note">From dmg is the total damage at which the stage starts; Stage HP is the damage needed to clear it (∞ = last stage, no limit).
    ATK and DEF are the target's stats at the stage's level; ▲ marks a level rise.${rewards ? ' Bonus rewards are extra drops for reaching the same stage; percentages are drop chances.' : ''}</p>`;

  const wavesHtml = (b) => b.waves.map((w, i) => `<div class="wave"><span class="wave-n">${i + 1}</span><div class="enemies">${w.map((e) => `
    <span class="enemy ${gradeClass(e.grade)}">${e.element?.length ? `<span class="elem elem-${esc(e.element[0].toLowerCase())}"></span>` : ''}
    <span class="enemy-name">${esc(e.name)}</span>${e.count > 1 ? `<span class="x">×${e.count}</span>` : ''}${window.spawnTime ? window.spawnTime(e) : ''}</span>`).join('')}</div></div>`).join('');

  function bossPage() {
    const x = r.current;
    const tl = x.tierLabel;
    const badges = x.difficulties.map((d) => badge(`${d.difficulty} · ${d.tiers.length} ${tl.toLowerCase()}${d.tiers.length > 1 ? 's' : ''}`)).join('');
    const sections = x.difficulties.map((d) => {
      const hasRewards = d.tiers.some((t) => t.rewards.length);
      const rewardLabels = [...new Set(d.tiers.flatMap((t) => t.rewards.map((w) => w.label)))];
      const tierTable = `<div class="table-scroll"><table class="roster keep-cols sticky-first tier-table"><thead><tr>
          <th class="num">${tl}</th><th class="num">Lv</th><th class="num">Target HP</th><th class="num">ATK</th><th class="num">DEF</th>
          ${hasRewards ? rewardLabels.map((l) => `<th>${l === 'Clear' ? 'Rewards' : `${esc(l)} rewards`}</th>`).join('') : ''}</tr></thead><tbody>
        ${d.tiers.map((t) => `<tr><td class="num">${t.tier}</td><td class="num">${t.lv}</td>
          ${t.target?.stats ? `<td class="num">${fmtShort(t.target.stats.hp)}</td><td class="num">${fmtShort(t.target.stats.atk)}</td><td class="num">${fmtShort(t.target.stats.def)}</td>` : '<td class="num key" colspan="3">—</td>'}
          ${hasRewards ? rewardLabels.map((l) => `<td class="obtain">${rewardList(t.rewards.find((w) => w.label === l)?.reward)}</td>`).join('') : ''}</tr>`).join('')}
        </tbody></table></div>`;
      const battles = d.battles.filter((w) => w.battle).map((w) => {
        const b = w.battle;
        const label = d.battles.length > 1 ? ` <span class="sub">${tl}s ${w.tiers.join(', ')}</span>` : '';
        return `<div class="subhead">Enemies${label} <span class="key">· ${esc(b.theme)} · ${fmtDur(b.battleTime)} limit</span></div>
          ${rosterRange(b)}
          <details class="waves-toggle"><summary>Waves (${b.waves.length})</summary>${wavesHtml(b)}</details>`;
      }).join('');
      const hpStages = d.hpStages.map((set) => `<div class="subhead">HP stages <span class="key">· ${tl} ${set.tiers.join(', ')} · ${set.stages.length} stages</span></div>
        ${hpStagesTable(set.stages)}${hpNote(false)}`).join('');
      return `<section class="card diff-section"><h3>${diffTag(d.difficulty) || '<span class="tag diff-normal">NORMAL</span>'}
          <span class="sub">${d.tiers.length} ${tl.toLowerCase()}${d.tiers.length > 1 ? 's' : ''}</span></h3>
        ${tierTable}${hpStages}${battles}</section>`;
    }).join('');
    $('#reader').innerHTML = head([x.kindLabel, x.season.title, x.boss.slot ? `Boss ${x.boss.slot}` : null], esc(x.boss.name), x.description, badges) +
      `<div class="stage-body">${sections}</div>`;
  }

  function damageTable(rows, title) {
    if (!rows.length) return '';
    return `<section class="card"><h3>${esc(title)} <span class="sub">${rows.length}</span></h3>
      <div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th class="num">From dmg</th><th class="num">To dmg</th><th>Rewards</th></tr></thead><tbody>
      ${rows.map((x) => `<tr><td class="num">${fmtShort(x.min)}</td><td class="num">${x.max ? fmtShort(x.max) : '∞'}</td><td class="obtain">${rewardList(x.reward)}</td></tr>`).join('')}
      </tbody></table></div></section>`;
  }

  function interceptPage() {
    const x = r.current;
    const badges = [badge(`Lv ${x.lv}`), x.characterLv ? badge(`Nikke Lv ${x.characterLv}`) : '', x.tickets ? badge(`${x.tickets} ticket${x.tickets > 1 ? 's' : ''}`) : ''].join('');
    $('#reader').innerHTML = head([x.kindLabel, x.group], esc(x.boss.name), x.description, badges) + `
      <div class="stage-body">
        ${Stages.fieldCard(x.battle)}
        ${x.hpStages ? `<section class="card"><h3>HP stages <span class="sub">${x.hpStages.length}</span></h3>
          ${hpStagesTable(x.hpStages, { rewards: x.hpStages.some((s) => s.reward || s.bonus?.some(Boolean)) })}
          ${hpNote(x.hpStages.some((s) => s.bonus?.some(Boolean)))}</section>` : ''}
        ${Stages.battleCards(x.battle, x.lv)}
        ${damageTable(x.damageRewards, 'Damage rewards')}
        ${x.extraRewards.map((rows, i) => damageTable(rows, x.extraRewards.length > 1 ? `Bonus rewards ${i + 1}` : 'Bonus rewards')).join('')}
      </div>`;
  }

  // Simulation Room Overclock season: stage pools (Boss/Special with full battles, Elite/Normal
  // as lists), OC levels and penalty options.
  function overclockPage() {
    const x = r.current;
    const total = x.pools.reduce((s, p) => s + p.battles.length, 0);
    const maxOc = x.levels.length ? x.levels[x.levels.length - 1].level : 0;
    const badges = [badge(`OC 1–${maxOc}`), badge(`${total} battles`), badge(`${x.penalties.length} penalty groups`),
      x.chapter ? badge(`Difficulty ${x.chapter.difficulty} · Chapter ${x.chapter.chapter}`) : '', x.main ? '' : badge('Beta')].join('');
    const pool = (p) => {
      const full = p.battles.some((b) => b.battle);
      const rows = p.battles.map((b) => `<tr><td><div class="roster-name">${gameImg('icons-monster', b.art, 'roster-art')}<span>${esc(b.name || `Stage ${b.spot}`)}</span></div></td>
        <td>${esc(b.area || '—')}</td><td>${esc(b.element.join(', ') || '—')}</td><td><span class="grade ${gradeClass(b.grade)}">${esc(b.grade || '—')}</span></td>
        <td class="num">${b.time != null ? fmtDur(b.time) : '—'}</td><td class="num">${fmtNum(b.weight)}</td><td class="num">${b.group ?? '—'}</td></tr>`).join('');
      const table = `<div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th>Target</th><th>Area</th><th>Element</th><th>Grade</th>
        <th class="num">Time</th><th class="num">Weight</th><th class="num">Group</th></tr></thead><tbody>${rows}</tbody></table></div>`;
      const battles = full ? p.battles.filter((b) => b.battle).map((b) => `<details class="waves-toggle"><summary>${esc(b.name || `Stage ${b.spot}`)}${b.group ? ` <span class="key">· group ${b.group}</span>` : ''} — enemies and waves</summary>
        <div class="stage-body">${Stages.battleCards(b.battle, p.baseLv)}</div></details>`).join('') : '';
      const lv = p.baseLv != null ? ` · base Lv ${p.baseLv}${p.stepLv ? ` (+${p.stepLv} per stage)` : ''}` : '';
      return `<section class="card"><h3>${esc(p.type)} battles <span class="sub">${p.battles.length}${lv}</span></h3>
        ${full ? table + battles : `<details class="waves-toggle"><summary>Show all ${p.battles.length}</summary>${table}</details>`}</section>`;
    };
    const penalties = `<section class="card"><h3>Penalty options <span class="sub">${x.penalties.length} groups</span></h3>
      <div class="table-scroll"><table class="roster keep-cols sticky-first penalty-table"><thead><tr><th>Penalty</th><th class="num">OC levels</th><th>Effect</th></tr></thead><tbody>
      ${x.penalties.flatMap((g) => g.tiers.map((t, i) => `<tr class="${i === 0 ? 'group-start' : ''}">
        <td>${esc(t.name)}${t.fixed ? ' <span class="tag">FIXED</span>' : ''}${g.infinite ? ' <span class="tag">REPEATABLE</span>' : ''}</td>
        <td class="num">+${t.level}</td><td>${esc(t.description)}</td></tr>`)).join('')}
      </tbody></table></div>
      <p class="key note">Penalties are grouped by type (line between groups), tiers in order. FIXED penalties are always on; REPEATABLE ones can be taken again. Each tier adds its OC levels.</p></section>`;
    const levels = `<section class="card"><h3>OC levels <span class="sub">${x.levels.length}</span></h3>
      <details class="waves-toggle"><summary>Show all levels</summary>
      <div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th class="num">OC</th><th class="num">Enemy Lv +</th><th class="num">Battle power</th><th>Rewards</th></tr></thead><tbody>
      ${x.levels.map((l) => `<tr><td class="num">${l.level}</td><td class="num">${fmtNum(l.enemyLv)}</td><td class="num">${fmtShort(l.power)}</td><td class="obtain">${l.reward ? rewardList(l.reward) : '—'}</td></tr>`).join('')}
      </tbody></table></div></details>
      <p class="key note">Enemy Lv + is added to the battle's base level (inferred). Battle power is the recommended power at that OC level.
        Synchro Device reward boosts are on the <a href="#/progression/simulation">Simulation Room rewards</a> page.</p></section>`;
    $('#reader').innerHTML = head([x.kindLabel, x.group], esc(x.boss.name),
      'Simulation Room Overclock season: the stage pool its runs draw from, the OC levels and the penalty options.', badges) +
      `<div class="stage-body">${x.pools.map(pool).join('')}${levels}${penalties}</div>`;
  }

  // Raid Rush: the season page (Rush Point rewards, union ranking, trophies) or one boss.
  // Step rewards as a grid: a row per step, a column per distinct item (amount in the cell),
  // and a total row, so the same item can be read down one column.
  // "Pick one" select box contents, as an expandable list.
  const pickList = (item) => (item.pick?.length ? `<details class="rr-pick"><summary>Pick 1 of ${item.pick.length}</summary><ul>${item.pick.map((o) =>
    `<li>${esc(o.name)}${o.amount > 1 ? ` ×${fmtNum(o.amount)}` : ''}${o.note ? ` <span class="key">· ${esc(o.note)}</span>` : ''}</li>`).join('')}</ul></details>` : '');

  function rewardGrid(steps, pt) {
    const cols = new Map();
    for (const s of steps) {
      const items = [...(s.reward?.userExp ? [{ type: 'Exp', id: 0, name: 'Commander EXP', amount: s.reward.userExp, chance: 100 }] : []), ...(s.reward?.items || [])];
      s._cells = new Map();
      for (const i of items) {
        const k = `${i.type}:${i.id}`;
        if (!cols.has(k)) cols.set(k, { item: i, total: 0 });
        s._cells.set(k, (s._cells.get(k) || 0) + i.amount);
        cols.get(k).total += i.amount;
      }
    }
    const c = [...cols.entries()];
    return `<div class="table-scroll"><table class="roster keep-cols sticky-first reward-grid"><thead><tr><th class="num">Step</th><th class="num">${esc(pt)}</th>
      ${c.map(([, { item }]) => `<th class="num">${rewardIcon(item)}<div>${esc(item.name)}</div>${boxToggle(item)}${pickList(item)}</th>`).join('')}</tr></thead><tbody>
      ${steps.map((s) => `<tr class="${s.highlight ? 'is-target' : ''}"><td class="num">${s.step}</td><td class="num">${fmtNum(s.point)}</td>
        ${c.map(([k]) => `<td class="num">${s._cells.has(k) ? fmtNum(s._cells.get(k)) : ''}</td>`).join('')}</tr>`).join('')}
      <tr><th class="num">Total</th><td></td>${c.map(([, v]) => `<th class="num">${fmtNum(v.total)}</th>`).join('')}</tr>
      </tbody></table></div>`;
  }

  function raidRushPage() {
    const x = r.current;
    // Points per battle = ceil(damage ÷ rush_point_max_value × rush_point_value) + rush_point_battle_bonus.
    // Matches real single-battle results exactly and real attempts on all 12 bosses (docs/raids.md §8b).
    const BATTLES = 5; // ConfigGameTable MaxRaidRushTeamCount
    const FULL = x.fullPoints || 9987; // points for dealing the max value
    // Each battle rounds up, so a total split over n battles can score up to n − 1 more than this.
    const toPoints = (b, dmg, n = BATTLES) => Math.ceil((dmg / b.maxValue) * FULL) + b.battleBonus * n;
    const toDamage = (b, pts, n = BATTLES) => Math.max(0, ((pts - b.battleBonus * n) / FULL) * b.maxValue);
    // Damage that is always enough for a medal in a full attempt, rounded up to 0.01B.
    const medalDamage = (b, pts) => Math.ceil(toDamage(b, pts) / 1e7) * 1e7;
    const formulaNote = `Rush Points per battle = damage ÷ max value × ${fmtNum(FULL)}, rounded up, + the battle bonus. Checked against real results on all 12 bosses; not checked above the max value. A Solo Raid record with only normal stages (no Challenge) counts the HP of every stage cleared, with no battle bonus.`;
    const medalNote = `Damage is the least total for the medal in one full attempt (all ${BATTLES} squads added up), with the ${BATTLES} battle bonuses counted. "Bonus alone" means entering ${BATTLES} battles is enough.`;
    const medals = (grades) => grades.filter((g) => g.point);
    const trophyTable = (grades, bosses = []) => `<div class="table-scroll"><table class="roster keep-cols"><thead><tr><th>Medal</th><th>Name</th><th class="num">Rush Points</th>${bosses.map((b) => `<th class="num">${bosses.length > 1 ? esc(b.name) : 'Minimum damage'}</th>`).join('')}</tr></thead><tbody>
      ${medals(grades).map((g) => `<tr><td style="white-space:nowrap">${esc(g.grade)}</td><td>${esc(g.name || '—')}</td><td class="num">${fmtNum(g.point)}</td>${bosses.map((b) => `<td class="num">${medalDamage(b, g.point) ? fmtShort(medalDamage(b, g.point)) : 'Bonus alone'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
    if (x.type === 'season') {
      const pt = x.point?.name || 'Rush Points';
      const intro = [x.point?.description, x.point?.notice].filter(Boolean).join(' ');
      $('#reader').innerHTML = head([x.kindLabel, x.subtitle].filter(Boolean), esc(x.boss.name), intro || `${x.bosses.length} past Solo Raid bosses at a fixed level.`,
        [badge(`${x.bosses.length} bosses`), badge(`${x.achievements.length} reward steps`), badge(`${x.ranks.length} union tiers`)].join('')) + `
        <div class="stage-body">
          ${x.help?.length ? `<section class="card"><h3>How Raid Rush works <span class="sub">in-game help</span></h3>
            ${x.help.map((h) => `<details class="rr-help"><summary>${esc(h.title)}</summary><ul>${h.lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul></details>`).join('')}</section>` : ''}
          <section class="card"><h3>Bosses <span class="sub">${x.bosses.length}</span></h3>
            <div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th>Boss</th><th>Element</th><th class="num">Lv</th><th class="num">Nikke Lv</th><th class="num">ATK</th><th class="num">DEF</th><th>From</th>
              <th class="num">Max value</th><th class="num">Bonus per battle</th><th class="num">Damage per point</th><th class="num">Points at max value</th></tr></thead><tbody>
            ${x.bosses.map((b) => `<tr><td><div class="roster-name">${b.art ? `<img class="roster-art" src="img/icons-monster/${esc(b.art.toLowerCase())}.webp" alt="" loading="lazy" onerror="this.remove()">` : ''}<a href="${href('raidrush', b.key)}">${esc(b.name)}</a></div></td>
              <td>${esc(b.element)}</td><td class="num">${b.lvMin}</td><td class="num">${b.characterLv ?? '—'}</td><td class="num">${b.stats ? fmtNum(b.stats.atk) : '—'}</td><td class="num">${b.stats ? fmtNum(b.stats.def) : '—'}</td><td>${b.soloSeason ? `Solo Raid S${b.soloSeason}` : '—'}</td>
              <td class="num">${fmtShort(b.maxValue)}</td><td class="num">+${fmtNum(b.battleBonus)}</td><td class="num">${fmtShort(b.maxValue / FULL)}</td><td class="num">${fmtNum(toPoints(b, b.maxValue))}</td></tr>`).join('')}
            </tbody></table></div>
            <p class="key note">Stats are fixed per boss: ATK and DEF of the boss at its level; Nikke Lv is the preset's <code>character_lv</code>. The bonus is flat: you get it each time you enter a battle, up to ${BATTLES} battles per attempt. Points at max value include all ${BATTLES} bonuses. ${formulaNote}</p></section>
          <section class="card"><h3>${esc(pt)} rewards <span class="sub">${x.achievements.length} steps</span></h3>
            ${rewardGrid(x.achievements, pt)}
            <p class="key note">${esc(pt)} here are the sum of your best score for each of the five elements. One column per item, in the order items first appear; the last row adds up every step. Highlighted rows are featured steps. Box contents open from the column header.</p></section>
          <section class="card"><h3>Union ranking <span class="sub">${x.ranks.length} tiers</span></h3>
            <div class="table-scroll"><table class="roster keep-cols sticky-first"><thead><tr><th class="num">Tier</th><th>Placement</th><th class="num">${esc(x.ranks[0]?.emblemName || 'Emblem')}</th><th>Rewards</th></tr></thead><tbody>
            ${x.ranks.map((k) => `<tr><td class="num">${k.tier}</td><td>${k.byRank ? (k.from === k.to ? `Rank ${k.from}` : `Rank ${k.from}–${k.to}`) : `Top ${fmtPct(k.from, 0)}–${fmtPct(k.to, 0)}`}</td>
              <td class="num">${k.emblem}</td><td class="obtain">${rewardList(k.reward)}</td></tr>`).join('')}
            </tbody></table></div>
            <p class="key note">A union's score is the sum of its 15 members with the most ${esc(pt)}, in the raid it picked as its ranked raid.</p></section>
          ${x.trophies.map((t) => `<section class="card"><h3>${esc(t.element)} medals <span class="sub">${esc(t.bosses.join(', '))}</span></h3>${trophyTable(t.grades, x.bosses.filter((b) => b.element === t.element && b.battleBonus))}
            <p class="key note">${medalNote}</p></section>`).join('')}
          ${x.exhibition ? `<p class="key note">Medals show in the ${esc(x.exhibition)} during the event and on your profile afterwards.</p>` : ''}
        </div>`;
      return;
    }
    const sr = x.soloRaid;
    const badges = [badge(`Lv ${x.lv}`), x.characterLv ? badge(`Nikke Lv ${x.characterLv}`) : '', badge(esc(x.element)),
      sr ? `<a class="badge link-badge" href="${href('solo', sr.boss, sr.season)}">From Solo Raid Season ${sr.number} →</a>` : '',
      `<a class="badge link-badge" href="${href('raidrush', `season-${x.season}`)}">Season rewards →</a>`].join('');
    $('#reader').innerHTML = head([x.kindLabel, x.group], esc(x.boss.name), x.description, badges) + `
      <div class="stage-body">
        ${x.battleBonus ? `<section class="card"><h3>Rush Points</h3>
          <dl class="facts"><dt>Bonus per battle</dt><dd>+${fmtNum(x.battleBonus)}</dd><dt>Full attempt (${BATTLES} battles)</dt><dd>+${fmtNum(x.battleBonus * BATTLES)}</dd>
            <dt>Max value</dt><dd>${fmtShort(x.maxValue)} damage = ${fmtNum(FULL)} points</dd><dt>Damage per point</dt><dd>${fmtShort(x.maxValue / FULL)}</dd></dl>
          <div class="cp-grid"><label>Total damage <input type="text" id="rr-dmg" inputmode="text" placeholder="e.g. 20B" value="${esc(store.get('rrDmg', ''))}"></label>
            <label>Battles <select id="rr-n">${[1, 2, 3, 4, 5].map((n) => `<option${n === BATTLES ? ' selected' : ''}>${n}</option>`).join('')}</select></label>
            <label>Rush Points <input type="text" id="rr-pts" inputmode="text" placeholder="e.g. 7000"></label></div>
          <p class="key note">Type the damage of all your squads added up (34.6B, 800M…) to get points, or points to get the damage. Each battle rounds up on its own, so the real total can be up to 4 points higher.</p>
          ${x.bonusText ? `<p class="key note">In game: ${esc(x.bonusText)}</p>` : ''}
          <p class="key note">${formulaNote}</p></section>` : ''}
        ${x.trophies.length ? `<section class="card"><h3>${esc(x.element)} medals</h3>${trophyTable(x.trophies, x.battleBonus ? [x] : [])}
          <p class="key note">Medals are per element: all ${esc(x.element)} bosses of the season share them. ${medalNote}</p></section>` : ''}
        ${x.hpStages ? `<section class="card"><h3>HP stages <span class="sub">${x.hpStages.length}</span></h3>${hpStagesTable(x.hpStages)}${hpNote(false)}</section>` : ''}
        ${Stages.battleCards(x.battle, x.lv)}
      </div>`;
    if (!x.battleBonus) return;
    // Calculator: damage ⇄ points, with K/M/B/T suffixes.
    const parse = (v) => {
      const m = String(v).trim().replace(/,/g, '').match(/^(\d+(?:\.\d+)?)\s*([kmbt]?)$/i);
      return m ? Number(m[1]) * ({ '': 1, k: 1e3, m: 1e6, b: 1e9, t: 1e12 })[m[2].toLowerCase()] : null;
    };
    const dmg = $('#rr-dmg'), pts = $('#rr-pts'), num = $('#rr-n');
    const fromDmg = () => { const d = parse(dmg.value); pts.value = d == null ? '' : fmtNum(toPoints(x, d, Number(num.value))); store.set('rrDmg', dmg.value); };
    dmg.oninput = fromDmg;
    num.onchange = fromDmg;
    pts.oninput = () => { const p = parse(pts.value); dmg.value = p == null ? '' : `${(toDamage(x, p, Number(num.value)) / 1e9).toFixed(2)}B`; };
    if (dmg.value) fromDmg();
  }

  function museumPage() {
    const x = r.current;
    const sr = x.soloRaid;
    const desc = sr ? null : '';
    const modes = x.modes.map((m) => `
      <section class="card diff-section"><h3>${esc(m.mode)} <span class="sub">Lv ${m.lv}${m.characterLv ? ` · Nikke Lv ${m.characterLv}` : ''}</span></h3>
        ${m.hpStages ? `<div class="subhead">HP stages <span class="key">· ${m.hpStages.length} stages</span></div>${hpStagesTable(m.hpStages)}${hpNote(false)}` : ''}
        ${m.battle ? `<div class="subhead">Enemies</div>${rosterRange({ ...m.battle, lvLo: m.lv, lvHi: m.lv, enemies: m.battle.enemies.map((e) => ({ ...e, statsHi: e.stats })) })}
          <details class="waves-toggle"><summary>Waves (${m.battle.waves.length})</summary>${wavesHtml(m.battle)}</details>` : ''}
        ${m.missions.length ? `<div class="subhead">Missions</div><div class="table-scroll"><table class="roster keep-cols"><thead><tr><th>Mission</th><th class="num">Ranking pts</th><th>Rewards</th></tr></thead><tbody>
          ${m.missions.map((ms) => `<tr><td>${esc(ms.description)}</td><td class="num">${ms.rankingPoints ? fmtNum(ms.rankingPoints) : '—'}</td><td class="obtain">${rewardList(ms.reward)}</td></tr>`).join('')}
          </tbody></table></div>` : ''}
      </section>`).join('');
    $('#reader').innerHTML = head([x.kindLabel, x.group], esc(x.boss.name), desc,
      sr ? `<a class="badge link-badge" href="${href('solo', sr.boss, sr.season)}">From Solo Raid Season ${sr.number} →</a>` : '') +
      `<div class="stage-body">${modes}</div>`;
  }

  return { enter, route, renderTree };
})();
