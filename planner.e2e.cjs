const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const url = pathToFileURL(path.resolve(__dirname, 'index.html')).href;
const output = path.resolve(process.argv[2] || '.');
const key = 'dayPlannerAllTasks';
const day = '2026-01-31';
const schedule = page => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
const first = async page => (await schedule(page))[day]?.[0];

async function verify(browser, mobile) {
  const name = mobile ? 'mobile' : 'desktop';
  const viewport = mobile ? { width: 375, height: 812 } : { width: 1280, height: 800 };
  const page = await browser.newPage({
    viewport, isMobile: mobile, hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
    timezoneId: 'America/New_York'
  });
  page.setDefaultTimeout(4500);
  const consoleErrors = [], pageErrors = [];
  page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
  page.on('pageerror', e => pageErrors.push(e.message));
  page.on('dialog', d => d.accept());
  const click = selector => mobile ? page.tap(selector) : page.click(selector);
  const fill = (id, text) => page.fill('#' + id, text);
  const noOverflow = async () => {
    const widths = await page.evaluate(() => [
      document.documentElement, document.body, ...document.querySelectorAll(
        '.app-header, .mobile-filter-bar, .timeline-container, .modal-backdrop[open] > div, .sidebar'
      )
    ].filter(el => el.clientWidth).map(el => [el.className || el.tagName, el.scrollWidth - el.clientWidth]));
    assert.deepEqual(widths.filter(([, extra]) => extra > 0), []);
  };

  try {
    await page.clock.setFixedTime(new Date('2026-01-31T15:25:00Z'));
    await page.goto(url);
    await noOverflow();
    await click('#calendar-btn');
    await page.keyboard.press('ArrowRight');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day), '1');
    await page.keyboard.press('ArrowLeft');
    assert.equal(await page.evaluate(() => document.activeElement.dataset.day), '31');
    await click('#cal-next-month');
    assert.equal(await page.textContent('#cal-month-year'), 'February 2026');
    await noOverflow();
    await page.keyboard.press('Escape');
    const timeline = page.locator('#timeline-container');
    await timeline.focus();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    assert.equal(await page.inputValue('#modal-task-date'), '2026-02-01');
    assert.equal(await page.inputValue('#task-start-time'), '10:30');
    await page.keyboard.press('Escape');
    await click('#current-jump-btn');

    const line = await page.locator('.current-time-line').boundingBox();
    const x = line.x + 60, y = line.y + 5;
    if (mobile) await page.touchscreen.tap(x, y);
    else {
      await page.mouse.move(x, y);
      assert.equal(await page.textContent('#slot-preview'), '10:30');
      await page.mouse.dblclick(x, y);
    }
    assert.equal(await page.inputValue('#task-start-time'), '10:30');
    assert.equal(await page.inputValue('#task-end-time'), '11:30');
    await noOverflow();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'task-title');
    await fill('task-title', 'Review brief');
    await fill('task-start-time', '10:30');
    for (const time of ['10:30', '00:30', '25:00', '11:60', 'bad']) {
      await fill('task-end-time', time);
      await click('#modal-save');
      assert.ok(await page.isVisible('#modal-error'));
      assert.equal(await schedule(page), null);
    }
    await fill('task-end-time', '11:30');
    await click('.tag-option[data-tag=work]');
    if (mobile) await click('#modal-save');
    else await page.dblclick('#modal-save');
    assert.equal(await page.locator('dialog[open]').count(), 0);
    assert.equal((await schedule(page))[day].length, 1);
    assert.equal((await first(page)).title, 'Review brief');
    await click('#undo-btn');
    assert.deepEqual(await schedule(page), {});
    await click('#redo-btn');
    assert.equal(await page.locator('.task-block').count(), 1);
    await click('.task-title');
    await fill('task-title', 'Review launch brief');
    await click('#modal-save');
    assert.equal((await first(page)).title, 'Review launch brief');
    if (mobile) await click('.task-check-btn');
    else await page.dblclick('.task-check-btn');
    assert.equal((await first(page)).completed, true);
    await click('.task-title');
    await click('#modal-delete');
    assert.equal(await page.locator('.task-block').count(), 0);
    assert.deepEqual(await schedule(page), {});
    await click('#toast-undo');
    await page.reload();
    assert.equal(await page.locator('.task-title-text').textContent(), 'Review launch brief');
    assert.equal(await page.getAttribute('.task-check-btn', 'aria-pressed'), 'true');
    await noOverflow();
    console.log(name, 'CRUD, validation, undo/redo, reload passed');

    const cdp = await page.context().newCDPSession(page);
    async function drag(selector, dy, cancel = false) {
      const r = await page.locator(selector).boundingBox();
      const x = Math.round(r.x + r.width / 2);
      const y = Math.round(r.y + r.height / 2);
      const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points });
      if (mobile) {
        await touch('touchStart', [{ x, y }]);
        await touch('touchMove', [{ x, y: y + dy }]);
      } else {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x, y + dy, { steps: 5 });
      }
      await page.waitForSelector('#preview-label');
      if (mobile) await touch(cancel ? 'touchCancel' : 'touchEnd', []);
      else {
        if (cancel) await page.keyboard.press('Escape');
        await page.mouse.up();
      }
      await page.waitForSelector('#preview-label', { state: 'hidden' });
    }
    if (mobile) {
      const r = await page.locator('.task-title').boundingBox();
      const before = await page.locator('#timeline-container').evaluate(el => el.scrollTop);
      const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: dy === null ? [] : [{ x: r.x + 50, y: r.y + 8 + dy }]
      });
      await touch('touchStart', 0);
      for (const dy of [-10, -25, -50, -80]) await touch('touchMove', dy);
      await touch('touchEnd', null);
      await page.waitForFunction(n => document.querySelector('#timeline-container').scrollTop > n, before);
      assert.equal((await first(page)).startTime, '10:30');
      await page.reload();
      await click('#current-jump-btn');
    }
    await drag(mobile ? '.move-grip' : '.task-title', 22);
    assert.equal((await first(page)).startTime, '10:50');
    await drag('.resize-handle.bottom', 17);
    assert.equal((await first(page)).endTime, '12:05');
    await drag('.resize-handle.top', -20, true);
    assert.equal((await first(page)).startTime, '10:50');
    await page.keyboard.press('Control+z');
    assert.equal((await first(page)).endTime, '11:50');
    await page.keyboard.press('Control+Shift+z');
    assert.equal((await first(page)).endTime, '12:05');
    await page.focus('.task-title');
    await page.keyboard.press('Alt+ArrowDown');
    assert.equal((await first(page)).startTime, '10:51');
    await page.keyboard.press('Alt+Shift+ArrowUp');
    assert.equal((await first(page)).endTime, '12:05');
    await page.keyboard.press('Enter');
    await fill('modal-task-date', '2026-03-08');
    await fill('task-start-time', '23:59');
    await fill('task-end-time', '24:00');
    await click('#modal-save');
    assert.equal((await schedule(page))['2026-03-08'][0].endTime, '24:00');
    assert.match(await page.textContent('#current-date-display'), /Mar 8/);
    await page.focus('.task-title');
    await page.keyboard.press('ArrowDown');
    assert.equal((await schedule(page))['2026-03-09'][0].startTime, '00:00');
    await page.keyboard.press('Control+z');
    await click('#next-day-btn');
    assert.match(await page.textContent('#current-date-display'), /Mar 9/);
    await click('#current-jump-btn');
    await click('#undo-btn');
    assert.equal((await first(page)).startTime, '10:51');
    if (mobile) await click('#mobile-drawer-btn');
    await noOverflow();
    await click('#reset-btn');
    assert.deepEqual(await schedule(page), {});
    await click('#toast-undo');
    assert.equal((await first(page)).startTime, '10:51');
    console.log(name, 'move, resize, cancel, shortcuts, DST, reset passed');

    const original = await schedule(page);
    if (mobile) await click('#mobile-drawer-btn');
    const downloaded = page.waitForEvent('download');
    await click('#export-btn');
    const download = await downloaded;
    assert.equal(download.suggestedFilename(), 'day-planner-' + day + '.json');
    const backup = await fs.readFile(await download.path());
    assert.deepEqual(JSON.parse(backup), original);
    if (mobile) await click('#sidebar-close-btn');
    const inject = async data => {
      await page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, data]);
      await page.reload();
    };
    await inject('{damaged');
    assert.ok(await page.isVisible('#storage-notice'));
    await click('#new-task-btn');
    await fill('task-title', 'Recovered');
    await page.keyboard.press('Enter');
    assert.ok(await page.evaluate(() => Object.keys(localStorage).some(k =>
      k.includes('.recovery.') && localStorage.getItem(k) === '{damaged')));
    await page.setInputFiles('#import-file', {
      name: 'schedule.json', mimeType: 'application/json', buffer: backup
    });
    await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Tasks imported');
    assert.equal((await first(page)).title, 'Review launch brief');
    await click('#toast-undo');
    assert.equal((await first(page)).title, 'Recovered');
    console.log(name, 'slot, calendar navigation, JSON download and restore passed');
    const short = { ...original[day][0], startTime: '10:30', endTime: '10:31' };
    const next = { ...short, id: 'second', startTime: '10:31', endTime: '10:32' };
    await inject(JSON.stringify({ [day]: [short, next] }));
    assert.equal(await page.locator('.overlap-icon').count(), 0);
    await page.locator('.task-title').first().focus();
    await page.keyboard.press('Enter');
    assert.equal(await page.textContent('#task-overlap'), '');
    await fill('task-end-time', '10:32');
    assert.match(await page.textContent('#task-overlap'), /Overlaps 10:31/);
    await fill('modal-task-date', '2026-02-01');
    assert.equal(await page.textContent('#task-overlap'), '');
    await fill('modal-task-date', day);
    await click('#modal-save');
    assert.equal(await page.locator('.overlap-icon').count(), 2);
    await noOverflow();
    await inject(JSON.stringify({ [day]: [short, { ...next, id: { toString: null }, completed: 'false' }] }));
    assert.equal(await page.locator('.task-block').count(), 2);
    assert.ok(await page.isVisible('#storage-notice'));
    assert.equal(await page.locator('.task-check-btn').last().getAttribute('aria-pressed'), 'false');
    const unsafe = '"><img src=x onerror="window.injected=1">';
    const record = { ...original[day][0], title: unsafe + 'x'.repeat(800), tags: [unsafe], id: unsafe };
    await inject(JSON.stringify({ [day]: [null, record, record], '2026-02-30': [record] }));
    assert.equal(await page.locator('.task-block').count(), 2);
    assert.equal(await page.locator('img').count(), 0);
    await noOverflow();
    await click('.task-title');
    assert.equal(await page.inputValue('#task-title'), record.title);
    await page.keyboard.press('Escape');
    await page.setInputFiles('#import-file', {
      name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"invalid":42}')
    });
    await page.waitForFunction(() => document.querySelector('#toast').textContent.includes('No changes'));
    assert.equal((await schedule(page))[day].length, 3);
    await page.evaluate(async () => {
      const db = await new Promise(resolve => {
        const request = indexedDB.open('DayPlannerDB');
        request.onsuccess = () => resolve(request.result);
      });
      const tx = db.transaction('audio', 'readwrite');
      tx.objectStore('audio').put({ blob: 'bad', name: 'bad' }, 'notificationAudio');
      await new Promise(resolve => tx.oncomplete = resolve);
      db.close();
    });
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#audio-status').textContent === 'Choose a new sound');
    await page.setInputFiles('#notification-audio', {
      name: 'bell.wav', mimeType: 'audio/wav', buffer: Buffer.alloc(44)
    });
    await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Alert sound saved');
    await page.reload();
    await page.waitForFunction(() => document.querySelector('#audio-status').textContent === 'bell.wav');
    if (mobile) await click('#mobile-drawer-btn');
    await click('#audio-remove');
    await page.waitForFunction(() => document.querySelector('#toast').textContent === 'Alert sound removed');
    console.log(name, 'recovery, long titles, escaping, invalid import, IndexedDB passed');

    const rows = [
      ['08:00', '08:45', 'Coffee and a walk', 'rest', true],
      ['09:00', '10:15', 'Review launch brief', 'work', true],
      ['10:30', '12:00', 'Sketch the new checkout', 'work', false, 'Map the steps from basket to receipt.'],
      ['12:15', '13:15', 'Lunch with Ana', 'food'],
      ['13:30', '15:00', 'Prototype review', 'work', false, 'Bring the two mobile layouts.'],
      ['14:30', '15:15', 'Office hours', ''],
      ['15:30', '16:00', 'Stretch break', 'rest'],
      ['16:30', '17:30', 'Plan next week', 'work']
    ];
    await inject(JSON.stringify({ [day]: rows.map(([startTime, endTime, title, tag, completed, notes], i) =>
      ({ id: String(i), startTime, endTime, title, tags: tag ? [tag] : [], completed, notes })) }));
    await noOverflow();
    await page.mouse.move(1, 1);
    assert.equal(await page.locator('.overlap-icon').count(), 2);
    await page.screenshot({ path: path.join(output, 'c2-' + name + '.png'), animations: 'disabled' });
    await page.clock.setFixedTime(new Date('2026-02-01T04:59:00Z'));
    await page.reload();
    await click('#new-task-btn');
    assert.equal(await page.inputValue('#task-start-time'), '23:59');
    assert.equal(await page.inputValue('#task-end-time'), '24:00');
    await click('#task-end-time');
    await page.keyboard.press('Escape');
    assert.equal(await page.locator('dialog[open]').count(), 1);
    assert.equal(await page.locator('.time-picker-dropdown.active').count(), 0);
    await page.keyboard.press('Escape');
    const late = await page.locator('.current-time-line').boundingBox();
    if (mobile) await page.touchscreen.tap(late.x + 40, late.y);
    else await page.mouse.click(late.x + 40, late.y);
    assert.equal(await page.inputValue('#task-start-time'), '23:55');
    assert.equal(await page.inputValue('#task-end-time'), '24:00');
    await page.keyboard.press('Escape');
    await page.addInitScript(() => {
      Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('Denied'); } });
      Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Denied'); } });
    });
    await page.reload();
    await click('#new-task-btn');
    await fill('task-title', 'In memory');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.task-title-text').textContent(), 'In memory');
    assert.ok(await page.isVisible('#storage-notice'));
    await noOverflow();
    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(pageErrors, []);
    console.log(name, viewport, '0 console errors, 0 page errors, 0 horizontal overflow');
  } catch (error) {
    console.error(name, { consoleErrors, pageErrors });
    await page.screenshot({ path: path.join(output, 'c2-failure-' + name + '.png') });
    throw error;
  } finally {
    await page.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await verify(browser, false);
    await verify(browser, true);
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
