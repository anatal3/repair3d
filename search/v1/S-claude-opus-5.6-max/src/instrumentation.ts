export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureEngine } = await import("./lib/engine-process");
    await ensureEngine();
  }
}
