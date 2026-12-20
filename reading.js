(() => {
  const story = document.querySelector('.story');
  const mount = document.querySelector('.toc-shell');
  if (!story || !mount) return;
  let headings = [...story.querySelectorAll('h2')];
  const numbered = headings.filter(h => /^\s*\d{2}\s*[｜|]/.test(h.textContent));
  if (numbered.length >= 3) headings = numbered;
  if (headings.length < 3) return;
  const duplicate = new Set([...document.querySelectorAll('[id]')].map(n => n.id));
  const targets = new Map();
  const makeList = () => {
    const ol = document.createElement('ol');
    for (const h of headings) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#' + targets.get(h).id;
      for (const child of h.childNodes) a.append(child.cloneNode(true));
      li.append(a);
      ol.append(li);
    }
    return ol;
  };
  headings.forEach((h, i) => {
    const target = h.closest('details')?.querySelector('summary') ?? h;
    targets.set(h, target);
    if (!target.id) {
      let id = 'reading-section-' + (i + 1);
      while (duplicate.has(id)) id += '-heading';
      duplicate.add(id);
      target.id = id;
    }
    if (target === h) h.tabIndex = -1;
  });
  const desktop = document.createElement('nav');
  desktop.className = 'toc-wide';
  desktop.setAttribute('aria-label','本期章節');
  const label = document.createElement('span');
  label.className = 'toc-label';
  label.textContent = '本期章節';
  desktop.append(label, makeList());
  const mobile = document.createElement('details');
  const summary = document.createElement('summary');
  summary.textContent = '本期章節';
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label','本期章節');
  nav.append(makeList());
  mobile.append(summary, nav);
  mount.append(mobile, desktop);
  mount.addEventListener('click', e => {
    const a = e.target.closest('a[href^="#"]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const heading = document.getElementById(a.hash.slice(1));
    if (!heading) return;
    e.preventDefault();
    mobile.open = false;
    if (location.hash !== a.hash) history.pushState(null, '', a.hash);
    heading.scrollIntoView({block:'start'});
    heading.focus({preventScroll:true});
  });
  if (location.hash.startsWith('#reading-section-')) {
    document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});
  }
})();
