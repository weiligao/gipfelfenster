/**
 * Loaded into the app server of the browser tests (`e2e/start.ts`): its clock starts at `E2E_NOW` and runs on from there.
 * Node loads this file itself, so it can't import other TypeScript files.
 */
const offset = Date.parse(process.env.E2E_NOW ?? "") - Date.now();
if (Number.isNaN(offset)) {
  throw new Error("E2E_NOW is not a date");
}

globalThis.Date = new Proxy(Date, {
  construct: (target, args, newTarget) =>
    Reflect.construct(target, args.length === 0 ? [target.now() + offset] : args, newTarget) as Date,
  get: (target, key) => (key === "now" ? () => target.now() + offset : (Reflect.get(target, key) as unknown)),
});

export {};
