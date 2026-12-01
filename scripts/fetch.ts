// bun run fetch <day>  — download your puzzle input to src/days/NN/input.txt
//
// The session cookie is read from the system keyring. Store it once with:
//   secret-tool store --label="Advent of Code session" service aoc-session
// (value = the `session` cookie from adventofcode.com in your browser's dev tools)
import { join } from "node:path";
import { YEAR, dayDir, pad, parseDay } from "./lib/day";

const USER_AGENT = "github.com/patsastus bun fetch script";

function sessionCookie(): string | undefined {
  try {
    const p = Bun.spawnSync(["secret-tool", "lookup", "service", "aoc-session"]);
    const v = p.stdout.toString().trim();
    return p.success && v ? v : undefined;
  } catch {
    return undefined; // secret-tool not installed
  }
}

/** Returns true when input.txt exists afterwards. */
export async function fetchInput(day: number): Promise<boolean> {
  const out = join(dayDir(day), "input.txt");
  if (await Bun.file(out).exists()) {
    console.log(`Input already at src/days/${pad(day)}/input.txt, not refetching.`);
    return true;
  }
  // Puzzles unlock at midnight US Eastern (UTC-5) on Dec <day>.
  const unlock = Date.UTC(YEAR, 11, day, 5);
  if (Date.now() < unlock) {
    console.log(`Day ${day} unlocks at ${new Date(unlock).toLocaleString()}, not fetching yet.`);
    return false;
  }
  const session = sessionCookie();
  if (!session) {
    console.log("No AoC session in the keyring. Run: secret-tool store --label='Advent of Code session' service aoc-session");
    return false;
  }
  const res = await fetch(`https://adventofcode.com/${YEAR}/day/${day}/input`, {
    headers: { Cookie: `session=${session}`, "User-Agent": USER_AGENT },
  });
  if (!res.ok) {
    const body = (await res.text()).trim().slice(0, 200);
    console.error(`Fetch failed: HTTP ${res.status}. ${body}`);
    if (res.status === 400 || res.status === 500) console.error("The session cookie has probably expired, store a fresh one.");
    return false;
  }
  await Bun.write(out, await res.text());
  console.log(`Saved src/days/${pad(day)}/input.txt`);
  return true;
}

if (import.meta.main) {
  const day = parseDay(Bun.argv[2]);
  if (day === 0) {
    console.error("Day 0 is the demo and has no real input.");
    process.exit(1);
  }
  process.exit((await fetchInput(day)) ? 0 : 1);
}
