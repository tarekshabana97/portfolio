// The "Take the same test" page: Maze's participant flow around the Flash
// checkout prototype (FlashCheckout.astro). Nothing leaves the browser.
//
// Order: welcome, 5-second look, recall question, task, task complete, rating,
// "What could be improved?", thank you. The 5-second look shows one design at
// random and the task runs on the other, so neither screen is familiar.
// Time to pay runs from "Start task" to Pay. Finished = the offer was applied
// and the payment went through. Paying without the offer still shows the
// payment going through, then the panel says the offer was missed: "Try again"
// starts the checkout over with the clock still running, "See how you did" goes
// straight to the results. The recall counts if the answer has the total.

type Design = 1 | 2;
type Step =
  | 'welcome'
  | 'glance'
  | 'showing'
  | 'recall'
  | 'task-start'
  | 'task'
  | 'done'
  | 'missed'
  | 'rating'
  | 'improve'
  | 'thanks';
// missed = paid without the offer, then chose to see the results
type Outcome = 'finished' | 'missed' | 'gave-up';
interface Run {
  design: Design;
  start: number;
  seconds: number | null;
  outcome: Outcome | null;
  // payments made without the offer before finishing or giving up
  misses: number;
}
interface Study {
  success: [number, number];
  time: [number, number];
  rating: [string, string];
  recall: [number, number][];
}

// share of Maze's progress bar per step (79/528, 158/528, ... in the Figma frames)
const PROGRESS: Partial<Record<Step, number>> = {
  glance: 0.15,
  showing: 0.15,
  recall: 0.3,
  'task-start': 0.45,
  task: 0.45,
  missed: 0.45,
  done: 0.6,
  rating: 0.75,
  improve: 0.9,
};
const GLANCE_MS = 5000;

export function startTest() {
  const mz = document.querySelector<HTMLElement>('.mz');
  if (!mz) return;
  const study: Study = JSON.parse(mz.dataset.study ?? '{}');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');

  const glanceDesign: Design = Math.random() < 0.5 ? 1 : 2;
  const other = (d: Design): Design => (d === 1 ? 2 : 1);
  const state = {
    step: 'welcome' as Step,
    recall: '',
    rating: 0,
    improve: '',
    first: null as Run | null,
    retry: null as Run | null,
    run: null as Run | null,
    zoom: 1,
  };
  mz.dataset.glance = String(glanceDesign);
  mz.dataset.design = String(other(glanceDesign));

  let glanceTimer = 0;
  const timers: number[] = [];
  const later = (fn: () => void, ms: number) => {
    timers.push(window.setTimeout(fn, ms));
  };

  // ---------- fitting the screens to the window ----------
  const panel = mz.querySelector<HTMLElement>('.panel')!;
  function fit() {
    const W = window.innerWidth;
    const H = window.innerHeight;
    const phone = W < 760;
    const stageW = phone ? W : W - panel.offsetWidth;
    // prototype: 60px above and below at 900 tall (780 / 844), never above 1:1
    // on a phone the task bar (back button, progress, task) is 100px tall
    const k = phone
      ? Math.min((H - 100 - 24) / 844, (W - 24) / 390, 1)
      : Math.min((H - 120) / 844, (stageW - 64) / 390, 1);
    const kp = Math.min(1, (H - 160) / 643, (stageW - 96) / 320);
    // five-second look: full height; on a phone it starts below the zoom buttons
    const kg = phone ? Math.min((H - 72) / 844, (W - 32) / 390) : Math.min((H - 16) / 844, (W - 32) / 390);
    mz.style.setProperty('--k', k.toFixed(4));
    mz.style.setProperty('--kp', Math.max(kp, 0.4).toFixed(4));
    mz.style.setProperty('--kg', kg.toFixed(4));
  }
  fit();
  window.addEventListener('resize', fit, { passive: true });

  // the progress bars start right of the back button, whatever its width
  const back = document.querySelector<HTMLElement>('.to-case');
  if (back) {
    const setBack = () => mz.style.setProperty('--back-w', `${back.offsetWidth}px`);
    setBack();
    new ResizeObserver(setBack).observe(back);
  }

  // ---------- steps ----------
  function go(step: Step) {
    state.step = step;
    mz.dataset.step = step;
    const p = PROGRESS[step];
    mz.querySelectorAll<HTMLElement>('.progress').forEach((el) => el.style.setProperty('--p', String(p ?? 0)));
    enter(step);
    // keyboard and screen reader users land on the new question
    if (step !== 'showing' && step !== 'task') {
      requestAnimationFrame(() => {
        const title = mz.querySelector<HTMLElement>(`.step[data-for~="${step}"] .title`);
        title?.focus({ preventScroll: true });
      });
    }
  }

  function enter(step: Step) {
    if (step === 'showing') {
      state.zoom = 1;
      setZoom();
      window.clearTimeout(glanceTimer);
      glanceTimer = window.setTimeout(() => go('recall'), GLANCE_MS);
    }
    if (step === 'task-start') {
      const design = Number(mz.dataset.design) as Design;
      resetFlash(flash(design));
    }
    // "Try again" after a missed offer comes back to the same run, clock running
    if (step === 'task' && (!state.run || state.run.outcome)) {
      const design = Number(mz.dataset.design) as Design;
      state.run = { design, start: performance.now(), seconds: null, outcome: null, misses: 0 };
    }
    if (step === 'thanks') renderResults();
  }

  // ---------- the panel's buttons ----------
  mz.addEventListener('click', (e) => {
    const target = e.target as Element;
    const goBtn = target.closest<HTMLElement>('[data-go]');
    if (goBtn && !(goBtn as HTMLButtonElement).disabled) {
      go(goBtn.dataset.go as Step);
      return;
    }
    if (target.closest('[data-abandon]')) {
      if (state.run && state.step === 'task') {
        endRun('gave-up', null);
        afterTask();
      }
      return;
    }
    if (target.closest('[data-after-task]')) {
      afterTask();
      return;
    }
    if (target.closest('[data-try-again]')) {
      startOver(flash(Number(mz.dataset.design) as Design));
      go('task');
      return;
    }
    if (target.closest('[data-see-results]')) {
      endRun('missed', null);
      go('thanks');
      return;
    }
    if (target.closest('[data-retry]')) {
      mz.dataset.design = String(glanceDesign);
      state.run = null;
      go('task-start');
      return;
    }
    const zoomBtn = target.closest<HTMLButtonElement>('[data-zoom]');
    if (zoomBtn && !zoomBtn.disabled) {
      state.zoom = Math.min(2, Math.max(1, state.zoom + (zoomBtn.dataset.zoom === 'in' ? 0.25 : -0.25)));
      setZoom();
      return;
    }
    const star = target.closest<HTMLElement>('[data-star]');
    if (star) {
      state.rating = Number(star.dataset.star);
      paintStars(state.rating);
      need('rating', true);
    }
  });

  function setZoom() {
    mz.style.setProperty('--z', String(state.zoom));
    mz.querySelector<HTMLButtonElement>('[data-zoom="in"]')!.disabled = state.zoom >= 2;
    mz.querySelector<HTMLButtonElement>('[data-zoom="out"]')!.disabled = state.zoom <= 1;
  }

  // answers enable Continue once there is something in them
  mz.querySelectorAll<HTMLTextAreaElement>('[data-field]').forEach((field) => {
    field.addEventListener('input', () => {
      const key = field.dataset.field as 'recall' | 'improve';
      state[key] = field.value;
      need(key, field.value.trim().length > 0);
    });
  });
  function need(key: string, ok: boolean) {
    const btn = mz.querySelector<HTMLButtonElement>(`[data-needs="${key}"]`);
    if (btn) btn.disabled = !ok;
  }

  // stars fill up to the one under the pointer, then settle on the choice
  const stars = [...mz.querySelectorAll<HTMLElement>('[data-star]')];
  function paintStars(n: number) {
    stars.forEach((s, i) => {
      s.classList.toggle('is-on', i < n);
      s.setAttribute('aria-checked', String(i + 1 === state.rating));
    });
  }
  stars.forEach((s) => {
    s.addEventListener('pointerenter', (e) => {
      if ((e as PointerEvent).pointerType === 'mouse') paintStars(Number(s.dataset.star));
    });
    s.addEventListener('pointerleave', () => paintStars(state.rating));
  });

  // ---------- the prototype ----------
  const flash = (d: Design) => document.getElementById(`fx-${d}`) as HTMLElement;

  function resetFlash(fx: HTMLElement) {
    Object.assign(fx.dataset, {
      screen: 'home',
      method: '',
      offer: '0',
      donate: '0',
      rewards: '1',
      sheet: '0',
      details: '0',
      modal: '',
    });
    const body = fx.querySelector<HTMLElement>('.body');
    if (body) body.scrollTop = 0;
    bind(fx);
  }

  // after a payment without the offer: back to the start, payment method kept
  function startOver(fx: HTMLElement) {
    Object.assign(fx.dataset, { modal: '', sheet: '0', screen: 'home', offer: '0', donate: '0', rewards: '1', details: '0' });
    const body = fx.querySelector<HTMLElement>('.body');
    if (body) body.scrollTop = 0;
    bind(fx);
  }

  function bind(fx: HTMLElement) {
    const total = 200 - (fx.dataset.offer === '1' ? 20 : 0) + (fx.dataset.donate === '1' ? 5 : 0);
    fx.querySelectorAll('[data-bind="total"]').forEach((el) => (el.textContent = total.toFixed(2)));
    fx.querySelectorAll('[data-bind="card"]').forEach((el) => (el.textContent = (total - 100).toFixed(2)));
  }

  [flash(1), flash(2)].forEach((fx) => {
    fx.addEventListener('click', (e) => {
      if (state.step !== 'task') return;
      const hot = (e.target as Element).closest<HTMLElement>('[data-act]');
      if (!hot || !fx.contains(hot)) return;
      const d = fx.dataset;
      const act = hot.dataset.act;
      // paying: nothing reacts except the success screen's buttons
      if (d.modal && !(d.modal === 'success' && act === 'home')) return;
      switch (act) {
        case 'checkout':
          d.screen = 'checkout';
          // new users land on the sheet to pick a way to pay
          if (!d.method) requestAnimationFrame(() => requestAnimationFrame(() => (d.sheet = '1')));
          break;
        case 'home':
          startOver(fx);
          break;
        case 'details':
          d.details = d.details === '1' ? '0' : '1';
          fx.querySelectorAll('[data-act="details"]').forEach((el) => el.setAttribute('aria-expanded', String(d.details === '1')));
          break;
        case 'back':
          d.sheet = '0';
          d.screen = 'home';
          break;
        case 'sheet':
          d.sheet = '1';
          break;
        case 'close':
          d.sheet = '0';
          break;
        case 'pick':
          d.method = hot.dataset.m ?? '';
          later(() => (d.sheet = '0'), reduce.matches ? 0 : 220);
          break;
        case 'offer':
          d.offer = d.offer === '1' ? '0' : '1';
          bind(fx);
          break;
        case 'donate':
          d.donate = d.donate === '1' ? '0' : '1';
          bind(fx);
          break;
        case 'rewards':
          d.rewards = d.rewards === '1' ? '0' : '1';
          break;
        case 'pay':
          if (!d.method) {
            d.sheet = '1';
            break;
          }
          pay(fx);
          break;
      }
    });
  });

  function pay(fx: HTMLElement) {
    const run = state.run;
    if (!run) return;
    const withOffer = fx.dataset.offer === '1';
    if (withOffer) endRun('finished', Math.max(1, Math.round((performance.now() - run.start) / 1000)));
    else run.misses += 1;
    fx.dataset.modal = 'processing';
    later(() => {
      fx.dataset.modal = 'success';
      // with the offer the task is complete; without it, the panel says so
      later(() => {
        if (state.step === 'task' && fx.dataset.modal === 'success') go(withOffer ? 'done' : 'missed');
      }, 900);
    }, 1600);
  }

  function endRun(outcome: Outcome, seconds: number | null) {
    const run = state.run;
    if (!run || run.outcome) return;
    run.outcome = outcome;
    run.seconds = seconds;
    if (!state.first) state.first = run;
    else state.retry = run;
  }

  function afterTask() {
    // the retry skips the questions and goes straight back to the results
    go(state.retry ? 'thanks' : 'rating');
  }

  // ---------- results ----------
  function renderResults() {
    const g = glanceDesign;
    const first = state.first;
    const td: Design = first?.design ?? other(g);
    const i = td - 1;
    const set = (key: string, you: string, note: string) => {
      mz.querySelectorAll(`[data-you="${key}"]`).forEach((el) => (el.textContent = you));
      mz.querySelectorAll(`[data-note="${key}"]`).forEach((el) => (el.textContent = note));
    };

    // 5-second test: did the answer mention the total (200)?
    const [hit, saw] = study.recall[g - 1];
    const spotted = /200/.test(state.recall.replace(/[\s,.]/g, ''));
    set(
      'recall',
      spotted ? 'Spotted it' : 'Missed it',
      spotted ? `Like ${hit} of the ${saw} testers who saw Design ${g}` : `Like ${saw - hit} of the ${saw} testers who saw Design ${g}`,
    );

    // task
    const success = study.success[i];
    const outcome = first?.outcome ?? 'gave-up';
    const misses = first?.misses ?? 0;
    const missed = misses === 1 ? 'one payment' : `${misses} payments`;
    if (outcome === 'finished')
      set('finished', 'Finished', misses ? `After ${missed} without the offer` : `Like ${success}% of new users on Design ${td}`);
    else if (outcome === 'missed') set('finished', 'Paid, no offer', `${success}% of new users on Design ${td} applied it`);
    else
      set(
        'finished',
        'Gave up',
        misses ? `After ${missed} without the offer` : `Like the ${100 - success}% of new users who didn't finish on Design ${td}`,
      );

    // time to pay
    const ref = study.time[i];
    if (first?.seconds) {
      const diff = first.seconds - ref;
      set(
        'time',
        `${first.seconds} s`,
        diff === 0
          ? `Same as the Design ${td} testers`
          : `${Math.abs(diff)} s ${diff < 0 ? 'faster' : 'slower'} than the Design ${td} testers`,
      );
    } else {
      set('time', '–', outcome === 'missed' ? 'Only counted with the offer applied' : 'No time without finishing the task');
    }

    // rating
    set('rating', state.rating ? String(state.rating) : '–', `Design ${td} testers gave it ${study.rating[i]}`);

    // the sentence under the intro, and the retry button
    let line = `You saw Design ${g} for 5 seconds, then did the task on Design ${td}.`;
    const retry = state.retry;
    if (retry) {
      const how =
        retry.outcome === 'finished'
          ? `paid in ${retry.seconds} s with the offer`
          : retry.outcome === 'missed'
            ? 'paid without the offer'
            : retry.misses
            ? 'paid without the offer, then stopped'
            : 'stopped before paying';
      line += ` Then you tried Design ${retry.design} and ${how}.`;
    }
    mz.querySelector('[data-out="line"]')!.textContent = line;
    mz.querySelector('[data-retry]')!.textContent = retry ? '' : `Try the task on Design ${g}`;
  }

  // leaving mid-look or mid-payment should not fire late timers into a new step
  window.addEventListener('pagehide', () => {
    window.clearTimeout(glanceTimer);
    timers.forEach((id) => window.clearTimeout(id));
  });

  go('welcome');
}
