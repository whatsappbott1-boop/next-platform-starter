/** Runs inside the page: helpers that see only what is visible on the screen. Loaded as it is, never compiled. */
(() => {
  const all = (selector) => [...document.querySelectorAll(selector)].filter((node) => node.getClientRects().length > 0);
  const byId = (id) => all(`[data-testid="${id}"]`)[0];
  const frame = () => new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
  const text = (id) => byId(id)?.textContent ?? null;
  const press = async (id) => {
    const node = byId(id);
    if (!node) throw new Error(`Nothing to press: ${id}`);
    node.click();
    await frame();
  };

  /** Words that do not fit on a line are split without a hyphen. That happens first in German. */
  const splitWords = (node) => {
    const found = [];
    const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    for (let part = walker.nextNode(); part; part = walker.nextNode()) {
      for (const { 0: word, index } of part.data.matchAll(/[\p{L}\p{N}]{6,}/gu)) {
        const range = document.createRange();
        // The browser draws the hyphen of a broken word as a part of the letter after it.
        range.setStart(part, index + (part.data[index - 1] === '\u00AD' ? 1 : 0));
        range.setEnd(part, index + word.length);
        if (new Set([...range.getClientRects()].map(({ top }) => Math.round(top))).size > 1) found.push(word);
      }
    }
    return found;
  };

  /** Reports everything that sticks out of the screen, is cut off or is too small to tap. */
  const audit = (where) => {
    const width = window.innerWidth;
    const problems = [];
    if (document.documentElement.scrollWidth > width) problems.push(`${where}: page is wider than the screen`);
    for (const node of all('[role=button],[role=tab],[role=switch],[role=radio]')) {
      const box = node.getBoundingClientRect();
      const name = node.dataset.testid ?? node.getAttribute('aria-label');
      if (box.width < 48 || box.height < 48) problems.push(`${where}: ${name} is ${Math.round(box.width)}×${Math.round(box.height)}`);
    }
    for (const node of all('[dir=auto]')) {
      const box = node.getBoundingClientRect();
      const words = node.textContent.slice(0, 40);
      if (box.left < -0.5 || box.right > width + 0.5) problems.push(`${where}: "${words}" leaves the screen`);
      if (node.scrollWidth > node.clientWidth + 1 && node.clientWidth > 0) problems.push(`${where}: "${words}" is cut off sideways (${node.scrollWidth} > ${node.clientWidth})`);
      if (getComputedStyle(node).overflowY === 'hidden' && node.scrollHeight > node.clientHeight + 3) problems.push(`${where}: "${words}" is cut off`);
      for (const word of splitWords(node)) problems.push(`${where}: the word "${word}" is split over two lines`);
      if (/\{\w+\}|undefined|NaN|\[object/.test(node.textContent) || /^(polar\.)?(item|rule|say|story|day|note|doc|desk|guide|tag|mood|type|event|order|news|goal|trophy|achievement|paint|difficulty|ending|absent)\.\w/.test(node.textContent)) {
        problems.push(`${where}: "${words}" is not a finished text`);
      }
    }
    for (const id of ['decide-pass', 'decide-detain']) {
      const node = byId(id);
      if (node && node.getBoundingClientRect().bottom > window.innerHeight) problems.push(`${where}: ${id} is below the screen`);
    }
    return problems;
  };

  /** Opens every panel, taps every item, asks every question and writes down what is shown. */
  const inspect = async () => {
    const problems = [];
    const seen = { fields: {}, items: [], answers: {}, tells: {} };
    await press('tab-docs');
    problems.push(...audit('docs'));
    seen.today = text('today');
    seen.mood = text('mood');
    for (const node of all('[data-testid^="field-"]')) seen.fields[node.dataset.testid.slice(6)] = node.textContent;
    await press('seal');
    problems.push(...audit('seal'));
    await press('tab-bag');
    const hidden = byId('false-bottom');
    for (const id of all('[data-testid^="item-"]').map((node) => node.dataset.testid)) {
      if (id === 'item-details') continue;
      await press(id);
      seen.items.push({ hidden: hidden?.contains(byId(id)) ?? false, details: text('item-details') });
    }
    problems.push(...audit('bag'));
    await press('tab-talk');
    for (const id of all('[data-testid^="ask-"]').map((node) => node.dataset.testid)) {
      await press(id);
      seen.answers[id.slice(4)] = text('speech');
      const tell = text(`tell-${id.slice(4)}`);
      if (tell !== null) seen.tells[id.slice(4)] = tell;
    }
    problems.push(...audit('talk'));
    await press('tab-rules');
    problems.push(...audit('rules'));
    return { seen, problems };
  };

  window.eyes = { audit, byId, frame, inspect, press, text };
})();
