// LINE can open the callback in a different tab of the same browser.
const prefix = 'driver-booking:line:'
const lifetime = 10 * 60 * 1000
const valid = (ctx, now) => ctx && Number.isFinite(ctx.started) &&
  ctx.started <= now && now - ctx.started < lifetime

function parse(raw) {
  try { return JSON.parse(raw) } catch { return null }
}

export function pruneFlows(store, now = Date.now()) {
  for (let i = store.length - 1; i >= 0; i--) {
    const key = store.key(i)
    if (key?.startsWith(prefix) && !valid(parse(store.getItem(key)), now)) store.removeItem(key)
  }
}

export function saveFlow(store, ctx, now = Date.now()) {
  pruneFlows(store, now)
  store.setItem(prefix + ctx.state, JSON.stringify({...ctx, started:now}))
}

export function takeFlow(store, state, now = Date.now()) {
  if (!state) throw Error('line_retry')
  const key = prefix + state
  const ctx = parse(store.getItem(key))
  store.removeItem(key)
  if (!valid(ctx, now) || ctx.state !== state || !ctx.verifier || !ctx.nonce) throw Error('line_retry')
  return ctx
}
