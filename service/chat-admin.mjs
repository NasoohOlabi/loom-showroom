import { register, updateOrder } from "./chat.mjs"
const db = register()
const [action, state, code] = process.argv.slice(2)
if (action === "order") console.log(updateOrder(db, state, code))
else {
  console.table(
    db
      .prepare(
        "SELECT date(time/1000,'unixepoch') day,result,count(*) calls,count(distinct visitor) visitors,sum(json_extract(tokens,'$.input_tokens')) input,sum(json_extract(tokens,'$.output_tokens')) output,sum(usd) estimated_usd FROM usage GROUP BY day,result ORDER BY day DESC LIMIT 100",
      )
      .all(),
  )
  console.table(
    db
      .prepare("SELECT date(day/1000,'unixepoch') day,n blocked FROM blocks ORDER BY day DESC LIMIT 30")
      .all(),
  )
}
