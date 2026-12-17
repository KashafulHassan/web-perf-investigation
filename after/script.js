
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
    card.style.background = '#E65100';   // instant visual feedback
    card.style.color = '#FFFFFF';
    requestAnimationFrame(function () {  // heavy work after paint
      // simulate deferred processing; real apps: move to a Web Worker
    });
  });
});