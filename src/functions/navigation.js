import { loadStations } from './stationsData';

// Phone menu (burger): the button opens or closes the menu; picking a page, or tapping anywhere outside, closes it.
// On wider screens the button is hidden and the menu is always shown (see .burger-btn in style.css).
document.addEventListener('click', (e) => {
    const burger = e.target.closest('.burger-btn');
    if (burger) {
        const open = burger.closest('.sidebar').classList.toggle('menu-open');
        burger.setAttribute('aria-expanded', open);
        return;
    }
    if (e.target.closest('.sidebar') && !e.target.closest('.nav-btn')) return;
    document.querySelectorAll('.sidebar.menu-open').forEach(sb => {
        sb.classList.remove('menu-open');
        sb.querySelector('.burger-btn').setAttribute('aria-expanded', 'false');
    });
});

export function switchPage(pageId) {
    document.querySelectorAll('.nav-btn[data-page]').forEach(btn => btn.classList.toggle('active', btn.dataset.page === pageId));
    document.querySelectorAll('.page-content').forEach(page => page.classList.toggle('active', page.id === pageId));
}

export function showDashboard() {
    document.getElementById('loginScreen').classList.remove('active');
    document.getElementById('dashboardScreen').classList.add('active');
    switchPage('overview');
    loadStations();
}
export function switchSuperPage(pageId) {
    document.querySelectorAll('#superUserScreen .nav-btn[data-page]').forEach(btn => btn.classList.toggle('active', btn.dataset.page === pageId));
    document.querySelectorAll('#superUserScreen .page-content').forEach(page => page.classList.toggle('active', page.id === pageId));
}

export function showSuperDashboard() {
    document.getElementById('loginScreen')?.classList.remove('active');
    document.getElementById('dashboardScreen')?.classList.remove('active');
    const superScreen = document.getElementById('superUserScreen');
    if (superScreen) superScreen.classList.add('active');
    switchSuperPage('superOverview');
    loadStations();
}