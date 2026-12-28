import { loadFailed } from '../ui/load-failed';
import { app, applyProfileLook, go, loadPlayerWords, profileLayout, saveProfile, selectProfile, useLanguage } from '../app/app';
import { speech } from '../audio/speech';
import { langOptions, locale, t } from '../i18n/i18n';
import { ownLangs, ownRef } from '../i18n/own-langs';
import { ENTER, LAYOUTS, LAYOUT_IDS, allKeys, rowPresets } from '../keyboard/layouts';
import { LEVELS, type LevelDef, WORLDS, levelById, worldName } from '../game/levels';
import { SHOW_DAYS, SHOW_DAYS_MAX, SURPRISES_MAX, SURPRISE_LEN, SURPRISE_N_DEFAULT, SURPRISE_N_MAX, TRIGGERS, newSurprise, restartSurprise, surpriseCount } from '../game/own-content';
import { wordSource } from '../game/runtime/options';
import { lessonKeyOf, punctuationKeys, useLayout } from '../learning/lessons';
import { COMPANION_KINDS, GUEST_ID, SUPER_ID, type FontChoice, type GraphicsChoice, type LangRef, type LayoutId, type OwnMix, type ParentLock, type Profile, type Surprise, type SurpriseTrigger } from '../storage/schema';
import { checkLock, makeLock } from '../storage/lock';
import { linkOf } from '../share/codec';
import { moveCode } from '../share/transfer';
import { linkBox } from '../ui/link-box';
import { NICK_MAX, applyImport, nickname, parseImport, planImport } from '../storage/store';
import { KeyboardGuide, keyLabel } from '../ui/keyboard-guide';
import { button, confirmDialog, download, h, modal } from '../ui/dom';
import { check, field, range, select, switchField } from '../ui/form';
import { tip } from '../ui/tooltip';
import { tapkoElement } from '../gfx/tapko';
import { numberPick, profileCard } from '../ui/profile-card';
import { MAX_PER_ROW, rowSplit } from '../ui/rows';
import { cornerControls } from '../ui/chrome';
import { barTabLinks, tabBar } from '../ui/tabs';
import { MAX_WORLD_STARS, hasCompanion } from '../game/rewards';
import { lockRemovedNote } from '../ui/service';
import { OWN_TEXT_MAX, OWN_WORDS_MAX, parseOwnWords, typableText, untypableWords } from '../words/words';

const TABS = ['settings', 'own', 'surprises', 'keys', 'data'] as const;
type Tab = (typeof TABS)[number];

/**
 * The parent area, once `parentAccess` let the parent in; `tab`: the tab to open. Without a
 * player (opened from the start page) only what needs no profile: the data and security tab.
 */
export function parentScreen(root: HTMLElement, params: { tab?: string }): void {
  const p = app.profile;
  const others = app.store.profiles.filter((q) => q.id !== p?.id);
  const tabs: readonly Tab[] = p ? TABS : ['data'];
  const body = h('div', { class: 'tab-panel' });
  let current: Tab = tabs.find((x) => x === params.tab) ?? tabs[0];
  const panel = (tab: Tab): HTMLElement => {
    if (tab === 'data' || !p) return dataTab(p);
    return tab === 'settings' ? settingsTab(p) : tab === 'own' ? ownTab(p) : tab === 'surprises' ? surprisesTab(p) : keysTab(p);
  };
  const nav = tabBar(tabs.map((tab) => [tab, t(`parent.tab.${tab}`)] as const), current, (tab) => {
    current = tab;
    body.replaceChildren(panel(tab));
  });
  const bar = h('header', { class: 'bar' }, button(t('common.back'), () => go(p ? 'map' : 'start'), 'btn ghost small', 'back'),
    others.length ? childSwitch(p, others, () => current) : null, h('h1', {}, t(p ? 'parent.title' : 'map.settings')));
  barTabLinks(bar, nav);
  root.append(h('div', { class: 'screen parent-screen' }, bar, cornerControls(), nav, body));
}

/** The button by "Back": the child (or, without one, a call to pick one), and the start page's cards of the other profiles (number keys pick one) to switch to without leaving the parent area. */
function childSwitch(p: Profile | null, others: Profile[], tab: () => string): HTMLElement {
  const pick = async (q: Profile) => {
    await selectProfile(q);
    go('parent', { granted: true, tab: tab() });
  };
  const b = button(h('span', { class: 'switch-label' }, p ? tapkoElement(p.companion, 'idle', 28) : null, h('span', {}, p ? nickname(p) : t('parent.pickChild'))), () => {
    const choose = (q: Profile) => { close(); void pick(q); };
    const cards = others.map((q, i) => profileCard(q, i, () => choose(q)));
    const list = h('div', { class: 'switch-list' });
    const dialog = h('div', { class: 'switch-dialog' }, h('h2', {}, t('parent.switchTitle')), list);
    dialog.addEventListener('keydown', (e) => {
      const i = numberPick(e, others.length);
      if (i === null) return;
      e.preventDefault();
      choose(others[i]);
    });
    // As many cards in a row as the window has room for (at most five), in balanced rows.
    let perRow = 0;
    const place = () => {
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const room = list.clientWidth - parseFloat(getComputedStyle(list).paddingLeft) * 2;
      const per = Math.max(1, Math.min(MAX_PER_ROW, Math.floor((room + gap) / (cards[0].offsetWidth + gap))));
      if (per === perRow) return;
      perRow = per;
      let at = 0;
      list.replaceChildren(...rowSplit(cards.length, per).map((size) => h('div', { class: 'profile-row' }, ...cards.slice((at += size) - size, at))));
    };
    list.append(...cards);
    const close = modal(dialog, { cls: 'switch-modal', onClose: () => removeEventListener('resize', place) });
    place();
    addEventListener('resize', place);
  }, 'btn small switch-btn');
  b.dataset.tip = t('parent.switchTitle');
  return b;
}

/** The official languages, then the own ones made in the translator on this device. */
function langSelect(value: LangRef, onChange: (v: LangRef) => void): HTMLSelectElement {
  const s = select<LangRef>(value, langOptions(), onChange);
  void ownLangs().then((list) => {
    if (list.length) s.append(h('optgroup', { label: t('parent.ownLangs') }, ...list.map((l) => h('option', { value: ownRef(l.id), selected: ownRef(l.id) === value }, l.name))));
  });
  return s;
}

/** Sliders with an "automatic" switch: while automatic, the app moves them and they are read-only. */
function autoField(ranges: HTMLElement[], auto: boolean, onAuto: (v: boolean) => void, title: string, hint: string): HTMLElement {
  const lock = (on: boolean) => ranges.forEach((r) => r.querySelectorAll('input').forEach((i) => (i.disabled = on)));
  lock(auto);
  return h('span', { class: 'auto-field' }, ...ranges,
    switchField(title, check(auto, (v) => { lock(v); onAuto(v); }), hint));
}

function settingsTab(p: Profile): HTMLElement {
  const s = p.settings;
  const save = () => { saveProfile(); applyProfileLook(p); };
  // The nickname is required: a blank one is not saved. A blank name clears the name.
  const nickError = h('small', { class: 'error', role: 'alert' });
  const nick = h('input', { type: 'text', value: p.companion.name, maxlength: NICK_MAX, required: true });
  nick.addEventListener('change', () => {
    const v = nick.value.trim();
    nickError.textContent = v ? '' : t('parent.nickMissing');
    if (!v) return;
    p.companion.name = v;
    save();
  });
  const name = h('input', { type: 'text', value: p.name, maxlength: 24 });
  name.addEventListener('change', () => { p.name = name.value.trim(); save(); });
  const tapko = h('span', { class: 'child-tapko' });
  const paintTapko = () => tapko.replaceChildren(tapkoElement(p.companion, 'happy', 96));
  const kinds = h('div', { class: 'kind-picker', role: 'radiogroup', 'aria-label': t('parent.companionKind') },
    ...COMPANION_KINDS.map((k) => h('button', { class: `kind ${k === p.companion.kind ? 'on' : ''}`, type: 'button', role: 'radio', 'aria-checked': String(k === p.companion.kind), 'aria-label': t(`kinds.${k}`), onClick: (e: Event) => {
      p.companion.kind = k;
      p.avatar = k;
      if (!hasCompanion(p, k)) p.progress.companionsUnlocked.push(k);
      save();
      kinds.querySelectorAll('.kind').forEach((el) => { el.classList.remove('on'); el.setAttribute('aria-checked', 'false'); });
      (e.currentTarget as HTMLElement).classList.add('on');
      (e.currentTarget as HTMLElement).setAttribute('aria-checked', 'true');
      paintTapko();
    } }, tapkoElement({ name: '', kind: k, accessories: [] }, 'idle', 64), h('span', {}, t(`kinds.${k}`)))));
  paintTapko();
  return h('div', { class: 'settings-grid' },
    h('fieldset', {}, h('legend', {}, t('parent.group.child')),
      h('div', { class: 'child-summary' }, tapko, h('div', { class: 'child-nick' }, field(t('parent.nickname'), nick, t('parent.nicknameHint')), nickError)),
      field(t('parent.companionKind'), kinds, undefined, 'div'),
      field(t('parent.childName'), name, t('parent.childNameHint')),
      field(t('parent.language'), langSelect(p.language, async (v) => { p.language = v; save(); await useLanguage(v); go('parent', { granted: true }); })),
      field(t('parent.wordLang'), langSelect(s.wordLang, (v) => { s.wordLang = v; save(); void loadPlayerWords(p).catch(loadFailed); }), t('parent.wordLangHint')),
      field(t('parent.layout'), select<LayoutId>(p.layout, LAYOUT_IDS.map((id) => [id, t(`layouts.${id}`)]), (v) => {
        useLayout(p, v);
        save();
      }), t('parent.layoutHint')),
      field(t('parent.fingering'), select(s.fingering, [['ergonomic', t('parent.fingeringErgonomic')], ['standard', t('parent.fingeringStandard')]], (v) => { s.fingering = v; save(); }), t('parent.fingeringHint'))),
    h('fieldset', {}, h('legend', {}, t('parent.group.practice')),
      field(t('parent.difficulty'), autoField(
        [range(s.difficulty, 1, 10, 1, (v) => { s.difficulty = v; save(); })],
        s.autoDifficulty, (v) => { s.autoDifficulty = v; save(); }, t('parent.autoDifficulty'), t('parent.autoDifficultyHint')), t('parent.autoHint'), 'div'),
      field(t('parent.wordLen'), autoField([
        range(s.wordLen[0], 1, 8, 1, (v) => { s.wordLen = [v, Math.max(v, s.wordLen[1])]; save(); }, (v) => t('parent.min', { n: v })),
        range(s.wordLen[1], 2, 12, 1, (v) => { s.wordLen = [Math.min(v, s.wordLen[0]), v]; save(); }, (v) => t('parent.max', { n: v }))],
        s.autoWordLen, (v) => { s.autoWordLen = v; save(); }, t('parent.autoWordLen'), t('parent.autoWordLenHint')), undefined, 'div'),
      switchField(t('parent.noDiacritics'), check(s.noDiacritics, (v) => { s.noDiacritics = v; save(); }), t('parent.noDiacriticsHint')),
      switchField(t('parent.noTimePressure'), check(s.noTimePressure, (v) => { s.noTimePressure = v; save(); }), t('parent.noTimePressureHint')),
      switchField(t('parent.appTips'), check(s.appTips, (v) => { s.appTips = v; save(); }), t('parent.appTipsHint')),
      switchField(t('parent.wardrobeLimit'), check(s.wardrobeLimit, (v) => { s.wardrobeLimit = v; save(); }), t('parent.wardrobeLimitHint')),
      h('p', { class: 'hint' }, t('parent.wardrobeBalance', { m: Math.floor(p.progress.wardrobeSeconds / 60), s: Math.floor(p.progress.wardrobeSeconds % 60) })),
      field(t('parent.sessionMinutes'), range(s.sessionMinutes, 5, 30, 5, (v) => { s.sessionMinutes = v; save(); }, (v) => t('parent.minutes', { n: v }))),
      switchField(t('parent.breaksLocked'), check(s.breaksLocked, (v) => { s.breaksLocked = v; save(); }), t('parent.breaksLockedHint')),
      field(t('parent.guide'), select(s.guide, [['auto', t('parent.guideAuto')], ['on', t('parent.guideOn')], ['off', t('parent.guideOff')]], (v) => { s.guide = v; save(); })),
      switchField(t('parent.guideLocked'), check(s.guideLocked, (v) => { s.guideLocked = v; save(); })),
      field(t('parent.hands'), select(s.hands, [['on', t('parent.handsOn')], ['bold', t('parent.handsBold')], ['off', t('parent.handsOff')]], (v) => { s.hands = v; save(); }), t('parent.handsHint'))),
    h('fieldset', {}, h('legend', {}, t('parent.group.look')),
      field(t('parent.sfx'), range(s.sfxVolume, 0, 1, 0.1, (v) => { s.sfxVolume = v; save(); }, (v) => `${Math.round(v * 100)} %`)),
      field(t('parent.music'), range(s.musicVolume, 0, 1, 0.1, (v) => { s.musicVolume = v; save(); }, (v) => `${Math.round(v * 100)} %`)),
      switchField(t('parent.speakTyped'), check(s.speakTyped, (v) => { s.speakTyped = v; save(); }), t('parent.speakTypedHint')),
      noVoiceNote(),
      field(t('parent.font'), select<FontChoice>(s.font, [['lexend', 'Lexend'], ['atkinson', 'Atkinson Hyperlegible'], ['opendyslexic', 'OpenDyslexic']], (v) => { s.font = v; save(); })),
      switchField(t('parent.keyFont'), check(s.keyFont, (v) => { s.keyFont = v; save(); }), t('parent.keyFontHint')),
      switchField(t('parent.largeText'), check(s.largeText, (v) => { s.largeText = v; save(); })),
      switchField(t('parent.reduceMotion'), check(s.reduceMotion, (v) => { s.reduceMotion = v; save(); })),
      switchField(t('parent.highContrast'), check(s.highContrast, (v) => { s.highContrast = v; save(); })),
      switchField(t('parent.hudAccuracy'), check(s.hudAccuracy, (v) => { s.hudAccuracy = v; save(); })),
      switchField(t('parent.hudRhythm'), check(s.hudRhythm, (v) => { s.hudRhythm = v; save(); })),
      switchField(t('parent.hudSpeed'), check(s.hudSpeed, (v) => { s.hudSpeed = v; save(); }), t('parent.hudHint')),
      field(t('parent.graphics'), select<GraphicsChoice>(s.graphics, [['auto', t('parent.graphicsAuto')], ['full', t('parent.graphicsFull')], ['simple', t('parent.graphicsSimple')]], (v) => { s.graphics = v; save(); }), t('parent.graphicsHint')),
      switchField(t('parent.autoFullscreen'), check(s.autoFullscreen, (v) => { s.autoFullscreen = v; save(); }), t('parent.autoFullscreenHint'))));
}

/** Shown while the device has no voice for the language, so nothing is read aloud. */
function noVoiceNote(): HTMLElement {
  const note = h('p', { class: 'hint', role: 'status' }, t('parent.noVoice'));
  const paint = () => { note.hidden = speech.available(locale()); };
  paint();
  // Voices load late; the first change after the panel is gone ends the listening.
  const off = speech.onVoices(() => (note.isConnected ? paint() : off()));
  return note;
}

/**
 * The device-wide password on this screen: set, change or remove. The super player needs no current one.
 * For a month after it was removed or changed without the current one, a round warning on the panel's corner says when.
 */
function lockGroup(): HTMLElement {
  const box = h('fieldset', { class: 'lock-group' });
  const render = (done = '') => {
    const lock = app.store.data.parentLock;
    const pw = (auto: string) => h('input', { type: 'password', autocomplete: auto, maxlength: 64 });
    const current = lock && app.profile?.id !== SUPER_ID ? pw('current-password') : null;
    const next = pw('new-password');
    const again = pw('new-password');
    const msg = h('p', { class: done ? 'hint lock-msg' : 'error lock-msg', role: 'status' }, done);
    const fail = (key: string) => { msg.className = 'error lock-msg'; msg.textContent = t(key); };
    const allowed = async () => !lock || !current || (await checkLock(lock, current.value));
    const keep = (l: ParentLock | null, doneKey: string) => {
      // Removed or changed without the current password (the super player): recorded for the parent and the teacher.
      if (lock && !current) app.store.data.lockRemovedAt = Date.now();
      if (l) app.store.data.parentLock = l;
      else delete app.store.data.parentLock;
      app.store.save();
      render(t(doneKey));
    };
    const setPassword = async () => {
      if (!(await allowed())) return fail('parent.lock.wrong');
      if (!next.value) return fail('parent.lock.empty');
      if (next.value !== again.value) return fail('parent.lock.mismatch');
      keep(await makeLock(next.value), 'parent.lock.saved');
    };
    const remove = async () => {
      if (!(await allowed())) return fail('parent.lock.wrong');
      keep(null, 'parent.lock.removed');
    };
    box.replaceChildren(h('legend', {}, t('parent.group.lock')), lockRemovedNote() ?? '',
      h('p', { class: 'hint' }, t(lock ? 'parent.lock.on' : 'parent.lock.off')),
      ...(current ? [field(t('parent.lock.current'), current)] : []),
      field(t(lock ? 'parent.lock.new' : 'parent.lock.password'), next),
      field(t('parent.lock.again'), again),
      h('div', { class: 'row' },
        button(t(lock ? 'parent.lock.change' : 'parent.lock.set'), () => void setPassword(), 'btn primary', 'lock'),
        lock ? button(t('parent.lock.remove'), () => void remove(), 'btn danger', 'trash') : null),
      msg);
  };
  render();
  return box;
}

/** The parent's own content: encouragements, words and text. */
function ownTab(p: Profile): HTMLElement {
  const messages = h('textarea', { rows: 3, placeholder: t('parent.messagesPlaceholder') });
  messages.value = p.customMessages.join('\n');
  messages.addEventListener('change', () => { p.customMessages = messages.value.split('\n').map((m) => m.trim()).filter(Boolean).slice(0, 20); saveProfile(); });
  return h('div', { class: 'settings-grid own-tab' },
    h('fieldset', {}, h('legend', {}, t('own.group.messages')), field(t('parent.messages'), messages, t('parent.messagesHint'))),
    ...ownWordsEditors(p));
}

/** Story level name for the level picker and the table. */
function levelName(l: LevelDef): string {
  return `${worldName(l.world)}: ${l.isSuper ? t('map.super') : l.index + 1}`;
}

/** When a rule tells its answer, in words. */
function whenText(s: Surprise): string {
  if (s.trigger === 'level') {
    const l = s.level ? levelById(s.level) : undefined;
    return l ? levelName(l) : '?';
  }
  const n = s.n ?? 1;
  return t(`surprises.when.${s.trigger}${s.trigger === 'minutes' ? '' : n === 1 ? 'One' : 'Many'}`, { n });
}

/** Where a rule stands: done, its count, or waiting; with the last reveal of a repeating one. */
function stateText(p: Profile, s: Surprise): string {
  const date = (d: string) => new Date(d).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' });
  if (s.doneAt) return t('surprises.state.done', { date: date(s.doneAt) });
  const { have, need } = surpriseCount(p, s);
  const now = s.trigger === 'minutes' ? t('surprises.state.minutes', { have, need })
    : s.trigger === 'levels' || s.trigger === 'stars' ? `${have} / ${need}` : t('surprises.state.waiting');
  return s.lastShownAt ? `${now} · ${t('surprises.state.last', { date: date(s.lastShownAt) })}` : now;
}

/**
 * Real rewards a parent hides behind rules: after a level, after minutes of training, after
 * more levels or stars, or now and then from a pool. One table, and a form to add or edit.
 */
function surprisesTab(p: Profile): HTMLElement {
  let editing: Surprise | null = null;
  const q = h('textarea', { rows: 2, maxlength: SURPRISE_LEN, placeholder: t('surprises.qPlaceholder') });
  const a = h('textarea', { rows: 2, maxlength: SURPRISE_LEN, placeholder: t('surprises.aPlaceholder') });
  const trigger = select<SurpriseTrigger>('level', TRIGGERS.map((x): [SurpriseTrigger, string] => [x, t(`surprises.trigger.${x}`)]), () => {
    // A new rule starts each count at its own default; an edited one keeps what it had.
    const tr = trigger.value as SurpriseTrigger;
    if (!editing && tr !== 'level') n.value = String(SURPRISE_N_DEFAULT[tr]);
    sync();
  });
  const level = h('select', {}, ...WORLDS.map((_, i) => h('optgroup', { label: worldName(i) },
    ...LEVELS.filter((l) => l.world === i).map((l) => h('option', { value: l.id }, levelName(l))))));
  const n = h('input', { type: 'number', min: 1, max: SURPRISE_N_MAX, step: 1, value: 10, inputmode: 'numeric' });
  const repeat = check(false, () => undefined);
  const announce = check(false, () => undefined);
  const announceField = switchField(t('surprises.announce'), announce);
  tip(announceField, t('surprises.announceHint'));
  const dayName = (d: number) => (d === 0 ? t('surprises.days.today') : t(d === 1 ? 'surprises.days.one' : d < 5 ? 'surprises.days.few' : 'surprises.days.many', { n: d }));
  const showDays = select<string>(String(SHOW_DAYS), [
    ...Array.from({ length: SHOW_DAYS_MAX + 1 }, (_, d): [string, string] => [String(d), dayName(d)]),
    ['forever', t('surprises.days.forever')]], () => undefined);
  tip(showDays, t('surprises.showDaysHint'));
  const levelField = field(t('surprises.level'), level);
  const nLabel = h('span', { class: 'field-label' });
  const starsHint = h('span', { class: 'hint' }, t('surprises.starsHint', { n: MAX_WORLD_STARS }));
  const nField = h('label', { class: 'field' }, nLabel, starsHint, n);
  const sync = () => {
    const tr = trigger.value as SurpriseTrigger;
    levelField.hidden = announceField.hidden = tr !== 'level';
    nField.hidden = tr === 'level';
    if (!nField.hidden) nLabel.textContent = t(`surprises.n.${tr}`);
    starsHint.hidden = tr !== 'stars';
  };
  const msg = h('p', { class: 'error', role: 'alert' });
  const saveLabel = h('span', {}, t('surprises.add'));
  const save = button(saveLabel, () => submit(), 'btn small primary', 'plus');
  const cancel = button(t('surprises.cancel'), () => reset(), 'btn small ghost');
  const body = h('tbody');
  const table = h('table', {},
    h('thead', {}, h('tr', {}, ...['q', 'a', 'when', 'repeat', 'state', 'actions'].map((c) => h('th', {}, t(`surprises.col.${c}`))))),
    body);
  const empty = h('p', { class: 'hint' }, t('surprises.empty'));
  const reset = () => {
    editing = null;
    q.value = a.value = '';
    trigger.value = 'level';
    n.value = String(SURPRISE_N_DEFAULT.levels);
    repeat.checked = false;
    announce.checked = false;
    showDays.value = String(SHOW_DAYS);
    saveLabel.textContent = t('surprises.add');
    cancel.hidden = true;
    msg.textContent = '';
    sync();
  };
  const edit = (s: Surprise) => {
    editing = s;
    q.value = s.q;
    a.value = s.a;
    trigger.value = s.trigger;
    if (s.level) level.value = s.level;
    n.value = String(s.n ?? SURPRISE_N_DEFAULT.levels);
    repeat.checked = s.repeat;
    announce.checked = !!s.announce;
    showDays.value = String(s.showDays ?? SHOW_DAYS);
    saveLabel.textContent = t('surprises.save');
    cancel.hidden = false;
    msg.textContent = '';
    sync();
    q.focus();
  };
  const submit = () => {
    msg.textContent = '';
    const tr = trigger.value as SurpriseTrigger;
    const counts = tr === 'minutes' || tr === 'levels' || tr === 'stars';
    const count = Number(n.value);
    if (!q.value.trim() || !a.value.trim()) return void (msg.textContent = t('surprises.needBoth'));
    if (counts && !(Number.isInteger(count) && count >= 1 && count <= SURPRISE_N_MAX)) return void (msg.textContent = t('surprises.badN', { max: SURPRISE_N_MAX }));
    if (!editing && p.surprises.length >= SURPRISES_MAX) return void (msg.textContent = t('surprises.tooMany', { n: SURPRISES_MAX }));
    const rule = {
      q: q.value.trim(), a: a.value.trim(), trigger: tr, repeat: repeat.checked,
      n: counts ? count : undefined,
      level: tr === 'level' ? level.value : undefined,
      announce: tr === 'level' ? announce.checked : undefined,
      showDays: showDays.value === 'forever' ? 'forever' as const : Number(showDays.value),
    };
    if (editing) {
      const s = editing;
      // A changed condition waits again from now; new wording keeps the state.
      const changed = s.trigger !== rule.trigger || s.n !== rule.n || s.level !== rule.level || s.repeat !== rule.repeat;
      Object.assign(s, rule);
      if (changed) restartSurprise(p, s);
    } else p.surprises.push(newSurprise(p, rule));
    saveProfile();
    reset();
    paint();
  };
  const cell = (col: string, text: string) => h('td', { 'data-label': t(`surprises.col.${col}`) }, text);
  const paint = () => {
    body.replaceChildren(...p.surprises.map((s) => h('tr', { class: s.doneAt ? 'done' : '' },
      cell('q', s.q),
      cell('a', s.a),
      cell('when', whenText(s)),
      cell('repeat', t(s.repeat ? 'surprises.yes' : 'surprises.no')),
      cell('state', stateText(p, s)),
      h('td', { class: 'actions' },
        button(t('surprises.edit'), () => edit(s), 'btn small ghost', 'edit'),
        button(t('surprises.remove'), () => {
          p.surprises = p.surprises.filter((x) => x !== s);
          if (editing === s) reset();
          saveProfile();
          paint();
        }, 'btn small ghost', 'trash')))));
    table.hidden = !p.surprises.length;
    empty.hidden = !!p.surprises.length;
  };
  reset();
  paint();
  return h('div', { class: 'surprises-tab' },
    h('p', { class: 'hint' }, t('surprises.hint')),
    h('div', { class: 'surprise-table' }, table),
    empty,
    h('fieldset', { class: 'surprise-form' }, h('legend', {}, t('surprises.formTitle')),
      field(t('surprises.q'), q),
      field(t('surprises.a'), a),
      h('div', { class: 'row' }, field(t('surprises.whenLabel'), trigger), levelField, nField,
        switchField(t('surprises.repeat'), repeat),
        announceField,
        field(t('surprises.showDays'), showDays),
        h('div', { class: 'surprise-actions' }, save, cancel)),
      msg));
}

/** Own words and own text, how much of them comes into the levels, and five sample targets. */
function ownWordsEditors(p: Profile): HTMLElement[] {
  const s = p.settings;
  const lay = LAYOUTS[p.layout];
  const words = h('textarea', { rows: 4, placeholder: t('own.wordsPlaceholder') });
  words.value = s.ownWords.join('\n');
  const wordsInfo = h('p', { class: 'hint', 'aria-live': 'polite' });
  const text = h('textarea', { rows: 6, maxlength: OWN_TEXT_MAX, placeholder: t('own.textPlaceholder') });
  text.value = s.ownText;
  const textInfo = h('p', { class: 'hint', 'aria-live': 'polite' });
  const preview = h('ul', { class: 'own-preview' });
  const paintPreview = () => {
    const src = wordSource(p, s.ownWordLang);
    preview.replaceChildren(...Array.from({ length: 5 }, () => h('li', {}, src.next(new Set(), undefined, 2))));
  };
  const paint = () => {
    const bad = untypableWords(s.ownWords, lay);
    wordsInfo.replaceChildren(t('own.wordsCount', { n: s.ownWords.length, max: OWN_WORDS_MAX }),
      bad.length ? h('span', { class: 'error' }, ` ${t('own.untypableWords', { list: bad.join(', ') })}`) : '');
    const dropped = typableText(s.ownText, lay).dropped;
    textInfo.replaceChildren(t('own.textCount', { n: s.ownText.length, max: OWN_TEXT_MAX }),
      dropped.length ? h('span', { class: 'error' }, ` ${t('own.untypableChars', { list: dropped.join(' ') })}`) : '');
    paintPreview();
  };
  words.addEventListener('change', () => {
    s.ownWords = parseOwnWords(words.value);
    words.value = s.ownWords.join('\n');
    saveProfile();
    paint();
  });
  text.addEventListener('change', () => { s.ownText = text.value.slice(0, OWN_TEXT_MAX).trim(); saveProfile(); paint(); });
  const mix = select<OwnMix>(s.ownMix, (['off', 'some', 'half', 'most'] as const).map((m): [OwnMix, string] => [m, t(`own.mix.${m}`)]), (v) => { s.ownMix = v; saveProfile(); paintPreview(); });
  const wordLang = langSelect(s.ownWordLang, async (v) => { s.ownWordLang = v; saveProfile(); await loadPlayerWords(p).catch(loadFailed); paintPreview(); });
  paint();
  return [
    h('fieldset', { class: 'own-words' }, h('legend', {}, t('own.group.words')),
      field(t('own.words'), words, t('own.wordsHint')),
      wordsInfo),
    h('fieldset', { class: 'own-text' }, h('legend', {}, t('own.group.text')),
      field(t('own.text'), text, t('own.textHint')),
      textInfo,
      field(t('own.mix.label'), mix, t('own.mixHint')),
      field(t('own.wordLang'), wordLang, t('own.wordLangHint')),
      h('div', { class: 'own-preview-box' },
        h('span', { class: 'field-label' }, t('own.preview')),
        preview,
        button(t('own.previewMore'), paintPreview, 'btn small ghost', 'replay'))),
  ];
}

function keysTab(p: Profile): HTMLElement {
  const s = p.settings;
  const lay = profileLayout(p);
  const kb = new KeyboardGuide(lay);
  kb.el.classList.add('picker');
  const picked = new Set(s.manualKeys.length ? s.manualKeys : p.progress.unlockedKeys);
  const toggle = (key: string) => {
    if (picked.has(key)) picked.delete(key); else picked.add(key);
    s.manualKeys = [...picked];
    paint();
    saveProfile();
  };
  const marks = punctuationKeys(lay).map(({ key, base, shift }) => {
    const chip = button(shift ? `${key} (Shift + ${base})` : key, () => toggle(key), 'chip');
    chip.dataset.key = key;
    return chip;
  });
  const paint = () => {
    for (const def of allKeys(lay)) {
      const el = kb.keyEl(def.code);
      const key = lessonKeyOf(def);
      el?.classList.toggle('picked', !!key && picked.has(key));
    }
    for (const chip of marks) chip.classList.toggle('on', picked.has(chip.dataset.key!));
  };
  kb.onKeyClick((code) => {
    const key = lessonKeyOf(allKeys(lay).find((d) => d.code === code)!);
    // Enter is no key words are built from.
    if (key && key !== ENTER) toggle(key);
  });
  paint();
  const mode = select(s.activeKeysMode, [['auto', t('parent.keysAuto')], ['manual', t('parent.keysManual')]], (v) => { s.activeKeysMode = v; if (v === 'manual') s.manualKeys = [...picked]; saveProfile(); kb.el.classList.toggle('disabled', v === 'auto'); });
  kb.el.classList.toggle('disabled', s.activeKeysMode === 'auto');
  const presets = Object.entries(rowPresets(lay));
  return h('div', {},
    // The keyboard check itself starts from My progress; here the turtle is only asked to offer it after the next level.
    switchField(t('parent.offerPlacement'), check(s.offerPlacement, (v) => { s.offerPlacement = v; saveProfile(); }), t('parent.offerPlacementHint')),
    field(t('parent.keysMode'), mode, t('parent.keysHint')),
    h('p', { class: 'hint' }, t('parent.unlocked', { keys: p.progress.unlockedKeys.map(keyLabel).join(' ') })),
    kb.el,
    h('div', { class: 'row picker-punct' }, h('b', {}, t('parent.punctuation')), ...marks),
    h('div', { class: 'row' },
      ...presets.map(([id, keys]) => button(t(`parent.preset.${id}`), () => {
        for (const c of keys) if (allKeys(lay).some((d) => d.base === c)) picked.add(c);
        s.manualKeys = [...picked];
        s.activeKeysMode = 'manual';
        mode.value = 'manual';
        kb.el.classList.remove('disabled');
        paint();
        saveProfile();
      }, 'btn small')),
      button(t('parent.preset.clear'), () => { picked.clear(); s.manualKeys = []; paint(); saveProfile(); }, 'btn small ghost')));
}

/** The way to the translator. */
const translateGroup = (): HTMLElement => h('fieldset', { class: 'translate-group' }, h('legend', {}, t('parent.translate')),
  h('p', { class: 'hint' }, t('parent.translateHint')),
  h('div', { class: 'row' }, button(t('parent.translateGo'), () => go('translate', { granted: true }), 'btn', 'language')));

/**
 * Data and security: the profiles (export, move, import and delete; without a player only all
 * profiles out and in), the translator and the device's password.
 */
function dataTab(p: Profile | null): HTMLElement {
  const guest = p?.id === GUEST_ID;
  const own = p && !guest ? p : null;
  return h('div', { class: 'settings-grid data-tab' },
    h('fieldset', {}, h('legend', {}, t('parent.group.profiles')),
      h('p', {}, t('parent.dataText')),
      app.store.kept ? null : h('p', { class: 'error' }, t('common.unsaved')),
      h('div', { class: 'row' },
        own ? button(t('parent.exportOne'), () => exportOne(own), 'btn', 'download') : null,
        own ? button(t('move.button'), () => void moveDialog(own), 'btn', 'next') : null,
        button(t('parent.exportAll'), exportAll, 'btn', 'download'),
        button(t('parent.import'), () => importDialog(() => go('parent', { granted: true })), 'btn', 'upload')),
      guest ? h('p', { class: 'hint' }, t('parent.guestNote')) : null,
      own || app.store.profiles.length ? h('div', { class: 'danger-zone' },
        h('h3', {}, t('parent.deleteTitle')),
        h('div', { class: 'row' }, own ? button(t('parent.delete', { name: nickname(own) }), async () => {
          const yes = await confirmDialog({
            title: t('parent.deleteTitle'),
            text: t('parent.deleteConfirm', { name: nickname(own) }),
            ok: t('parent.deleteOk'),
            cancel: t('common.back'),
            danger: true,
            art: tapkoElement(own.companion, 'thinking', 110),
          });
          if (!yes) return;
          app.store.remove(own.id);
          app.profile = null;
          go('start');
        }, 'btn danger', 'trash') : null,
        app.store.profiles.length ? button(t('parent.deleteAll'), () => void deleteAll(), 'btn critical', 'trash') : null)) : null),
    translateGroup(),
    lockGroup());
}

const exportAll = () => download('tapkotyper-profiles.json', app.store.exportJson());

/**
 * Every player goes, after two questions: the first says that whoever typed here starts again
 * without a backup and offers the backup instead; the second hides its one "Delete all" among
 * four Back buttons, so it is never pressed by habit; there the backup is the default button, first.
 */
async function deleteAll(): Promise<void> {
  const ask = (title: string, choices: [string, string, string][]) => new Promise<string | null>((resolve) => {
    let picked: string | null = null;
    const buttons = choices.map(([id, label, cls]) => button(label, () => { picked = id; close(); }, cls));
    // The primary button is the default, focused when the question opens.
    buttons.find((b) => b.classList.contains('primary'))?.setAttribute('autofocus', '');
    const close = modal(h('div', { class: 'confirm delete-all' },
      h('h2', {}, title),
      h('p', {}, t('parent.deleteAllText')),
      h('div', { class: 'row center' }, ...buttons)),
    { cls: 'confirm-modal', onClose: () => resolve(picked) });
  });
  const backup: [string, string, string] = ['backup', t('parent.deleteAllBackup'), 'btn'];
  const first = await ask(t('parent.deleteAllTitle'), [['back', t('common.back'), 'btn primary'], backup, ['next', t('parent.deleteAllNext'), 'btn critical']]);
  if (first === 'backup') return exportAll();
  if (first !== 'next') return;
  const backs: [string, string, string][] = Array.from({ length: 4 }, () => ['back', t('common.back'), 'btn']);
  backs.splice(1 + Math.floor(Math.random() * 4), 0, ['delete', t('parent.deleteAllOk'), 'btn critical']);
  const second = await ask(t('parent.deleteAllSure'), [['backup', t('parent.deleteAllBackup'), 'btn primary'], ...backs]);
  if (second === 'backup') return exportAll();
  if (second !== 'delete') return;
  app.store.removeAll();
  app.profile = null;
  go('start');
}

const exportOne = (p: Profile) => download(`tapkotyper-${slug(nickname(p))}.json`, app.store.exportJson([p.id]));

/** The whole player as a link for another computer; a file when the link would be too long. */
async function moveDialog(p: Profile): Promise<void> {
  const prefix = linkOf('move', '');
  const code = await moveCode(p, prefix);
  modal(h('div', { class: 'move' },
    h('h2', {}, t('move.title')),
    ...(code
      ? [h('p', {}, t('move.text', { name: nickname(p) })), linkBox(prefix + code), h('p', { class: 'hint' }, t('move.privacy'))]
      : [h('p', {}, t('move.tooLong')), button(t('parent.exportOne'), () => exportOne(p), 'btn primary', 'download')])), { cls: 'share-modal' });
}

const slug = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'profile';

/** Import with validation; never overwrites silently. */
export function importDialog(done: () => void): void {
  const file = h('input', { type: 'file', accept: '.json,application/json' });
  const msg = h('p', { class: 'error', role: 'alert' });
  const actions = h('div', { class: 'row' });
  const close = modal(h('div', { class: 'import' }, h('h2', {}, t('import.title')), h('p', {}, t('import.text')), file, msg, actions));
  file.addEventListener('change', async () => {
    msg.textContent = '';
    actions.replaceChildren();
    const f = file.files?.[0];
    if (!f) return;
    try {
      const profiles = parseImport(await f.text());
      const plan = planImport(app.store, profiles);
      const finish = (replace: boolean) => {
        applyImport(app.store, plan, replace);
        // A replaced current player plays on as the imported one, so the next save does not bring the old one back.
        if (app.profile) app.profile = app.store.get(app.profile.id) ?? app.profile;
        close();
        done();
      };
      msg.className = 'ok';
      msg.textContent = t('import.found', { n: profiles.length, names: profiles.map(nickname).join(', ') });
      if (plan.conflicts.length) {
        msg.textContent += ` ${t('import.conflict', { names: plan.conflicts.map(nickname).join(', ') })}`;
        actions.append(button(t('import.keepBoth'), () => finish(false), 'btn primary'), button(t('import.replace'), () => finish(true), 'btn'));
      } else actions.append(button(t('import.do'), () => finish(false), 'btn primary'));
    } catch (e) {
      msg.className = 'error';
      msg.textContent = t((e as Error).message);
    }
  });
}
