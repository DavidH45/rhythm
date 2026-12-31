// Run before migrations in Compose, so a bad setting stops the whole stack early.
import "dotenv/config";
import { configProblems } from "../src/lib/config-check";

const problems = configProblems(process.env);
if (problems.length) {
  console.error(`Fix these in .env:\n${problems.map((p) => `- ${p}`).join("\n")}`);
  process.exit(1);
}
console.log("Configuration looks valid");
