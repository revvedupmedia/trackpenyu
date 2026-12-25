// Pengganti vendor/supabase-js untuk ujian pelayar: pangkalan data dalam memori.
// Keadaan (sesi, peranan, MFA, jadual) dibaca dari localStorage.__fake supaya
// kekal merentasi navigasi halaman. Panggilan direkod dalam window.__calls.
// RLS TIDAK diemulasi di sini: ia diuji dalam tests/sql/ dengan PostgreSQL sebenar.

const load = () => { try { return JSON.parse(localStorage.__fake || '{}') } catch { return {} } }
const F = () => window.__fake || (window.__fake = load())
const save = () => { try { localStorage.__fake = JSON.stringify(F()) } catch {} }
const calls = window.__calls || (window.__calls = [])
const T = (t) => ((F().tables ||= {})[t] ||= [])
const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36)
const me = () => F().user || { id: 'u-admin', email: 'admin@contoh.my' }

function query(table) {
  const st = { op: 'select', filters: [], order: [], vals: null, ret: false }
  const pass = (r) => st.filters.every((f) => f(r))
  const b = {
    select() { if (st.op !== 'select') st.ret = true; return b },
    eq(c, v) { st.filters.push((r) => String(r[c]) === String(v)); return b },
    neq(c, v) { st.filters.push((r) => String(r[c]) !== String(v)); return b },
    is(c, v) { st.filters.push((r) => (r[c] ?? null) === v); return b },
    in(c, vs) { const s = vs.map(String); st.filters.push((r) => s.includes(String(r[c]))); return b },
    gte(c, v) { st.filters.push((r) => r[c] >= v); return b },
    lt(c, v) { st.filters.push((r) => r[c] < v); return b },
    ilike(c, v) { const re = new RegExp('^' + v.replace(/\\(.)|%|_|[.*+?^${}()|[\]]/g, (m, x) => x ? x.replace(/\W/, '\\$&') : m === '%' ? '.*' : m === '_' ? '.' : '\\' + m) + '$', 'is'); st.filters.push((r) => re.test(r[c] ?? '')); return b },
    lte(c, v) { st.filters.push((r) => r[c] <= v); return b },
    not(c, op, v) { st.filters.push((r) => (r[c] ?? null) !== v); return b },
    order(c, o = {}) { st.order.push([c, o.ascending !== false]); return b },
    limit(n) { st.limit = n; return b },
    range(a, z) { st.range = [a, z]; return b },
    update(v) { st.op = 'update'; st.vals = v; return b },
    delete() { st.op = 'delete'; return b },
    async maybeSingle() { const { data } = await run(); return { data: data?.[0] || null, error: null } },
    async single() { const { data } = await run(); return { data: data?.[0] || null, error: data?.length ? null : { message: 'no rows' } } },
    insert(v) {
      const rows = (Array.isArray(v) ? v : [v]).map((r) => ({ id: uid(), created_at: new Date().toISOString(), deleted_at: null, ...r }))
      for (const r of rows) {
        if (table === 'minyak_entries' && r.receipt_ref && T(table).some((e) => e.receipt_ref === r.receipt_ref && !e.deleted_at))
          return Promise.resolve({ error: { code: '23505', message: 'duplicate key value violates unique constraint' } })
      }
      T(table).push(...rows); save(); calls.push(['insert', table, v])
      return Promise.resolve({ data: rows, error: null })
    },
    upsert(v, o = {}) {
      const key = o.onConflict || 'id'
      for (const r of Array.isArray(v) ? v : [v]) {
        const i = T(table).findIndex((x) => x[key] === r[key])
        if (i >= 0) T(table)[i] = { ...T(table)[i], ...r }; else T(table).push(r)
      }
      save(); calls.push(['upsert', table, v])
      return Promise.resolve({ error: null })
    },
    then(res, rej) { return run().then(res, rej) },
  }
  async function run() {
    if ((F().missing || []).includes(table)) return { data: null, error: { message: `relation "public.${table}" does not exist` } }
    let rows = T(table).filter(pass)
    if (st.op === 'update') { rows.forEach((r) => Object.assign(r, st.vals)); save(); calls.push(['update', table, st.vals, rows.length]) }
    if (st.op === 'delete') { F().tables[table] = T(table).filter((r) => !pass(r)); save(); calls.push(['delete', table]); return { data: rows, error: null } }
    rows = [...rows]
    for (const [c, asc] of [...st.order].reverse()) rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (asc ? 1 : -1))
    if (st.range) rows = rows.slice(st.range[0], st.range[1] + 1)
    if (st.limit) rows = rows.slice(0, st.limit)
    return { data: JSON.parse(JSON.stringify(rows)), error: null }
  }
  return b
}

export function createClient(url, key, opts) {
  // Klien sementara checkPassword(): semak kata laluan tanpa sentuh sesi.
  if (opts?.auth?.persistSession === false) return { auth: {
    signInWithPassword: async ({ password }) => { calls.push(['checkPassword']); return password === (F().password || 'betul') ? { error: null } : { error: { message: 'Invalid login credentials' } } },
    signOut: async () => ({}),
  } }
  return {
    from: query,
    rpc: async (fn, args = {}) => {
      calls.push(['rpc', fn, args])
      // Jawapan RPC tetap dari state ujian, cth rpc.get_multi_year_monthly[pulau].
      const canned = F().rpc?.[fn]
      if (canned) return { data: args.p_island ? (canned[args.p_island] ?? {}) : canned, error: null }
      if (!fn.startsWith('admin_')) return { data: null, error: null }
      // Tiruan fungsi Urus Staf: hanya admin dengan MFA (sama seperti database).
      const meProfile = T('staff_profiles').find((p) => p.id === me().id)
      if (meProfile?.role !== 'admin' || F().aal !== 'aal2') return { data: null, error: { code: '42501', message: 'Hanya admin' } }
      const prof = (id) => T('staff_profiles').find((p) => p.id === id)
      if (fn === 'admin_list_accounts') return { data: (F().accounts || []).map((u) => { const p = prof(u.id); return {
        id: u.id, email: u.email, last_sign_in_at: u.last_sign_in_at || null, full_name: p?.full_name || null, island: p?.island || null,
        role: p?.role || null, active: p ? p.active !== false : true, mfa: !!u.mfa, registered: !!p, tukar_kata_laluan: !!p?.tukar_kata_laluan } }), error: null }
      if (fn === 'admin_save_staff') {
        if (args.p_id === me().id && args.p_role !== 'admin') return { data: null, error: { message: 'P0001: Anda tidak boleh turunkan peranan admin anda sendiri' } }
        const p = prof(args.p_id); const v = { id: args.p_id, full_name: args.p_full_name, island: args.p_island, role: args.p_role }
        if (p) Object.assign(p, v); else T('staff_profiles').push({ ...v, active: true, tukar_kata_laluan: true })
      }
      if (fn === 'admin_wajib_tukar_kata_laluan') prof(args.p_id).tukar_kata_laluan = args.p_wajib
      if (fn === 'admin_set_active') prof(args.p_id).active = args.p_active
      if (fn === 'admin_reset_mfa') (F().accounts || []).find((u) => u.id === args.p_id).mfa = false
      save(); return { data: null, error: null }
    },
    storage: {
      from: (bucket) => ({
        upload: async (path, file) => { calls.push(['upload', bucket, path, file.size, file.type, file.name]); return { error: null } },
        remove: async (paths) => { calls.push(['remove', bucket, paths]); return { error: null } },
        createSignedUrl: async (path) => ({ data: { signedUrl: (F().receiptFiles || {})[path] || '/tests/fixtures/receipt-a.txt' }, error: null }),
        getPublicUrl: (path) => ({ data: { publicUrl: '/' + path } }),
      }),
    },
    auth: {
      getSession: async () => ({ data: { session: F().session ? { user: me() } : null } }),
      getUser: async () => ({ data: { user: F().session ? me() : null } }),
      signInWithPassword: async ({ password }) => {
        if (password !== (F().password || 'betul')) return { error: { message: 'Invalid login credentials' } }
        F().session = true; F().aal = 'aal1'; save(); return { data: { user: me() }, error: null }
      },
      signOut: async () => { F().session = false; save(); calls.push(['signOut']); return {} },
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
      resetPasswordForEmail: async () => ({ error: null }),
      // Kata laluan bertukar => tanda wajib tukar dipadam (seperti trigger database).
      updateUser: async ({ password }) => {
        calls.push(['updateUser'])
        if (password === (F().password || 'betul')) return { error: { message: 'New password should be different from the old password.' } }
        F().password = password
        const p = T('staff_profiles').find((x) => x.id === me().id)
        if (p) p.tukar_kata_laluan = false
        save(); return { data: { user: me() }, error: null }
      },
      mfa: {
        getAuthenticatorAssuranceLevel: async () => ({ data: { currentLevel: F().aal || 'aal1', nextLevel: (F().factors || []).some((f) => f.status === 'verified') ? 'aal2' : 'aal1' } }),
        listFactors: async () => ({ data: { totp: (F().factors || []).filter((f) => f.status === 'verified'), all: F().factors || [] } }),
        enroll: async () => {
          calls.push(['enroll'])
          // Bentuk sama seperti Supabase sebenar: SVG mentah dengan tanda petik dan '#'.
          return { data: { id: 'f-new', totp: { qr_code: 'data:image/svg+xml;utf-8,<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 4 4"><path fill="#000000" d="M0 0h2v2H0z"/></svg>', secret: 'JBSWY3DPEHPK3PXP' } }, error: null }
        },
        unenroll: async ({ factorId }) => { calls.push(['unenroll', factorId]); F().factors = (F().factors || []).filter((f) => f.id !== factorId); save(); return {} },
        challengeAndVerify: async ({ factorId, code }) => {
          calls.push(['verify', factorId, code])
          if (code !== '123456') return { error: { message: 'Invalid TOTP code entered' } }
          F().aal = 'aal2'; save(); return { data: {}, error: null }
        },
      },
    },
  }
}
