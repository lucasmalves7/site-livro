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
function revealCurrent() {
    if (!current || !toc.clientHeight) return;
    const top = current.getBoundingClientRect().top - toc.getBoundingClientRect().top;
    if (top < 0 || top + current.offsetHeight > toc.clientHeight) {
        toc.scrollTop += top - (toc.clientHeight - current.offsetHeight) / 2;
    }
}

function syncChapter() {
    const limit = header.offsetHeight + window.innerHeight * 0.18;
    let index = 0;
    while (index + 1 < sections.length && sections[index + 1].getBoundingClientRect().top <= limit) {
        index++;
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
