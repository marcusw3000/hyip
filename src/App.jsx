import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useNavigate, useParams } from "react-router-dom";
import { isSupabaseConfigured, supabase } from "./supabase";

const currency = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dateTime = new Intl.DateTimeFormat("pt-BR", { dateStyle: "medium", timeStyle: "short" });

function Icon({ children }) {
  return <span className="material-symbols-outlined" aria-hidden="true">{children}</span>;
}

function formatCurrency(value) {
  return currency.format(Number(value || 0));
}

function Status({ value }) {
  const labels = { pending: "Pendente", approved: "Aprovado", rejected: "Recusado", open: "Aberto", closed: "Encerrado", draft: "Rascunho", verified: "Verificado", pending_review: "Em an\u00e1lise" };
  return <span className={`status status-${value}`}>{labels[value] || value}</span>;
}

function Loading({ label = "Carregando dados" }) {
  return <div className="loading"><span className="spinner" />{label}</div>;
}

function Notice({ type = "info", children }) {
  return <div className={`notice notice-${type}`}>{children}</div>;
}

function App() {
  const [session, setSession] = useState(null);
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState("");

  async function loadProfile(userId) {
    const { data, error } = await supabase.from("profiles").select("id, full_name, role, kyc_status").eq("id", userId).maybeSingle();
    if (error) {
      setProfileError(error.message);
      setProfile(null);
    } else if (!data) {
      setProfileError("Seu perfil ainda est\u00e1 sendo preparado. Atualize a p\u00e1gina em alguns segundos.");
      setProfile(null);
    } else {
      setProfile(data);
      setProfileError("");
    }
  }

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return undefined;
    }

    let active = true;
    supabase.auth.getSession().then(({ data: { session: nextSession } }) => {
      if (active) setSession(nextSession);
    }).finally(() => {
      if (active) setLoading(false);
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (!nextSession) setProfile(null);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (session?.user?.id) loadProfile(session.user.id);
  }, [session?.user?.id]);

  if (!isSupabaseConfigured) return <ConfigurationScreen />;
  if (loading) return <div className="app-loading"><Loading label="Iniciando ElectroYield" /></div>;

  return (
    <Routes>
      <Route path="/login" element={<AuthPage session={session} profile={profile} mode="login" />} />
      <Route path="/cadastro" element={<AuthPage session={session} profile={profile} mode="signup" />} />
      <Route path="/*" element={(
        <Protected session={session} profile={profile} profileError={profileError}>
          <AppShell session={session} profile={profile} />
        </Protected>
      )} />
    </Routes>
  );
}

function ConfigurationScreen() {
  return (
    <main className="setup-screen">
      <div className="setup-card">
        <div className="brand-mark"><Icon>bolt</Icon></div>
        <p className="eyebrow">ElectroYield</p>
        <h1>Conecte seu projeto Supabase</h1>
        <p>Copie <code>.env.example</code> para <code>.env.local</code> e informe a URL e a chave an&#244;nima do projeto.</p>
        <Notice>O banco e as pol&#237;ticas de acesso est&#227;o em <code>supabase/migrations</code>. Este ambiente simula opera&#231;&#245;es e n&#227;o movimenta dinheiro.</Notice>
      </div>
    </main>
  );
}

function AuthPage({ session, profile, mode }) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  if (session && profile) return <Navigate to={profile.role === "admin" ? "/admin" : "/"} replace />;
  const isSignup = mode === "signup";

  async function submit(event) {
    event.preventDefault();
    setError("");
    setMessage("");
    setSubmitting(true);

    const result = isSignup
      ? await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
      : await supabase.auth.signInWithPassword({ email, password });

    setSubmitting(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }
    if (isSignup && !result.data.session) setMessage("Cadastro criado. Verifique seu e-mail para confirmar o acesso.");
    if (!isSignup) navigate("/");
  }

  return (
    <main className="auth-screen">
      <section className="auth-aside">
        <div className="brand-lockup"><div className="brand-mark"><Icon>bolt</Icon></div><span>ElectroYield</span></div>
        <p className="eyebrow">Investimento coletivo</p>
        <h1>Estruture oportunidades e acompanhe cada aporte.</h1>
        <p>Ambiente de demonstra&#231;&#227;o para capta&#231;&#227;o coletiva. Nenhum pagamento real &#233; processado.</p>
      </section>
      <section className="auth-panel">
        <div className="auth-card">
          <p className="eyebrow">{isSignup ? "Criar conta" : "Acessar plataforma"}</p>
          <h2>{isSignup ? "Comece como investidor" : "Boas-vindas de volta"}</h2>
          <form onSubmit={submit} className="form-stack">
            {isSignup && <Field label="Nome completo"><input value={fullName} onChange={(event) => setFullName(event.target.value)} required autoComplete="name" /></Field>}
            <Field label="E-mail"><input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="email" /></Field>
            <Field label="Senha"><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} required minLength="6" autoComplete={isSignup ? "new-password" : "current-password"} /></Field>
            {error && <Notice type="error">{error}</Notice>}
            {message && <Notice type="success">{message}</Notice>}
            <button className="primary-button" disabled={submitting}>{submitting ? "Aguarde..." : isSignup ? "Criar conta" : "Entrar"}</button>
          </form>
          <p className="auth-switch">{isSignup ? "J\u00e1 possui conta?" : "Ainda n\u00e3o possui conta?"} <Link to={isSignup ? "/login" : "/cadastro"}>{isSignup ? "Entrar" : "Criar conta"}</Link></p>
        </div>
      </section>
    </main>
  );
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function Protected({ session, profile, profileError, children }) {
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) return <main className="app-loading"><Loading label={profileError || "Preparando seu perfil"} /></main>;
  return children;
}

function AppShell({ session, profile }) {
  const navigate = useNavigate();
  const admin = profile.role === "admin";
  const initials = profile.full_name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase();

  async function signOut() {
    await supabase.auth.signOut();
    navigate("/login");
  }

  return (
    <div className="application">
      <aside className="sidebar">
        <Link className="brand-lockup" to="/"><div className="brand-mark"><Icon>bolt</Icon></div><span>ElectroYield</span></Link>
        <nav>
          <NavItem to="/" icon="grid_view" label="Vis\u00e3o geral" end />
          <NavItem to="/pools" icon="account_balance" label="Pools" />
          <NavItem to="/carteira" icon="wallet" label="Carteira" />
          {admin && <><span className="nav-caption">Administra\u00e7\u00e3o</span><NavItem to="/admin" icon="monitoring" label="Opera\u00e7\u00e3o" end /><NavItem to="/admin/pools" icon="tune" label="Gerenciar pools" /><NavItem to="/admin/solicitacoes" icon="fact_check" label="Solicita\u00e7\u00f5es" /></>}
        </nav>
        <div className="sidebar-user"><div className="avatar">{initials}</div><div><strong>{profile.full_name}</strong><span>{admin ? "Administrador" : "Investidor"}</span></div><button onClick={signOut} aria-label="Sair"><Icon>logout</Icon></button></div>
      </aside>
      <main className="main-content">
        <div className="simulation-banner"><Icon>science</Icon> Ambiente simulado: n&#227;o h&#225; pagamento, cust&#243;dia ou movimenta&#231;&#227;o financeira real.</div>
        <Routes>
          <Route index element={<InvestorDashboard profile={profile} />} />
          <Route path="pools" element={<PoolList />} />
          <Route path="pools/:poolId" element={<PoolDetails profile={profile} />} />
          <Route path="carteira" element={<Wallet profile={profile} />} />
          <Route path="admin" element={<AdminOnly profile={profile}><AdminDashboard /></AdminOnly>} />
          <Route path="admin/pools" element={<AdminOnly profile={profile}><PoolManager /></AdminOnly>} />
          <Route path="admin/solicitacoes" element={<AdminOnly profile={profile}><RequestManager /></AdminOnly>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}

function NavItem({ to, icon, label, end }) {
  return <NavLink to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}><Icon>{icon}</Icon>{label}</NavLink>;
}

function AdminOnly({ profile, children }) {
  if (profile.role !== "admin") return <Navigate to="/" replace />;
  return children;
}

function PageHeader({ eyebrow, title, children }) {
  return <header className="page-header"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>{children}</header>;
}

function InvestorDashboard({ profile }) {
  const [state, setState] = useState({ loading: true, pools: [], requests: [], error: "" });

  useEffect(() => {
    let active = true;
    Promise.all([
      supabase.from("pools").select("id,title,target_amount,raised_amount,return_rate,term_months").eq("status", "open").order("created_at", { ascending: false }).limit(3),
      supabase.from("investment_requests").select("id,amount,status").eq("investor_id", profile.id),
    ]).then(([poolsResult, requestsResult]) => {
      if (!active) return;
      setState({ loading: false, pools: poolsResult.data || [], requests: requestsResult.data || [], error: poolsResult.error?.message || requestsResult.error?.message || "" });
    });
    return () => { active = false; };
  }, [profile.id]);

  if (state.loading) return <Loading />;
  const approved = state.requests.filter((request) => request.status === "approved");
  const invested = approved.reduce((total, request) => total + Number(request.amount), 0);
  return <section className="page"><PageHeader eyebrow="Ol\u00e1, investidor" title="Sua carteira" /><div className="metric-grid"><Metric label="Capital ativo" value={formatCurrency(invested)} icon="savings" /><Metric label="Solicita\u00e7\u00f5es pendentes" value={state.requests.filter((request) => request.status === "pending").length} icon="hourglass_top" /><Metric label="Pools abertos" value={state.pools.length} icon="account_balance" /></div>{state.error && <Notice type="error">{state.error}</Notice>}<section className="section"><div className="section-title"><div><p className="eyebrow">Oportunidades</p><h2>Em capta\u00e7\u00e3o</h2></div><Link to="/pools">Ver todos</Link></div><PoolCards pools={state.pools} /></section></section>;
}

function Metric({ label, value, icon }) {
  return <article className="metric-card"><div className="metric-icon"><Icon>{icon}</Icon></div><span>{label}</span><strong>{value}</strong></article>;
}

function PoolCards({ pools }) {
  if (!pools.length) return <Empty icon="account_balance" title="Nenhum pool aberto" copy="Novas oportunidades aparecer\u00e3o aqui quando forem publicadas pela administra\u00e7\u00e3o." />;
  return <div className="pool-grid">{pools.map((pool) => <PoolCard key={pool.id} pool={pool} />)}</div>;
}

function PoolCard({ pool }) {
  const percentage = Math.min(100, Math.round((Number(pool.raised_amount) / Number(pool.target_amount)) * 100));
  return <article className="pool-card"><div className="pool-top"><span className="status status-open">Aberto</span><span>{pool.term_months} meses</span></div><h3>{pool.title}</h3><p>Rentabilidade estimada: <strong>{pool.return_rate}</strong></p><div className="progress-label"><span>{percentage}% captado</span><span>{formatCurrency(pool.target_amount)}</span></div><div className="progress"><span style={{ width: `${percentage}%` }} /></div><Link className="secondary-button" to={`/pools/${pool.id}`}>Ver detalhes <Icon>arrow_forward</Icon></Link></article>;
}

function PoolList() {
  const [state, setState] = useState({ loading: true, pools: [], error: "" });
  useEffect(() => {
    supabase.from("pools").select("id,title,description,target_amount,raised_amount,return_rate,term_months,status").eq("status", "open").order("created_at", { ascending: false }).then(({ data, error }) => setState({ loading: false, pools: data || [], error: error?.message || "" }));
  }, []);
  if (state.loading) return <Loading />;
  return <section className="page"><PageHeader eyebrow="Oportunidades" title="Pools abertos" /><p className="page-copy">Avalie os detalhes antes de enviar uma solicita&#231;&#227;o de aporte simulado.</p>{state.error && <Notice type="error">{state.error}</Notice>}<PoolCards pools={state.pools} /></section>;
}

function PoolDetails({ profile }) {
  const { poolId } = useParams();
  const navigate = useNavigate();
  const [pool, setPool] = useState(null);
  const [amount, setAmount] = useState("");
  const [state, setState] = useState({ loading: true, error: "", message: "", submitting: false });

  useEffect(() => {
    supabase.from("pools").select("*").eq("id", poolId).eq("status", "open").maybeSingle().then(({ data, error }) => {
      setPool(data);
      setState((current) => ({ ...current, loading: false, error: error?.message || (!data ? "Pool n\u00e3o encontrado ou indispon\u00edvel." : "") }));
    });
  }, [poolId]);

  async function submit(event) {
    event.preventDefault();
    const numericAmount = Number(amount.replace(",", "."));
    if (!numericAmount || numericAmount < 100) {
      setState((current) => ({ ...current, error: "Informe um valor igual ou superior a R$ 100,00." }));
      return;
    }
    setState((current) => ({ ...current, submitting: true, error: "", message: "" }));
    const { error } = await supabase.from("investment_requests").insert({ pool_id: pool.id, investor_id: profile.id, amount: numericAmount });
    if (error) setState((current) => ({ ...current, submitting: false, error: error.message }));
    else setState((current) => ({ ...current, submitting: false, message: "Solicita\u00e7\u00e3o enviada. Um administrador ir\u00e1 revisar seu aporte." }));
  }

  if (state.loading) return <Loading />;
  if (!pool) return <section className="page"><Notice type="error">{state.error}</Notice><button className="text-button" onClick={() => navigate("/pools")}>Voltar para pools</button></section>;
  return <section className="page"><button className="back-button" onClick={() => navigate("/pools")}><Icon>arrow_back</Icon> Voltar para pools</button><article className="detail-hero"><p className="eyebrow">Pool aberto</p><h1>{pool.title}</h1><p>{pool.description}</p></article><div className="detail-grid"><Metric label="Meta de capta\u00e7\u00e3o" value={formatCurrency(pool.target_amount)} icon="target" /><Metric label="Prazo" value={`${pool.term_months} meses`} icon="calendar_month" /><Metric label="Risco" value={pool.risk_level} icon="shield" /><Metric label="Rentabilidade estimada" value={pool.return_rate} icon="trending_up" /></div><section className="investment-panel"><div><p className="eyebrow">Aporte simulado</p><h2>Enviar solicita&#231;&#227;o</h2><p>O valor s&#243; entra na sua carteira depois da aprova&#231;&#227;o administrativa.</p></div><form onSubmit={submit} className="investment-form"><Field label="Valor do aporte"><div className="money-input"><span>R$</span><input value={amount} onChange={(event) => setAmount(event.target.value)} inputMode="decimal" placeholder="500,00" /></div></Field>{state.error && <Notice type="error">{state.error}</Notice>}{state.message && <Notice type="success">{state.message}</Notice>}<button className="primary-button" disabled={state.submitting}>{state.submitting ? "Enviando..." : "Enviar para aprova\u00e7\u00e3o"}</button></form></section></section>;
}

function Wallet({ profile }) {
  const [state, setState] = useState({ loading: true, requests: [], error: "" });
  useEffect(() => {
    supabase.from("investment_requests").select("id,amount,status,created_at,pool:pools(title)").eq("investor_id", profile.id).order("created_at", { ascending: false }).then(({ data, error }) => setState({ loading: false, requests: data || [], error: error?.message || "" }));
  }, [profile.id]);
  if (state.loading) return <Loading />;
  const activeCapital = state.requests.filter((request) => request.status === "approved").reduce((total, request) => total + Number(request.amount), 0);
  return <section className="page"><PageHeader eyebrow="Sua posi\u00e7\u00e3o" title="Carteira" /><div className="metric-grid"><Metric label="Capital ativo" value={formatCurrency(activeCapital)} icon="savings" /><Metric label="Em an\u00e1lise" value={state.requests.filter((request) => request.status === "pending").length} icon="pending_actions" /></div>{state.error && <Notice type="error">{state.error}</Notice>}<section className="section"><div className="section-title"><div><p className="eyebrow">Hist\u00f3rico</p><h2>Solicita\u00e7\u00f5es de aporte</h2></div></div>{state.requests.length ? <div className="request-list">{state.requests.map((request) => <article className="request-row" key={request.id}><div className="request-icon"><Icon>payments</Icon></div><div><strong>{request.pool?.title || "Pool removido"}</strong><span>{dateTime.format(new Date(request.created_at))}</span></div><div className="request-value"><strong>{formatCurrency(request.amount)}</strong><Status value={request.status} /></div></article>)}</div> : <Empty icon="payments" title="Nenhuma solicita\u00e7\u00e3o enviada" copy="Escolha um pool aberto para registrar seu primeiro aporte simulado." />}</section></section>;
}

function AdminDashboard() {
  const [state, setState] = useState({ loading: true, pools: [], requests: [], investors: 0, error: "" });
  useEffect(() => {
    Promise.all([supabase.from("pools").select("id,title,target_amount,raised_amount,status"), supabase.from("investment_requests").select("id,status,amount"), supabase.from("profiles").select("id", { count: "exact", head: true }).eq("role", "investor")]).then(([pools, requests, investors]) => setState({ loading: false, pools: pools.data || [], requests: requests.data || [], investors: investors.count || 0, error: pools.error?.message || requests.error?.message || investors.error?.message || "" }));
  }, []);
  if (state.loading) return <Loading />;
  const raised = state.pools.reduce((total, pool) => total + Number(pool.raised_amount), 0);
  return <section className="page"><PageHeader eyebrow="Administra\u00e7\u00e3o" title="Opera\u00e7\u00e3o"><Link className="primary-button compact" to="/admin/pools"><Icon>add</Icon>Novo pool</Link></PageHeader><div className="metric-grid"><Metric label="Capital aprovado" value={formatCurrency(raised)} icon="account_balance" /><Metric label="Investidores" value={state.investors} icon="group" /><Metric label="Aprova\u00e7\u00f5es pendentes" value={state.requests.filter((request) => request.status === "pending").length} icon="fact_check" /></div>{state.error && <Notice type="error">{state.error}</Notice>}<section className="section"><div className="section-title"><div><p className="eyebrow">Capta\u00e7\u00e3o</p><h2>Estado dos pools</h2></div><Link to="/admin/pools">Gerenciar pools</Link></div><div className="admin-list">{state.pools.map((pool) => <article className="admin-row" key={pool.id}><div><strong>{pool.title}</strong><span>{formatCurrency(pool.raised_amount)} de {formatCurrency(pool.target_amount)}</span></div><Status value={pool.status} /></article>)}</div></section></section>;
}

function PoolManager() {
  const emptyForm = { title: "", description: "", target_amount: "", return_rate: "", term_months: "", risk_level: "medium", status: "draft" };
  const [pools, setPools] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [state, setState] = useState({ loading: true, error: "", message: "", submitting: false });

  async function loadPools() {
    const { data, error } = await supabase.from("pools").select("*").order("created_at", { ascending: false });
    setPools(data || []);
    setState((current) => ({ ...current, loading: false, error: error?.message || "" }));
  }
  useEffect(() => { loadPools(); }, []);
  function updateField(event) { setForm((current) => ({ ...current, [event.target.name]: event.target.value })); }
  function editPool(pool) { setEditing(pool.id); setForm({ title: pool.title, description: pool.description, target_amount: pool.target_amount, return_rate: pool.return_rate, term_months: pool.term_months, risk_level: pool.risk_level, status: pool.status }); window.scrollTo({ top: 0, behavior: "smooth" }); }
  async function submit(event) {
    event.preventDefault();
    setState((current) => ({ ...current, submitting: true, error: "", message: "" }));
    const payload = { ...form, target_amount: Number(form.target_amount), term_months: Number(form.term_months) };
    const result = editing ? await supabase.from("pools").update(payload).eq("id", editing) : await supabase.from("pools").insert(payload);
    if (result.error) setState((current) => ({ ...current, submitting: false, error: result.error.message }));
    else { setForm(emptyForm); setEditing(null); setState((current) => ({ ...current, submitting: false, message: editing ? "Pool atualizado." : "Pool criado." })); loadPools(); }
  }
  if (state.loading) return <Loading />;
  return <section className="page"><PageHeader eyebrow="Administra\u00e7\u00e3o" title={editing ? "Editar pool" : "Novo pool"} /><form className="admin-form" onSubmit={submit}><Field label="T\u00edtulo"><input name="title" value={form.title} onChange={updateField} required /></Field><Field label="Descri\u00e7\u00e3o"><textarea name="description" value={form.description} onChange={updateField} required rows="3" /></Field><Field label="Meta de capta\u00e7\u00e3o"><input name="target_amount" type="number" min="1" step="0.01" value={form.target_amount} onChange={updateField} required /></Field><Field label="Rentabilidade estimada"><input name="return_rate" value={form.return_rate} onChange={updateField} placeholder="Ex.: 1,2% ao m\u00eas" required /></Field><Field label="Prazo em meses"><input name="term_months" type="number" min="1" value={form.term_months} onChange={updateField} required /></Field><Field label="Risco"><select name="risk_level" value={form.risk_level} onChange={updateField}><option value="low">Baixo</option><option value="medium">M\u00e9dio</option><option value="high">Alto</option></select></Field><Field label="Status"><select name="status" value={form.status} onChange={updateField}><option value="draft">Rascunho</option><option value="open">Aberto</option><option value="closed">Encerrado</option></select></Field>{state.error && <Notice type="error">{state.error}</Notice>}{state.message && <Notice type="success">{state.message}</Notice>}<div className="form-actions">{editing && <button className="secondary-button" type="button" onClick={() => { setEditing(null); setForm(emptyForm); }}>Cancelar</button>}<button className="primary-button" disabled={state.submitting}>{state.submitting ? "Salvando..." : editing ? "Salvar altera\u00e7\u00f5es" : "Criar pool"}</button></div></form><section className="section"><div className="section-title"><div><p className="eyebrow">Cat\u00e1logo</p><h2>Todos os pools</h2></div></div><div className="admin-list">{pools.map((pool) => <article className="admin-row" key={pool.id}><div><strong>{pool.title}</strong><span>{formatCurrency(pool.raised_amount)} de {formatCurrency(pool.target_amount)}</span></div><Status value={pool.status} /><button className="text-button" onClick={() => editPool(pool)}>Editar</button></article>)}</div></section></section>;
}

function RequestManager() {
  const [requests, setRequests] = useState([]);
  const [filter, setFilter] = useState("pending");
  const [state, setState] = useState({ loading: true, error: "", acting: "" });
  async function loadRequests() {
    const query = supabase.from("investment_requests").select("id,amount,status,created_at,investor:profiles(full_name,email),pool:pools(title)").order("created_at", { ascending: false });
    if (filter !== "all") query.eq("status", filter);
    const { data, error } = await query;
    setRequests(data || []);
    setState((current) => ({ ...current, loading: false, error: error?.message || "" }));
  }
  useEffect(() => { loadRequests(); }, [filter]);
  async function review(requestId, decision) {
    setState((current) => ({ ...current, acting: requestId, error: "" }));
    const { error } = await supabase.rpc("review_investment_request", { p_request_id: requestId, p_decision: decision });
    if (error) setState((current) => ({ ...current, acting: "", error: error.message }));
    else { setState((current) => ({ ...current, acting: "" })); loadRequests(); }
  }
  if (state.loading) return <Loading />;
  return <section className="page"><PageHeader eyebrow="Administra\u00e7\u00e3o" title="Solicita\u00e7\u00f5es de aporte" /><div className="filter-group">{["pending", "approved", "rejected", "all"].map((item) => <button key={item} className={filter === item ? "filter active" : "filter"} onClick={() => setFilter(item)}>{item === "all" ? "Todas" : <Status value={item} />}</button>)}</div>{state.error && <Notice type="error">{state.error}</Notice>}<div className="request-list">{requests.length ? requests.map((request) => <article className="request-row admin-request" key={request.id}><div className="request-icon"><Icon>person</Icon></div><div><strong>{request.investor?.full_name || "Investidor"}</strong><span>{request.investor?.email || ""} &middot; {request.pool?.title || "Pool removido"}</span><span>{dateTime.format(new Date(request.created_at))}</span></div><div className="request-value"><strong>{formatCurrency(request.amount)}</strong><Status value={request.status} /></div>{request.status === "pending" && <div className="review-actions"><button className="icon-action approve" disabled={state.acting === request.id} onClick={() => review(request.id, "approved")} aria-label="Aprovar"><Icon>check</Icon></button><button className="icon-action reject" disabled={state.acting === request.id} onClick={() => review(request.id, "rejected")} aria-label="Recusar"><Icon>close</Icon></button></div>}</article>) : <Empty icon="fact_check" title="Nenhuma solicita\u00e7\u00e3o encontrada" copy="Altere o filtro ou aguarde novos aportes dos investidores." />}</div></section>;
}

function Empty({ icon, title, copy }) {
  return <div className="empty"><Icon>{icon}</Icon><h3>{title}</h3><p>{copy}</p></div>;
}

export default App;
