import "dotenv/config";
import { runAcceptanceTests } from "@/lib/tests";

async function main() {
  const results = await runAcceptanceTests();
  for (const r of results) {
    console.log(
      `${r.pass ? "PASS" : "FAIL"}  ${r.name}  expected=${r.expected}  actual=${r.actual}`,
    );
  }
  const passed = results.filter((r) => r.pass).length;
  console.log(`\n${passed}/${results.length} passed`);
  process.exit(passed === results.length ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
