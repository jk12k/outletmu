import { loadProjectEnv } from "./lib/load-project-env.js";

loadProjectEnv();

import { disconnectTokomuPrisma, parseCommand, runTokomuReport, TOKOMU_REPORT_MESSAGES } from "./lib/tokomu-report.js";

async function main() {
  const command = parseCommand(process.argv.slice(2));
  if (!command) {
    console.log(TOKOMU_REPORT_MESSAGES.unsupported);
    process.exitCode = 1;
    return;
  }

  const output = await runTokomuReport(command);
  console.log(output);
}

main()
  .catch(() => {
    console.log(TOKOMU_REPORT_MESSAGES.dataError);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectTokomuPrisma();
  });
