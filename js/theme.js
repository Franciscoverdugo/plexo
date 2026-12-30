/* Papel blanco de inicio; el oscuro se usa solo si la persona lo elige. Se aplica antes de pintar. */
(function () { var t = null; try { t = localStorage.getItem('placalab-tema'); } catch (e) { /* sin almacenamiento */ } document.documentElement.dataset.theme = t === 'dark' ? 'dark' : 'light'; })();
