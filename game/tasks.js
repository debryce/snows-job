// A little checklist of tasks in the bottom left corner. Done tasks get ticked off, then fade away.
export function createTasks(saved) {
  const st = saved?.tasks;
  let list = Array.isArray(st) ? st.filter((t) => t && typeof t.id === 'string' && typeof t.text === 'string').map((t) => ({ id: t.id, text: t.text, done: !!t.done })) : [];
  list = list.filter((t) => !t.done); // finished ones were already shown being ticked off

  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:18px;bottom:22px;display:none;min-width:200px;max-width:300px;padding:10px 14px 10px;
    background:rgba(250,252,255,.92);color:#1c2633;border:3px solid #1c2633;border-radius:14px;box-shadow:0 6px 16px rgba(0,0,0,.3);
    font:16px "Trebuchet MS","Segoe UI",sans-serif;pointer-events:none;z-index:9`;
  document.body.append(box);
  const rows = new Map();
  function render() {
    box.replaceChildren();
    rows.clear();
    if (!list.length) { box.style.display = 'none'; return; }
    box.style.display = 'none'; // tasks are hidden now: only objectives are shown
    const head = document.createElement('div');
    head.textContent = 'Tasks';
    head.style.cssText = 'font-weight:bold;font-size:14px;letter-spacing:1px;color:#5a6b80;margin-bottom:4px';
    box.append(head);
    for (const t of list) {
      const r = document.createElement('div');
      r.style.cssText = 'display:flex;align-items:center;gap:8px;margin:3px 0;transition:opacity .6s';
      const b = document.createElement('span');
      b.style.cssText = `display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;
        border:2px solid #1c2633;border-radius:4px;background:${t.done ? '#7cc56e' : 'white'};font-size:13px;font-weight:bold;color:white`;
      b.textContent = t.done ? '✓' : '';
      const s = document.createElement('span');
      s.textContent = t.text;
      if (t.done) { s.style.textDecoration = 'line-through'; s.style.color = '#7a8796'; }
      r.append(b, s);
      box.append(r);
      rows.set(t.id, r);
    }
  }
  render();
  return {
    has: (id) => list.some((t) => t.id === id),
    add(id, text) {
      if (list.some((t) => t.id === id)) return;
      const wasHidden = !list.length;
      list.push({ id, text, done: false }); render();
      // Slide up from below the screen edge (whole box if it just appeared, else only the new row).
      const el = wasHidden ? box : rows.get(id);
      el?.animate([
        { transform: `translateY(${wasHidden ? 160 : 40}px)`, opacity: 0 },
        { transform: 'translateY(-6px)', opacity: 1, offset: 0.75 },
        { transform: 'translateY(0)', opacity: 1 },
      ], { duration: 700, easing: 'cubic-bezier(.2,.8,.3,1)' });
    },
    complete(id) {
      const t = list.find((x) => x.id === id && !x.done);
      if (!t) return;
      t.done = true; render();
      // After the tick shows, fade it out: the whole box if it was the last task, otherwise just its row.
      setTimeout(() => {
        const last = list.every((x) => x.done), el = last ? box : rows.get(id);
        let fade = null;
        const done = () => { list = list.filter((x) => x !== t); render(); fade?.cancel(); };
        if (!el) return done();
        fade = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 900, easing: 'ease-in', fill: 'forwards' });
        fade.onfinish = done;
      }, 1500);
    },
    // Drop a task without ticking it off (it just fades away).
    remove(id) {
      const t = list.find((x) => x.id === id && !x.done);
      if (!t) return;
      t.done = true; // stops it being finished or counted, but it's drawn unticked until it's gone
      const last = list.every((x) => x.done), el = last ? box : rows.get(id);
      let fade = null;
      const done = () => { list = list.filter((x) => x !== t); render(); fade?.cancel(); };
      if (!el) return done();
      fade = el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 700, easing: 'ease-in', fill: 'forwards' });
      fade.onfinish = done;
    },
    clear() { list = []; render(); },
    list: () => list.filter((t) => !t.done).map((t) => t.text),
    save: () => ({ tasks: list.map((t) => ({ ...t })) }),
  };
}
