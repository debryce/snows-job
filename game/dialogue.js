// U opens a list of every snowman in town with their dialogue. Some have reply options.
// Each person is a little tree: nodes by id, 'start' first, options jump to another node (or 'end').

import { playMurmur } from './sound.js';

const PEOPLE = [
  { name: 'Shopkeeper Guy', where: 'The shop', talk: {
    start: { text: 'Welcome in! Mind the snow on your boots. What can I do for you?', options: [
      ['What do you sell?', 'sell'], ['Seen anything strange lately?', 'strange'], ['Just looking.', 'end'],
    ] },
    sell: { text: "Snow cones, coal buttons, scarves... no carrots, sorry. Haven't had a fresh carrot in weeks, and nobody knows where to get more.", options: [
      ['Thanks.', 'end'],
    ] },
    strange: { text: 'Strange? The Bulb keeps flickering, and there\'s a draft coming down the tunnel. Bring it up with the Mayor.', options: [['Back', 'start'], ['Bye.', 'end']] },
    end: { text: 'Come back any time!' },
  } },
  { name: 'Post Office Guy', where: 'The post office', talk: {
    start: { text: 'Nothing in your box today. Want to send something?', options: [['Who do people write to down here?', 'who'], ['No thanks.', 'end']] },
    who: { text: 'Mostly each other. Same twenty snowmen, very busy little post office.', options: [['Back', 'start']] },
    end: { text: 'Stay frosty.' },
  } },
  { name: 'Mayor', where: 'The town hall', talk: {
    start: { text: 'Ah, a constituent! The town meeting is Thursday. Any concerns?', options: [
      ['The Bulb keeps flickering.', 'bulb'], ['Someone is stealing snow cones.', 'cones'], ['No concerns.', 'end'],
    ] },
    bulb: { text: 'Already on the agenda. Item one, in fact. We are looking into it.', options: [['Back', 'start']] },
    cones: { text: 'A serious matter. Free snow cones for everyone would solve it, frankly.', options: [['Back', 'start']] },
    end: { text: 'Thank you for your civic participation!' },
  } },
  { name: 'Mother', where: 'Home', talk: {
    start: { text: "Morning, sleepyhead! Big day today. The Big Bulb Band plays in the town square this afternoon, and the whole town is going.", options: [
      ['What else is going on?', 'news'], ['Can I go now?', 'go'],
    ] },
    news: { text: "Well, poor Jebediah lost his nose. He's taking it awfully hard. If you see him, be kind. Maybe you could help him look for it.", options: [
      ['Anything else?', 'bulb'], ['Okay, Mom.', 'go'],
    ] },
    bulb: { text: "The Bulb has been flickering all week. The Mayor says it's nothing, but I don't like it. Stay close to home if it starts acting up.", options: [
      ['I will.', 'go'],
    ] },
    go: { text: "Go on then, the door's open. Grab a carrot from the fridge if you're hungry, and I'll see you at the square!" },
  } },
  // Albert worries about the carrot supply; nobody can grow more down here.
  { name: 'Albert', where: 'His house', talk: {
    start: { text: "Have you seen what carrots cost lately? There's only so many down here, and nobody can grow new ones.", options: [
      ["So what happens when they run out?", "out"], ["Bye.", "end"],
    ] },
    out: { text: "Mark my words: one day somebody's gonna have to go up that tunnel and find more carrots. Not me, though. I just did my hair." },
    end: { text: "Count your carrots, kid." },
  } },
  { name: 'Earl', where: 'His house', talk: { start: { text: 'One arm, one hand, zero problems. How are ya?' } } },
  { name: 'Mary', where: 'Her house', talk: { start: { text: 'Do you like my hat? I made it myself. It\'s very tall.' } } },
  { name: 'Pat', where: 'With Mary', talk: { start: { text: 'I\'m not little, I\'m just two balls tall!' } } },
  { name: 'Sam', where: 'His house', talk: { start: { text: 'I\'ve been working out. Look at these sticks.' } } },
  { name: "Walter", where: "His house", talk: { start: { text: "Everyone's going to the square for the band. I'll probably just stay in. Nobody would notice anyway." } } },
  { name: 'Gary', where: 'The igloo', talk: {
    start: { text: "Well I'll be... a visitor! I haven't seen anybody in so long. How's everybody doin' down in town?", options: [
      ['Not good. The Big Bulb fell, and everyone melted.', 'melted'],
    ] },
    melted: { text: "Aw shucks... that's not good. That's not good at all. I know how it feels, too. Look at me.", options: [
      ["Do you know where I could plant Jebediah's nose?", 'plant'],
    ] },
    plant: { text: "Plant it? Oh, friend... there's nowhere in here it'll grow. It's all snow and ice, right up to the glass.", options: [
      ['Glass?', 'glass'],
    ] },
    glass: { text: "Yeah, man! We're in a snow globe. Always have been.", options: [
      ['There has to be some way out.', 'fly'],
    ] },
    fly: { text: "Hmm... if only there was a way to fly out of the snow globe.", options: [['Thanks, Gary.', 'end']] },
    end: { text: "Wait... be careful out there. We're not alone in this. Come to me if you need any help. You should probably take a nap in the bed before you head out." },
    repeat: { text: "Hey there! What do you need?", options: [
      ["What am I trying to do?", 'goal'], ["What should I know about Santa's castle?", 'castleHelp'],
      ["What do you know about the parts for the key?", 'keyParts'],
      ["Nothing right now.", 'repeatBye'],
    ] },
    goal: { text: "Jebediah wanted his carrot planted somewhere it can grow, but nothing grows in the glass. You'll have to find a way to get out of here.", options: [['What else can you tell me?', 'repeat'], ['Thanks, Gary.', 'repeatBye']] },
    castleHelp: { text: "Well, nobody's ever gotten in. It takes a workshop key that they make in the hedge maze.", options: [['What else can you tell me?', 'repeat'], ['Thanks, Gary.', 'repeatBye']] },
    keyParts: { text: "I know a little about those parts. Which one do you need help with?", options: [
      ["The marshmallow.", 'keyMallow'], ["The Yeti's tooth.", 'keyTooth'], ["The controller.", 'keyController'],
      ["The wrapping paper.", 'keyPaper'], ["The golden gumdrop.", 'keyGumdrop'], ["Never mind.", 'repeat'],
    ] },
    keyMallow: { text: "They'll probably have marshmallows at the bakery.", options: [["Tell me about another part.", 'keyParts'], ["Thanks, Gary.", 'repeatBye']] },
    keyTooth: { text: "You might have to pull that yourself. I'd wait till he's asleep.", options: [["Tell me about another part.", 'keyParts'], ["Thanks, Gary.", 'repeatBye']] },
    keyController: { text: "Oh yeah, the gnomes Mitch and Jerome are always on the game. Good luck taking their controller.", options: [["Tell me about another part.", 'keyParts'], ["Thanks, Gary.", 'repeatBye']] },
    keyPaper: { text: "The elves make wrapping paper in their village. I'd look around there.", options: [["Tell me about another part.", 'keyParts'], ["Thanks, Gary.", 'repeatBye']] },
    keyGumdrop: { text: "A golden gumdrop sounds like something you'd find at the gingerbread house.", options: [["Tell me about another part.", 'keyParts'], ["Thanks, Gary.", 'repeatBye']] },
    repeatBye: { text: "Any time, friend. Stay careful out there." },
  } },
  { name: 'Cookie Joe', where: "Hiding in the bakery's storage room", talk: {
    start: { text: "Please... you have to help me. They took my son, Jimbo.", options: [
      ['Who took him?', 'elves'],
    ] },
    elves: { text: "The elves. They're taking him to Santa. Santa is going to eat him!", options: [
      ["I'll help you. Do you know somewhere I could plant this carrot?", 'plant'],
    ] },
    plant: { text: "Nowhere inside the globe. But outside the globe... the pot of the Christmas tree. They water it every day, and it gets good sun.", options: [
      ['How could I reach it?', 'fly'],
    ] },
    fly: { text: "If only there were a way for you to fly out of here.", options: [
      ["What are these marshmallows?", 'mallow'],
    ] },
    mallow: { text: "Oh boy, those marshmallows are used for the key. Try to collect all six of them, but be careful, the workers are gonna get PISSED!" },
  } },
  { name: 'Cookie Jimbo', where: "Santa's room", talk: {
    start: { text: 'You saved me! I knew my dad would find someone brave.', options: [['Continue', 'out']] },
    out: { text: "Let's get out through the back door. I'll stay right behind you." },
    yard: { text: "Thanks for saving me. Good luck on your journey!" },
  } },
  { name: 'Rudolph', where: "The castle's backyard", talk: {
    start: { text: "Whoa! A snowman? Back here? Keep your voice down, the big guy's right inside.", options: [
      ["You're Rudolph!", 'nose'], ["I'm looking for a gingerbread man named Jimbo.", 'jimbo'], ['Can you really fly?', 'fly'], ['Sorry, bye.', 'end'],
    ] },
    nose: { text: "The one and only. And yeah, the nose is real. No, you can't touch it. Everybody asks.", options: [
      ["I'm looking for a gingerbread man named Jimbo.", 'jimbo'], ['Can you really fly?', 'fly'], ['See you around.', 'end'],
    ] },
    jimbo: { text: "Cookie Joe's kid? The elves carried him in through that door. Santa likes his cookies with a glass of milk, up in his living room... I can't even watch.", options: [
      ["Why don't you stop him?", 'stop'], ['Can you really fly?', 'fly'], ['Thanks, Rudolph.', 'end'],
    ] },
    stop: { text: "Me? I pull a sleigh all night and get one break a day. Look at these guys, we're exhausted. And he's not as jolly as he looks on the cards.", options: [
      ['Can you really fly?', 'fly'], ['Thanks, Rudolph.', 'end'],
    ] },
    fly: { text: "Every single night. Round and round the globe, right up by the glass. You can see a whole other world out there.", options: [
      ["I'm looking for a gingerbread man named Jimbo.", 'jimbo'], ['Wow. See you around.', 'end'],
    ] },
    end: { text: "Stay frosty. And hey... you never saw me." },
  } },
  { name: "Jebediah", where: "His house", talk: {
    start: { text: "*sniff* Oh... it's you. Please don't look at my face.", options: [
      ["What happened to your nose?", "nose"], ["Are you coming to see the band?", "band"], ["Sorry, bye.", "end"],
    ] },
    nose: { text: "It's gone! My carrot, my beautiful carrot. I had it this morning.", options: [
      ["I'll find it for you.", "help"], ["Back", "start"],
    ] },
    help: { text: "Oh, you'd help? That'd be great! I think a snow cone from the shop would cheer me up." },
    band: { text: "I'll go... I'm not missing the Big Bulb Band. I'll just stand at the back where nobody can see my face. It's so embarrassing.", options: [
      ["I could find your nose.", "nose"], ["Back", "start"],
    ] },
    end: { text: "*sniff*" },
  } },
  ...[
    ["Frosty Fred", "The band is starting soon! Best seats are right under the Bulb. Front row, baby!"],
    ["Holly", "Are you excited for the concert? I'm playing the drums! I've worn out three pairs of icicle sticks practicing."],
    ["Gus", "Did you hear that buzzing from the Bulb last night? Kept me up for hours."],
    ["Nora", "Poor Jebediah. He won't come out of his house without his nose. Maybe you could talk to him?"],
    ["Pip", "I'm the singer in the band today! Mi-mi-mi-miii... I can't eat snow before the show, it makes my voice all crunchy."],
    ["Wendell", "Forty winters I've lived under that Bulb, and I've never seen it sway like it does lately."],
    ["Ivy", "You know what they say... practice makes perfect. I've been running keyboard scales all morning. Don't tell anyone, but my hands are shaking."],
    ["Otto", "Somebody should check the wire holding the Bulb up. Not me, though. I'm scared of heights."],
    ["Clara", "Have you met the Mayor yet?"],
    ["Bruno", "I hauled the stage out to the square myself this morning, so I'd better get a good spot for my guitar. Lead guitar, baby!"],
    ["Daisy", "Are you going to the concert today?"],
    ["Hank", "My father was a snowball. Never needed a carrot in his life. Lucky him, the way carrots are disappearing these days."],
    ["Lulu", "Is it just me, or is it warmer than usual today?"],
  ].map(([name, text], i) => ({ name, where: i < 7 ? 'At home' : "Around town", talk: { start: { text } } })),
];

// While the band plays, the audience all rave about it and worry about Jebediah. One line each.
const SHOW_LINES = {
  'Shopkeeper Guy': "Ha! I'd charge admission for this if I could. Say, is that Jebediah back there? Poor fella looks glum. Go talk to him.",
  'Post Office Guy': "Loudest thing I've heard since the great parcel avalanche! ...Jebediah hasn't cracked a smile though. Maybe check on him?",
  'Mayor': "Splendid! A triumph for our fair town! ...Although, as your mayor, I'm concerned about Jebediah. Would you see to him?",
  'Mother': "Oh, sweetie, isn't this lovely? Wait, Jebediah's sitting all by himself. Be a dear and go say hello to him.",
  'Albert': "In my day bands only had one drum and we were grateful! ...Jebediah's moping. Somebody ought to talk to that boy.",
  'Earl': "One hand, but I'm clapping it on my leg as hard as I can! Hey, Jebediah's not even moving. Go see him, would ya?",
  'Mary': "My hat is bouncing to the beat! I hope I'm not blocking Jebediah's view... he looks so sad. Maybe you can cheer him up?",
  'Pat': "I can't see over anyone but it SOUNDS awesome! Is Jebediah crying? You should go talk to him.",
  'Sam': "That drumming is a workout! Holly's arms must be huge. ...Jebediah needs a pick-me-up though. Go say hi.",
  'Walter': "I came after all. Nobody noticed, but that's fine. Jebediah's sitting alone too... maybe you could keep him company.",
  'Frosty Fred': "FRONT ROW, BABY! WOOO! ...Hey, did you see Jebediah? He's hiding his face. Somebody should go talk to him.",
  'Gus': "Listen to that guitar! Bruno's been practicing for weeks. ...I'm worried about Jebediah. He's not even tapping his feet.",
  'Nora': "I told you he'd come! But look at him, Jebediah's so miserable back there. You should go talk to him.",
  'Wendell': "Is it supposed to sound like that? Ha, who cares, it's great! But Jebediah sure isn't enjoying it. Check on him?",
  'Otto': "Pip can really sing, huh? I'd be dancing, but I keep looking back at Jebediah. Somebody should cheer him up.",
  'Clara': "Ivy's keyboard gave me shivers! Well, more shivers. Hey, could you check on Jebediah? He hasn't smiled all day.",
  'Daisy': "This is the best night of the year! It's a shame Jebediah can't enjoy it without his nose. Maybe you could help him?",
  'Hank': "My ears are frozen and I don't even care! But Jebediah looks miserable back there. Go say hi to him, would you?",
  'Lulu': "It's definitely warmer with everyone packed in here! Jebediah looks cold and lonely though. Go talk to him?",
};
const SPARE = [
  "Best show the Bulb has ever seen! But poor Jebediah is hiding at the back. Maybe you should go talk to him.",
  "WOOO! Big Bulb Band forever! ...Oh, sorry, I'm loud. Have you talked to Jebediah? He's sitting way in the back.",
];
// Jebediah at the show: he asks for help finding his carrot and points you to the town hall.
const JEB_SHOW = {
  start: { text: "*sniff* Everyone's having so much fun... and I'm sitting back here with no nose. Will you help me find my carrot? Please?", options: [
    ["Any idea where it went?", "help"], ["Sorry, not right now.", "end"],
  ] },
  help: { text: "I don't know... maybe they'll know at the town hall." },
  end: { text: "*sniff* Okay... I'll be right here." },
};
// Jebediah after the fire, barely holding together.
const JEB_AFTER = { start: { text: "*cough* Plant it somewhere beautiful... up in the world above. I had always wanted to go see what's up there. And maybe one day... it will grow." } };
// The shopkeeper when the player comes for Jebediah's snow cone: they're all gone, then the noon bell rings for the band.
const SHOP_CONE = {
  start: { text: 'Welcome in! Mind the snow on your boots. What can I do for you?', options: [["Could I get a snow cone? It's for Jebediah.", 'cone']] },
  cone: { text: "A snow cone? Sorry, kid, I'm all out. Somebody's been stealing them! Every last one, gone.", options: [['Oh no...', 'ring']] },
  ring: { text: '...', wait: 3.6, next: 'bell' }, // the music fades, then the bell starts tolling; he pauses to listen
  bell: { text: "Oh! Hear that? That's the bell. It's twelve o'clock, time for the band to play!" },
};
const showTalk = (name) => ({ start: { text: SHOW_LINES[name] || SPARE[name.length % SPARE.length] } });

// Edits made in the U screen are kept in the save and in files/dialogue.json.
const FILE = 'dialogue.json';
const clone = (o) => JSON.parse(JSON.stringify(o));
const validTalk = (t) => t && typeof t === 'object' && t.start && typeof t.start.text === 'string';

export function createDialogue(saved, onClose) {
  const st = saved?.dialogue || {};
  const people = clone(PEOPLE);
  const applyEdits = (talks) => {
    if (!talks || typeof talks !== 'object') return;
    // Renamed people keep their edited lines.
    for (const [from, to] of [['Shopkeeper', 'Shopkeeper Guy'], ['Sad', 'Walter']]) if (talks[from] && !talks[to]) { talks[to] = talks[from]; delete talks[from]; }
    // Mother's old scarf talk was replaced with lines about the day; drop the stale saved copy.
    // Lines rewritten for the band and the carrot shortage replace saved copies the player never changed.
    const OLD = { Holly: /^(I'm knitting a new scarf|Are you excited for the concert\? I'm playing the drums\.$)/, Pip: /^I'm gonna stand SO close/, Ivy: /^You know what they say\.\.\.$/,
      Hank: /^My father was a snowball\.$/, Bruno: /^I hauled the stage out to the square myself this morning\. Everybody/, Albert: /^I've been growing my hair out\. Golden, isn't it\?$/ };
    for (const [n, re] of Object.entries(OLD)) if (re.test(talks[n]?.start?.text || '') && Object.keys(talks[n]).length === 1 && !talks[n].start.options) delete talks[n];
    if (/^There you are, dear! Did you remember your scarf/.test(talks.Mother?.start?.text || '')) delete talks.Mother;
    // Replace the temporary one-line greeting, and append Gary's offer of help to saved copies of his old talk.
    if (/^Come to me if you need any help\.?$/i.test(talks.Gary?.start?.text || '')) delete talks.Gary;
    else if (/^Well I'll be\.\.\. a visitor!/.test(talks.Gary?.start?.text || '') && talks.Gary.end) {
      talks.Gary.end.text = "Wait... be careful out there. We're not alone in this. Come to me if you need any help. You should probably take a nap in the bed before you head out.";
      // Keep old saved dialogue edits, but add Gary's new repeat-visit help topics.
      const original = PEOPLE.find((p) => p.name === 'Gary')?.talk;
      for (const id of ['repeat', 'goal', 'castleHelp', 'keyParts', 'keyMallow', 'keyTooth', 'keyController', 'keyPaper', 'keyGumdrop', 'repeatBye']) if (!talks.Gary[id]) talks.Gary[id] = clone(original[id]);
    }
    // Gary no longer gives away the way out or the garden's items.
    if (talks.Gary) {
      const original = PEOPLE.find((p) => p.name === 'Gary')?.talk;
      if (talks.Gary.end?.text === "Wait... be careful out there. We're not alone in this. Come to me if you need any help.") talks.Gary.end = clone(original.end);
      for (const id of ['keyParts', 'keyMallow', 'keyTooth', 'keyController', 'keyPaper', 'keyGumdrop']) if (!talks.Gary[id]) talks.Gary[id] = clone(original[id]);
      if (talks.Gary.repeat?.options && !talks.Gary.repeat.options.some((o) => o[1] === 'keyParts')) {
        const beforeBye = Math.max(0, talks.Gary.repeat.options.findIndex((o) => o[1] === 'repeatBye'));
        talks.Gary.repeat.options.splice(beforeBye, 0, ["What do you know about the parts for the key?", 'keyParts']);
      }
      for (const id of ['escape', 'items']) delete talks.Gary[id];
      if (/^Cookie Joe at the bakery knows why/.test(talks.Gary.castleHelp?.text || '')) talks.Gary.castleHelp = clone(original.castleHelp);
      if (talks.Gary.repeat?.options) talks.Gary.repeat.options = talks.Gary.repeat.options.filter((o) => o[1] !== 'escape' && o[1] !== 'items');
    }
    // Older saved dialogue copies predate Cookie Joe's marshmallow request. Add it
    // without discarding player-edited wording elsewhere in his conversation.
    if (talks['Cookie Joe']) {
      const original = PEOPLE.find((p) => p.name === 'Cookie Joe')?.talk;
      if (!talks['Cookie Joe'].mallow) talks['Cookie Joe'].mallow = clone(original.mallow);
      if (talks['Cookie Joe'].fly && !talks['Cookie Joe'].fly.options?.some((o) => o[1] === 'mallow')) {
        talks['Cookie Joe'].fly.options = clone(original.fly.options);
      }
    }
    // Jebediah's old "if only" reply (and the original) now asks for a snow cone.
    const jh = talks.Jebediah?.help;
    if (jh && /^(Yeah, if only|You would\? Oh, thank you! I'll be at the square)/.test(jh.text || '')) jh.text = "Oh, you'd help? That'd be great! I think a snow cone from the shop would cheer me up.";
    for (const p of people) if (validTalk(talks[p.name])) p.talk = clone(talks[p.name]);
  };
  let edits = st.talks && typeof st.talks === 'object' ? st.talks : {};
  applyEdits(edits);
  let open = false, editing = false;
  let who = Math.max(0, people.findIndex((p) => p.name === st.who));
  let node = typeof st.node === 'string' ? st.node : 'start';

  const el = document.createElement('div');
  el.style.cssText = `position:fixed;inset:0;display:none;align-items:center;justify-content:center;
    background:rgba(8,13,22,.72);font-family:Arial,sans-serif;color:white;z-index:25;user-select:none`;
  el.innerHTML = `<div style="width:min(860px,88vw);height:min(560px,80vh);display:flex;flex-direction:column;background:rgba(25,34,48,.97);
    border:2px solid #91b6d8;border-radius:14px;box-shadow:0 12px 38px #000;padding:20px">
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:14px">
        <div style="font-size:25px;font-weight:bold">Townsfolk</div>
        <div style="display:flex;align-items:center;gap:14px">
          <div class="edit" style="padding:6px 14px;border-radius:7px;cursor:pointer;background:#3c5a7a;font-weight:bold">Edit</div>
          <div style="font-size:14px;color:#b9c9d8">U or Escape to close</div>
        </div>
      </div>
      <div style="display:flex;gap:16px;flex:1;min-height:0">
        <div class="list" style="width:210px;overflow-y:auto;display:flex;flex-direction:column;gap:4px"></div>
        <div class="talk" style="flex:1;background:#202d3d;border-radius:10px;padding:18px;overflow-y:auto"></div>
      </div>
    </div>`;
  document.body.append(el);
  const list = el.querySelector('.list'), talk = el.querySelector('.talk'), editBtn = el.querySelector('.edit');
  // Typing in the editor must not trigger game keys (U, O, L, E...).
  for (const ev of ['keydown', 'keyup']) el.addEventListener(ev, (e) => {
    const t = e.target;
    if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT') e.stopPropagation();
  });
  editBtn.onclick = () => { editing = !editing; draw(); };

  const button = (label, onClick, css) => {
    const b = document.createElement('div');
    b.textContent = label;
    b.style.cssText = 'padding:8px 12px;border-radius:7px;cursor:pointer;' + css;
    b.onclick = onClick;
    return b;
  };
  const field = (tag, value, css, onInput) => {
    const f = document.createElement(tag);
    f.value = value;
    f.style.cssText = 'background:#121a25;color:white;border:1px solid #5b7a99;border-radius:6px;padding:8px;font:15px Arial,sans-serif;box-sizing:border-box;' + css;
    f.oninput = () => onInput(f.value);
    return f;
  };

  let saveTimer = 0;
  function changed() {
    const p = people[who];
    edits[p.name] = clone(p.talk);
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { host.saveFile(FILE, JSON.stringify(edits, null, 2)).catch(() => {}); }, 600);
  }

  function drawEditor(p) {
    const ids = Object.keys(p.talk);
    if (!p.talk[node]) node = 'start';
    const n = p.talk[node];
    const parts = [];
    const head = document.createElement('div');
    head.innerHTML = `<div style="font-size:22px;font-weight:bold">${p.name} <span style="font-size:14px;color:#ffd071">editing</span></div>`;
    parts.push(head);
    // Which line of this conversation is being edited.
    const pickRow = document.createElement('div');
    pickRow.style.cssText = 'display:flex;gap:8px;align-items:center;margin:10px 0;font-size:14px;color:#b9c9d8';
    pickRow.append('Line:');
    const sel = document.createElement('select');
    sel.style.cssText = 'background:#121a25;color:white;border:1px solid #5b7a99;border-radius:6px;padding:5px';
    for (const id of ids) sel.append(new Option(id === 'start' ? 'start (first thing they say)' : id, id, false, id === node));
    sel.onchange = () => { node = sel.value; draw(); };
    pickRow.append(sel);
    if (node !== 'start') pickRow.append(button('Delete line', () => {
      delete p.talk[node];
      for (const k in p.talk) if (p.talk[k].options) p.talk[k].options = p.talk[k].options.filter(([, nx]) => nx !== node);
      node = 'start'; changed(); draw();
    }, 'background:#7a3434;padding:5px 10px'));
    parts.push(pickRow);
    parts.push(field('textarea', n.text, 'width:100%;height:90px;resize:vertical', (v) => { n.text = v; changed(); }));
    const ol = document.createElement('div');
    ol.style.cssText = 'margin:14px 0 6px;font-size:14px;color:#b9c9d8';
    ol.textContent = 'Reply options (what you can say back, and which line it leads to):';
    parts.push(ol);
    (n.options || []).forEach((o, i) => {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:6px;margin-bottom:6px;align-items:center';
      row.append(field('input', o[0], 'flex:1', (v) => { o[0] = v; changed(); }));
      const to = document.createElement('select');
      to.style.cssText = 'background:#121a25;color:white;border:1px solid #5b7a99;border-radius:6px;padding:7px;max-width:160px';
      for (const id of ids) to.append(new Option('→ ' + id, id, false, id === o[1]));
      to.append(new Option('→ (ends talk)', '', false, !p.talk[o[1]]));
      to.append(new Option('→ + new line', '__new'));
      to.onchange = () => {
        if (to.value === '__new') {
          let k = 1; while (p.talk['line' + k]) k++;
          o[1] = 'line' + k; p.talk[o[1]] = { text: '...' };
        } else o[1] = to.value;
        changed(); draw();
      };
      row.append(to, button('✕', () => { n.options.splice(i, 1); if (!n.options.length) delete n.options; changed(); draw(); }, 'background:#7a3434;padding:7px 10px'));
      parts.push(row);
    });
    parts.push(button('+ Add option', () => { (n.options ||= []).push(['New option', '']); changed(); draw(); }, 'background:#2d5440;display:inline-block;margin-top:4px'));
    parts.push(button('Reset to original', () => {
      const orig = PEOPLE.find((q) => q.name === p.name);
      p.talk = clone(orig.talk); node = 'start'; changed(); draw();
    }, 'background:#4a4a4a;display:inline-block;margin:4px 0 0 8px'));
    talk.replaceChildren(...parts);
  }

  function draw() {
    editBtn.textContent = editing ? 'Done' : 'Edit';
    editBtn.style.background = editing ? '#2d7a4a' : '#3c5a7a';
    list.replaceChildren(...people.map((p, i) => button(p.name, () => { who = i; node = 'start'; draw(); },
      i === who ? 'background:#4a6f96;font-weight:bold' : 'background:#1d2836')));
    const p = people[who];
    if (editing) { drawEditor(p); return; }
    const n = p.talk[node] || p.talk.start;
    const head = document.createElement('div');
    head.innerHTML = `<div style="font-size:22px;font-weight:bold">${p.name}</div><div style="font-size:13px;color:#9fb3c6;margin-bottom:14px">${p.where}</div>`;
    const line = document.createElement('div');
    line.textContent = `“${n.text}”`;
    line.style.cssText = 'font-size:18px;line-height:1.45;margin-bottom:18px';
    const opts = (n.options || [['Start over', 'start']]).map(([label, next]) =>
      button('› ' + label, () => { node = p.talk[next] ? next : 'end'; if (!p.talk[node]) node = 'start'; draw(); }, 'background:#2d3e54;margin-bottom:6px'));
    talk.replaceChildren(head, line, ...opts);
  }

  // Edits saved to files/ come back even if the save state is lost.
  if (!st.talks) (async () => {
    try {
      const names = ((await host.listFiles()) || []).map((f) => String(typeof f === 'string' ? f : f?.name).split('/').pop());
      if (!names.includes(FILE)) return;
      const data = await (await fetch('/files/' + FILE)).json();
      if (data && typeof data === 'object') { edits = data; applyEdits(edits); if (open) draw(); }
    } catch { /* keep the defaults */ }
  })();

  // Talking to someone in the world: a small text box at the bottom that types out with murmurs.
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:50%;bottom:110px;transform:translateX(-50%);width:min(720px,86vw);display:none;
    background:rgba(250,252,255,.96);color:#1c2633;border:3px solid #1c2633;border-radius:18px;padding:16px 22px 14px;
    font-family:Arial,sans-serif;z-index:25;box-shadow:0 8px 24px rgba(0,0,0,.35);user-select:none`;
  box.innerHTML = `<div class="nm" style="position:absolute;top:-18px;left:18px;background:#1c2633;color:white;font-weight:bold;
    padding:4px 14px;border-radius:10px;font-size:16px"></div><div class="tx" style="font-size:20px;line-height:1.4;min-height:56px;margin-top:4px"></div>
    <div class="op" style="display:flex;flex-direction:column;gap:6px;margin-top:10px"></div>
    <div class="hint" style="text-align:right;font-size:13px;color:#6a7a8c;margin-top:6px"></div>`;
  document.body.append(box);
  const bName = box.querySelector('.nm'), bText = box.querySelector('.tx'), bOpts = box.querySelector('.op'), bHint = box.querySelector('.hint');
  const met = new Set(Array.isArray(st.met) ? st.met : []); // who the player has talked to
  let keyPartsUnlocked = saved?.gardenTabletRead === true;
  let nodeHook = null; // told about every line someone says (for tasks)
  let chatting = false, cWho = 0, cNode = 'start', shown = 0, full = '', tick = 0, voice = 220;
  const releaseChatMouse = () => { if (chatting && document.pointerLockElement) document.exitPointerLock(); };
  document.addEventListener('pointerlockchange', releaseChatMouse);
  const voiceOf = (name) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 997; return 210 + (h % 180); };
  function chatNode(id) {
    // A live swap can restore a conversation that was saved on one of Gary's
    // key-hint lines. Keep those hints behind the lectern even in that case.
    if (!keyPartsUnlocked && people[cWho].name === 'Gary' && /^key(?:Parts|Mallow|Tooth|Controller|Paper|Gumdrop)$/.test(id)) id = 'repeat';
    const p = { talk: curTalk() };
    // Replies that lead nowhere still get the person's goodbye line, if they have one.
    if (!p.talk[id]) { if (p.talk.end && id !== 'end') id = 'end'; else { endChat(); return; } }
    cNode = id; full = p.talk[id].text || '';
    nodeHook?.(people[cWho].name, id, showMode); shown = 0; tick = 0;
    bText.textContent = ''; bOpts.replaceChildren(); bHint.textContent = '';
  }
  function finishLine() {
    shown = full.length; bText.textContent = full;
    const n = curTalk()[cNode];
    if (n?.wait) {
      // A pause line: no replies, it moves on by itself.
      bOpts.replaceChildren(); bHint.textContent = '';
      const at = cNode;
      setTimeout(() => { if (chatting && cNode === at) chatNode(n.next); }, n.wait * 1000);
      return;
    }
    const opts = chatOptions(n);
    bOpts.replaceChildren(...opts.map(([label, next]) => {
      const b = document.createElement('div');
      b.textContent = label;
      b.style.cssText = 'padding:6px 12px;border-radius:9px;background:#e3ebf4;cursor:pointer;font-size:17px';
      b.onmouseenter = () => { b.style.background = '#c7d8ea'; };
      b.onmouseleave = () => { b.style.background = '#e3ebf4'; };
      b.onclick = () => (next === null || cNode === 'end' ? endChat() : chatNode(next));
      return b;
    }));
    document.exitPointerLock();
    bHint.textContent = '';
  }
  // In the talk box a lone "Back" becomes "Close", and a line with no replies gets a Close button.
  function chatOptions(n) {
    const opts = (n.options || []).filter(([label, next]) => !/^back$/i.test(label.trim()) && (keyPartsUnlocked || next !== 'keyParts'));
    return opts.length ? opts : [['Close', null]];
  }
  // During the show everyone but Jebediah talks about the band.
  let showMode = false;
  const curTalk = () => (showMode === 'cone' ? SHOP_CONE : showMode === 'after' && people[cWho].name === 'Jebediah' ? JEB_AFTER : !showMode ? people[cWho].talk : people[cWho].name === 'Jebediah' ? JEB_SHOW : showTalk(people[cWho].name));
  function chat(name, show = false) {
    const i = people.findIndex((p) => p.name === name);
    if (i < 0) return;
    const repeatVisit = name === 'Gary' && met.has(name) && people[i].talk.repeat;
    cWho = i; showMode = show === 'after' || show === 'cone' ? show : !!show; chatting = true; voice = voiceOf(name); met.add(name);
    bName.textContent = name; box.style.display = 'block';
    document.exitPointerLock();
    chatNode(repeatVisit ? 'repeat' : 'start');
  }
  function endChat() { if (!chatting) return; chatting = false; box.style.display = 'none'; onClose(people[cWho].name); }
  (function type() {
    requestAnimationFrame(type);
    if (!chatting || shown >= full.length) return;
    shown = Math.min(full.length, shown + 2);
    bText.textContent = full.slice(0, shown);
    if (++tick % 2 === 0 && /\w/.test(full[shown - 1])) playMurmur(voice);
    if (shown >= full.length) finishLine();
  })();
  window.addEventListener('keydown', (e) => {
    if (!chatting) return;
    if (['KeyE', 'Space', 'Enter', 'Escape'].includes(e.code) || /^Digit/.test(e.code)) e.stopPropagation();
    if (e.repeat) return;
    const opts = chatOptions(curTalk()[cNode] || {});
    if (e.code === 'Escape') { endChat(); return; }
    if (shown < full.length) { if (e.code === 'KeyE' || e.code === 'Space' || e.code === 'Enter') finishLine(); return; }
    if (curTalk()[cNode]?.wait) return; // a pause line moves on by itself
    const k = parseInt(e.key, 10);
    const pick = k >= 1 && k <= opts.length ? opts[k - 1] : opts.length === 1 && ['KeyE', 'Space', 'Enter'].includes(e.code) ? opts[0] : null;
    if (pick) pick[1] === null || cNode === 'end' ? endChat() : chatNode(pick[1]);
  }, true);
  box.addEventListener('mousedown', () => { if (shown < full.length) finishLine(); });
  if (st.chat && typeof st.chat.who === 'string') { chat(st.chat.who, st.chat.show); if (curTalk()?.[st.chat.node]) chatNode(st.chat.node); }

  function show() { open = true; draw(); el.style.display = 'flex'; document.exitPointerLock(); }
  function close() { if (!open) return; open = false; editing = false; el.style.display = 'none'; onClose(); }
  if (st.open) show();

  return {
    get open() { return open || chatting; },
    show, close: () => { close(); endChat(); },
    chat,
    // Start someone's conversation on a given line.
    chatAt(name, id) { chat(name); if (chatting && curTalk()[id]) chatNode(id); },
    hasMet: (name) => met.has(name),
    onNode(fn) { nodeHook = fn; },
    meet: (name) => { met.add(name); },
    forget: (name) => { met.delete(name); },
    unlockKeyParts(v = true) { keyPartsUnlocked = !!v; },
    save: () => ({ open, who: people[who].name, node, talks: edits, met: [...met], chat: chatting ? { who: people[cWho].name, node: cNode, show: showMode } : null }),
  };
}
