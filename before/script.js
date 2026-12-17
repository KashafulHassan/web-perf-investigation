// CAUSE 2 (cont.): synchronous, heavy loop blocks the main thread at parse time
(function blockMainThread() {
  const start = Date.now();
  while (Date.now() - start < 300) {} // 300ms of main-thread blocking
})();

// CAUSE 6: cards injected late -> layout shift + poor INP
for (let i = 1; i <= 24; i++) {
  const card = document.createElement('div');
  card.className = 'card';
  card.textContent = 'Artwork ' + i;
  document.getElementById('grid').appendChild(card);
}

// CAUSE 7: unthrottled click handler doing heavy sync work -> bad INP
document.querySelectorAll('.card').forEach(function (card) {
  card.addEventListener('click', function () {
    const start = Date.now();
    while (Date.now() - start < 150) {} // 150ms per click
    card.style.background = '#E65100';
    card.style.color = '#FFFFFF';
  });
});