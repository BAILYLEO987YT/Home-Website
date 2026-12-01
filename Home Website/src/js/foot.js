function initNavigation() {
    const buttons = document.querySelectorAll('.nav-btn[data-target]');

    buttons.forEach(btn => {
        btn.addEventListener('click', () => {
        const el = document.getElementById(btn.dataset.target);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    });
}

function initProjectFilter() {
    const section  = document.getElementById('projects');
    const grid     = document.getElementById('projects-grid');
    const bar      = document.getElementById('projects-filter');
    const barLabel = document.getElementById('projects-filter-label');
    const clearBtn = document.getElementById('projects-filter-clear');
    const empty    = document.getElementById('projects-empty');
    const form     = document.getElementById('site-search');
    const input    = document.getElementById('site-search-input');

    if (!section || !grid) return;

    const norm = s => (s || '').trim().toLowerCase();

    const projects = Array.from(grid.querySelectorAll('.project')).map(card => ({
        card,
        tags:  Array.from(card.querySelectorAll('.tag[data-tag]')).map(t => norm(t.dataset.tag)),
        title: norm(card.querySelector('.project-title')?.textContent),
        desc:  norm(card.querySelector('.project-desc')?.textContent),
    }));

    const allTags = new Map();
    grid.querySelectorAll('.tag[data-tag]').forEach(t => {
        const key = norm(t.dataset.tag);
        if (!allTags.has(key)) allTags.set(key, t.dataset.tag.trim());
    });

    let activeTag = null;

    function applyFilter(keep, labelText) {
        let shown = 0;
        projects.forEach(p => {
            const visible = keep(p);
            p.card.hidden = !visible;
            if (visible) shown++;
        });

        document.querySelectorAll('.tag[data-tag]').forEach(t => {
            t.classList.toggle('is-active', activeTag !== null && norm(t.dataset.tag) === activeTag);
        });

        if (labelText) {
            barLabel.textContent = `${labelText} (${shown} of ${projects.length})`;
            bar.hidden = false;
        } else {
            bar.hidden = true;
        }
        empty.hidden = shown !== 0;
    }

    function filterByTag(tag) {
        activeTag = norm(tag);
        applyFilter(p => p.tags.includes(activeTag), `Tagged “${tag.trim()}”`);
    }

    function filterByText(query) {
        activeTag = null;
        const q = norm(query);
        applyFilter(
            p => p.title.includes(q) || p.desc.includes(q) || p.tags.some(t => t.includes(q)),
            `Results for “${query.trim()}”`
        );
    }

    function clearFilter() {
        activeTag = null;
        applyFilter(() => true, null);
    }

    function goToProjects() {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    document.addEventListener('click', e => {
        const tagBtn = e.target.closest('.tag[data-tag]');
        if (!tagBtn) return;

        const tag = tagBtn.dataset.tag;
        if (activeTag === norm(tag)) {
            clearFilter();
        } else {
            filterByTag(tag);
            if (input) input.value = tag;
        }
        goToProjects();
    });

    clearBtn?.addEventListener('click', () => {
        clearFilter();
        if (input) input.value = '';
    });

    form?.addEventListener('submit', e => {
        e.preventDefault();

        const query = input.value;
        if (norm(query) === '') {
            clearFilter();
        } else if (allTags.has(norm(query))) {
            filterByTag(allTags.get(norm(query)));
        } else {
            filterByText(query);
        }
        goToProjects();
    });

    input?.addEventListener('keydown', e => {
        if (e.key === 'Escape') {
            input.value = '';
            clearFilter();
        }
    });
}

initNavigation();
initProjectFilter();
