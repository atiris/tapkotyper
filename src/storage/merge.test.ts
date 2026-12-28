import { describe, expect, it } from 'vitest';
import { addTask, recordTaskRun } from '../share/task';
import type { TaskSpec } from './schema';
import { STORE_KEY, Store, newProfile } from './store';

const mem = () => {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  } as unknown as Storage;
};

const spec = (id: string): TaskSpec => ({ id, title: id, game: 'copy', words: [], text: 'a b', limit: 'text', minutes: 5, dictionary: true, knownOnly: true, world: 'current' });
const session = (date: string) => ({ date, seconds: 60, chars: 100, errors: 0, cpm: 100 });

/** Two tabs opened on one stored player. */
function tabs() {
  const local = mem();
  const p = new Store(local, mem()).add(newProfile('Ema', 'sk'));
  const a = new Store(local, mem()), b = new Store(local, mem());
  return { local, a, b, pa: a.get(p.id)!, pb: b.get(p.id)!, stored: () => new Store(local, mem()) };
}

describe('two tabs over one storage', () => {
  it('keeps the task, session and stars of the other tab when this one changes the sound', () => {
    const { a, b, pa, pb, stored } = tabs();
    addTask(pb, spec('t1'));
    pb.stats.sessions.push(session('2026-01-01'));
    pb.progress.levels['w1-1'] = 3;
    pb.progress.starsEarned = 3;
    b.update(pb);
    pa.settings.sound = 'quiet';
    a.update(pa);
    const p = stored().profiles[0];
    expect(p.tasks.map((x) => x.id)).toEqual(['t1']);
    expect(p.stats.sessions).toEqual([session('2026-01-01')]);
    expect(p.progress.levels).toEqual({ 'w1-1': 3 });
    expect(p.progress.starsEarned).toBe(3);
    expect(p.settings.sound).toBe('quiet');
  });

  it('keeps new players of both tabs, also in an empty storage', () => {
    const local = mem();
    const a = new Store(local, mem()), b = new Store(local, mem());
    b.add(newProfile('Ema', 'sk'));
    a.add(newProfile('Adam', 'sk'));
    expect(new Store(local, mem()).profiles.map((p) => p.name).sort()).toEqual(['Adam', 'Ema']);
  });

  it('keeps a player removed in the other tab removed', () => {
    const { a, b, pa, stored } = tabs();
    b.remove(pa.id);
    a.data.theme = 'dark';
    a.save();
    a.update(pa);
    expect(stored().profiles).toHaveLength(0);
    expect(stored().data.theme).toBe('dark');
  });

  it('brings a removed player back when this tab changes them, before or after it learns of it', () => {
    for (const learns of [false, true]) {
      const { a, b, pa, stored } = tabs();
      b.remove(pa.id);
      if (learns) a.takeOver();
      pa.progress.levels['w1-1'] = 2;
      a.update(pa);
      expect(stored().profiles[0].progress.levels).toEqual({ 'w1-1': 2 });
    }
  });

  it('removes a player here though the other tab changed them', () => {
    const { a, b, pa, pb, stored } = tabs();
    pb.settings.sound = 'quiet';
    b.update(pb);
    a.remove(pa.id);
    expect(stored().profiles).toHaveLength(0);
  });

  it('deletes also the players the other tab made', () => {
    const { a, b, stored } = tabs();
    b.add(newProfile('Adam', 'sk'));
    a.removeAll();
    expect(stored().profiles).toHaveLength(0);
  });

  it('joins what both tabs changed in one player', () => {
    const { a, b, pa, pb, stored } = tabs();
    Object.assign(pb.progress.levels, { x: 3, y: 1 });
    pb.progress.rewards.push('acc:cap');
    pb.progress.levelsFinished = 2;
    pb.settings.difficulty = 4;
    pb.companion.accessories = ['cap'];
    pb.stats.sessions.push(session('2026-01-01'), session('2026-01-03'));
    addTask(pb, spec('b'));
    b.update(pb);
    Object.assign(pa.progress.levels, { x: 1, y: 2, z: 1 });
    pa.progress.rewards.push('acc:scarf');
    pa.progress.levelsFinished = 3;
    pa.companion.accessories = ['scarf'];
    pa.stats.sessions.push(session('2026-01-02'));
    addTask(pa, spec('a'));
    a.update(pa);
    const p = stored().profiles[0];
    expect(p.progress.levels).toEqual({ x: 3, y: 2, z: 1 });
    expect([...p.progress.rewards].sort()).toEqual(['acc:cap', 'acc:scarf']);
    expect(p.progress.levelsFinished).toBe(3);
    expect(p.settings.difficulty).toBe(4);
    expect(p.companion.accessories).toEqual(['scarf']);
    expect(p.stats.sessions.map((s) => s.date)).toEqual(['2026-01-01', '2026-01-02', '2026-01-03']);
    expect(p.tasks.map((x) => x.id).sort()).toEqual(['a', 'b']);
  });

  it('keeps a won thing lost in one tab lost, with what the other tab won', () => {
    const { a, b, pa, pb, stored } = tabs();
    pa.progress.parrots = [0, 1];
    a.update(pa);
    b.takeOver();
    pb.progress.parrots = [1];
    b.update(pb);
    pa.progress.parrots.push(2);
    a.update(pa);
    expect(stored().profiles[0].progress.parrots).toEqual([1, 2]);
  });

  it('puts a new task of the other tab on top and keeps the better run of a shared one', () => {
    const { a, b, pa, pb, stored } = tabs();
    addTask(pa, spec('old'));
    a.update(pa);
    b.takeOver();
    recordTaskRun(pb.tasks[0], { seconds: 60, chars: 100, errors: 0, cpm: 100 });
    addTask(pb, spec('new'));
    b.update(pb);
    recordTaskRun(pa.tasks[0], { seconds: 60, chars: 100, errors: 50, cpm: 200 });
    a.update(pa);
    const { tasks } = stored().profiles[0];
    expect(tasks.map((x) => x.id)).toEqual(['new', 'old']);
    expect(tasks[1].best).toMatchObject({ errors: 0, cpm: 100 });
  });

  it('joins the fields of the device one by one', () => {
    const { a, b, stored } = tabs();
    b.data.teacherTasks = [{ ...spec('b'), madeAt: 1 }];
    b.data.rollover = { max: 6, checked: 'now' };
    b.save();
    a.data.teacherTasks = [{ ...spec('a'), madeAt: 2 }];
    a.data.language = 'cs';
    a.save();
    const d = stored().data;
    expect(d.teacherTasks.map((x) => x.id).sort()).toEqual(['a', 'b']);
    expect(d.rollover?.max).toBe(6);
    expect(d.language).toBe('cs');
  });
});

describe('taking over', () => {
  it('refills the objects a screen or a level holds', () => {
    const { a, b, pa, pb } = tabs();
    addTask(pa, spec('t'));
    a.update(pa);
    b.takeOver();
    const { settings, progress } = pa, task = pa.tasks[0];
    pb.settings.sound = 'quiet';
    pb.progress.levels['w1-1'] = 3;
    recordTaskRun(pb.tasks[0], { seconds: 60, chars: 100, errors: 0, cpm: 100 });
    b.update(pb);
    pa.progress.trainedSeconds = 7;
    expect(a.takeOver()).toBe(true);
    expect(a.takeOver()).toBe(false);
    expect(a.profiles[0]).toBe(pa);
    expect(pa.settings).toBe(settings);
    expect(settings.sound).toBe('quiet');
    expect(progress.levels['w1-1']).toBe(3);
    expect(progress.trainedSeconds).toBe(7);
    expect(pa.tasks[0]).toBe(task);
    expect(task.finished).toBe(1);
  });

  it('reports nothing when the other tab only wrote the same data in another order', () => {
    const { local, a } = tabs();
    const { profiles, ...rest } = JSON.parse(local.getItem(STORE_KEY)!);
    local.setItem(STORE_KEY, JSON.stringify({ ...rest, profiles }));
    expect(a.takeOver()).toBe(false);
  });

  it('keeps this tab\'s data when the storage was emptied or broken', () => {
    const { local, a, stored } = tabs();
    local.setItem(STORE_KEY, '{oops');
    a.save();
    expect(stored().profiles).toHaveLength(1);
    local.removeItem(STORE_KEY);
    a.save();
    expect(stored().profiles).toHaveLength(1);
  });
});
