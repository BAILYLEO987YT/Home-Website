/* ================================================================== */
/* qualifications graph                                                */
/*                                                                     */
/* Draws src/json/qualifications.json (embedded into the page by PHP)  */
/* as a horizontal git-style network graph:                            */
/*   - "main" is the top lane                                          */
/*   - each institution is a branch that forks off main at `start`     */
/*   - each qualification is a commit on that branch, placed by date   */
/*   - the branch merges back into main at `merged` (empty = ongoing)  */
/* ================================================================== */
(function () {
    const PX_PER_MONTH = 22;   // horizontal scale
    const LANE_H       = 44;   // height of each lane row
    const RULER_H      = 34;   // height of the year ruler
    const PAD_MONTHS   = 3;    // empty space before the first / after the last event
    const CORNER       = 10;   // radius of the fork / merge bends
    const NODE_R       = 6;    // commit dot radius
    const HIT_R        = 13;   // invisible, larger target so dots are easy to hover/tap
    const PALETTE = ['#3b82f6', '#22c55e', '#f59e0b', '#ec4899', '#14b8a6', '#a855f7', '#ef4444'];
    const MONTHS  = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const SVG_NS  = 'http://www.w3.org/2000/svg';

    /* ---------- dates ---------- */

    // Accepts "YYYY", "YYYY-MM" or "YYYY-MM-DD". Returns null for anything else.
    // `t` is the position on the time axis, measured in months.
    function parseDate(str) {
        const m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?$/.exec(String(str ?? '').trim());
        if (!m) return null;
        const y  = Number(m[1]);
        const mo = m[2] ? Number(m[2]) : 1;
        const d  = m[3] ? Number(m[3]) : 1;
        if (mo < 1 || mo > 12 || d < 1 || d > 31) return null;
        return { y, mo, d, hasMonth: !!m[2], hasDay: !!m[3], t: y * 12 + (mo - 1) + (d - 1) / 31 };
    }

    function today() {
        const n = new Date();
        return {
            y: n.getFullYear(), mo: n.getMonth() + 1, d: n.getDate(),
            hasMonth: true, hasDay: false,
            t: n.getFullYear() * 12 + n.getMonth() + (n.getDate() - 1) / 31,
        };
    }

    function formatDate(p) {
        if (!p) return '';
        let s = String(p.y);
        if (p.hasMonth) s = `${MONTHS[p.mo - 1]} ${s}`;
        if (p.hasDay)   s = `${p.d} ${s}`;
        return s;
    }

    // Only allow real web links, so a typo or a "javascript:" URL in the JSON
    // can't turn into something clickable and harmful.
    function safeUrl(u) {
        if (typeof u !== 'string' || u.trim() === '') return null;
        try {
            const url = new URL(u.trim(), location.href);
            return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
        } catch {
            return null;
        }
    }

    function safeColor(c, fallback) {
        return typeof c === 'string' && CSS.supports('color', c) ? c : fallback;
    }

    /* ---------- data ---------- */

    function normalise(data, now) {
        const branches = [];
        (Array.isArray(data.branches) ? data.branches : []).forEach((b, i) => {
            const institution = String(b?.institution ?? '').trim() || `Branch ${i + 1}`;
            const start = parseDate(b?.start);
            if (!start) {
                console.warn(`qualifications.json: "${institution}" has no valid start date, skipped.`);
                return;
            }
            const merged = b?.merged ? parseDate(b.merged) : null;
            if (b?.merged && !merged) {
                console.warn(`qualifications.json: "${institution}" has an invalid merged date, drawn as ongoing.`);
            }

            const commits = [];
            (Array.isArray(b?.commits) ? b.commits : []).forEach(c => {
                const date = parseDate(c?.date);
                if (!date) {
                    console.warn(`qualifications.json: a commit on "${institution}" has an invalid date, skipped.`);
                    return;
                }
                commits.push({
                    date,
                    qualification: String(c?.qualification ?? '').trim(),
                    description:   String(c?.description ?? '').trim(),
                    link:          safeUrl(c?.link),
                });
            });
            commits.sort((a, b2) => a.date.t - b2.date.t);

            // Keep every commit on the drawn branch line, even if its date
            // falls a little outside start/merged.
            let startT = start.t;
            let endT   = merged ? merged.t : now.t;
            commits.forEach(c => {
                if (c.date.t < startT || c.date.t > endT) {
                    console.warn(`qualifications.json: "${c.qualification}" is dated outside "${institution}"'s start/merged range.`);
                }
                startT = Math.min(startT, c.date.t);
                endT   = Math.max(endT, c.date.t);
            });

            branches.push({
                institution, start, merged, commits, startT, endT,
                colorRaw: b?.color,
            });
        });

        branches.sort((a, b) => a.startT - b.startT);
        branches.forEach((b, i) => {
            b.lane  = i + 1;   // lane 0 is main
            b.color = safeColor(b.colorRaw, PALETTE[i % PALETTE.length]);
        });

        return {
            mainLabel: String(data.main ?? '').trim() || 'main',
            branches,
        };
    }

    /* ---------- svg helpers ---------- */

    function svg(tag, attrs, parent) {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
        if (parent) parent.appendChild(el);
        return el;
    }

    function html(tag, className, text, parent) {
        const el = document.createElement(tag);
        if (className) el.className = className;
        if (text !== undefined && text !== null) el.textContent = text;
        if (parent) parent.appendChild(el);
        return el;
    }

    /* ---------- build ---------- */

    function initQualificationGraph(root) {
        const source = document.getElementById(root.dataset.source || '');
        let data = null;
        try {
            data = JSON.parse(source?.textContent || 'null');
        } catch (err) {
            console.error('qualifications.json could not be parsed:', err);
        }
        if (!data || typeof data !== 'object') {
            html('p', 'qg-empty', 'Qualifications could not be loaded.', root);
            return;
        }

        const now = today();
        const { mainLabel, branches } = normalise(data, now);
        if (branches.length === 0) {
            html('p', 'qg-empty', 'No qualifications to show yet.', root);
            return;
        }

        // time range: first event → today (main runs up to now), plus padding
        const tMin = Math.floor(Math.min(...branches.map(b => b.startT)) - PAD_MONTHS);
        const tMax = Math.ceil(Math.max(now.t, ...branches.map(b => b.endT)) + PAD_MONTHS);

        const x = t => Math.round((t - tMin) * PX_PER_MONTH);
        const y = lane => RULER_H + lane * LANE_H + LANE_H / 2;
        const width  = x(tMax);
        const height = RULER_H + (branches.length + 1) * LANE_H;
        const yMain  = y(0);

        /* layout: [ labels | scrollable svg ]  then the details panel */
        const frame    = html('div', 'qg-frame', null, root);
        const labels   = html('div', 'qg-labels', null, frame);
        const scroller = html('div', 'qg-scroll', null, frame);
        const tooltip  = html('div', 'qg-tooltip', null, root);
        tooltip.setAttribute('role', 'tooltip');
        tooltip.hidden = true;
        const panel = html('div', 'qg-panel', null, root);
        panel.setAttribute('aria-live', 'polite');

        const head = html('div', 'qg-label qg-label--head', 'Branch', labels);
        head.style.height = `${RULER_H}px`;
        const mainRow = html('div', 'qg-label qg-label--main', mainLabel, labels);
        mainRow.style.height = `${LANE_H}px`;

        const graph = svg('svg', {
            class: 'qg-svg',
            width, height,
            viewBox: `0 0 ${width} ${height}`,
            role: 'group',
            'aria-label': 'Qualifications timeline. Each institution is a branch; each dot is a qualification.',
        }, scroller);

        const gRows  = svg('g', {}, graph);
        const gGrid  = svg('g', {}, graph);
        const gLines = svg('g', {}, graph);
        const gMain  = svg('g', {}, graph);
        const gNodes = svg('g', {}, graph);

        /* lane stripes */
        for (let lane = 0; lane <= branches.length; lane++) {
            svg('rect', {
                class: lane % 2 ? 'qg-row qg-row--alt' : 'qg-row',
                x: 0, y: RULER_H + lane * LANE_H, width, height: LANE_H,
            }, gRows);
        }

        /* year ruler + grid */
        svg('line', { class: 'qg-ruler', x1: 0, x2: width, y1: RULER_H, y2: RULER_H }, gGrid);
        for (let year = Math.ceil(tMin / 12); year * 12 <= tMax; year++) {
            const gx = x(year * 12);
            svg('line', { class: 'qg-grid', x1: gx, x2: gx, y1: RULER_H - 6, y2: height }, gGrid);
            svg('text', { class: 'qg-year', x: gx + 5, y: RULER_H - 12 }, gGrid).textContent = year;
        }

        /* main line, up to today */
        svg('line', { class: 'qg-main', x1: 0, x2: x(now.t), y1: yMain, y2: yMain }, gMain);

        const items = [];   // every interactive node: { el, dot, kind, branch, commit }

        function addNode(parent, cx, cy, item, label) {
            const g = svg('g', {
                class: `qg-node qg-node--${item.kind}`,
                tabindex: 0,
                role: 'button',
                'aria-label': label,
                'data-lane': item.branch.lane,
            }, parent);
            svg('circle', { class: 'qg-hit', cx, cy, r: HIT_R }, g);
            item.el  = g;
            item.dot = g;
            items.push(item);
            return g;
        }

        branches.forEach(b => {
            const x0 = x(b.startT);
            const x1 = x(b.endT);
            const yl = y(b.lane);
            const r  = Math.max(0, Math.min(CORNER, (x1 - x0) / 2, yl - yMain));

            // fork down from main, run along the lane, and (if merged) bend back up into main
            let d = `M${x0} ${yMain} V${yl - r} Q${x0} ${yl} ${x0 + r} ${yl} H${b.merged ? x1 - r : x1}`;
            if (b.merged) d += ` Q${x1} ${yl} ${x1} ${yl - r} V${yMain}`;
            svg('path', {
                class: b.merged ? 'qg-branch' : 'qg-branch qg-branch--open',
                d, stroke: b.color, 'data-lane': b.lane,
            }, gLines);

            // fork point on main
            svg('circle', {
                class: 'qg-fork', cx: x0, cy: yMain, r: 3.5, fill: b.color, 'data-lane': b.lane,
            }, gMain);

            // merge point on main, or "in progress" ring at the open end
            if (b.merged) {
                const g = addNode(gNodes, x1, yMain, { kind: 'merge', branch: b },
                    `${b.institution}: merged ${formatDate(b.merged)}`);
                svg('circle', { class: 'qg-merge', cx: x1, cy: yMain, r: NODE_R, stroke: b.color }, g);
            } else {
                const g = addNode(gNodes, x1, yl, { kind: 'open', branch: b },
                    `${b.institution}: ongoing since ${formatDate(b.start)}`);
                svg('circle', { class: 'qg-open', cx: x1, cy: yl, r: NODE_R, stroke: b.color }, g);
            }

            // one dot per qualification
            b.commits.forEach(c => {
                const cx = x(c.date.t);
                const g = addNode(gNodes, cx, yl, { kind: 'commit', branch: b, commit: c },
                    `${c.qualification || 'Qualification'}, ${b.institution}, ${formatDate(c.date)}`);
                svg('circle', { class: 'qg-dot', cx, cy: yl, r: NODE_R, fill: b.color }, g);
            });

            // label row: click to highlight this branch
            const btn = html('button', 'qg-label qg-label--branch', null, labels);
            btn.type = 'button';
            btn.style.height = `${LANE_H}px`;
            btn.title = `Highlight ${b.institution}`;
            btn.dataset.lane = b.lane;
            const swatch = html('span', 'qg-swatch', null, btn);
            swatch.style.background = b.color;
            html('span', 'qg-label-text', b.institution, btn);
            btn.addEventListener('click', () => focusBranch(b.lane));
        });

        // "now" marker at the end of main
        svg('circle', { class: 'qg-now', cx: x(now.t), cy: yMain, r: 4 }, gMain);

        /* ---------- branch highlighting ---------- */

        let focusedLane = null;
        function focusBranch(lane) {
            focusedLane = focusedLane === lane ? null : lane;
            root.querySelectorAll('[data-lane]').forEach(el => {
                const dim = focusedLane !== null && el.dataset.lane !== String(focusedLane);
                el.classList.toggle('is-dim', dim);
                if (el.matches('.qg-label--branch')) {
                    el.classList.toggle('is-active', el.dataset.lane === String(focusedLane));
                    el.setAttribute('aria-pressed', el.dataset.lane === String(focusedLane) ? 'true' : 'false');
                }
            });
        }

        /* ---------- tooltip ---------- */

        function summary(item) {
            const b = item.branch;
            if (item.kind === 'commit') {
                return [item.commit.qualification || 'Qualification', `${b.institution} · ${formatDate(item.commit.date)}`];
            }
            if (item.kind === 'merge') {
                return [`Merged ${b.institution}`, `${formatDate(b.start)} – ${formatDate(b.merged)}`];
            }
            return [`${b.institution}`, `In progress since ${formatDate(b.start)}`];
        }

        function showTooltip(item) {
            const [title, sub] = summary(item);
            tooltip.replaceChildren();
            html('strong', 'qg-tooltip-title', title, tooltip);
            html('span', 'qg-tooltip-sub', sub, tooltip);
            tooltip.hidden = false;

            const rootBox = root.getBoundingClientRect();
            const dotBox  = item.dot.querySelector('circle:not(.qg-hit)').getBoundingClientRect();
            const cx = dotBox.left + dotBox.width / 2 - rootBox.left;
            const top = dotBox.top - rootBox.top - 8;

            // keep the tooltip inside the section horizontally
            const half = tooltip.offsetWidth / 2;
            const left = Math.min(Math.max(cx, half + 4), rootBox.width - half - 4);
            tooltip.style.left = `${left}px`;
            tooltip.style.top  = `${top}px`;
        }

        function hideTooltip() {
            tooltip.hidden = true;
        }

        /* ---------- details panel ---------- */

        let selected = null;

        function renderPanel() {
            panel.replaceChildren();
            if (!selected) {
                html('p', 'qg-panel-hint', 'Hover over or select a node to see its details.', panel);
                return;
            }
            const b = selected.branch;
            const card = html('article', 'qg-card', null, panel);
            card.style.setProperty('--qg-branch', b.color);

            if (selected.kind === 'commit') {
                const c = selected.commit;
                html('h3', 'qg-card-title', c.qualification || 'Qualification', card);
                const meta = html('p', 'qg-card-meta', null, card);
                html('span', 'qg-card-institution', b.institution, meta);
                const time = html('time', null, formatDate(c.date), meta);
                time.dateTime = `${c.date.y}` + (c.date.hasMonth ? `-${String(c.date.mo).padStart(2, '0')}` : '')
                    + (c.date.hasDay ? `-${String(c.date.d).padStart(2, '0')}` : '');
                if (c.description) html('p', 'qg-card-desc', c.description, card);
                if (c.link) {
                    const a = html('a', 'project-link', 'View →', card);
                    a.href = c.link;
                    a.target = '_blank';
                    a.rel = 'noopener noreferrer';
                }
            } else {
                html('h3', 'qg-card-title', b.institution, card);
                html('p', 'qg-card-meta',
                    selected.kind === 'merge'
                        ? `${formatDate(b.start)} – ${formatDate(b.merged)}`
                        : `${formatDate(b.start)} – present`,
                    card);
                if (b.commits.length) {
                    const list = html('ul', 'qg-card-list', null, card);
                    b.commits.forEach(c => {
                        const li = html('li', null, null, list);
                        const btn = html('button', 'qg-card-jump', c.qualification || 'Qualification', li);
                        btn.type = 'button';
                        html('span', 'qg-card-jump-date', ` · ${formatDate(c.date)}`, li);
                        btn.addEventListener('click', () => {
                            const target = items.find(it => it.commit === c);
                            if (target) { select(target); target.el.focus(); }
                        });
                    });
                }
            }
        }

        function select(item) {
            selected = selected === item ? null : item;
            items.forEach(it => {
                const on = it === selected;
                it.el.classList.toggle('is-selected', on);
                it.el.setAttribute('aria-pressed', on ? 'true' : 'false');
            });
            renderPanel();
        }

        items.forEach(item => {
            item.el.setAttribute('aria-pressed', 'false');
            item.el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showTooltip(item); });
            item.el.addEventListener('pointerleave', hideTooltip);
            item.el.addEventListener('focus', () => { if (item.el.matches(':focus-visible')) showTooltip(item); });
            item.el.addEventListener('blur', hideTooltip);
            item.el.addEventListener('click', () => select(item));
            item.el.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();   // stop Space scrolling the page
                    select(item);
                }
            });
        });

        root.addEventListener('keydown', e => {
            if (e.key === 'Escape' && selected) select(selected);
        });
        scroller.addEventListener('scroll', hideTooltip, { passive: true });
        window.addEventListener('resize', hideTooltip);

        renderPanel();

        // start scrolled to the most recent end, like GitHub's network graph
        scroller.scrollLeft = scroller.scrollWidth;
    }

    document.querySelectorAll('[data-qualifications-graph]').forEach(initQualificationGraph);
})();
