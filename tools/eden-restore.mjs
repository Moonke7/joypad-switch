import { configureEden } from "../server/eden-config.js";
try {
  const changed = configureEden({ restore: true });
  console.log(changed ? "Controles originales restaurados." : "Los controles ya estaban restaurados.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
