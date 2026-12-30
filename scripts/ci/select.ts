// Which browser tests and stories can a change affect? Everything it is not sure about runs all of them.
// The rules are in docs/conventions.md section 17 (decision G21-c). The nightly run always runs everything.
import { BARREL, Graph } from './imports';

export const STORY_RULES = 'tests/visual/support/story-rules.ts';

export interface Repo {
  /** All files in git. */
  readonly files: readonly string[];
  readonly read: (file: string) => string;
  /** The text of a file in the base of the pull request, or undefined when it did not exist. */
  readonly readBase: (file: string) => string | undefined;
}
export interface Change {
  readonly file: string;
  /** Lines were added, and none was changed or removed. */
  readonly onlyAdds: boolean;
}
export interface Selection {
  /** Test files of `test:browser`. */
  readonly tests: readonly string[];
  /** Story files, all with the snapshot, keyboard and reduced motion runs of their stories. */
  readonly stories: readonly string[];
  /** The Playwright suite runs, also when there are no stories. */
  readonly playwright: boolean;
  /** Why everything runs, when it does. */
  readonly everything?: string;
}

/** No browser test depends on these. The unit tests, the type check and the convention check always run. */
const IGNORED = /^(docs|\.claude|samples|prototypes|scripts\/conventions|tests\/(conventions|manifest|build|ci))\/|^scripts\/(check|fix)-[^/]+$|\.md$|^tests\/browser-timings\.json$|^\.gitignore$/;
/** Everything depends on these, in a way that no import shows. */
const EVERYTHING = /^(\.github|build|scripts)\/|^[^/]+$|^packages\/[^/]+\/[^/]+$/;
/** Every story depends on these. */
const EVERY_STORY = /^(\.storybook|tests\/visual)\/|^playwright\.config\.ts$/;
/** Tests of a few stories, or of the helpers. They always run with the stories, because they take no time. */
const SMALL_SPECS = /^tests\/visual\/(menu|popover|support|tips|tooltip)\.spec\.ts$/;
/** Lists that every component adds its own lines to. A new line has no effect on what does not use it yet, and what uses it has changed too. */
const LISTS = /^packages\/core\/src\/(tokens\/(metrics|colors)(\.generated)?|locale\/strings)\.ts$|^tests\/visual\/support\/axe\.ts$/;
/** These show or check whole lists, so a new line does have an effect on them. */
const SHOWS_LISTS = /^packages\/core\/src\/tokens\/.+\.stories\.ts$|^tests\/tokens\//;
/** Tests of the generated wrappers. Those are made from every component and are not in git. */
const WRAPPERS = /^tests\/(vue|wrappers)\//;
/** Only the wrappers are made with these. */
const MAKES_WRAPPERS = /^scripts\/(wrappers|cem)\/|^packages\/(react|vue)\/|^packages\/core\/custom-events\.json$/;
const SNAPSHOT = /^tests\/visual\/__screenshots__\/stories\.spec\.ts\/(.+?)--(ios|macos)-(light|dark)-(css|svg|webgl)-(chromium|firefox|webkit)\.png$/;

/** The test files that a script of package.json runs. */
export function testFiles(script: string, files: readonly string[]): string[] {
  const paths = script.split(' ').filter((word) => word.startsWith('tests/'));
  return files.filter((file) => /\.test\.tsx?$/.test(file) && paths.some((path) => file === path || file.startsWith(`${path}/`)));
}

/** `Components/Tab bar (extra)` is `components-tab-bar-extra`, the start of the ids of its stories. */
export function storyPrefix(file: string, code: string): string {
  const [, title, id] = /\btitle: '([A-Z][a-z]+\/[^']+)'(?:,\s*id: '([^']+)')?/.exec(code) ?? [];
  if (!title) throw new Error(`${file} has no title: 'Group/Name'`);
  return (id ?? title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** The story ids, with the number of snapshots per browser. Every story has snapshots in git. */
export function snapshots(files: readonly string[]): Map<string, Record<string, number>> {
  const stories = new Map<string, Record<string, number>>();
  for (const file of files) {
    const [, id, , , , browser] = SNAPSHOT.exec(file) ?? [];
    if (!id || !browser) continue;
    const count = stories.get(id) ?? stories.set(id, {}).get(id)!;
    count[browser] = (count[browser] ?? 0) + 1;
  }
  return stories;
}

type Rules = (id: string) => unknown;
/** The ids whose rules are not the same in both versions of `story-rules.ts`. */
function changedRules(ids: Iterable<string>, now: Rules, before: Rules): string[] {
  return [...ids].filter((id) => JSON.stringify(now(id)) !== JSON.stringify(before(id)));
}

/** The files that were added to the test lists of package.json, or undefined when something else changed in it. */
function addedToScripts(now: string, before: string): string[] | undefined {
  const [a, b] = [now, before].map((code) => JSON.parse(code) as { scripts: Record<string, string> });
  const added: string[] = [];
  for (const [name, script] of Object.entries(a!.scripts)) {
    const old = b!.scripts[name];
    if (old === undefined || !name.startsWith('test:')) continue;
    const words = [script, old].map((line) => line.split(' '));
    const isTest = (word: string): boolean => word.startsWith('tests/');
    if (words[0]!.filter((word) => !isTest(word)).join(' ') !== words[1]!.filter((word) => !isTest(word)).join(' ')) return undefined;
    added.push(...words[0]!.filter((word) => isTest(word) && !words[1]!.includes(word)));
    b!.scripts[name] = script;
  }
  return JSON.stringify(a) === JSON.stringify(b) ? added : undefined;
}

export function select(repo: Repo, changes: readonly Change[], loadRules: (code: string) => Rules): Selection {
  const { scripts } = JSON.parse(repo.read('package.json')) as { scripts: Record<string, string> };
  const tests = testFiles(scripts['test:browser']!, repo.files);
  const stories = repo.files.filter((file) => file.endsWith('.stories.ts'));
  const all = (everything: string): Selection => ({ tests, stories, playwright: true, everything });
  if (changes.length === 0) return all('there is nothing to compare');

  const graph = new Graph(repo.files, repo.read);
  const prefixes = new Map(stories.map((file) => [storyPrefix(file, repo.read(file)), file]));
  const storyOf = (id: string): string | undefined => prefixes.get(id.slice(0, id.lastIndexOf('--')));
  const picked = new Set<string>();
  const roots = new Set<string>();
  let moved = new Set<string>();
  let specs = false;
  // Any change to the package can change the generated wrappers.
  let wrappers = changes.some(({ file }) => (file.startsWith('packages/') && !file.endsWith('.stories.ts') && !IGNORED.test(file)) || WRAPPERS.test(file));

  for (const { file, onlyAdds } of changes) {
    const before = repo.readBase(file);
    const exists = repo.files.includes(file);
    const id = SNAPSHOT.exec(file)?.[1];
    if (id !== undefined) {
      const story = storyOf(id);
      if (story) picked.add(story);
      else if (exists) return all(`${file} has no story`);
    } else if (IGNORED.test(file)) continue;
    else if (LISTS.test(file) && onlyAdds && before !== undefined) {
      for (const item of [...tests, ...stories]) if (SHOWS_LISTS.test(item)) picked.add(item);
    } else if (file === STORY_RULES && exists && before !== undefined) {
      for (const story of changedRules(snapshots(repo.files).keys(), loadRules(repo.read(file)), loadRules(before))) picked.add(storyOf(story) ?? '');
    } else if (file === 'package.json') {
      const added = addedToScripts(repo.read(file), before ?? '{"scripts":{}}');
      if (!added) return all(`${file} changed in more than its test lists`);
      for (const test of tests) if (added.some((path) => test === path || test.startsWith(`${path}/`))) picked.add(test);
    } else if (SMALL_SPECS.test(file)) specs = true;
    else if (MAKES_WRAPPERS.test(file)) wrappers = true;
    else if (EVERY_STORY.test(file)) {
      for (const story of stories) picked.add(story);
      roots.add(file);
    } else if (EVERYTHING.test(file)) return all(`${file} changed`);
    // What used a removed file has changed too, or the type check fails.
    else if (!exists) continue;
    else if (file === BARREL && before !== undefined) moved = graph.movedExports(before);
    else if (graph.has(file)) roots.add(file);
    else if (!WRAPPERS.test(file)) return all(`${file} is not a file that is imported`);
  }

  // Every story also loads the preview.
  const preview = graph.uses('.storybook/preview.ts');
  const hit = (uses: ReadonlySet<string>): boolean => [...uses].some((file) => roots.has(file) || (moved.size > 0 && graph.usesBarrel(file, moved)));
  if (hit(preview)) for (const story of stories) picked.add(story);
  for (const file of [...tests, ...stories]) if (!picked.has(file) && (hit(graph.uses(file)) || (wrappers && WRAPPERS.test(file)))) picked.add(file);
  const pickedStories = stories.filter((file) => picked.has(file));
  return { tests: tests.filter((file) => picked.has(file)), stories: pickedStories, playwright: specs || pickedStories.length > 0 };
}
