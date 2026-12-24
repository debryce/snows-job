// A big "New Objective" banner that rises into the top middle of the screen, stays a while, then leaves.
import { playTaskWhoosh, playCarrotPickup } from './sound.js';

// Keep every active objective for the Tab map. `current` remains the latest one
// so older story checks can still ask which objective is current.
let current = '', active = [], banner = null;
export const currentObjective = () => current;
export const activeObjectives = () => active.slice();
export function restoreObjective(value) {
  if (Array.isArray(value)) {
    active = [...new Set(value.filter((text) => typeof text === 'string' && text))];
    current = active.at(-1) || '';
  } else if (typeof value === 'string' && value) {
    current = value;
    if (!active.includes(value)) active.push(value);
  }
}

// Quietly take an objective off the list (it was replaced by a more exact one).
export function dropObjective(text) {
  active = active.filter((objective) => objective !== text);
  if (current === text) current = active.at(-1) || '';
}

// The same banner with a box that gets ticked off.
export function showObjectiveDone(text, stay = 4.5) {
  active = active.filter((objective) => objective !== text);
  if (current === text) current = active.at(-1) || '';
  banner?.remove();
  const box = document.createElement('div'); banner = box;
  box.style.cssText = `position:fixed;left:50%;top:16%;transform:translateX(-50%);padding:14px 34px 16px;text-align:center;
    background:rgba(250,252,255,.94);color:#1c2633;border:3px solid #1c2633;border-radius:16px;box-shadow:0 8px 22px rgba(0,0,0,.35);
    pointer-events:none;z-index:9;white-space:nowrap`;
  box.innerHTML = `<div style="font-size:15px;font-weight:bold;letter-spacing:3px;color:#4f9a45">TASK COMPLETE</div>
    <div style="display:flex;align-items:center;gap:14px;font-size:28px;font-weight:bold;margin-top:4px">
      <span style="display:inline-flex;align-items:center;justify-content:center;width:30px;height:30px;border:3px solid #1c2633;border-radius:7px;background:white;color:white;font-size:26px;line-height:1"><b style="opacity:0">✓</b></span>
      <span></span></div>`;
  const row = box.lastElementChild, square = row.firstElementChild, label = row.lastElementChild;
  label.textContent = text;
  document.body.append(box);
  playTaskWhoosh();
  box.animate([
    { transform: 'translate(-50%, 60px) scale(.9)', opacity: 0 },
    { transform: 'translate(-50%, -6px) scale(1.03)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-50%, 0) scale(1)', opacity: 1 },
  ], { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)' });
  setTimeout(() => {
    square.style.background = '#7cc56e'; square.firstElementChild.style.opacity = 1;
    label.style.textDecoration = 'line-through'; label.style.color = '#7a8796';
    square.animate([{ transform: 'scale(.6)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }], { duration: 350, easing: 'ease-out' });
    playCarrotPickup();
  }, 1100);
  setTimeout(() => {
    box.animate([{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, -40px)', opacity: 0 }],
      { duration: 900, easing: 'ease-in', fill: 'forwards' }).onfinish = () => box.remove();
  }, stay * 1000);
}

export function showObjective(text, stay = 9.5) {
  current = text;
  if (!active.includes(text)) active.push(text);
  banner?.remove();
  const box = document.createElement('div'); banner = box;
  box.style.cssText = `position:fixed;left:50%;top:16%;transform:translateX(-50%);padding:14px 34px 16px;text-align:center;
    background:rgba(250,252,255,.94);color:#1c2633;border:3px solid #1c2633;border-radius:16px;box-shadow:0 8px 22px rgba(0,0,0,.35);
    pointer-events:none;z-index:9;white-space:nowrap`;
  box.innerHTML = `<div style="font-size:15px;font-weight:bold;letter-spacing:3px;color:#5a6b80">NEW OBJECTIVE</div>
    <div style="font-size:28px;font-weight:bold;margin-top:4px"></div>`;
  box.lastElementChild.textContent = text;
  document.body.append(box);
  playTaskWhoosh();
  box.animate([
    { transform: 'translate(-50%, 60px) scale(.9)', opacity: 0 },
    { transform: 'translate(-50%, -6px) scale(1.03)', opacity: 1, offset: 0.7 },
    { transform: 'translate(-50%, 0) scale(1)', opacity: 1 },
  ], { duration: 800, easing: 'cubic-bezier(.2,.8,.3,1)' });
  setTimeout(() => {
    box.animate([{ transform: 'translate(-50%, 0)', opacity: 1 }, { transform: 'translate(-50%, -40px)', opacity: 0 }],
      { duration: 900, easing: 'ease-in', fill: 'forwards' }).onfinish = () => box.remove();
  }, stay * 1000);
}
