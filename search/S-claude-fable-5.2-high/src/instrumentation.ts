export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs" && process.env.ROOZANEH_ENGINE_OFF !== "1") {
    const { startEngine } = await import("./lib/engine");
    startEngine();
  }
}
