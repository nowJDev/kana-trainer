// 확장 회차와 답안, 홈에서 쓰는 날짜별 제출 수·목표별 복습일을 함께 저장한다.
import { updateSchedule } from '../course/engine.js';
import { requireValid } from './records.js';
import { admissionFrom, checkResult, finishRun, tally, validateAnswer, validateEntry, validateRun } from './course-records.js';

export const courseStores = ['courseRuns', 'courseAnswers', 'courseArchive', 'courseDays', 'courseGoals'];

export function createCourse(db) {
  const runs = db.createObjectStore('courseRuns', { autoIncrement: true });
  runs.createIndex('runId', 'runId', { unique: true });
  runs.createIndex('mode', 'mode');
  const answers = db.createObjectStore('courseAnswers', { keyPath: 'answerId', autoIncrement: true });
  answers.createIndex('submissionId', 'submissionId', { unique: true });
  answers.createIndex('question', ['runId', 'number'], { unique: true });
  const archive = db.createObjectStore('courseArchive', { keyPath: 'first' });
  archive.createIndex('submissionId', 'keys', { unique: true, multiEntry: true });
  db.createObjectStore('courseDays');
  db.createObjectStore('courseGoals', { keyPath: 'goal' }).createIndex('next', 'next');
}

function advance(current, effect, answer) {
  const target = current ?? { goal: effect.goal, stage: -1, next: '' };
  updateSchedule(target, answer.createdAt.slice(0, 10), effect.isCorrect && !answer.helped);
  return target;
}

export function replaceCourse(stores, state, course, batchSize) {
  for (const name of courseStores) stores[name].clear();
  const { runs, answers, admission, cleared } = course;
  state.admission = admission;
  state.courseCleared = cleared;
  for (const run of runs) stores.courseRuns.add(run);
  if (answers.length) stores.courseAnswers.add(answers.at(-1));
  for (let i = 0; i < answers.length - 1; i += batchSize) {
    const rows = answers.slice(i, Math.min(i + batchSize, answers.length - 1));
    stores.courseArchive.add({ first: rows[0].answerId, rows, keys: rows.map(a => a.submissionId) });
  }
  const days = new Map(), goals = new Map();
  for (const answer of answers) {
    const day = answer.createdAt.slice(0, 10);
    days.set(day, (days.get(day) ?? 0) + 1);
    if (answer.scheduled) {
      for (const effect of answer.effects) goals.set(effect.goal, advance(goals.get(effect.goal), effect, answer));
    }
  }
  for (const [day, count] of days) stores.courseDays.put(count, day);
  for (const target of goals.values()) stores.courseGoals.put(target);
}

function same(a, b) {
  if (a === b) return true;
  return a && b && typeof a === 'object' && typeof b === 'object'
    && Object.keys(a).length === Object.keys(b).length && Object.keys(a).every(k => Object.hasOwn(b, k) && same(a[k], b[k]));
}

async function findRun(read, runs, id, allowMissing = false) {
  const index = runs.index('runId');
  const [run, key] = await Promise.all([read(index.get(id)), read(index.getKey(id))]);
  requireValid(run || allowMissing, '저장된 확장 회차가 없습니다.');
  return { run, key };
}

async function findAdmission(read, stores) {
  const live = admissionFrom(await read(stores.sessions.getAll()));
  if (live) return live;
  const range = IDBKeyRange.bound(['sessions', 0], ['sessions', Number.MAX_SAFE_INTEGER]);
  const batches = await read(stores.archive.getAll(range));
  return admissionFrom(batches.flatMap(batch => batch.rows));
}

export function courseMethods(read, query, change) {
  return {
    course: () => query(async ({ courseRuns, courseAnswers, courseArchive }, state) => {
      const [runs, live, batches] = await Promise.all([courseRuns, courseAnswers, courseArchive].map(s => read(s.getAll())));
      const answers = batches.flatMap(batch => batch.rows).concat(live);
      return { runs, answers, admission: state.admission ?? null, cleared: state.courseCleared ?? 0,
        generation: state.generation, revision: state.revision };
    }),

    courseSummary: day => query(async ({ courseDays, courseGoals }, { generation, revision }) => {
      const [today, due] = await Promise.all([
        read(courseDays.get(day)), read(courseGoals.index('next').count(IDBKeyRange.upperBound(day))),
      ]);
      return { today: today ?? 0, due, generation, revision };
    }),

    startCourse: (run, generation, revision) => change(revision === undefined ? { generation } : { generation, revision }, async (stores, state) => {
      validateRun(run);
      const runs = stores.courseRuns;
      if (run.mode === 'level' || run.mode === 'daily') {
        if (run.mode === 'level' && !state.admission) state.admission = await findAdmission(read, stores);
        const history = await read(runs.index('mode').getAll(run.mode));
        validateEntry(run, history, state.admission);
      }
      runs.add({ ...run, submitted: 0, correct: 0, helped: 0 });
      return { value: run };
    }),

    replaceCourseQuestion: (id, number, qid, generation) => change({ generation }, async ({ courseRuns }) => {
      const { run, key } = await findRun(read, courseRuns, id);
      requireValid(!run.reason && ['free', 'weak', 'custom'].includes(run.mode)
        && number === run.submitted + 1 && number <= run.questions);
      if (run.ids[number - 1] === qid) return false;
      run.ids[number - 1] = qid;
      validateRun(run, true);
      courseRuns.put(run, key);
    }),

    submitCourse: (answer, final, generation) => change({ generation }, async stores => {
      const { courseRuns, courseAnswers, courseArchive, courseDays, courseGoals } = stores;
      const { run, key } = await findRun(read, courseRuns, answer.runId);
      validateAnswer(answer, run);
      const id = answer.submissionId;
      const live = await read(courseAnswers.index('submissionId').get(id));
      const batch = !live && await read(courseArchive.index('submissionId').get(id));
      const saved = live ?? batch?.rows.find(a => a.submissionId === id);
      if (saved) {
        requireValid(same(saved, { ...answer, answerId: saved.answerId }) && (!final || same(run, final)),
          '같은 번호로 이미 다른 답안이 저장되었습니다.');
        return { value: saved, unchanged: true };
      }
      requireValid(!run.reason && answer.number === run.submitted + 1, '이미 제출했거나 순서가 맞지 않는 문항입니다.');
      tally(run, answer);
      if (final) finishRun(run, final);
      else checkResult(run, run);
      courseRuns.put(final ?? run, key);
      const answerId = await read(courseAnswers.add(answer));
      const day = answer.createdAt.slice(0, 10);
      courseDays.put((await read(courseDays.get(day)) ?? 0) + 1, day);
      if (answer.scheduled) {
        for (const effect of answer.effects) {
          const target = await read(courseGoals.get(effect.goal));
          courseGoals.put(advance(target, effect, answer));
        }
      }
      return { value: { ...answer, answerId } };
    }),

    endCourse: (final, generation) => change({ generation }, async ({ courseRuns }) => {
      // 0건으로 끝난 시간 도전은 삭제하므로 종료 요청이 겹쳐도 쓰기를 반복하지 않는다.
      const discard = final.mode === 'timer' && final.submitted === 0;
      const { run, key } = await findRun(read, courseRuns, final.runId, discard);
      if (!run) return { value: final, unchanged: true };
      if (run.reason) {
        requireValid(same(run, final), '이미 종료된 확장 회차입니다.');
        return { value: run, unchanged: true };
      }
      finishRun(run, final);
      if (discard) courseRuns.delete(key);
      else courseRuns.put(final, key);
      return { value: final };
    }),

    clearCourse: (generation, revision) => change({ generation, revision }, async ({ courseAnswers }, state) => {
      const last = await read(courseAnswers.openKeyCursor(null, 'prev'));
      state.courseCleared = last?.key ?? 0;
      state.pathsCleared = {...state.pathsCleared,shared:state.pathSeq??0,beginner:state.courseCleared};
    }),
  };
}
