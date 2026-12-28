const root = document.documentElement;
const header = document.querySelector('.masthead');
const toc = document.querySelector('#sumario ol');
const links = [...toc.querySelectorAll('a')];
const sections = links.map(link => document.getElementById(link.hash.slice(1)));
const fontButtons = document.querySelectorAll('[data-font]');
const themeButton = document.getElementById('theme');
const fontKey = 'endf-book-font-size';
const themeKey = 'endf-book-theme';

function save(key, value) {
    try {
        localStorage.setItem(key, value);
    } catch { /* Preferências válidas apenas nesta visita. */ }
}

function setFont(size) {
    const value = Math.max(14, Math.min(28, size));
    root.style.setProperty('--size', value + 'px');
    fontButtons.forEach(button => {
        button.disabled = value === (button.dataset.font === '1' ? 28 : 14);
    });
}

function setNightMode(active) {
    root.classList.toggle('night', active);
    themeButton.setAttribute('aria-pressed', String(active));
    themeButton.title = active ? 'Modo claro' : 'Modo noturno';
}

try {
    const saved = parseFloat(localStorage.getItem(fontKey));
    if (Number.isFinite(saved)) setFont(saved);
    setNightMode(localStorage.getItem(themeKey) === 'night');
} catch { /* O navegador pode bloquear o armazenamento local. */ }

themeButton.addEventListener('click', () => {
    setNightMode(!root.classList.contains('night'));
    save(themeKey, root.classList.contains('night') ? 'night' : 'day');
});

fontButtons.forEach(button => {
    button.addEventListener('click', () => {
        // Mantenha o mesmo parágrafo à vista ao redimensionar o texto.
        closePanels();
        const area = document.querySelector('article').getBoundingClientRect();
        const x = area.left + area.width / 2;
        const y = Math.min(header.offsetHeight + 55, window.innerHeight - 1);
        const anchor = document.elementFromPoint(x, y)?.closest('.book-paragraph, .illustration, .scene, .prose');
        const before = anchor?.getBoundingClientRect().top;
        const size = parseFloat(getComputedStyle(root).getPropertyValue('--size'));
        setFont(size + Number(button.dataset.font));
        if (anchor) {
            window.scrollBy(0, anchor.getBoundingClientRect().top - before);
        }
        save(fontKey, root.style.getPropertyValue('--size'));
    });
});

// Mantenha o item em leitura visível sem deslocar a página.
let current;
let readingSection = null;
function revealCurrent() {
    if (!current || !toc.clientHeight) return;
    const top = current.getBoundingClientRect().top - toc.getBoundingClientRect().top;
    if (top < 0 || top + current.offsetHeight > toc.clientHeight) {
        toc.scrollTop += top - (toc.clientHeight - current.offsetHeight) / 2;
    }
}

function syncChapter() {
    const limit = header.offsetHeight + window.innerHeight * 0.18;
    let index = readingSection ? sections.indexOf(readingSection) : 0;
    if (!readingSection) {
        while (index + 1 < sections.length && sections[index + 1].getBoundingClientRect().top <= limit) {
            index++;
        }
    }
    if (current === links[index]) return;
    current?.removeAttribute('aria-current');
    current = links[index];
    current.setAttribute('aria-current', 'location');
    revealCurrent();
}

window.addEventListener('scroll', syncChapter, { passive: true });
window.addEventListener('resize', () => {
    syncChapter();
    revealCurrent();
});
window.addEventListener('pageshow', syncChapter);
document.fonts.ready.then(syncChapter);
syncChapter();

// No celular, abre um menu de cada vez.
const toggles = header.querySelectorAll('button[aria-controls]');
function closePanels() {
    toggles.forEach(button => {
        button.setAttribute('aria-expanded', 'false');
        document.getElementById(button.getAttribute('aria-controls')).classList.remove('open');
    });
}

toggles.forEach(button => {
    const panel = document.getElementById(button.getAttribute('aria-controls'));
    button.addEventListener('click', () => {
        const open = panel.classList.contains('open');
        closePanels();
        if (open) return;
        button.setAttribute('aria-expanded', 'true');
        panel.classList.add('open');
        revealCurrent();
        const first = panel.querySelector('[aria-current]') || panel.querySelector('a');
        first.focus({ preventScroll: true });
    });
});

document.addEventListener('click', event => {
    if (!event.target.closest('[aria-controls]')) closePanels();
});
document.addEventListener('focusin', event => {
    if (!event.target.closest('nav.open, [aria-controls]')) closePanels();
});
document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    document.querySelector('[aria-expanded="true"]')?.focus();
    closePanels();
});
window.matchMedia('(max-width: 900px)').addEventListener('change', closePanels);
document.getElementById('year').textContent = new Date().getFullYear();


// Paginação dos capítulos. Os elementos originais permanecem no documento.
(() => {
    const chapters = sections.map(section => {
        const prose = section.querySelector('.prose');
        const nodes = [...prose.children];
        const pages = [];
        let page = [], pending = [], words = 0;

        for (const node of nodes) {
            pending.push(node);
            // Ilustrações e títulos acompanham o parágrafo seguinte.
            if (!node.matches('p')) continue;
            const count = node.textContent.trim().split(/\s+/u).filter(Boolean).length;
            if (words && words + count > 320) {
                pages.push(page);
                page = [];
                words = 0;
            }
            page.push(...pending);
            pending = [];
            words += count;
        }
        page.push(...pending);
        if (page.length || !pages.length) pages.push(page);
        return { section, prose, nodes, pages, page: 0, start: 0 };
    });

    let total = 0;
    chapters.forEach(chapter => {
        chapter.start = total;
        total += chapter.pages.length;
    });

    let active = 0;
    function render(index) {
        const chapter = chapters[index];
        const visible = new Set(chapter.pages[chapter.page]);
        chapter.nodes.forEach(node => { node.hidden = !visible.has(node); });
        const nav = chapter.nav;
        nav.querySelector('[data-page-prev]').disabled = chapter.start + chapter.page === 0;
        nav.querySelector('[data-page-next]').disabled = chapter.start + chapter.page === total - 1;
        nav.querySelector('input').value = String(chapter.start + chapter.page + 1);
        nav.querySelector('[data-page-total]').textContent = 'de ' + total;
    }

    function scrollToReading(chapterChanged) {
        const target = chapterChanged ? chapters[active].section : chapters[active].prose;
        const top = target.getBoundingClientRect().top + window.scrollY - header.offsetHeight - 12;
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' });
    }

    function go(index, page, updateHistory, scroll) {
        if (!chapters[index] || page < 0 || page >= chapters[index].pages.length) return;
        const changed = index !== active;
        active = index;
        const chapter = chapters[index];
        chapter.page = page;
        chapters.forEach((item, i) => { item.section.hidden = i !== active; });
        readingSection = chapter.section;
        render(index);
        syncChapter();
        const state = { bookChapter: index, bookPage: page };
        if (updateHistory) {
            history.pushState(state, '', '#' + chapter.section.id);
        }
        if (scroll) scrollToReading(changed);
    }

    function goToNumber(number) {
        if (!Number.isInteger(number) || number < 1 || number > total) {
            render(active);
            return;
        }
        const index = chapters.findIndex(chapter =>
            number > chapter.start && number <= chapter.start + chapter.pages.length
        );
        if (index >= 0) go(index, number - chapters[index].start - 1, true, true);
    }

    chapters.forEach((chapter, index) => {
        const nav = document.createElement('nav');
        nav.className = 'book-pagination';
        nav.setAttribute('aria-label', 'Páginas de ' + chapter.section.querySelector('h2').textContent.trim());
        nav.innerHTML =
            '<button type="button" data-page-prev>← Anterior</button>' +
            '<label>Página <input type="number" min="1" max="' + total + '" aria-label="Número da página"></label>' +
            '<span data-page-total aria-live="polite"></span>' +
            '<button type="button" data-page-next>Próxima →</button>';
        chapter.nav = nav;
        chapter.prose.appendChild(nav);
        nav.querySelector('[data-page-prev]').addEventListener('click', () => {
            const number = chapter.start + chapter.page;
            goToNumber(number);
        });
        nav.querySelector('[data-page-next]').addEventListener('click', () => {
            const number = chapter.start + chapter.page + 2;
            goToNumber(number);
        });
        const input = nav.querySelector('input');
        input.addEventListener('change', () => goToNumber(Number(input.value)));
        input.addEventListener('keydown', event => {
            if (event.key === 'Enter') {
                event.preventDefault();
                goToNumber(Number(input.value));
                input.blur();
            }
        });
    });

    function chapterFromHash() {
        return sections.findIndex(section => '#' + section.id === location.hash);
    }

    document.querySelectorAll('#sumario a, .back-top').forEach(link => {
        link.addEventListener('click', event => {
            const index = sections.findIndex(section => '#' + section.id === link.hash);
            if (index < 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            const changed = index !== active;
            go(index, 0, true, false);
            if (changed || window.scrollY > 0) {
                const top = sections[index].getBoundingClientRect().top + window.scrollY - header.offsetHeight - 12;
                window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
            }
        });
    });

    window.addEventListener('popstate', event => {
        const state = event.state;
        const index = state && Number.isInteger(state.bookChapter) ? state.bookChapter : chapterFromHash();
        const page = state && Number.isInteger(state.bookPage) ? state.bookPage : 0;
        if (index >= 0 && chapters[index] && chapters[index].pages[page]) go(index, page, false, true);
    });
    window.addEventListener('hashchange', () => {
        const index = chapterFromHash();
        if (index >= 0 && index !== active) go(index, 0, false, true);
    });

    const initial = Math.max(0, chapterFromHash());
    go(initial, 0, false, false);
    history.replaceState({ bookChapter: initial, bookPage: 0 }, '', location.href);
})();
