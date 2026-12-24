import { activeObjectives } from './objective.js';

// Tab toggles the big map: a dark full-screen backdrop, the map square in the middle,
// and every active objective listed on the left.
export function createMapScreen(minimap, tasks, blocked) {
  const back = document.createElement('div');
  back.style.cssText = `position:fixed;inset:0;display:none;pointer-events:none;z-index:10;
    background:radial-gradient(ellipse at center, rgba(20,40,90,.82), rgba(6,12,34,.95))`;
  document.body.append(back);
  const panel = document.createElement('div');
  panel.style.cssText = `position:fixed;top:50%;left:2.5%;transform:translateY(-50%);width:min(20vw,300px);max-height:82vh;overflow-y:auto;display:none;
    color:#fff;font:17px "Trebuchet MS","Segoe UI",sans-serif;pointer-events:none;z-index:11`;
  document.body.append(panel);
  function render() {
    const head = document.createElement('div');
    head.textContent = 'OBJECTIVES';
    head.style.cssText = 'font-size:26px;font-weight:900;font-style:italic;letter-spacing:1px;margin-bottom:10px;text-shadow:0 2px 6px #000';
    const cards = [...new Set([...activeObjectives(), ...tasks.list()])];
    if (!cards.length) cards.push('Explore');
    const rows = cards.map((objective) => {
      const card = document.createElement('div');
    card.style.cssText = `display:flex;gap:10px;align-items:center;margin-bottom:8px;padding:12px 14px;background:linear-gradient(90deg,rgba(60,110,220,.9),rgba(40,70,160,.75));
      border-left:5px solid #ffd84a;border-radius:4px;box-shadow:0 4px 12px rgba(0,0,0,.4);font-weight:bold;line-height:1.3`;
    const star = document.createElement('span');
    star.textContent = '★'; star.style.cssText = 'color:#ffd84a;font-size:22px';
    const text = document.createElement('span');
    text.textContent = objective;
    card.append(star, text);
      return card;
    });
    panel.replaceChildren(head, ...rows);
  }
  let open = false;
  const set = (o) => {
    open = o; minimap.setBig(o);
    panel.style.display = o ? 'block' : 'none'; back.style.display = o ? 'block' : 'none';
    if (o) render();
  };
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'Tab') return;
    e.preventDefault();
    if (e.repeat) return;
    if (!open && blocked()) return;
    set(!open);
  });
  return {
    get open() { return open; },
    // Closes itself if a menu or conversation opens on top.
    update() { if (open && blocked()) set(false); },
    set,
  };
}
