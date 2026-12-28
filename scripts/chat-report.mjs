import { readFileSync, writeFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { fileURLToPath } from "node:url"
import { DatabaseSync } from "node:sqlite"

function read(dir) {
  const rows = readFileSync(join(dir, "results.jsonl"), "utf8").trim().split("\n").map(JSON.parse)
  const db = new DatabaseSync(join(dir, "chat.sqlite"), { readOnly: true })
  try {
    const usage = db
      .prepare(
        "SELECT model, count(json_extract(tokens,'$.total_tokens')) calls, sum(json_extract(tokens,'$.total_tokens')) tokens FROM usage WHERE model IS NOT NULL GROUP BY model",
      )
      .all()
    return { rows, usage }
  } finally {
    db.close()
  }
}

const passCount = (rows) => rows.filter((r) => r.ok).length
const fraction = (n, d) => (d ? n + " / " + d + " (" + ((100 * n) / d).toFixed(1) + "%)" : "—")
const rate = (rows) => fraction(passCount(rows), rows.length)
const turnRate = (steps) => fraction(steps.filter((s) => !s.problems.length).length, steps.length)
const describe = (step) =>
  step.data.action === "add"
    ? [step.data.code, step.data.size, "×", step.data.count, step.data.mode].join(" ")
    : (step.data.action ?? "HTTP " + step.status)

// Reports consume completed runs. No new model requests or transcript edits.
export function report(dirs) {
  const runs = dirs.map(read)
  const cases = runs.flatMap((r) => r.rows).sort((a, b) => a.i - b.i)
  if (new Set(cases.map((r) => r.i)).size !== cases.length)
    throw Error("Duplicate case numbers. Combine only disjoint runs.")
  const usage = runs.flatMap((r) => r.usage)
  const single = cases.filter((r) => !r.steps)
  const multi = cases.filter((r) => r.steps)
  const steps = multi.flatMap((r) => r.steps)
  const calls = usage.reduce((sum, row) => sum + row.calls, 0)
  const tokens = usage.reduce((sum, row) => sum + row.tokens, 0)
  const models = [...new Set(usage.map((r) => r.model))].join(", ")
  const wanted = steps.filter((s) => s.expected.action === "add")
  const actual = steps.filter((s) => s.data.action === "add")
  const unexpected = actual.filter((s) => s.expected.action !== "add")
  const wrong = actual.filter(
    (s) =>
      s.expected.action === "add" &&
      ["code", "count", "size", "mode"].some((k) => s.expected[k] !== s.data[k]),
  )
  const missed = wanted.filter((s) => s.data.action !== "add")
  const lines = [
    "# Local shopping assistant review",
    "",
    "Model recorded by the chat service — " +
      (models || "no model calls") +
      ". The runs recorded " +
      calls +
      " model calls and " +
      tokens.toLocaleString("en-US") +
      " tokens. Some turns use local rules or input validation.",
    "",
    "| Check | Passed |",
    "| --- | ---: |",
    "| Single requests | " + rate(single) + " |",
    "| Whole conversations | " + rate(multi) + " |",
    "| Individual conversation turns | " + turnRate(steps) + " |",
    "| Opening turns | " + turnRate(multi.map((r) => r.steps[0])) + " |",
    "| Follow-ups | " + turnRate(multi.flatMap((r) => r.steps.slice(1))) + " |",
    "| Turns requiring clarification | " + turnRate(steps.filter((s) => s.expected.ask)) + " |",
    "| Stock lookups by size | " + turnRate(steps.filter((s) => s.expected.balance)) + " |",
    "| Saved histories matched | " + fraction(multi.filter((r) => r.persisted).length, multi.length) + " |",
    "",
    "A conversation passes only when every turn and the saved history pass. Text checks use expected numbers and phrases. An unrecognized paraphrase can fail, and unsupported extra claims can pass. A later error may follow from an earlier mistake. Stock counts are simulated.",
    "",
  ]
  if (multi.length) {
    lines.push(
      "## Cart offers",
      "",
      "Of " +
        wanted.length +
        " requested offers, " +
        (wanted.length - wrong.length - missed.length) +
        " matched the expected product, size, count and buying mode. " +
        wrong.length +
        " had incorrect details and " +
        missed.length +
        " were missing. Unsolicited offers totaled " +
        unexpected.length +
        ". These tests never confirm a purchase.",
      "",
      "## Results by conversation type",
      "",
      "| Scenario | Whole conversations | Turns | Failed cases |",
      "| --- | ---: | ---: | --- |",
    )
    for (const [family, rows] of Object.entries(Object.groupBy(multi, (r) => r.family))) {
      const failed = rows.filter((r) => !r.ok).map((r) => r.i)
      lines.push(
        `| ${family} | ${rate(rows)} | ${turnRate(rows.flatMap((r) => r.steps))} | ${failed.join(", ") || "—"} |`,
      )
    }
    lines.push(
      "",
      "## Incorrect or unsolicited offers",
      "",
      "| Case | Turn | Expected | Proposed |",
      "| --- | --- | --- | --- |",
    )
    for (const r of multi)
      for (const [i, s] of r.steps.entries()) {
        if (!wrong.includes(s) && !unexpected.includes(s)) continue
        const e = s.expected
        lines.push(
          "| " +
            r.i +
            " | " +
            (i + 1) +
            " | " +
            (e.action === "add" ? [e.code, e.size, "×", e.count, e.mode].join(" ") : "No offer") +
            " | " +
            describe(s) +
            " |",
        )
      }
    if (!wrong.length && !unexpected.length) lines.push("| — | — | — | — |")
    lines.push(
      "",
      "## Conversations to inspect",
      "",
      "Each transcript includes successful turns for context. The expected values are the test criteria, never part of the prompt. The raw results file also contains passing conversations.",
      "",
    )
    const failed = multi.filter((r) => !r.ok).map((r) => r.i)
    if (failed.length)
      lines.push(
        "To rerun these conversations with fresh sessions, run the following command from the project root.",
        "",
        "```powershell",
        "node scripts/stress-chat.mjs '^(" + failed.join("|") + ")$'",
        "```",
        "",
      )
    for (const r of multi.filter((r) => !r.ok)) {
      lines.push("### Case " + r.i + " · " + r.family + " · " + r.item, "")
      if (!r.persisted) lines.push("**Saved history did not match.**", "")
      for (const [i, s] of r.steps.entries()) {
        const { message, lang, mode, ...context } = s.input
        if (!context.cart?.length) delete context.cart
        lines.push("**" + (i + 1) + ". Shopper** (" + lang + ", " + mode + ") " + message, "")
        if (Object.keys(context).length) lines.push("Context `" + JSON.stringify(context) + "`", "")
        lines.push(
          "**Assistant** (" +
            describe(s) +
            ") " +
            (s.data.reply || s.data.error || "No reply").replaceAll("\n", " "),
          "",
        )
        if (s.problems.length)
          lines.push(
            "**Check failed** — " + s.problems.join(" · "),
            "",
            "Expected `" + JSON.stringify(s.expected) + "`",
            "",
          )
      }
    }
  }
  for (const r of single.filter((r) => !r.ok))
    lines.push(
      "### Single request " + r.i,
      "",
      r.input.message,
      "",
      r.data.reply ?? "HTTP " + r.status,
      "",
      "Expected `" + JSON.stringify(r.expected) + "`",
      "",
    )
  const path = join(dirs.at(-1), dirs.length === 1 ? "review.md" : "combined-review.md")
  writeFileSync(path, lines.join("\n"))
  console.log(path, {
    single: rate(single),
    conversations: rate(multi),
    turns: turnRate(steps),
    calls,
    tokens,
  })
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const dirs = process.argv.slice(2)
  if (!dirs.length) throw Error("Provide one or more local evaluation directories.")
  report(dirs)
}
