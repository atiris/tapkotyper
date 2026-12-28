import { app, isBreakDue, layout, pickLine, profileLayout, reduceMotion, saveProfile, setSound } from '../app/app';
import { fast } from '../app/fast';
import { audio, type Sfx } from '../audio/audio';
import { speech } from '../audio/speech';
import { FrameWatch, graphics, markSlowDevice } from '../engine/graphics';
import { Loop, Stage } from '../engine/loop';
import { Particles } from '../engine/particles';
import { Rng } from '../engine/rng';
import { Tweens } from '../engine/tween';
import { drawBackground, releaseLevelPictures, type G } from '../gfx/draw';
import { type Mood, tapkoPictures } from '../gfx/tapko';
import { friendPictures, picturesReady, preload } from '../gfx/assets';
import { locale, t } from '../i18n/i18n';
import { nickname } from '../storage/store';
import { CapsNotice } from '../input/caps';
import { type InputHandlers, KeyInput, type TypedChar } from '../input/input';
import { setShortcuts, withKey } from '../input/shortcuts';
import { ENTER, LAYOUTS, LayoutMismatchDetector, fingerFor, sameCharacters, stepsFor } from '../keyboard/layouts';
import { SHIFT_L, SPACE, activeKeys, aimKeys, enterAfter, isLetterKey, masteryLevel, shiftKeyOf, useLayout } from '../learning/lessons';
import { recentTyping, lastSpeed, recordPress, recordSession, typingStep } from '../learning/stats';
import { FINGER_KEYS, KeyboardGuide, keyLabel } from '../ui/keyboard-guide';
import { HANDS_ARRIVE_S, HANDS_GLIDE_S } from '../ui/hands';
import { KeyboardSettings } from '../ui/keyboard-settings';
import { closeModals, confirmDialog, h } from '../ui/dom';
import { globalButtons } from '../ui/chrome';
import { tip } from '../ui/tooltip';
import { accuracyRing, placeRing, rhythmRing, roundButton, speedRing } from '../ui/hud';
import type { WordSource } from '../words/words';
import { SUPER_ID, type Surprise, type TaskSpec } from '../storage/schema';
import type { LevelDef } from './levels';
import { WORLDS, grownCount, hasMinLength, journeyProgress, levelOver, minActiveS, playedStep, shownProgress, worldName } from './levels';
import { type Mode, driftOffset } from './mode';
import { ENTER_MAX, EnterMarks } from './enter';
import type { ModeMaker } from './modes';
import type { FreeTypeMode } from './modes/freetype';
import type { Narrator, Rank } from './narrator';
import { PressureValve, childPace, perChar } from './pace';
import { GAUGE_DAYS, Speed, gaugeTop } from './speed';
import { Evenness } from './evenness';
import { LateKeys } from './late-keys';
import { completeLevel, completePlacement, completeStay, joinRuns } from './progress';
import type { PlacementMode } from './modes/placement';
import { offersPlacement } from '../learning/placement';
import { type Style, type Target, TypingCore } from './typing';
import { giveUpJourney, pickTip, rhythmSoundCard, showCard, showJourneyPanel, showNewKey, showPosture } from './cards';
import { splitSentences, taskContent } from './task-play';
import { wordsGame } from '../share/task';
import { surpriseFor } from './own-content';
import { Callouts } from './runtime/callouts';
import { Friends } from './runtime/friends';
import { keyCards } from './runtime/key-cards';
import { Labels } from './runtime/labels';
import { type RuntimeOptions, targetKeys, wordSource } from './runtime/options';
import { type Ending, PauseCard, endingOf } from './runtime/pause';
import { Reading } from './runtime/reading';
import { LevelState } from './runtime/state';
import { SuperHelp } from './runtime/super-helper';
import { StageTapko } from './runtime/tapko';
import { StickyHold, checkRollover, saveRollover } from './runtime/hold';
import { ROUND_S, holdRounds, holdsSeveral } from './modes/kit/hold';

/** Seconds every target gets to be read. */
const READ_TIME = 3;
/** Extra seconds a target with a capital letter gets (the Shift chord is hard). */
const CAPITAL_EXTRA = 1.5;
/** Travel time of dictated and remembered targets: hearing or recalling a target takes longer. */
const STYLE_PACE: Record<Style, number> = { copy: 1, dictation: 1.5, memory: 1.8, mixed: 1.8, sticky: 1 };
/** The end of a level: Tapko hops HOPS times of HOP_TIME seconds, his tool fades in TOOL_FADE, then the results open. */
const HOPS = 3;
const HOP_TIME = 0.4;
const TOOL_FADE = 0.4;
const RESULTS_AFTER = 1.4;
/** Seconds a level waits at most for its own pictures: a stalled connection still opens it, with the fallbacks. */
const PICTURES_WAIT_S = 30;
/** Milliseconds after play begins in which Enter does nothing. */
const ENTER_GUARD_MS = 300;
/** A hero's journey plays a difficulty step above the profile's, its words a letter longer and its phrases up to three words (the planet's hard path). */
const JOURNEY_STEP = 1;
const DIFFICULTY_MAX = 10;
const JOURNEY_WORDS = 3;

/** Seconds the hands glide beside the keyboard in a pause, and back onto the keys (also when the get-ready card closes early). */
const HANDS_AWAY_S = 1;
const HANDS_BACK_S = 0.5;
/** Seconds free typing waits before the hands glide onto the keys. */
const FREE_HANDS_S = 1;

/** The fewest letters a level's targets are made of for its rhythm to be measured. */
const RHYTHM_LETTERS = 6;

/** A new rhythm measure on the child's current layout. */
const evennessOf = () => new Evenness((key) => fingerFor(layout(), key));

/** Runs one level: input, typing state, mode, HUD, guide, Tapko, stats. */
export class LevelRuntime {
  readonly core = new TypingCore();
  readonly tweens = new Tweens();
  readonly particles = new Particles();
  readonly rng = new Rng();
  readonly stage: Stage;
  readonly mode: Mode;
  /** The mode of free typing ("just typing"): it takes every key itself; null in every other level. */
  readonly free: FreeTypeMode | null;
  readonly words: WordSource;
  /** Which targets end with Enter; null where none do. */
  private readonly enter: EnterMarks | null;
  /** The parent's surprise rule asked on the get-ready card of this run, when one waits. */
  readonly surprise: Surprise | null;
  /** The profile's difficulty; "Slower" in the pause lowers it during the level. */
  difficulty: number;
  readonly noPressure: boolean;
  /** How the targets are shown; dictation falls back to copy typing without a voice. */
  style: Style;
  readonly highContrast: boolean;
  readonly reduceMotion: boolean;
  readonly el: HTMLElement;
  readonly friends: Friends;
  private labels = new Labels(this);
  private callouts = new Callouts(this);

  private loop: Loop;
  private input: KeyInput | null = null;
  private guide: KeyboardGuide;
  /** The on-screen keyboard is shown; the player keeps the choice for the next levels. */
  private guideOn: boolean;
  private readonly state: LevelState;
  private readonly ending: Ending;
  private readonly pauseCard: PauseCard;
  private readonly superHelp: SuperHelp | null = null;
  private readonly tapko: StageTapko;
  /** A sticky run: the held keys, their rounds and the wait while one is up; null in every other run. */
  private hold: StickyHold | null = null;
  private progressFill: HTMLElement;
  /** The top bar's measures the profile shows (Presnosť, Rytmus, Rýchlosť); null = hidden. */
  private readonly rings: { accuracy: ReturnType<typeof accuracyRing> | null; rhythm: ReturnType<typeof rhythmRing> | null; speed: ReturnType<typeof speedRing> | null };
  /** Characters per second that fill the speed ring. */
  private readonly gaugeFull: number;
  /** Seconds until the speed ring's spoken label may change again. */
  private gaugeLabelIn = 0;
  private guideBtn: HTMLButtonElement;
  /** Free typing's text shown above Tapko and the range's speech bubbles, for screen readers. */
  private saidEl: HTMLElement | null = null;
  private breakSaid = false;
  private deadPending = false;
  private mismatch: LayoutMismatchDetector;
  private kbSettings: KeyboardSettings;
  private mismatchShown = false;

  /** Keys the child pressed for a target in this level, right or wrong; leaving after one asks first. */
  private pressed = 0;
  /** Stats of this level. */
  chars = 0;
  errors = 0;
  /** Seconds of typing: each own key adds the time since the one before (`typingStep`); and the level time of the last one. */
  private typedSeconds = 0;
  private ownKeyAt = 0;
  /** Targets the level wants now: the planned count, more while the level is shorter than its minimum. */
  count: number;
  /** The mode fixed its count for good: the minimum no longer grows it. */
  countFixed = false;
  /** Seconds of active play (no pause, no card, no long wait over a word: `playedStep`) and the minimum before the level may end; 0 = no minimum. */
  private played = 0;
  private minActive: number;
  /** The child's speed; it also measures each press's reaction time. */
  readonly speed: Speed;
  /** How even the child's typing is (the rhythm). */
  private evenness = evennessOf();
  /** Whether the level's targets have enough letters for a rhythm (ring and statistics). */
  private readonly measuresRhythm: boolean;
  private wrongStreak = { ch: '', n: 0 };
  private wordStreak = 0;
  private lastCheer = 0;
  private hadKeydown = false;
  /** Speed of the last session (characters per second), the pace before the child's own words. */
  private readonly lastCps: number;
  /** Seconds per character of each target the child finished, reading and the first key included. */
  private paceSamples: number[] = [];
  /** Level time when each visible target became selectable. */
  private shownAt = new Map<number, number>();
  private valve = new PressureValve();
  /** Targets the child typed, and the misses already given to the valve. */
  private typedTargets = 0;
  private missesSeen = 0;
  /** Targets the child typed without a reveal (dictation) or a flash (memory). */
  private cleanTargets = 0;
  /** Reaction ms of the child's correct presses that moved between keys. */
  private okRts: number[] = [];

  constructor(root: HTMLElement, readonly def: LevelDef, makeMode: ModeMaker, private opts: RuntimeOptions) {
    const p = app.profile!;
    this.difficulty = this.core.difficulty = def.journey ? Math.min(DIFFICULTY_MAX, p.settings.difficulty + JOURNEY_STEP) : p.settings.difficulty;
    this.noPressure = p.settings.noTimePressure;
    this.style = opts.style ?? 'copy';
    this.highContrast = p.settings.highContrast;
    this.reduceMotion = reduceMotion();
    this.tweens.speed = this.reduceMotion ? 0.5 : 1;
    this.particles.enabled = !this.reduceMotion && !graphics.simple;
    const lastCpm = lastSpeed(p);
    this.speed = new Speed(lastCpm, this.difficulty);
    this.gaugeFull = gaugeTop(recentTyping(p, GAUGE_DAYS).cpm, this.difficulty);
    this.lastCps = lastCpm ? lastCpm / 60 : 1;
    this.mismatch = new LayoutMismatchDetector(p.layout);

    const lay = profileLayout(p);
    // Sticky finger needs enough keys of each hand; with fewer it plays as copy typing (the key picker never offers it then).
    const rounds = this.style === 'sticky' ? holdRounds(opts.chosen ?? activeKeys(p), lay, app.store.data.rollover?.max ?? null) : null;
    if (this.style === 'sticky' && !rounds) this.style = 'copy';
    // Practice (the custom exercise, key drills, tasks) has its own word language; story levels use the player's.
    this.words = wordSource(p, def.kind === 'practice' ? p.settings.ownWordLang : p.settings.wordLang, opts.keys, opts.chosen, def.focus, !!def.journey);
    // Enter comes with the right little finger's home key; drills, single letters, a teacher's task and the gate's code stay without it.
    const enterOk = !opts.keys && !def.noSpace && this.style !== 'sticky' && def.kind !== 'freetype' && def.kind !== 'task' && def.kind !== 'aim' && def.kind !== 'parrot' && def.kind !== 'rhythm' && def.kind !== 'placement' && (opts.chosen ?? activeKeys(p)).includes(enterAfter(lay));
    this.enter = enterOk ? new EnterMarks(() => this.rng.next(), def.kind === 'practice' ? null : ENTER_MAX) : null;
    this.surprise = opts.stay || def.kind === 'placement' ? null : surpriseFor(p, def, !!opts.keys);
    this.count = def.count;
    // The e2e build may shorten the minimum (`?minActive=8`), so its tests finish levels in seconds.
    // Staying a while never reaches its minimum: the targets keep coming until Esc. A task's minutes are its own limit.
    this.minActive = opts.stay ? Infinity : !hasMinLength(def) ? 0 : import.meta.env.MODE === 'e2e' && !def.task ? Number(new URLSearchParams(location.search).get('minActive') ?? 0) : fast(minActiveS(def));

    // DOM: HUD, stage, Tapko, bubble, guide.
    this.el = h('div', { class: `level-screen world-${WORLDS[def.world]}` });
    this.cardWatch.observe(this.el, { childList: true, attributes: true, attributeFilter: ['class'] });
    this.guide = new KeyboardGuide(lay);
    this.state = new LevelState(this.core, this.guide, this.el);
    if (rounds) this.makeHold(rounds);
    this.friends = new Friends(this, def);
    if (this.friends.robot) this.el.dataset.bolt = this.friends.robot.look;
    if (this.friends.fairy) this.el.dataset.fairy = 'melody';
    // A later part of a hero's journey starts with the bar where the parts before it left it.
    this.progressFill = h('div', { class: 'progress-fill', style: def.journey ? `translate: ${Math.round(journeyProgress(def.journey, 0) * 100) - 100}% 0` : '' });
    const title = def.task ? def.task.title || t('task.untitled') : def.kind === 'placement' ? t('level.placement') : def.kind === 'practice' ? t(def.phrases ? 'level.ownText' : 'level.practice') : def.kind === 'freetype' ? t('level.freeType') : def.kind === 'aim' ? t('aim.title') : def.kind === 'parrot' ? t('parrot.title') : def.kind === 'rhythm' ? t('rhythm.title') : def.journey ? t('journey.title') : worldName(def.world);
    // Hiding the guide is the switch: the crossed keyboard, with the orange ring while the guide is hidden.
    const guideBtn = this.guideBtn = roundButton('control', 'keyboardOff', t('level.guide'), () => this.toggleGuide());
    tip(guideBtn, withKey(t('level.guide'), 'F2'));
    if (p.settings.guideLocked) guideBtn.disabled = true;
    // The placement check measures without help: no on-screen keyboard and no finger guide (they would show where the keys are).
    const unguided = def.kind === 'placement';
    if (unguided) guideBtn.hidden = guideBtn.disabled = true;
    const helpBtn = roundButton('control', 'help', t('level.help'), () => this.openHelp());
    tip(helpBtn, withKey(t('level.help'), 'F1'));
    this.reading = new Reading(this.state, this, this.labels);
    // Free typing has nothing to pause: its X leaves.
    const pauseBtn = def.kind === 'freetype' ? roundButton('control', 'close', t('level.leave'), () => this.exit()) : roundButton('control', 'pause', t('level.pause'), () => (this.state.paused ? this.resume() : this.pause()));
    // After the end, while peeking under the results, the end card brings it back (see peekable).
    pauseBtn.classList.add('pause-btn');
    this.ending = endingOf(def, !!opts.stay);
    this.pauseCard = new PauseCard(this.state, {
      ending: this.ending, stay: !!opts.stay, next: opts.next,
      canSlowDown: () => this.difficulty > 1,
      resume: () => this.resume(),
      slowDown: () => this.slowDown(),
      leave: () => void this.leave(),
      onBreak: (back) => opts.onBreak(back),
    }, def.kind === 'freetype' ? null : pauseBtn);
    if (p.id === SUPER_ID && def.kind !== 'freetype') this.superHelp = new SuperHelp(this.state, { rng: this.rng, noPressure: this.noPressure, share: () => this.share(), type: (c) => this.onChar(c), beat: () => this.mode.beat, beatDue: () => this.mode.beatDue() });
    // Rytmus always shows all three: its game is the beat. Targets of fewer letters than RHYTHM_LETTERS leave nothing
    // even to measure; free typing, own text and a task type whatever they bring.
    const all = def.kind === 'rhythm', s = p.settings;
    const ownText = def.kind === 'freetype' || !!def.phrases || !!def.task;
    this.measuresRhythm = all || ownText || targetKeys(p, opts.keys, opts.chosen).filter(isLetterKey).length >= RHYTHM_LETTERS;
    this.rings = { accuracy: all || s.hudAccuracy ? accuracyRing() : null, rhythm: all || (s.hudRhythm && this.measuresRhythm) ? rhythmRing() : null, speed: all || s.hudSpeed ? speedRing() : null };
    const { accuracy, rhythm, speed } = this.rings;
    const hud = h('div', { class: 'hud' },
      pauseBtn,
      this.superHelp?.btn,
      def.kind === 'practice' || def.index < 0 ? null : placeRing(def),
      h('b', { class: 'hud-title' }, title),
      def.kind === 'freetype' || opts.stay ? null : h('div', { class: 'progress', tip: t('level.progress') }, this.progressFill),
      accuracy?.el, rhythm?.el, speed?.el,
      h('span', { class: 'hud-divider', 'aria-hidden': 'true' }),
      guideBtn, this.reading.btn, ...globalButtons(helpBtn));
    const stageWrap = h('div', { class: 'stage-wrap' });
    this.tapko = new StageTapko(this.reduceMotion, () => {
      if (this.state.finished || !this.state.started) return;
      this.pause();
      this.opts.onTapko();
    });
    stageWrap.append(this.tapko.el, this.tapko.bubble);
    // A new fingering, or a layout that types the same characters, only draws the keyboard and the hands again; a
    // layout of other characters (Slovak and English) starts the level again, its words may not be typable.
    this.kbSettings = new KeyboardSettings({
      layout: p.layout,
      fingering: p.settings.fingering,
      pickLayout: (id) => {
        const same = sameCharacters(LAYOUTS[p.layout], LAYOUTS[id]);
        useLayout(p, id);
        saveProfile();
        if (!same) return this.opts.onLayout();
        this.mismatch = new LayoutMismatchDetector(id);
        this.relayout();
      },
      pickFingering: (f) => {
        p.settings.fingering = f;
        saveProfile();
        this.relayout();
      },
      guide: unguided ? undefined : { on: () => this.guideOn, locked: p.settings.guideLocked, toggle: () => this.toggleGuide() },
      hands: { mode: () => p.settings.hands, set: (m) => {
        p.settings.hands = m;
        saveProfile();
        this.guide.setHands(m);
      } },
      help: () => this.openHelp(),
    });
    this.guide.setHands(p.settings.hands);
    this.guideOn = !unguided && p.settings.guide !== 'off';
    this.guide.setVisible(this.guideOn);
    guideBtn.setAttribute('aria-pressed', String(!this.guideOn));
    // The keyboard's settings lie over everything in the level, the cards before play and the pause card too.
    this.el.append(hud, stageWrap, this.guide.el, this.kbSettings.el);
    root.append(this.el);

    this.stage = new Stage(stageWrap);
    this.reading.listen(this.stage.canvas);
    this.mode = makeMode(this);
    this.free = def.kind === 'freetype' ? this.mode as FreeTypeMode : null;
    const extra = this.mode.hud();
    if (extra) hud.querySelector('.hud-title')!.after(extra);
    if (this.free || def.kind === 'aim' || def.kind === 'parrot' || def.kind === 'rhythm') {
      this.saidEl = h('p', { class: 'sr-only', role: 'status', 'aria-live': 'polite' });
      stageWrap.append(this.saidEl);
    }
    this.tapko.el.classList.toggle('hidden', this.tapkoOnStage);
    this.loop = new Loop((dt) => this.update(dt), () => this.render());
    this.loop.start();
    this.onVisibility = this.onVisibility.bind(this);
    document.addEventListener('visibilitychange', this.onVisibility);
    this.onTouch = this.onTouch.bind(this);
    window.addEventListener('pointerdown', this.onTouch);
    // F2 and F3 work like their buttons, and only where the buttons do.
    this.offShortcuts = setShortcuts({
      help: () => this.openHelp(),
      guide: () => { if (!guideBtn.disabled) this.toggleGuide(); },
      read: () => { if (!this.reading.btn.hidden) this.reading.toggle(); },
    });
    void this.prepare();
  }

  private readonly offShortcuts: () => void;
  private readonly reading: Reading;

  /** Play began (the preparation cards are done). */
  get started(): boolean {
    return this.state.started;
  }

  get tapkoOnStage(): boolean {
    return ['freetype', 'aim', 'rhythm', 'swamp', 'crossroads', 'greatswamp', 'wind', 'mud', 'boulders', 'spell', 'gears', 'tires', 'magnet', 'junkpile', 'code', 'doors', 'gate', 'rooms', 'buds', 'flower', 'owl', 'lilies', 'reflection', 'space', 'hop', 'command', 'asteroid'].includes(this.def.kind);
  }

  /** Preparation: assets, new keys, the get-ready card with the tip and its password, then play. */
  private async prepare(): Promise<void> {
    const p = app.profile!;
    // The level opens with every picture its mode, Tapko and the friends draw, so none shows its fallback first;
    // the other worlds' pictures keep loading in the background (main.ts).
    const { world, ground } = this.mode;
    const own = [`bg-${world}-far`, `bg-${world}${ground}-mid`, `bg-${world}${ground}-near`, `bg-${world}${ground}-shore`, ...this.mode.pictures, ...tapkoPictures(p.companion), ...friendPictures(), ...this.friends.pictures];
    await Promise.race([preload(own), new Promise((r) => setTimeout(r, PICTURES_WAIT_S * 1000))]);
    if (this.disposed) return;
    audio.enter(this.def.kind === 'practice' ? { kind: 'menu', menuTrack: app.menuTrack } : { kind: 'level', world: this.mode.world, own: this.mode.ownMusic ? null : undefined });
    // Free typing and staying a while start at once; the child has just played this level.
    // Free typing has no card: the hands lie beside the keyboard and glide onto the keys a second later (sooner when a key
    // comes first); without motion they are on the keys from the start.
    if (this.free && !this.reduceMotion) {
      this.guide.parkHands(true);
      this.handsArrive = window.setTimeout(() => this.guide.parkHands(false, HANDS_GLIDE_S), FREE_HANDS_S * 1000);
    }
    if (this.free || this.opts.stay) return this.begin();
    const host = this.el.querySelector<HTMLElement>('.stage-wrap')!;
    const journey = this.def.journey;
    // A later part of a hero's journey: only the panel with the next world and its story; giving up there leaves the journey.
    if (journey && journey.part > 0) {
      this.core.style = this.style;
      const on = await showJourneyPanel(host, WORLDS[journey.picture], journey.line ? t(journey.line) : '', (back) => this.opts.onBreak(back));
      if (this.disposed) return;
      if (on) this.begin();
      else this.exit();
      return;
    }
    if (this.def.task) return this.prepareTask(host, this.def.task);
    // Without a voice of the language a dictation runs as copy typing (a mixed run as memory), and the card says so.
    const noVoice = this.reading.dictating && !speech.available(locale());
    const voiceNote = noVoice ? t(this.style === 'mixed' ? 'level.noVoiceMemory' : 'level.noVoice') : undefined;
    if (noVoice) this.style = this.style === 'mixed' ? 'memory' : 'copy';
    // The placement check teaches no keys and gives no tip: it only asks to type.
    const teaches = !this.opts.keys && this.def.kind !== 'placement';
    let tip: string | undefined;
    if (!app.tipShown && teaches) {
      app.tipShown = true;
      tip = pickTip(p, this.style)?.text;
      saveProfile();
    }
    if (teaches) {
      const shown = await keyCards(host, this.guide, this.def.kind, this.layoutNotice, () => this.disposed);
      if (!shown) return;
      this.shownKeys = shown;
    }
    this.core.style = this.style;
    this.words.heard = this.reading.dictating;
    // The `important` sound level plays here: Rytmus is played to its music, a dictation is heard.
    audio.setImportant(this.def.kind === 'rhythm' || this.reading.dictating);
    this.reading.paint();
    // The level's story and what it asks in particular, both on the one get-ready card.
    const story = [journey?.line ? t(journey.line) : this.mode.startLine(), this.mode.intro()].filter(Boolean).join(' ') || null;
    if (!this.opts.keys) await this.readyCard(() => showPosture(host, p, tip, this.surprise, voiceNote, story, journey ? t('journey.harder') : null, teaches ? undefined : t('level.placement')));
    if (this.disposed) return;
    // The first run on this device that holds several keys checks how many keys the keyboard reports at once.
    if (this.hold && holdsSeveral(this.hold.run.rounds) && !app.store.data.rollover) {
      const max = await checkRollover(host, profileLayout(p));
      if (this.disposed) return;
      if (max) saveRollover(max);
      this.makeHold(holdRounds(this.opts.chosen ?? activeKeys(p), profileLayout(p), max ?? 2)!);
    }
    // Rytmus is played to its music: with the sound off the child is asked to turn it on first.
    if (this.def.kind === 'rhythm' && audio.level === 'off') {
      const level = await rhythmSoundCard(host);
      if (this.disposed) return;
      if (level) setSound(level);
    }
    this.begin();
  }

  /**
   * A teacher's task before play: the new keys of the lesson path as before every level; then the
   * task's pieces (only known letters, or each letter not learned yet on its own card, which does
   * not make it learned); with nothing left, dictionary words, or a card that says so and goes back;
   * then the get-ready card with the task's title and what it asks.
   */
  private async prepareTask(host: HTMLElement, spec: TaskSpec): Promise<void> {
    const p = app.profile!, lay = layout();
    const shown = await keyCards(host, this.guide, this.def.kind, this.layoutNotice, () => this.disposed);
    if (!shown) return;
    this.shownKeys = shown;
    const content = taskContent(spec, activeKeys(p), lay);
    for (const key of content.untaught) {
      if (this.disposed) return;
      await showNewKey(host, key, lay, this.guide, p, this.layoutNotice);
    }
    if (this.disposed) return;
    this.taskItems = content.items.length || !spec.dictionary ? content.items : this.dictionaryItems(spec);
    if (!this.taskItems.length) {
      await showCard(host, h('div', {}, h('h2', {}, spec.title || t('task.untitled')), h('p', {}, t('task.needLetters'))), { button: t('common.back'), close: t('common.back') });
      if (!this.disposed) this.exit();
      return;
    }
    this.core.style = this.style;
    await this.readyCard(() => showPosture(host, p, undefined, null, undefined, t('task.ready'), null, spec.title || t('task.untitled')));
    if (!this.disposed) this.begin();
  }

  /**
   * The get-ready card. When it is the level's first panel the hands rest beside the keyboard and glide onto the home
   * position two seconds later, or quickly when the card closes before; after key cards they are on the keys already.
   */
  private async readyCard(show: () => Promise<void>): Promise<void> {
    if (this.shownKeys.length) return show();
    this.guide.parkHands(true);
    const arrive = setTimeout(() => this.guide.parkHands(false, HANDS_GLIDE_S), HANDS_ARRIVE_S * 1000);
    await show();
    clearTimeout(arrive);
    this.guide.parkHands(false, HANDS_BACK_S);
  }

  /** A task with nothing left the child can type plays dictionary words instead: as many as its own words, or sentences for its text. */
  private dictionaryItems(spec: TaskSpec): string[] {
    const words = wordsGame(spec.game), n = Math.max(1, words ? spec.words.length : splitSentences(spec.text).length);
    return Array.from({ length: n }, () => (words ? this.word(undefined, 1) : this.word(undefined, 6, 4)));
  }

  /** A sticky run's rounds: half of a timed run each, else ROUND_S of play; each round's words from its hand's keys. */
  private makeHold(rounds: NonNullable<ReturnType<typeof holdRounds>>): void {
    const p = app.profile!, seconds = this.opts.seconds;
    const roundS = seconds ? seconds / rounds.length : fast(ROUND_S);
    this.hold?.dispose();
    this.hold = new StickyHold(rounds, roundS, this.state, this.guide, profileLayout(p), (keys) => wordSource(p, p.settings.ownWordLang, undefined, keys));
  }

  /** A teacher's task: its words or sentences, set before play. */
  taskItems: string[] = [];

  /** When play began (`performance.now()`). */
  private begunAt = 0;
  /** Keys whose cards were shown before this level; they count as introduced only once play begins. */
  private shownKeys: string[] = [];

  /** The child can type again (play begins, a resume, a new target in focus): nothing is measured across the wait. */
  typingReady(): void {
    this.speed.ready(performance.now());
    this.evenness.break();
  }

  /** Play starts: the mode, the story line or the friend's first line, the keys. */
  private begin(): void {
    this.mode.start();
    this.state.started = true;
    this.begunAt = performance.now();
    if (this.shownKeys.length) {
      app.profile!.progress.introducedKeys.push(...this.shownKeys);
      saveProfile();
    }
    if (this.free) this.say(t('freeType.start'), 6, 'story');
    else if (this.opts.stay) this.say(t(this.def.kind === 'aim' ? 'aim.stayStart' : 'level.stayStart'), 6, 'story');
    else if (this.friends.fairy) this.say(pickLine('fairy.start'), 3, 'talk');
    this.tapko.el.classList.remove('waiting');
    this.typingReady();
    this.input = new KeyInput(window, this.handlers());
    this.hold?.start(this.el.querySelector<HTMLElement>('.stage-wrap')!);
    this.updateGuide();
  }

  private handlers(): InputHandlers {
    return {
      onChar: (c) => this.onChar(c),
      onDead: (code, shift) => {
        this.deadPending = true;
        this.updateGuide();
        // Free typing shows the dead key's press too (the accent comes with the next letter).
        if (this.free && this.freeOpen) {
          this.handsNow();
          this.guide.press(code, shift);
        }
      },
      onEscape: () => (this.state.paused ? this.resume() : this.free ? this.exit() : this.pause()),
      onRaw: (code, key, shift) => this.onRaw(code, key, shift),
      // A target waiting for Enter takes it; else the Enter that closed a card just before play is not one for the mode.
      onEnter: () => (this.free ? this.freeSend() : this.waitsEnter ? this.typeEnter() : performance.now() - this.begunAt >= ENTER_GUARD_MS && this.modeEnter()),
      onBackspace: () => (this.free ? this.freeErase() : this.restartTarget()),
      // A pause or a dialog: the keys belong to its buttons.
      idle: () => this.state.paused || !!document.querySelector('.modal-back'),
      // The wait ends with the held key down again: play goes on at once, the pause in reacting not counted.
      onHold: (down) => { if (this.hold?.onHold(down)) this.typingReady(); },
      holds: (code) => !!this.hold?.holds(code),
    };
  }

  private disposed = false;

  dispose(): void {
    // Leaving by the browser's back button still keeps the time and keys typed.
    if (this.state.started && !this.state.finished) this.flushSession();
    this.disposed = true;
    this.cardWatch.disconnect();
    clearTimeout(this.handsAway);
    clearTimeout(this.handsArrive);
    speech.stop();
    audio.setImportant(false);
    this.reading.dispose();
    this.offShortcuts();
    this.kbSettings.dispose();
    this.hold?.dispose();
    this.loop.stop();
    this.input?.dispose();
    this.stage.dispose();
    releaseLevelPictures();
    document.removeEventListener('visibilitychange', this.onVisibility);
    window.removeEventListener('pointerdown', this.onTouch);
  }

  // ---- words and pacing ------------------------------------------------------

  /** Next target (a word, a phrase of up to `words` words, or a sentence of at least `minWords`); avoids first letters already on screen. */
  word(maxLen?: number, words = this.mode.phraseWords, minWords = this.mode.phraseMin): string {
    const avoid = new Set(this.core.active.map((t) => t.word[0].toLowerCase()));
    // A hero's journey makes phrases longer; a target of one word stays one (it may fly on a small thing).
    if (this.def.journey && words >= 2) words = Math.max(words, JOURNEY_WORDS);
    // A sticky run takes the next round between targets, and its words from that round's hand.
    this.hold?.atTarget();
    const w = (this.hold?.words ?? this.words).next(avoid, maxLen, this.def.noSpace ? 1 : words, minWords);
    return this.enter?.next() ? w + ENTER : w;
  }

  /** A single target with this punctuation mark or digit (the target range). */
  markedWord(key: string, maxLen: number): string {
    return this.words.marked(key, new Set(this.core.active.map((t) => t.word[0].toLowerCase())), maxLen);
  }

  /**
   * Seconds a target takes to reach the player: difficulty, the child's word pace (reading
   * included) and time to read it; a capital gets more, and the pressure valve slows it down.
   */
  travelTime(word: string): number {
    const base = (9 - this.difficulty * 0.5) * 0.55;
    const read = READ_TIME + (/\p{Lu}/u.test(word) ? CAPITAL_EXTRA : 0);
    return (base + word.length * this.letterTime + read) * this.valve.factor * STYLE_PACE[this.style];
  }

  /** Seconds the child takes per letter over the last few words (reading included), as the travel time counts it. */
  get letterTime(): number {
    return perChar(this.paceSamples, this.lastCps);
  }

  /** Seconds the child really takes per letter (reading included), without the travel time's bounds: a quick child is not slowed to the floor. */
  get letterPace(): number {
    return childPace(this.paceSamples, this.lastCps);
  }

  /** How many targets may be on screen at once. */
  get maxActive(): number {
    const d = this.difficulty;
    return d <= 3 ? 1 : d <= 6 ? 2 : d <= 9 ? 3 : 4;
  }

  /** Seconds between spawns. */
  get spawnGap(): number {
    return Math.max(1.2, 3.6 - this.difficulty * 0.25);
  }

  /** A word that trains the child's weak keys (the target range's), for the planet's practice path. */
  weakWord(maxLen?: number): string {
    const p = app.profile!;
    this.weakWords ??= wordSource(p, p.settings.wordLang, undefined, undefined, aimKeys(p));
    const avoid = new Set(this.core.active.map((t) => t.word[0].toLowerCase()));
    return this.weakWords.next(avoid, maxLen, 1);
  }

  private weakWords: WordSource | null = null;

  /** Word pace and valve: visible targets get their start time, misses slow the level down. */
  private trackPace(): void {
    const shown = new Map<number, number>();
    for (const tg of this.core.active) if (tg.selectable) shown.set(tg.id, this.shownAt.get(tg.id) ?? this.state.elapsed);
    this.shownAt = shown;
    for (; this.missesSeen < this.core.missed; this.missesSeen++) this.valve.miss();
  }

  /** A target the child typed. */
  private targetTyped(tg: Target): void {
    const since = this.shownAt.get(tg.id);
    if (since != null) this.paceSamples.push((this.state.elapsed - since) / tg.word.length);
    this.typedTargets++;
    if (!tg.revealed) this.cleanTargets++;
    this.valve.hit();
  }

  /** Staying a while: no end until the child stops. */
  get staying(): boolean {
    return !!this.opts.stay;
  }

  get vw(): number {
    return this.stage.vw;
  }

  sfx(s: Sfx): void {
    audio.sfx(s);
  }

  // ---- input -------------------------------------------------------------------

  private onRaw(code: string, key: string, shift: boolean): void {
    this.hadKeydown = true;
    if (this.mismatchShown) return;
    const line = this.layoutNotice(code, key, shift);
    if (line) this.say(line, 12, 'story');
  }

  /**
   * What to tell once the typed characters fit another layout, in play or on a key card: a layout of another
   * language is most likely the computer's own setting. The keyboard settings are flagged the first time.
   */
  private layoutNotice = (code: string, key: string, shift: boolean, asked?: string): string | null => {
    const other = this.mismatch.observe(code, key, shift, asked);
    if (!other) return null;
    if (!this.mismatchShown) this.kbSettings.flag(other);
    this.mismatchShown = true;
    const ua = navigator.userAgent;
    const system = /Windows/.test(ua) ? 'Windows' : /Macintosh/.test(ua) ? 'Mac' : '';
    const sameLanguage = other.slice(0, 2) === app.profile!.layout.slice(0, 2);
    return t(sameLanguage ? 'level.layoutHint' : `level.computerLayout${system}`, { layout: t(`layouts.${other}`) });
  };

  /** The locked target has its letters and waits for Enter. */
  private get waitsEnter(): boolean {
    return !!this.core.locked && this.core.expectedChar() === ENTER;
  }

  /** The mode may take an Enter no word waits for, while playing. */
  private modeEnter(): boolean {
    return this.state.started && !this.state.paused && !this.state.finished && this.mode.onEnter();
  }

  /** Enter finishes a waiting target like any other key of it. */
  private typeEnter(): boolean {
    this.onChar({ ch: ENTER, code: 'Enter', shift: false, shiftCode: null, time: performance.now() });
    return true;
  }

  private readonly caps = new CapsNotice();
  private readonly late = new LateKeys();

  /**
   * Caps Lock: named and lit at a press it spoils (`spoiled`), which then counts for nothing (true);
   * both go at the first press without it.
   */
  private capsKey(c: TypedChar, spoiled: boolean): boolean {
    if (!c.caps) {
      if (this.caps.end()) {
        this.guide.capsLock(false);
        this.tapko.lines.end(t('level.capsLock'));
      }
      return false;
    }
    if (!spoiled) return false;
    this.guide.capsLock(true);
    if (this.caps.due(c.time)) this.say(t('level.capsLock'), 6, 'story');
    return true;
  }

  private onChar(c: TypedChar): void {
    if (this.free) return this.freeChar(c, this.free);
    if (!this.state.playing) return;
    if (this.capsKey(c, this.core.caseSlip(c.ch))) return this.evenness.break();
    this.ownKey();
    // Letters still on their way to a word a slip took are no new mistakes.
    if (this.late.drops(c.ch, c.time, this.core)) {
      this.deadPending = false;
      return;
    }
    // A space between targets is a habit, not a mistake.
    if (c.ch === SPACE && !this.core.locked) return;
    const check = this.mode.checkKey(c.ch, c.time);
    if (check === 'wait') return;
    this.deadPending = false;
    if (check === 'wrong') {
      this.pressed++;
      this.state.keyAt = this.state.elapsed;
      this.wrongKey(c, this.core.expectedChar(), this.core.locked);
      return this.updateGuide();
    }
    const res = this.core.type(c.ch);
    if (res.kind === 'ignored') return this.say(t('level.memoryWait'), 2, 'story');
    this.pressed++;
    const p = app.profile!;
    this.state.keyAt = this.state.elapsed;
    if (res.kind === 'wrong') this.wrongKey(c, res.expected, res.target);
    else {
      const { rt, repeat } = this.speed.press(res.expected, c.time);
      // Finding a target's first letter is reading, not rhythm.
      if (res.target.typed === 1) this.evenness.break();
      this.evenness.stroke(res.expected, c.start ?? c.time, c.time);
      this.mode.onKey(res.expected, true, rt, c.time);
      if (!repeat) this.okRts.push(rt);
      recordPress(p, res.expected, c.ch, rt, repeat);
      this.checkShiftHand(res.expected, c.shiftCode);
      this.chars++;
      this.wrongStreak.n = 0;
      if (res.kind === 'done') {
        if (this.mode.doneSfx) this.sfx(this.mode.doneSfx);
        this.targetTyped(res.target);
        this.wordStreak++;
        this.setMood('happy', 1.4);
        this.friends.done();
        this.mode.onDone(res.target);
        this.cheer();
      } else {
        this.sfx('key');
        this.mode.onCorrect(res.target);
      }
    }
    this.updateGuide();
  }

  /** A wrong key for `expected` (the target's or the mode's verdict): it counts against the letter, the mode hears it. */
  private wrongKey(c: TypedChar, expected: string | null, target: Target | null): void {
    const { rt } = this.speed.press(null, c.time);
    this.evenness.break();
    if (expected) {
      this.mode.onKey(expected, false, rt, c.time);
      recordPress(app.profile!, expected, c.ch, rt);
      this.errors++;
      this.trackWrong(expected);
    }
    this.sfx(this.mode.wrongSfx);
    this.setMood('thinking', 1.2);
    this.friends.wrong();
    const typed = target?.typed ?? 0;
    this.mode.onWrong(target);
    if (target) this.late.taken(target, typed, c.time);
  }

  /** Backspace in a level: the started word is wiped and the child may start any word again. */
  private restartTarget(): void {
    if (!this.state.playing) return;
    this.ownKey();
    this.evenness.break();
    if (this.core.restart()) this.updateGuide();
  }

  /** A key of the child's own (never the helper's) adds to the typing time. */
  private ownKey(): void {
    this.typedSeconds += typingStep(this.state.elapsed - this.ownKeyAt);
    this.ownKeyAt = this.state.elapsed;
  }

  // ---- free typing ----------------------------------------------------------------

  /** Keys reach free typing only while it plays and no dialog (the place picker) is open. */
  private get freeOpen(): boolean {
    return this.state.started && !this.state.paused && !document.querySelector('.modal-back');
  }

  /**
   * Free typing has no task, so nothing it types counts in the statistics (Tapko says so at the
   * start); keys the layout does not type are ignored.
   */
  private freeChar(c: TypedChar, mode: FreeTypeMode): void {
    if (!this.freeOpen || !stepsFor(layout(), c.ch).length) return;
    this.capsKey(c, c.ch.toLowerCase() !== c.ch.toUpperCase());
    this.ownKey();
    this.handsNow();
    this.deadPending = false;
    this.sfx('key');
    this.speed.press(c.ch, c.time);
    this.evenness.stroke(c.ch, c.start ?? c.time, c.time);
    mode.key(c.ch);
    this.updateGuide();
    this.guide.press(c.code, c.shift);
  }

  private freeErase(): void {
    if (!this.freeOpen) return;
    this.ownKey();
    this.evenness.break();
    this.free!.erase();
  }

  /** Enter shows the collected text at once; a focused button keeps its Enter while a dialog is open. */
  private freeSend(): boolean {
    if (!this.freeOpen) return false;
    this.ownKey();
    this.evenness.break();
    this.free!.send();
    return true;
  }

  /** Free typing: the text shown is said when reading aloud is on and the parent allows typed words to be read. */
  speakTyped(text: string): void {
    if (this.saidEl) this.saidEl.textContent = text;
    const p = app.profile!;
    if (this.reading.on && p.settings.speakTyped) speech.say(text, locale());
  }

  /** Once per level: a capital typed with the Shift of its own hand gets a short tip. */
  private checkShiftHand(ch: string, shiftCode: string | null): void {
    const need = shiftKeyOf(layout(), ch);
    if (!need || !shiftCode || this.shiftTipShown) return;
    if (shiftCode === (need === SHIFT_L ? 'ShiftLeft' : 'ShiftRight')) return;
    this.shiftTipShown = true;
    this.say(t('level.shiftOtherHand'), 4, 'story');
  }

  private shiftTipShown = false;

  private trackWrong(expected: string): void {
    this.wordStreak = 0;
    if (this.wrongStreak.ch === expected) this.wrongStreak.n++;
    else this.wrongStreak = { ch: expected, n: 1 };
    if (this.wrongStreak.n === 2) this.say(pickLine(this.friends.fairy ? 'fairy.mistake' : 'tapko.mistake'), 2, 'talk');
    if (this.wrongStreak.n === 3) this.showHint(expected);
  }

  private cheer(): void {
    const now = this.state.elapsed;
    if (this.wordStreak > 0 && this.wordStreak % 5 === 0 && now - this.lastCheer > 12) {
      this.lastCheer = now;
      const p = app.profile!;
      this.say(pickLine('tapko.correct_streak', { name: nickname(p) }, p.customMessages), 3, 'talk');
    }
  }

  /** After three misses of one key the narrator says which key and finger it is. */
  private showHint(ch: string): void {
    const finger = fingerFor(layout(), ch);
    const fingerName = finger != null ? t(`fingers.${FINGER_KEYS[finger]}`) : '';
    this.say(pickLine('tapko.hint', { key: keyLabel(ch), finger: fingerName }), 5, 'story');
  }

  /** The guide lights the next key only when the child can see it: a hidden target keeps it secret. */
  updateGuide(): void {
    const ch = this.core.shownChar();
    // The frame loop redraws only on a change, so it must know what a key press already showed.
    this.lastExpected = ch;
    const p = app.profile!;
    let fade = 0;
    if (ch && p.settings.guide === 'auto') {
      const stat = p.stats.keys[ch.toLowerCase()];
      fade = masteryLevel(stat) >= 1 ? 0.5 : 0;
    }
    this.guide.show(ch, this.deadPending && stepsFor(layout(), ch ?? '').length > 1, fade);
  }

  /** The profile's layout or fingering changed: the keyboard and the hands are drawn from it again, play goes on. */
  private relayout(): void {
    this.guide.relayout(profileLayout(app.profile!));
    this.updateGuide();
  }

  /** The on-screen keyboard on or off; the player keeps the choice for the next levels. */
  toggleGuide(): void {
    this.guideOn = !this.guideOn;
    const s = app.profile!.settings;
    s.guide = !this.guideOn ? 'off' : s.guide === 'off' ? 'auto' : s.guide;
    saveProfile();
    this.guide.setVisible(this.guideOn);
    this.guideBtn.setAttribute('aria-pressed', String(!this.guideOn));
    this.stage.resize();
  }

  /** Seconds of play since the child's last key (since play started before the first one). */
  get idleFor(): number {
    return this.state.idleFor;
  }

  // ---- Tapko --------------------------------------------------------------------

  /**
   * The narrator's line in the bubble; only screen readers hear it, the voice reads the targets alone.
   * `rank` decides what a line still shown does ({@link Narrator}).
   */
  say(text: string, seconds: number, rank: Rank): void {
    this.tapko.lines.say(text, seconds, rank);
  }

  hideBubble(): void {
    this.tapko.lines.hide();
  }

  setMood(mood: Mood, seconds: number): void {
    this.tapko.setMood(mood, seconds);
  }

  /** Tapko's current mood, for modes that draw him on the canvas. */
  get tapkoMood(): Mood {
    return this.tapko.mood;
  }

  /** A stumble in the story (a missed boulder, a cracked stone): the story friend looks worried a while. */
  friendWorried(seconds = 1.4): void {
    this.friends.worried(seconds);
  }

  /** A short text pops up over the scene at (x, y) and fades. */
  shout(text: string, x: number, y: number): void {
    this.callouts.shout(text, x, y);
  }

  /**
   * A speech bubble in the scene, centered at (x, y) (or with its right edge there) and its tail toward
   * (tx, ty), for `seconds`; a new line of the same speaker replaces the old one. Screen readers hear it;
   * the voice does not read it.
   */
  speak(who: string, text: string, x: number, y: number, tx: number, ty: number, seconds: number, right = false): void {
    this.callouts.speak(who, text, x, y, tx, ty, seconds, right);
    if (this.saidEl) this.saidEl.textContent = text;
  }

  /** The speaker's bubble is still up (and has been up less than `within` seconds). */
  speaking(who: string, within = Infinity): boolean {
    return this.callouts.speaking(who, within);
  }

  /** Someone is glad: a cheer ("Hurá!") pops up above Tapko, or at `at`, with the cheer sound; returns the cheer. */
  hooray(at = this.mode.heroSpot()): string {
    const text = pickLine('story.cheer');
    this.sfx('cheer');
    this.shout(text, at.x, at.y);
    return text;
  }

  /** A path taken at a crossroads makes the rest of the level shorter or longer: the minimum time, scaled by `k`. */
  stretchMin(k: number): void {
    if (Number.isFinite(this.minActive)) this.minActive *= k;
  }

  /** A gust that pushed Tapko back or a stumble makes the way longer: the minimum time grows by `seconds`. */
  extendMin(seconds: number): void {
    if (Number.isFinite(this.minActive) && this.minActive > 0) this.minActive += seconds;
  }

  /** The valley's flights end at their last dragon even below the minimum: the minimum is what is played now. */
  endMinimum(): void {
    if (Number.isFinite(this.minActive)) this.minActive = Math.min(this.minActive, this.played);
  }

  /** Seconds of active play the level still needs before it may end (0 without a minimum). */
  get minLeft(): number {
    return Number.isFinite(this.minActive) ? Math.max(0, this.minActive - this.played) : 0;
  }

  /** Seconds of active play so far. */
  get playedS(): number {
    return this.played;
  }

  /** The fair share of the level done, as the bar shows it before it is kept from going back: the slower of the targets and the minimum time. */
  share(): number {
    return shownProgress(this.mode.progress(), this.played, this.minActive);
  }

  // ---- pause -------------------------------------------------------------------

  /**
   * Also while the cards before play are open: their keys wait, and the pause card has no Slower then. In play the hands
   * glide beside the keyboard a second later, and come back at once when play goes on.
   */
  pause(): void {
    if (this.state.paused || this.state.finished) return;
    this.state.paused = true;
    speech.stop();
    this.pauseCard.open();
    if (this.state.started) this.handsAway = window.setTimeout(() => this.guide.parkHands(true, HANDS_AWAY_S), 1000);
  }

  private handsAway = 0;
  private handsArrive = 0;

  /** Free typing: a key typed before the hands came onto the keys brings them at once. */
  private handsNow(): void {
    clearTimeout(this.handsArrive);
    this.guide.parkHands(false, HANDS_BACK_S);
  }

  /**
   * Leaving from the pause card; after a key of this level it asks first, Continue being the safe choice.
   * Staying a while loses nothing: it ends with its card.
   */
  private async leave(): Promise<void> {
    if (this.opts.stay) {
      this.resume();
      return this.endPractice();
    }
    // A hero's journey asks with its own words; a later part always has the parts before it to lose.
    if (this.def.journey && (this.pressed || this.def.journey.part > 0)) {
      if (!(await giveUpJourney()) || this.disposed) return;
    } else if (this.pressed && !this.free) {
      const yes = await confirmDialog({ title: t('level.endAsk'), text: t(this.ending.text), ok: t(this.ending.label), cancel: t(this.ending.keep) });
      if (!yes || this.disposed) return;
    }
    this.exit();
  }

  /**
   * The "?" button, F1 and Help on the pause card: the level pauses and the help page opens
   * over it, with what this level asks and a tip first. A dialog over the level closes.
   * After the end (peeking under the end card) it opens over the last frame.
   */
  private openHelp(): void {
    if (!this.state.started) return;
    closeModals();
    if (!this.state.finished) {
      this.pause();
      if (!this.pauseCard.el) return;
    }
    const intro = this.mode.intro();
    const tip = pickTip(app.profile!, this.style)?.text;
    this.opts.onHelp(() => this.pauseCard.focus(), [intro, tip].filter((x): x is string => !!x).map((x) => h('p', {}, x)));
  }

  /** One step lower difficulty from now on; automatic growth may raise it again after accurate play. */
  private slowDown(): void {
    const p = app.profile!;
    this.difficulty = this.core.difficulty = Math.max(1, this.difficulty - 1);
    // A hero's journey plays above the profile's difficulty: the profile's goes down by the same step.
    p.settings.difficulty = Math.max(1, p.settings.difficulty - 1);
    p.progress.growthSeconds = 0;
    saveProfile();
    this.resume();
    this.say(t('level.slowerSaid'), 3, 'story');
  }

  resume(): void {
    if (!this.state.paused || !this.pauseCard.el) return;
    this.state.paused = false;
    this.pauseCard.close();
    clearTimeout(this.handsAway);
    this.guide.parkHands(false, HANDS_BACK_S);
    this.typingReady();
    this.reading.again();
    this.mode.onResume();
  }

  /** Leaving: free typing after something was typed ends with its card, everything else goes to the map. */
  private exit(): void {
    speech.stop();
    const seconds = this.typedSeconds;
    this.flushSession();
    const typed = this.free && { ...this.free.summary(), seconds };
    if (!typed?.words) return this.opts.onExit();
    this.state.finished = true;
    // Saved: leaving the site no longer asks.
    this.el.classList.add('ended');
    this.input?.dispose();
    this.input = null;
    this.guide.show(null);
    this.opts.onFreeDone(typed);
  }

  private onVisibility(): void {
    if (document.hidden) this.pause();
  }

  private onTouch(e: PointerEvent): void {
    if (e.pointerType !== 'touch' || this.hadKeydown || document.querySelector('.touch-notice')) return;
    void showCard(this.el, h('div', { class: 'touch-notice' }, h('h2', {}, t('touch.title')), h('p', {}, t('touch.text'))), { button: t('common.ok') });
  }

  // ---- loop --------------------------------------------------------------------

  private update(dt: number): void {
    // Waiting for a held key stands still as a pause does: no time of the level or the session passes.
    if (this.state.paused || !this.state.started || (this.state.waiting && !this.state.finished)) {
      this.tweens.update(this.state.paused || this.state.waiting ? 0 : dt);
      return;
    }
    this.state.elapsed += dt;
    if (!this.state.finished) {
      app.sessionSeconds += dt;
      if (!this.mode.clockHeld) this.played += playedStep(dt, this.idleFor, this.core.active.some((tg) => tg.selectable));
      this.hold?.tick(dt);
    }
    this.core.update(dt);
    this.tweens.update(dt);
    this.particles.update(dt);
    const hadFocus = !!this.core.focus();
    if (this.minActive && !this.countFixed) this.count = grownCount(this.count, this.mode.progress() * this.count, this.played, Math.max(3, this.maxActive + 1), this.minActive);
    this.mode.t += dt;
    const started = this.core.locked, typed = started?.typed ?? 0;
    this.mode.update(dt);
    // A half-typed word that left the scene: its letters may still be coming too.
    if (started?.gone) this.late.taken(started, typed, performance.now());
    if (!hadFocus && this.core.focus()) this.typingReady();
    this.trackPace();
    this.superHelp?.tick(dt);
    this.reading.focus();
    // Free typing and staying a while have no end on their own: the bubble says when a break is due.
    if ((this.free || this.opts.stay) && !this.breakSaid && isBreakDue()) {
      this.breakSaid = true;
      this.say(pickLine('tapko.break'), 6, 'story');
    }
    this.tapko.update(dt);
    this.friends.update(dt);
    this.callouts.update(dt);
    // More targets after the minimum grew the level lower the mode's share; the bar never goes back.
    // A hero's journey's bar shows the whole journey: this part fills only its own slice.
    const j = this.def.journey, share = this.share();
    const pct = Math.max(this.progressPct, Math.round((j ? journeyProgress(j, share) : share) * 100));
    if (pct !== this.progressPct) {
      this.progressPct = pct;
      this.progressFill.style.translate = `${pct - 100}% 0`;
    }
    this.paintRings(dt);
    this.speed.idle(dt, performance.now());
    if (this.core.shownChar() !== this.lastExpected) this.updateGuide();
    if (!this.state.finished && levelOver(this.mode.finished, this.played, this.minActive)) this.finish();
  }

  private lastExpected: string | null = null;
  private progressPct = -1;

  private frameWatch = new FrameWatch();

  /** Automatic graphics: when the first seconds of play are too slow or stutter all the time, this device switches to the simple drawing, and when that is still too slow, to its lower resolution. */
  private watchFrames(): void {
    if (graphics.lowRes || app.profile!.settings.graphics !== 'auto') return;
    if (!this.state.started || this.state.paused || this.state.finished || this.covered) return this.frameWatch.pause();
    if (!this.frameWatch.frame(performance.now())) return;
    // Still slow with the simple drawing: a new watch decides on its lower resolution.
    if (!graphics.simple) this.frameWatch = new FrameWatch();
    markSlowDevice();
    this.particles.enabled = false;
    this.stage.resize();
  }
  /** Pictures ready when the last frame was drawn. */
  private drawnPictures = -1;

  /**
   * A card blurs the stage (the end card unless peeking, a card before play): redrawing the scene
   * would re-blur it every frame for nothing seen. The simple drawing has no blur and stays live.
   */
  private get covered(): boolean {
    if (this.cardsChanged || this.cardWatch.takeRecords().length) {
      this.cardsChanged = false;
      this.cardOn = !!this.el.querySelector(':scope > .overlay:not(.peek)');
      // The class stops the scene's CSS animations; a `:has()` rule would restyle the whole level on every change inside it.
      this.el.classList.toggle('covered', this.cardOn);
    }
    return !graphics.simple && this.cardOn;
  }

  /** A card over the level that is not peeked under, as last looked up. */
  private cardOn = false;
  /** The level's cards are looked up again only after one came or went, or the end card was peeked under (that sets a class on the level). */
  private cardsChanged = true;
  private cardWatch = new MutationObserver(() => { this.cardsChanged = true; });

  private render(): void {
    this.tapko.size(this.stage.scale, this.mode.tapkoFeet, this.mode.bubbleEnd);
    // Asked every frame, also before play, so the level's `covered` class follows the cards.
    const covered = this.covered;
    this.watchFrames();
    // A paused level, the cards before play and a blurring card do not move: the last frame stays unless a resize cleared it or a picture came.
    const still = this.state.paused || this.state.waiting || (!this.state.started && !this.tweens.busy) || covered;
    if (still && !this.stage.dirty && picturesReady() === this.drawnPictures) return;
    this.drawnPictures = picturesReady();
    const g = this.stage.begin();
    const drift = this.mode.drift;
    drawBackground(g, this.mode.world, this.stage.vw, this.mode.scroll, !this.reduceMotion, this.mode.midOnly, drift && { layer: drift.layer, offset: driftOffset(drift, this.state.elapsed, !this.reduceMotion) }, this.mode.ground, this.mode.shore, this.mode.scene);
    this.friends.draw(g);
    this.labels.begin();
    this.mode.render(g);
    this.labels.draw(this.stage);
    this.particles.render(g);
    this.callouts.draw(g, this.labels.rects);
    this.mode.renderFront?.(this.stage.beginFront());
    this.tapko.placeBubble(this.stage.scale, this.stage.vw, this.labels.rects);
  }


  /**
   * Word label above a target (helper for modes); drawn after the mode, so labels never overlap.
   * A word the child sees can be typed at once, so a target not selectable yet gets no label.
   * `clock` is the share of the word's countdown left: its clock stays in sight beside the word.
   */
  /** The level's share of right keys, 1 before any key. */
  private get accuracy(): number {
    const total = this.chars + this.errors;
    return total ? this.chars / total : 1;
  }

  /** The top bar's measures: the mode's own (Rytmus) or the level's keys; the speed's number changes at most once a second. */
  private paintRings(dt: number): void {
    const own = this.mode.meter();
    const { accuracy, rhythm, speed } = this.rings;
    accuracy?.set(own?.accuracy ?? this.accuracy);
    rhythm?.set(own ? own.rhythm : this.evenness.live(this.accuracy));
    if (!speed) return;
    if ((this.gaugeLabelIn -= dt) <= 0) {
      this.gaugeLabelIn = 1;
      this.shownCpm = this.speed.cpm;
    }
    speed.set(own?.speedFill ?? this.speed.ema / this.gaugeFull, own?.speed ?? this.shownCpm);
  }

  private shownCpm = 0;

  /** The level's rhythm for the session: the mode's own (Rytmus' beat), else the evenness of the keys. */
  private get sessionRhythm(): number | null {
    if (!this.measuresRhythm) return null;
    const own = this.mode.sessionRhythm();
    return own === undefined ? this.evenness.session(this.accuracy) : own;
  }

  label(_g: G, tg: Target, x: number, y: number, size = 40, clock?: number): void {
    this.labels.add(tg, x, y, size, clock);
  }

  // ---- end ---------------------------------------------------------------------

  private flushSession(): void {
    const p = app.profile!;
    if (this.chars + this.errors > 0) recordSession(p, this.typedSeconds, this.chars, this.errors, this.speed.average, this.sessionRhythm);
    this.state.elapsed = 0;
    this.typedSeconds = 0;
    this.ownKeyAt = 0;
    this.chars = 0;
    this.errors = 0;
    this.evenness = evennessOf();
    saveProfile();
  }

  private finish(): void {
    this.state.finished = true;
    // Saved below: leaving the site no longer asks.
    this.el.classList.add('ended');
    this.mode.onFinish();
    this.input?.dispose();
    this.input = null;
    this.hold?.dispose();
    this.guide.show(null);
    const p = app.profile!;
    const total = this.chars + this.errors;
    const accuracy = total ? this.chars / total : 1;
    const seconds = this.typedSeconds;
    const cpm = this.speed.average;
    const chars = this.chars, errors = this.errors;
    const resolved = this.typedTargets + this.core.missed;
    const typedShare = resolved ? this.typedTargets / resolved : 1;
    const clean = this.cleanTargets;
    this.flushSession();
    const placement = this.def.kind === 'placement';
    const noStars = this.opts.stay || placement || this.def.kind === 'task' || this.def.kind === 'aim' || this.def.kind === 'parrot' || this.def.kind === 'rhythm';
    if ((noStars || this.def.kind === 'practice' && !this.def.count) && total === 0) {
      this.opts.onFinish(null);
      return;
    }
    const stats = { accuracy, chars, errors, cpm, seconds };
    // A hero's journey adds each part to the parts before; only its last part ends it, with all of them as one run.
    const run = this.opts.journey;
    if (run) {
      run.stats = run.stats ? joinRuns(run.stats, stats) : stats;
      run.typed += this.typedTargets;
      run.resolved += resolved;
      const j = this.def.journey!;
      if (j.part < j.parts - 1) {
        if (!this.mode.lost) this.celebrate();
        setTimeout(() => { if (!this.disposed) this.opts.onPart?.(); }, this.resultsAfter() * 1000);
        return;
      }
    }
    // A very good level while still in the first world: the turtle offers the placement check on the map.
    if (this.def.index >= 0 && this.def.world === 0 && !p.progress.worldsDone.length) app.placementOffer ||= offersPlacement(accuracy, this.okRts, this.difficulty);
    // The parent asked for the keyboard check after the next finished level; the map games do not count.
    if (p.settings.offerPlacement && !placement && this.def.kind !== 'aim' && this.def.kind !== 'parrot' && this.def.kind !== 'rhythm') app.placementAsk = true;
    const result = placement ? completePlacement(p, (this.mode as PlacementMode).check, stats)
      : noStars ? completeStay(p, stats, typedShare)
      : run ? completeLevel(p, this.def, run.stats!, run.resolved ? run.typed / run.resolved : 1)
      : completeLevel(p, this.def, stats, typedShare);
    if (this.style !== 'copy' && this.style !== 'sticky') result.byStyle = { style: this.style, clean, total: resolved };
    saveProfile();
    if (!this.mode.lost) {
      this.sfx('reward');
      this.celebrate();
    }
    // Leaving during the celebration (back button, map) must not open the results.
    setTimeout(() => { if (!this.disposed) this.opts.onFinish(result); }, this.resultsAfter() * 1000);
  }

  /** Seconds before the results cover the scene: the celebration, longer while a shout or the closing line is still being read. */
  private resultsAfter(): number {
    return Math.max(RESULTS_AFTER, this.callouts.shoutLeft, this.tapko.lines.closingLeft);
  }

  private endAt = 0;

  /** Seconds since the level ended, null while it runs. */
  get endTime(): number | null {
    return this.endAt ? (performance.now() - this.endAt) / 1000 : null;
  }

  /** Phase 0..1 of the current end hop, 0 when there is none (and always with reduced motion); canvas heroes and Bolt read it. */
  get endHop(): number {
    const e = this.endTime;
    if (e == null || this.reduceMotion || e >= HOPS * HOP_TIME) return 0;
    return (e % HOP_TIME) / HOP_TIME;
  }

  /** Opacity of the tool Tapko holds in the mode: it fades out at the end, at once with reduced motion. */
  get toolAlpha(): number {
    const e = this.endTime;
    if (e == null) return 1;
    return this.reduceMotion ? 0 : Math.max(0, 1 - e / TOOL_FADE);
  }

  /** Tapko stays in place and hops happily before the results card; just the happy face with reduced motion. */
  private celebrate(): void {
    this.endAt = performance.now();
    // Melody thanks the child; a super-obstacle has said its own line.
    this.tapko.lines.hideTalk();
    if (this.friends.fairy && !this.def.isSuper) this.say(pickLine('fairy.done'), RESULTS_AFTER, 'talk');
    // A beaten super-obstacle finishes the world: Tapko cheers, unless the mode's last cheer is still up.
    if (this.def.isSuper && !this.callouts.shouting) this.hooray();
    this.tapko.celebrate();
  }

  /** The hands' outline of the key typed last, `<side>/<name>` (the hand poser opens it on the dev server). */
  handPose(): string {
    return this.guide.handPose;
  }

  /** Ends an untimed practice or staying a while on request. */
  endPractice(): void {
    if (!this.state.finished) this.finish();
  }
}
