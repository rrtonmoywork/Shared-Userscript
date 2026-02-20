// ==UserScript==
// @name         FB Group Joiner
// @namespace    http://tampermonkey.net/
// @version      2.1
// @description  Auto-join Facebook groups by city
// @match        https://www.facebook.com/*
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    const LS = {
        KEY: 'fgj_state',
        get() { try { return JSON.parse(localStorage.getItem(this.KEY)) || null; } catch { return null; } },
        set(val) { localStorage.setItem(this.KEY, JSON.stringify(val)); },
        clear() { localStorage.removeItem(this.KEY); }
    };

    function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
    function rand(min, max) { return Math.random() * (max - min) + min; }
    function randInt(min, max) { return Math.floor(rand(min, max + 1)); }

    function navigate(url) {
        const a = document.createElement('a');
        a.href = url;
        a.style.display = 'none';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
    }

    function buildUI() {
        const ui = document.createElement('div');
        ui.id = 'fgj-ui';
        ui.innerHTML = `
            <style>
                #fgj-ui {
                    position: fixed;
                    top: 16px;
                    right: 16px;
                    z-index: 99999;
                    width: 260px;
                    background: #0e0e0e;
                    border: 1px solid #2a2a2a;
                    border-radius: 10px;
                    font-family: 'Courier New', monospace;
                    font-size: 12px;
                    color: #e0e0e0;
                    box-shadow: 0 8px 32px rgba(0,0,0,0.6);
                    overflow: hidden;
                }
                #fgj-header {
                    padding: 10px 14px;
                    background: #161616;
                    border-bottom: 1px solid #2a2a2a;
                    display: flex;
                    align-items: center;
                    justify-content: space-between;
                    cursor: move;
                    user-select: none;
                }
                #fgj-header span {
                    font-weight: bold;
                    letter-spacing: 0.08em;
                    color: #58a6ff;
                    font-size: 11px;
                    text-transform: uppercase;
                }
                #fgj-toggle {
                    background: none;
                    border: none;
                    color: #666;
                    cursor: pointer;
                    font-size: 14px;
                    padding: 0;
                    line-height: 1;
                }
                #fgj-toggle:hover { color: #e0e0e0; }
                #fgj-body { padding: 12px 14px; display: flex; flex-direction: column; gap: 10px; }
                #fgj-body.hidden { display: none; }
                .fgj-label {
                    font-size: 10px;
                    text-transform: uppercase;
                    letter-spacing: 0.1em;
                    color: #666;
                    margin-bottom: 4px;
                }
                #fgj-cities {
                    width: 100%;
                    height: 80px;
                    background: #1a1a1a;
                    border: 1px solid #333;
                    border-radius: 6px;
                    color: #e0e0e0;
                    font-family: 'Courier New', monospace;
                    font-size: 12px;
                    padding: 6px 8px;
                    resize: vertical;
                    box-sizing: border-box;
                }
                #fgj-cities:focus { outline: none; border-color: #58a6ff; }
                .fgj-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
                .fgj-field { display: flex; flex-direction: column; }
                .fgj-input {
                    background: #1a1a1a;
                    border: 1px solid #333;
                    border-radius: 6px;
                    color: #e0e0e0;
                    font-family: 'Courier New', monospace;
                    font-size: 12px;
                    padding: 5px 8px;
                    width: 100%;
                    box-sizing: border-box;
                }
                .fgj-input:focus { outline: none; border-color: #58a6ff; }
                #fgj-start {
                    width: 100%;
                    padding: 8px;
                    background: #58a6ff;
                    border: none;
                    border-radius: 6px;
                    color: #0e0e0e;
                    font-family: 'Courier New', monospace;
                    font-size: 11px;
                    font-weight: bold;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    cursor: pointer;
                    transition: background 0.15s;
                }
                #fgj-start:hover { background: #79b8ff; }
                #fgj-start:disabled { background: #333; color: #666; cursor: not-allowed; }
                #fgj-stop {
                    width: 100%;
                    padding: 8px;
                    background: #3a1a1a;
                    border: 1px solid #7a2a2a;
                    border-radius: 6px;
                    color: #f85149;
                    font-family: 'Courier New', monospace;
                    font-size: 11px;
                    font-weight: bold;
                    text-transform: uppercase;
                    letter-spacing: 0.08em;
                    cursor: pointer;
                    transition: background 0.15s;
                    display: none;
                }
                #fgj-stop:hover { background: #4a2a2a; }
                #fgj-log {
                    background: #1a1a1a;
                    border: 1px solid #2a2a2a;
                    border-radius: 6px;
                    padding: 6px 8px;
                    height: 80px;
                    overflow-y: auto;
                    font-size: 10px;
                    color: #aaa;
                    line-height: 1.5;
                }
                #fgj-log .ok { color: #3fb950; }
                #fgj-log .info { color: #58a6ff; }
                #fgj-log .warn { color: #d29922; }
            </style>
            <div id="fgj-header">
                <span>⬡ Group Joiner</span>
                <button id="fgj-toggle">−</button>
            </div>
            <div id="fgj-body">
                <div>
                    <div class="fgj-label">Cities (one per line)</div>
                    <textarea id="fgj-cities" placeholder="New York&#10;Los Angeles&#10;Chicago"></textarea>
                </div>
                <div class="fgj-row">
                    <div class="fgj-field">
                        <div class="fgj-label">Min members (K)</div>
                        <input class="fgj-input" id="fgj-minmembers" type="number" value="30" min="1">
                    </div>
                    <div class="fgj-field">
                        <div class="fgj-label">Min delay (s)</div>
                        <input class="fgj-input" id="fgj-mindelay" type="number" value="3" min="1">
                    </div>
                </div>
                <div class="fgj-row">
                    <div class="fgj-field">
                        <div class="fgj-label">Min groups</div>
                        <input class="fgj-input" id="fgj-mingroups" type="number" value="5" min="1">
                    </div>
                    <div class="fgj-field">
                        <div class="fgj-label">Max groups</div>
                        <input class="fgj-input" id="fgj-maxgroups" type="number" value="10" min="1">
                    </div>
                </div>
                <div class="fgj-row">
                    <div class="fgj-field">
                        <div class="fgj-label">Max delay (s)</div>
                        <input class="fgj-input" id="fgj-maxdelay" type="number" value="6" min="1">
                    </div>
                    <div class="fgj-field">
                        <div class="fgj-label">Max scrolls</div>
                        <input class="fgj-input" id="fgj-maxscrolls" type="number" value="5" min="1">
                    </div>
                </div>
                <button id="fgj-start">Start Joining Groups</button>
                <button id="fgj-stop">Stop</button>
                <div id="fgj-log"></div>
            </div>
        `;
        document.body.appendChild(ui);

        const toggle = document.getElementById('fgj-toggle');
        const body = document.getElementById('fgj-body');
        toggle.addEventListener('click', () => {
            const hidden = body.classList.toggle('hidden');
            toggle.textContent = hidden ? '+' : '−';
        });

        const header = document.getElementById('fgj-header');
        let dragging = false, ox = 0, oy = 0;
        header.addEventListener('mousedown', e => {
            dragging = true;
            ox = e.clientX - ui.getBoundingClientRect().left;
            oy = e.clientY - ui.getBoundingClientRect().top;
        });
        document.addEventListener('mousemove', e => {
            if (!dragging) return;
            ui.style.left = (e.clientX - ox) + 'px';
            ui.style.top = (e.clientY - oy) + 'px';
            ui.style.right = 'auto';
        });
        document.addEventListener('mouseup', () => dragging = false);

        document.getElementById('fgj-start').addEventListener('click', () => {
            const cities = document.getElementById('fgj-cities').value
                .split('\n').map(c => c.trim()).filter(Boolean);
            if (!cities.length) { addLog('No cities entered', 'warn'); return; }

            const config = {
                leastMembers: parseFloat(document.getElementById('fgj-minmembers').value) || 30,
                minDelay: parseFloat(document.getElementById('fgj-mindelay').value) || 3,
                maxDelay: parseFloat(document.getElementById('fgj-maxdelay').value) || 6,
                minGroups: parseInt(document.getElementById('fgj-mingroups').value) || 5,
                maxGroups: parseInt(document.getElementById('fgj-maxgroups').value) || 10,
                maxScrolls: parseInt(document.getElementById('fgj-maxscrolls').value) || 5,
            };

            LS.set({
                phase: 'navigate',
                cities,
                cityIndex: 0,
                config,
                logs: [],
                cityTarget: randInt(config.minGroups, config.maxGroups),
                cityJoined: 0,
                scrollsDone: 0,
                processed: [],
            });

            setRunningUI();
            addLog(`Starting: ${cities.length} cities`, 'info');
            navigate('https://www.facebook.com/groups/feed/');
        });

        document.getElementById('fgj-stop').addEventListener('click', () => {
            LS.clear();
            setIdleUI();
            addLog('Stopped.', 'warn');
        });
    }

    function addLog(msg, type = '') {
        const logEl = document.getElementById('fgj-log');
        if (!logEl) return;
        const line = document.createElement('div');
        if (type) line.className = type;
        line.textContent = msg;
        logEl.appendChild(line);
        logEl.scrollTop = logEl.scrollHeight;

        const state = LS.get();
        if (state) {
            state.logs = state.logs || [];
            state.logs.push([msg, type]);
            if (state.logs.length > 60) state.logs = state.logs.slice(-60);
            LS.set(state);
        }
    }

    function setRunningUI() {
        const startBtn = document.getElementById('fgj-start');
        const stopBtn = document.getElementById('fgj-stop');
        if (startBtn) startBtn.disabled = true;
        if (stopBtn) stopBtn.style.display = 'block';
    }

    function setIdleUI() {
        const startBtn = document.getElementById('fgj-start');
        const stopBtn = document.getElementById('fgj-stop');
        if (startBtn) startBtn.disabled = false;
        if (stopBtn) stopBtn.style.display = 'none';
    }

    function restoreLogs(logs) {
        const logEl = document.getElementById('fgj-log');
        if (!logEl || !logs) return;
        logEl.innerHTML = '';
        logs.forEach(([msg, type]) => {
            const line = document.createElement('div');
            if (type) line.className = type;
            line.textContent = msg;
            logEl.appendChild(line);
        });
        logEl.scrollTop = logEl.scrollHeight;
    }

    async function waitFor(selector, timeout = 12000) {
        const start = Date.now();
        while (Date.now() - start < timeout) {
            const el = document.querySelector(selector);
            if (el) return el;
            await sleep(300);
        }
        return null;
    }

    async function typeHumanly(el, text) {
        el.focus();
        const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
        nativeSetter.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(500);
        for (let i = 0; i < text.length; i++) {
            nativeSetter.call(el, el.value + text[i]);
            el.dispatchEvent(new Event('input', { bubbles: true }));
            const pos = i / text.length;
            await sleep(pos < 0.2 || pos > 0.8 ? rand(100, 250) : rand(80, 150));
        }
    }

    async function runPhaseNavigate(state) {
        const city = state.cities[state.cityIndex];
        addLog(`→ City: ${city} (${state.cityIndex + 1}/${state.cities.length})`, 'info');
        state.phase = 'search';
        state.cityTarget = randInt(state.config.minGroups, state.config.maxGroups);
        state.cityJoined = 0;
        state.scrollsDone = 0;
        state.processed = [];
        LS.set(state);
        navigate('https://www.facebook.com/groups/feed/');
    }

    async function runPhaseSearch(state) {
        const city = state.cities[state.cityIndex];
        addLog(`Searching: ${city}`, 'info');

        const searchInput = await waitFor('[aria-label="Search groups"]');
        if (!searchInput) {
            addLog('Search input not found, retrying...', 'warn');
            await sleep(3000);
            navigate('https://www.facebook.com/groups/feed/');
            return;
        }

        await typeHumanly(searchInput, city);
        await sleep(rand(800, 1200));
        searchInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', keyCode: 13, bubbles: true }));

        const feed = await waitFor('[role="feed"]', 10000);
        if (!feed) {
            addLog('Feed not found, retrying...', 'warn');
            await sleep(3000);
            navigate('https://www.facebook.com/groups/feed/');
            return;
        }

        await sleep(rand(2000, 3000));

        state.phase = 'join';
        LS.set(state);

        await runPhaseJoin(state);
    }

    async function runPhaseJoin(state) {
        const { config } = state;
        const processed = new Set(state.processed || []);

        addLog(`Target: ${state.cityTarget} groups`, 'info');

        while (state.cityJoined < state.cityTarget && state.scrollsDone < config.maxScrolls) {
            if (!LS.get()) return;

            await sleep(rand(1000, 2000));
            const articles = document.querySelectorAll('[role="article"]');

            for (const article of articles) {
                if (state.cityJoined >= state.cityTarget) break;
                if (!LS.get()) return;

                try {
                    const links = article.querySelectorAll('a[href*="/groups/"]');
                    let groupName = '';
                    for (const link of links) {
                        if (link.textContent.trim().length > 3) { groupName = link.textContent.trim(); break; }
                    }
                    if (!groupName || processed.has(groupName)) continue;
                    processed.add(groupName);

                    const text = article.innerText;
                    let memberCount = 0;
                    const kMatch = text.match(/(\d+(?:\.\d+)?)\s*K\s*members/i);
                    if (kMatch) {
                        memberCount = parseFloat(kMatch[1]);
                    } else {
                        const pMatch = text.match(/(\d{1,3}(?:,\d{3})*)\s*members/i);
                        if (pMatch) memberCount = parseInt(pMatch[1].replace(/,/g, '')) / 1000;
                    }

                    if (memberCount < config.leastMembers) continue;

                    let btn = article.querySelector('[aria-label*="Join group"]');
                    if (!btn) {
                        for (const el of article.querySelectorAll('[role="button"]')) {
                            if (el.textContent.trim() === 'Join') { btn = el; break; }
                        }
                    }
                    if (!btn) continue;

                    btn.scrollIntoView({ block: 'center' });
                    await sleep(rand(500, 1000));
                    btn.click();
                    state.cityJoined++;
                    state.processed = [...processed];
                    LS.set(state);
                    addLog(`✓ Joined: ${groupName}`, 'ok');
                    await sleep(rand(config.minDelay * 1000, config.maxDelay * 1000));
                } catch (e) {}
            }

            window.scrollBy(0, randInt(800, 1200));
            state.scrollsDone++;
            LS.set(state);
            await sleep(rand(2000, 3000));
        }

        addLog(`Done: ${state.cityJoined}/${state.cityTarget} joined`, state.cityJoined >= state.cityTarget ? 'ok' : 'warn');
        state.cityIndex++;

        if (state.cityIndex >= state.cities.length) {
            addLog('All cities processed.', 'ok');
            LS.clear();
            setIdleUI();
            return;
        }

        state.phase = 'navigate';
        state.processed = [];
        state.scrollsDone = 0;
        LS.set(state);

        await sleep(rand(3000, 6000));
        navigate('https://www.facebook.com/groups/feed/');
    }

    async function resume() {
        const state = LS.get();
        if (!state) return;

        setRunningUI();
        restoreLogs(state.logs);
        await sleep(rand(2500, 4000));

        if (state.phase === 'navigate') await runPhaseNavigate(state);
        else if (state.phase === 'search') await runPhaseSearch(state);
        else if (state.phase === 'join') await runPhaseJoin(state);
    }

    buildUI();
    resume();
})();
