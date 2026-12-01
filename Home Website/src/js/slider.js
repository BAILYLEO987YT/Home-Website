(() => {
    const stage  = document.querySelector('[data-reveal]');
    if (!stage) return;

    const logo   = stage.querySelector('.reveal-logo');
    const panels = {
        left:  stage.querySelector('[data-panel="left"]'),
        right: stage.querySelector('[data-panel="right"]')
    };

    const COMMIT_RATIO    = 0.35;
    const REST_RATIO      = 0.60;
    const REVEAL_RATIO    = 0.60;
    const SLIDE_PX        = 18;

    let maxTravel = 200;
    let rest      = 0;
    let offset    = 0;
    let startX    = 0;
    let startOffset = 0;
    let dragging  = false;
    let moved     = false;
    let pointerId = null;


    function measure() {
        const stageW = stage.clientWidth;
        const logoW  = logo.offsetWidth || 120;
        maxTravel = Math.max(70, (stageW - logoW) / 2 - 16);
    }

    const clampOffset = v => Math.max(-maxTravel, Math.min(maxTravel, v));


    function paint(value) {
        offset = value;
        logo.style.transform = `translateX(${value.toFixed(2)}px)`;

        const p = Math.min(1, Math.abs(value) / (maxTravel * REVEAL_RATIO));

        const leftP  = value > 0 ? p : 0;
        const rightP = value < 0 ? p : 0;

        panels.left.style.opacity   = leftP.toFixed(3);
        panels.left.style.transform = `translateX(${(-SLIDE_PX * (1 - leftP)).toFixed(2)}px)`;

        panels.right.style.opacity   = rightP.toFixed(3);
        panels.right.style.transform = `translateX(${(SLIDE_PX * (1 - rightP)).toFixed(2)}px)`;
    }


    function onDown(e) {
        if (e.button !== undefined && e.button !== 0) return;
        dragging    = true;
        moved       = false;
        pointerId   = e.pointerId;
        startX      = e.clientX;
        startOffset = rest;

        stage.classList.add('is-dragging', 'has-interacted');
        logo.classList.add('is-grabbed');
        try { logo.setPointerCapture(pointerId); } catch (_) {}
    }

    function onMove(e) {
        if (!dragging || e.pointerId !== pointerId) return;
        const dx = e.clientX - startX;
        if (Math.abs(dx) > 3) moved = true;
        paint(clampOffset(startOffset + dx));
    }

    function onUp(e) {
        if (!dragging || e.pointerId !== pointerId) return;
        dragging  = false;
        pointerId = null;

        stage.classList.remove('is-dragging');
        logo.classList.remove('is-grabbed');

        if (!moved) {
        rest = 0;
        } else {
        const threshold = maxTravel * COMMIT_RATIO;
        if (offset < -threshold)      rest = -maxTravel * REST_RATIO;
        else if (offset > threshold)  rest =  maxTravel * REST_RATIO;
        else                          rest = 0;
        }

        void logo.offsetWidth;
        paint(rest);
    }

    logo.addEventListener('pointerdown',   onDown);
    logo.addEventListener('pointermove',   onMove);
    logo.addEventListener('pointerup',     onUp);
    logo.addEventListener('pointercancel', onUp);

    logo.addEventListener('keydown', e => {
        const step = maxTravel * REST_RATIO;

        if (e.key === 'ArrowLeft')       { e.preventDefault(); rest = -step; }
        else if (e.key === 'ArrowRight') { e.preventDefault(); rest =  step; }
        else if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        rest = 0;
        } else return;

        stage.classList.add('has-interacted');
        paint(rest);
    });

    let resizeTimer;
    window.addEventListener('resize', () => {
        clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
        const ratio = maxTravel ? rest / maxTravel : 0;
        measure();
        rest = ratio * maxTravel;
        paint(rest);
        }, 120);
    });

    measure();
    paint(0);
})();