// ==================== CONFIGURAÇÃO SUPABASE ====================
const SUPABASE_URL = 'https://bhymkxsgrghhpqgzqrni.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJoeW1reHNncmdoaHBxZ3pxcm5pIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwMzEyOTYsImV4cCI6MjA5MTYwNzI5Nn0.GuY32wg63pzCz5aZtGUJBXcb9zicwhsJSzH-czX3Ly4';
const FORMAS_PAGAMENTO_VALIDAS = ['PIX', 'Dinheiro', 'Cartão'];

let supabaseClient = null;
if (typeof supabase !== 'undefined') {
    supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
} else {
    console.error('Supabase não carregou.');
}

// ==================== AUTENTICAÇÃO ====================
let currentUser = null;
let eventListenersInitialized = false;

const authContainer = document.getElementById('auth-container');
const appContent = document.getElementById('app-content');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const tabLogin = document.getElementById('tab-login');
const tabSignup = document.getElementById('tab-signup');
const btnLogout = document.getElementById('btn-logout');
const userEmailDisplay = document.getElementById('user-email-display');

if (tabLogin && tabSignup) {
    tabLogin.addEventListener('click', () => {
        tabLogin.classList.add('active');
        tabSignup.classList.remove('active');
        loginForm.classList.add('active');
        signupForm.classList.remove('active');
        document.getElementById('login-error').textContent = '';
    });
    tabSignup.addEventListener('click', () => {
        tabSignup.classList.add('active');
        tabLogin.classList.remove('active');
        signupForm.classList.add('active');
        loginForm.classList.remove('active');
        document.getElementById('signup-error').textContent = '';
    });
}

if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('login-email').value.trim();
        const password = document.getElementById('login-password').value;
        const errorEl = document.getElementById('login-error');
        errorEl.textContent = '';
        if (!supabaseClient) {
            errorEl.textContent = 'Cliente Supabase indisponível.';
            return;
        }
        if (!email || !password) {
            errorEl.textContent = 'Preencha todos os campos.';
            return;
        }
        try {
            LoadingUtils.show('Autenticando...');
            const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
            if (error) throw error;
            currentUser = data.user;
            authContainer.style.display = 'none';
            appContent.style.display = 'block';
            userEmailDisplay.textContent = currentUser.email || '';
            await inicializarApp();
        } catch (error) {
            errorEl.textContent = error.message || 'Falha no login.';
        } finally {
            LoadingUtils.hide();
        }
    });
}

if (signupForm) {
    signupForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const email = document.getElementById('signup-email').value.trim();
        const password = document.getElementById('signup-password').value;
        const confirm = document.getElementById('signup-password-confirm').value;
        const errorEl = document.getElementById('signup-error');
        errorEl.textContent = '';
        if (!supabaseClient) {
            errorEl.textContent = 'Cliente Supabase indisponível.';
            return;
        }
        if (!email || !password || !confirm) {
            errorEl.textContent = 'Preencha todos os campos.';
            return;
        }
        if (password !== confirm) {
            errorEl.textContent = 'As senhas não coincidem.';
            return;
        }
        if (password.length < 6) {
            errorEl.textContent = 'A senha deve ter no mínimo 6 caracteres.';
            return;
        }
        try {
            LoadingUtils.show('Criando conta...');
            const { data, error } = await supabaseClient.auth.signUp({ email, password });
            if (error) throw error;
            if (data.user && !data.session) {
                AlertUtils.show('Conta criada! Verifique seu e-mail para confirmar.', 'success');
                tabLogin.click();
            } else {
                currentUser = data.user;
                authContainer.style.display = 'none';
                appContent.style.display = 'block';
                userEmailDisplay.textContent = currentUser.email || '';
                await inicializarApp();
                AlertUtils.show('Conta criada com sucesso!', 'success');
            }
        } catch (error) {
            errorEl.textContent = error.message || 'Erro ao criar conta.';
        } finally {
            LoadingUtils.hide();
        }
    });
}

if (btnLogout) {
    btnLogout.addEventListener('click', async () => {
        if (!await ConfirmModal.show('Deseja realmente sair?')) return;
        if (supabaseClient) await supabaseClient.auth.signOut();
        currentUser = null;
        authContainer.style.display = 'flex';
        appContent.style.display = 'none';
        document.getElementById('login-email').value = '';
        document.getElementById('login-password').value = '';
        document.getElementById('signup-email').value = '';
        document.getElementById('signup-password').value = '';
        document.getElementById('signup-password-confirm').value = '';
        userEmailDisplay.textContent = '';
        tabLogin.click();
    });
}

async function checkSession() {
    if (!supabaseClient) {
        authContainer.style.display = 'flex';
        appContent.style.display = 'none';
        return;
    }
    try {
        const { data: { session } } = await supabaseClient.auth.getSession();
        if (session?.user) {
            currentUser = session.user;
            authContainer.style.display = 'none';
            appContent.style.display = 'block';
            userEmailDisplay.textContent = currentUser.email || '';
            await inicializarApp();
        } else {
            authContainer.style.display = 'flex';
            appContent.style.display = 'none';
        }
    } catch (e) {
        console.error('Erro ao verificar sessão:', e);
        authContainer.style.display = 'flex';
        appContent.style.display = 'none';
    }
}

// ==================== UTILITÁRIOS ====================
const DomUtils = {
    get: (id) => document.getElementById(id),
    setHtml: (id, html) => { const el = DomUtils.get(id); if (el) el.innerHTML = html; },
    setText: (id, text) => { const el = DomUtils.get(id); if (el) el.textContent = text; },
    setValue: (id, value) => { const el = DomUtils.get(id); if (el) el.value = value ?? ''; },
    getValue: (id) => DomUtils.get(id)?.value ?? '',
    setDisplay: (id, display) => { const el = DomUtils.get(id); if (el) el.style.display = display; },
    clearForm: (formId) => {
        const form = DomUtils.get(formId);
        if (!form) return;
        form.reset();
        // Garantir que inputs hidden alterados via JS sejam zerados
        form.querySelectorAll('input[type="hidden"]').forEach((hidden) => {
            hidden.value = '';
        });
    },
    setReadOnly: (id, readonly) => { const el = DomUtils.get(id); if (el) el.readOnly = readonly; },
    setDisabled: (id, disabled) => { const el = DomUtils.get(id); if (el) el.disabled = disabled; }
};

function debounce(fn, delay = 300) {
    let timer = null;
    return (...args) => {
        clearTimeout(timer);
        timer = setTimeout(() => fn(...args), delay);
    };
}

function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, (m) => ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;'
    })[m]);
}

function getLocalDateString(dateObj = new Date()) {
    const ano = dateObj.getFullYear();
    const mes = String(dateObj.getMonth() + 1).padStart(2, '0');
    const dia = String(dateObj.getDate()).padStart(2, '0');
    return `${ano}-${mes}-${dia}`;
}

const DateUtils = {
    formatDate: (date) => {
        if (!date) return '-';
        if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) {
            const [ano, mes, dia] = date.split('-');
            return `${dia}/${mes}/${ano}`;
        }
        const dt = new Date(date);
        return isNaN(dt.getTime()) ? '-' : dt.toLocaleDateString('pt-BR');
    },
    formatDateTime: (date) => {
        if (!date) return '-';
        const dt = new Date(date);
        return isNaN(dt.getTime())
            ? '-'
            : `${dt.toLocaleDateString('pt-BR')} ${dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
    },
    toLocalDateInput: (date) => {
        const dt = date instanceof Date ? date : new Date(date);
        return isNaN(dt.getTime()) ? '' : getLocalDateString(dt);
    },
    toLocalTimeInput: (date) => {
        const dt = date instanceof Date ? date : new Date(date);
        if (isNaN(dt.getTime())) return '';
        const h = String(dt.getHours()).padStart(2, '0');
        const m = String(dt.getMinutes()).padStart(2, '0');
        return `${h}:${m}`;
    },
    toLocalYearMonth: (date) => {
        const dt = date instanceof Date ? date : new Date(date);
        if (isNaN(dt.getTime())) return '';
        const ano = dt.getFullYear();
        const mes = String(dt.getMonth() + 1).padStart(2, '0');
        return `${ano}-${mes}`;
    },
    nowDate: () => getLocalDateString()
};

const MoneyUtils = {
    format: (value) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(value) || 0),
    parse: (value) => {
        const num = parseFloat(value);
        return Number.isFinite(num) ? num : 0;
    },
    round: (value) => Math.round((MoneyUtils.parse(value) + Number.EPSILON) * 100) / 100
};

const ErrorHandler = {
    handle: (context, error) => {
        console.error(`Erro em ${context}:`, error);
        AlertUtils.show(`Erro em ${context}: ${error?.message || error}`, 'error');
    }
};

const AlertUtils = {
    show: (message, type = 'info') => {
        const container = DomUtils.get('alert-container');
        if (!container) return;
        const alertDiv = document.createElement('div');
        const allowedTypes = ['success', 'error', 'warning', 'info'];
        const safeType = allowedTypes.includes(type) ? type : 'info';
        alertDiv.className = `alert alert-${safeType}`;

        const iconMap = {
            success: 'fa-check-circle',
            error: 'fa-exclamation-circle',
            warning: 'fa-exclamation-triangle',
            info: 'fa-info-circle'
        };
        const iconEl = document.createElement('i');
        iconEl.className = `fas ${iconMap[safeType]}`;
        const textNode = document.createTextNode(` ${String(message ?? '')}`);

        alertDiv.appendChild(iconEl);
        alertDiv.appendChild(textNode);
        container.appendChild(alertDiv);
        setTimeout(() => alertDiv.remove(), 4500);
    }
};

const LoadingUtils = {
    show: (message = 'Carregando...') => {
        let overlay = DomUtils.get('loading-overlay');
        if (!overlay) {
            overlay = document.createElement('div');
            overlay.id = 'loading-overlay';
            overlay.innerHTML = `<div class="loading-box"><i class="fas fa-spinner fa-pulse"></i> <span id="loading-message"></span></div>`;
            document.body.appendChild(overlay);
        }
        const msgSpan = overlay.querySelector('#loading-message');
        if (msgSpan) msgSpan.textContent = message;
        overlay.style.display = 'flex';
    },
    hide: () => {
        const overlay = DomUtils.get('loading-overlay');
        if (overlay) overlay.style.display = 'none';
    }
};

const ConfirmModal = {
    _modal: null,
    _resolve: null,
    init: () => {
        if (ConfirmModal._modal) return;
        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.id = 'confirm-modal-overlay';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.style.display = 'none';
        modal.innerHTML = `<div class="modal-content confirm-modal">
            <h3><i class="fas fa-question-circle"></i> Confirmação</h3>
            <p id="confirm-message"></p>
            <div class="modal-actions">
                <button type="button" class="btn btn-secondary" id="confirm-cancel">Cancelar</button>
                <button type="button" class="btn btn-primary" id="confirm-ok">Confirmar</button>
            </div>
        </div>`;
        document.body.appendChild(modal);
        ConfirmModal._modal = modal;
        document.getElementById('confirm-cancel').addEventListener('click', () => ConfirmModal._handle(false));
        document.getElementById('confirm-ok').addEventListener('click', () => ConfirmModal._handle(true));
        modal.addEventListener('click', (e) => {
            if (e.target === modal) ConfirmModal._handle(false);
        });
    },
    show: (message) => {
        ConfirmModal.init();
        return new Promise((resolve) => {
            ConfirmModal._resolve = resolve;
            document.getElementById('confirm-message').textContent = message;
            ConfirmModal._modal.style.display = 'block';
        });
    },
    _handle: (result) => {
        ConfirmModal._modal.style.display = 'none';
        if (ConfirmModal._resolve) {
            const cb = ConfirmModal._resolve;
            ConfirmModal._resolve = null;
            cb(result);
        }
    }
};

// ==================== ESTADO GLOBAL ====================
const AppState = {
    servicos: [],
    todosServicos: [],
    agenda: [],
    caixa: [],
    todoCaixa: [],
    materiais: [],
    usosMateriais: [],
    config: { repasseEstudio: 30 },
    chartFaturamento: null,
    chartTipos: null,
    piercingChart: null,
    paginacao: {
        caixa: { pagina: 1, itensPorPagina: 10, total: 0 },
        servicos: { pagina: 1, itensPorPagina: 10, total: 0 },
        agenda: { pagina: 1, itensPorPagina: 10, total: 0 },
        usosMateriais: { pagina: 1, itensPorPagina: 10, total: 0 }
    },
    filtrosCaixa: { dataInicio: '', dataFim: '' },
    filtrosUsosMateriais: { materialId: '', dataInicio: '', dataFim: '' }
};

function atualizarLabelsRepasse() {
    const estudioPct = Number(AppState.config.repasseEstudio);
    const repassePct = 100 - estudioPct;
    DomUtils.setText('dash-repasse-percent', String(repassePct));
    DomUtils.setText('servicos-estudio-percent', String(estudioPct));
    DomUtils.setText('rel-repasse-percent', String(repassePct));
}

function fecharModal(modalId) {
    if (!modalId) return;
    DomUtils.setDisplay(modalId, 'none');
    if (modalId === 'modal-servico') pendingAgendaId = null;
}

// ==================== MÓDULO DE DADOS ====================
const DataService = {
    async fetchTable(table, orderBy = null, ascending = true, limit = null, offset = 0, filters = {}) {
        let query = supabaseClient.from(table).select('*', { count: 'exact' });
        Object.entries(filters).forEach(([key, value]) => {
            if (value !== null && value !== undefined && value !== '') {
                if (key === 'descricao') query = query.ilike('descricao', `%${value}%`);
                else query = query.eq(key, value);
            }
        });
        if (orderBy) query = query.order(orderBy, { ascending });
        if (limit) query = query.range(offset, offset + limit - 1);
        const { data, error, count } = await query;
        if (error) throw error;
        return { data: data || [], count: count ?? 0 };
    },
    async fetchAll(table, orderBy = null, ascending = true, secondaryOrder = null) {
        let query = supabaseClient.from(table).select('*');
        if (orderBy) query = query.order(orderBy, { ascending });
        if (secondaryOrder) query = query.order(secondaryOrder, { ascending });
        const { data, error } = await query;
        if (error) throw error;
        return data || [];
    },
    async saveRecord(table, record, id = null) {
        const query = id
            ? supabaseClient.from(table).update(record).eq('id', id)
            : supabaseClient.from(table).insert([record]);
        const { data, error } = await query.select();
        if (error) throw new Error(`Falha ao salvar em ${table}: ${error.message || error}`);
        return data;
    },
    async deleteRecord(table, id) {
        const { error } = await supabaseClient.from(table).delete().eq('id', id);
        if (error) throw error;
    },
    async fetchCaixaCompletoParaResumo() {
        try {
            let query = supabaseClient.from('caixa').select('data, id, entradas, saidas, saldo_final');
            if (AppState.filtrosCaixa.dataInicio) query = query.gte('data', AppState.filtrosCaixa.dataInicio);
            if (AppState.filtrosCaixa.dataFim) query = query.lte('data', AppState.filtrosCaixa.dataFim);
            query = query.order('data', { ascending: false }).order('id', { ascending: false });
            const { data, error } = await query;
            if (error) throw error;
            return data || [];
        } catch (e) {
            console.error('Erro ao buscar resumo mensal:', e);
            return [];
        }
    },
    async loadCaixa(pagina = 1, itensPorPagina = 10, searchTerm = '') {
        try {
            const offset = (pagina - 1) * itensPorPagina;
            let query = supabaseClient.from('caixa').select('*', { count: 'exact' });
            if (AppState.filtrosCaixa.dataInicio) query = query.gte('data', AppState.filtrosCaixa.dataInicio);
            if (AppState.filtrosCaixa.dataFim) query = query.lte('data', AppState.filtrosCaixa.dataFim);
            if (searchTerm) query = query.ilike('descricao', `%${searchTerm}%`);
            query = query
                .order('data', { ascending: false })
                .order('id', { ascending: false })
                .range(offset, offset + itensPorPagina - 1);
            const { data, error, count } = await query;
            if (error) throw error;
            AppState.caixa = data || [];
            AppState.paginacao.caixa.total = count ?? 0;
            AppState.paginacao.caixa.pagina = pagina;
            Renderer.renderCaixa(AppState.caixa);
            Renderer.renderPaginacao('caixa', count ?? 0, pagina, itensPorPagina, (novaPagina) => {
                const termo = DomUtils.getValue('search-caixa').trim();
                DataService.loadCaixa(novaPagina, itensPorPagina, termo);
            });
            const dadosResumo = await this.fetchCaixaCompletoParaResumo();
            Renderer.renderCaixaResumoMensal(dadosResumo);
        } catch (e) {
            ErrorHandler.handle('carregar caixa', e);
        }
    },
    async _aplicarFiltrosServicos(query) {
        const tatuador = DomUtils.getValue('filtro-tatuador-servico');
        const tipo = DomUtils.getValue('filtro-tipo-servico');
        const pagamento = DomUtils.getValue('filtro-pagamento');
        const data = DomUtils.getValue('filtro-data-servico');
        const search = DomUtils.getValue('search-servicos').trim();
        if (tatuador) query = query.eq('tatuador_nome', tatuador);
        if (tipo) query = query.eq('tipo', tipo);
        if (pagamento && FORMAS_PAGAMENTO_VALIDAS.includes(pagamento)) {
            query = query.or(`forma_pagamento_1.eq.${pagamento},forma_pagamento_2.eq.${pagamento}`);
        }
        if (data) query = query.eq('data', data);
        if (search) query = query.ilike('cliente', `%${search}%`);
        return query;
    },
    async loadServicos(pagina = 1, itensPorPagina = 10) {
        try {
            const offset = (pagina - 1) * itensPorPagina;
            let query = await this._aplicarFiltrosServicos(
                supabaseClient.from('servicos').select('*', { count: 'exact' })
            );
            query = query
                .order('data', { ascending: false })
                .order('id', { ascending: false })
                .range(offset, offset + itensPorPagina - 1);

            const { data: servicos, error, count } = await query;
            if (error) throw error;

            AppState.servicos = servicos || [];
            AppState.paginacao.servicos.total = count ?? 0;
            AppState.paginacao.servicos.pagina = pagina;

            // Calcular totais de todos os registros filtrados (não apenas da página atual)
            let totalsQuery = await this._aplicarFiltrosServicos(
                supabaseClient.from('servicos').select('valor_total, tatuador_nome, porcentagem_estudio')
            );
            const { data: todosFiltrados, error: totalsError } = await totalsQuery;
            if (totalsError) throw totalsError;

            Renderer.renderServicos(AppState.servicos, todosFiltrados || AppState.servicos);
            Renderer.renderPaginacao('servicos', count ?? 0, pagina, itensPorPagina, (novaPagina) => {
                DataService.loadServicos(novaPagina, itensPorPagina);
            });
        } catch (e) {
            ErrorHandler.handle('carregar serviços', e);
        }
    },
    async loadAgenda(pagina = 1, itensPorPagina = 10) {
        try {
            const offset = (pagina - 1) * itensPorPagina;
            const tatuador = DomUtils.getValue('filtro-tatuador-agenda');
            const status = DomUtils.getValue('filtro-status-agenda');
            const data = DomUtils.getValue('filtro-data-agenda');
            let query = supabaseClient.from('agenda').select('*', { count: 'exact' });
            if (tatuador) query = query.eq('tatuador_nome', tatuador);
            if (status) query = query.eq('status', status);
            if (data) {
                const inicioDia = new Date(`${data}T00:00:00`);
                const fimDia = new Date(`${data}T23:59:59.999`);
                query = query.gte('data_hora', inicioDia.toISOString()).lte('data_hora', fimDia.toISOString());
            }
            query = query
                .order('data_hora', { ascending: false })
                .order('id', { ascending: false })
                .range(offset, offset + itensPorPagina - 1);
            const { data: agenda, error, count } = await query;
            if (error) throw error;
            AppState.agenda = agenda || [];
            AppState.paginacao.agenda.total = count ?? 0;
            AppState.paginacao.agenda.pagina = pagina;
            Renderer.renderAgenda(AppState.agenda);
            Renderer.renderPaginacao('agenda', count ?? 0, pagina, itensPorPagina, (novaPagina) => {
                DataService.loadAgenda(novaPagina, itensPorPagina);
            });
        } catch (e) {
            ErrorHandler.handle('carregar agenda', e);
        }
    },
    async loadProximosAgendamentos(limite = 5) {
        try {
            const agoraIso = new Date().toISOString();
            const { data, error } = await supabaseClient
                .from('agenda')
                .select('*')
                .gte('data_hora', agoraIso)
                .not('status', 'in', '("Cancelado","Concluído")')
                .order('data_hora', { ascending: true })
                .limit(limite);
            if (error) throw error;
            return data || [];
        } catch (e) {
            console.error('Erro ao buscar próximos agendamentos:', e);
            return [];
        }
    },
    async loadAllServicos() {
        try {
            AppState.todosServicos = await this.fetchAll('servicos', 'data', false, 'id');
        } catch (e) {
            ErrorHandler.handle('loadAllServicos', e);
        }
    },
    async loadAllCaixa() {
        try {
            AppState.todoCaixa = await this.fetchAll('caixa', 'data', false, 'id');
        } catch (e) {
            ErrorHandler.handle('loadAllCaixa', e);
        }
    },
    async loadPiercings() {
        try {
            const { data } = await this.fetchTable('piercings_estoque', 'nome');
            Renderer.renderEstoquePiercing(data);
        } catch (e) {
            ErrorHandler.handle('loadPiercings', e);
        }
    },
    async loadVendasPiercing() {
        try {
            const { data, error } = await supabaseClient
                .from('vendas_piercing')
                .select('*, piercing:piercings_estoque(nome)')
                .order('data', { ascending: false })
                .limit(100);
            if (error) throw error;
            Renderer.renderVendasPiercing(data || []);
        } catch (e) {
            ErrorHandler.handle('loadVendasPiercing', e);
        }
    },
    async loadMateriais() {
        try {
            const { data } = await this.fetchTable('materiais_estoque', 'nome');
            AppState.materiais = data;
            Renderer.renderEstoqueMaterial(data);
            MateriaisModule.atualizarCustoUso();
        } catch (e) {
            ErrorHandler.handle('loadMateriais', e);
        }
    },
    async loadUsosMateriais(pagina = 1, itensPorPagina = 10) {
        try {
            const offset = (pagina - 1) * itensPorPagina;
            let query = supabaseClient
                .from('usos_materiais')
                .select('*, material:materiais_estoque(nome, valor_unitario)', { count: 'exact' });
            if (AppState.filtrosUsosMateriais.materialId) {
                query = query.eq('material_id', AppState.filtrosUsosMateriais.materialId);
            }
            if (AppState.filtrosUsosMateriais.dataInicio) {
                const inicio = new Date(`${AppState.filtrosUsosMateriais.dataInicio}T00:00:00`).toISOString();
                query = query.gte('data', inicio);
            }
            if (AppState.filtrosUsosMateriais.dataFim) {
                const fim = new Date(`${AppState.filtrosUsosMateriais.dataFim}T23:59:59.999`).toISOString();
                query = query.lte('data', fim);
            }
            query = query
                .order('data', { ascending: false })
                .order('id', { ascending: false })
                .range(offset, offset + itensPorPagina - 1);
            const { data, error, count } = await query;
            if (error) throw error;
            AppState.usosMateriais = data || [];
            AppState.paginacao.usosMateriais.total = count ?? 0;
            AppState.paginacao.usosMateriais.pagina = pagina;
            Renderer.renderUsosMateriais(AppState.usosMateriais);
            Renderer.renderPaginacao('usos-materiais', count ?? 0, pagina, itensPorPagina, (novaPagina) => {
                DataService.loadUsosMateriais(novaPagina, itensPorPagina);
            });
        } catch (e) {
            ErrorHandler.handle('loadUsosMateriais', e);
        }
    }
};

// ==================== RENDERIZAÇÃO ====================
const Renderer = {
    _renderTable: (idTbody, linhasHtml, colspan = 10) => {
        const tbody = DomUtils.get(idTbody);
        if (tbody) tbody.innerHTML = linhasHtml || `<tr><td colspan="${colspan}">Nenhum registro encontrado</td></tr>`;
    },
    renderPaginacao: (prefixo, total, paginaAtual, itensPorPagina, callback) => {
        const container = DomUtils.get(`${prefixo}-paginacao`);
        if (!container) return;
        const totalPaginas = Math.ceil(total / itensPorPagina);
        if (totalPaginas <= 1) { container.innerHTML = ''; return; }
        let html = `<div class="paginacao"><button type="button" ${paginaAtual === 1 ? 'disabled' : ''} data-pagina="${paginaAtual - 1}">&laquo; Anterior</button>`;
        for (let i = 1; i <= totalPaginas; i++) {
            html += `<button type="button" class="${i === paginaAtual ? 'active' : ''}" data-pagina="${i}">${i}</button>`;
        }
        html += `<button type="button" ${paginaAtual === totalPaginas ? 'disabled' : ''} data-pagina="${paginaAtual + 1}">Próximo &raquo;</button></div>`;
        container.innerHTML = html;
        container.querySelectorAll('button[data-pagina]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const np = parseInt(btn.dataset.pagina, 10);
                if (!isNaN(np) && np >= 1 && np <= totalPaginas) callback(np);
            });
        });
    },
    renderCaixa(data) {
        const linhas = data.map((item) => {
            const ent = MoneyUtils.parse(item.entradas);
            const sai = MoneyUtils.parse(item.saidas);
            const entIcon = ent > 0 ? '↑ ' : '';
            const saiIcon = sai > 0 ? '↓ ' : '';
            const qtd = item.quantidade !== null && item.quantidade !== undefined && item.quantidade !== '' ? escapeHtml(item.quantidade) : '-';
            const un = escapeHtml(item.unidade) || '-';
            const desc = escapeHtml(item.descricao);
            return `<tr>
                <td>${DateUtils.formatDate(item.data)}</td>
                <td class="valor text-success">${entIcon}${MoneyUtils.format(ent)}</td>
                <td class="valor text-danger">${saiIcon}${MoneyUtils.format(sai)}</td>
                <td class="valor">${MoneyUtils.format(item.saldo_inicial)}</td>
                <td class="valor">${MoneyUtils.format(item.saldo_final)}</td>
                <td>${qtd}</td>
                <td>${un}</td>
                <td class="td-truncate" title="${desc}">${desc || '-'}</td>
                <td class="actions-cell">
                    <button type="button" class="btn-icon" data-acao="editar-caixa" data-id="${escapeHtml(item.id)}" title="Editar descrição" aria-label="Editar lançamento"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn-icon" data-acao="excluir-caixa" data-id="${escapeHtml(item.id)}" title="Excluir" aria-label="Excluir lançamento"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>`;
        }).join('');
        this._renderTable('caixa-tbody', data.length ? linhas : null, 9);
    },
    renderCaixaResumoMensal(dados) {
        const container = DomUtils.get('caixa-resumo-mensal');
        if (!container) return;
        if (!dados || dados.length === 0) { container.innerHTML = ''; return; }

        // dados já chegam ordenados por data DESC, id DESC:
        // portanto o PRIMEIRO registro encontrado de cada mês é o mais recente (saldo final real).
        const meses = {};
        dados.forEach((item) => {
            if (!item.data) return;
            const mes = String(item.data).substring(0, 7);
            if (!meses[mes]) {
                meses[mes] = { entradas: 0, saidas: 0, saldoFinal: MoneyUtils.parse(item.saldo_final) };
            }
            meses[mes].entradas += MoneyUtils.parse(item.entradas);
            meses[mes].saidas += MoneyUtils.parse(item.saidas);
        });

        const mesesOrdenados = Object.keys(meses).sort().reverse();
        const badgeFiltro = (AppState.filtrosCaixa.dataInicio || AppState.filtrosCaixa.dataFim)
            ? '<span class="filtro-ativo-badge"><i class="fas fa-filter"></i> Filtro ativo</span>'
            : '';

        const cards = mesesOrdenados.map((mes) => {
            const [ano, mesNum] = mes.split('-');
            const nomeMes = new Date(Number(ano), Number(mesNum) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
            const totais = meses[mes];
            return `<div class="resumo-card">
                <div class="resumo-card-title">${escapeHtml(nomeMes)}</div>
                <div class="resumo-card-row"><span class="text-success">Entradas:</span><span>${MoneyUtils.format(totais.entradas)}</span></div>
                <div class="resumo-card-row"><span class="text-danger">Saídas:</span><span>${MoneyUtils.format(totais.saidas)}</span></div>
                <div class="resumo-card-total"><span>Saldo final:</span><span>${MoneyUtils.format(totais.saldoFinal)}</span></div>
            </div>`;
        }).join('');

        container.innerHTML = `<div class="resumo-box">
            <h3><i class="fas fa-calendar-alt"></i> Resumo Mensal ${badgeFiltro}</h3>
            <div class="resumo-grid">${cards}</div>
        </div>`;
    },
    renderServicos(data, todosFiltrados = data) {
        const linhas = data.map((s) => {
            const val = MoneyUtils.parse(s.valor_total);
            const isThalia = s.tatuador_nome === 'Thalia';
            const perc = isThalia ? Number(s.porcentagem_estudio ?? AppState.config.repasseEstudio) : 100;
            const estudio = isThalia ? val * (perc / 100) : val;
            const repasse = isThalia ? val * (1 - perc / 100) : 0;
            const porcentagemExibida = isThalia ? ` (${perc}%)` : '';

            let pagamentoStr = s.forma_pagamento_1 || '';
            if (s.forma_pagamento_2) pagamentoStr += ` + ${s.forma_pagamento_2}`;
            if (!pagamentoStr) pagamentoStr = '-';

            return `<tr>
                <td>${DateUtils.formatDate(s.data)}</td>
                <td>${escapeHtml(s.cliente)}</td>
                <td>${escapeHtml(s.tatuador_nome)}</td>
                <td>${escapeHtml(s.tipo)}</td>
                <td class="td-truncate" title="${escapeHtml(s.descricao)}">${escapeHtml(s.descricao) || '-'}</td>
                <td class="valor">${MoneyUtils.format(val)}</td>
                <td class="valor">${MoneyUtils.format(estudio)}${porcentagemExibida}</td>
                <td class="valor repasse">${MoneyUtils.format(repasse)}</td>
                <td>${escapeHtml(pagamentoStr)}</td>
                <td class="actions-cell">
                    <button type="button" class="btn-icon" data-acao="editar-servico" data-id="${escapeHtml(s.id)}" title="Editar" aria-label="Editar serviço"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn-icon" data-acao="excluir-servico" data-id="${escapeHtml(s.id)}" title="Excluir" aria-label="Excluir serviço"><i class="fas fa-trash-alt"></i></button>
                    <button type="button" class="btn-icon" data-acao="comprovante-servico" data-id="${escapeHtml(s.id)}" title="Imprimir comprovante" aria-label="Imprimir comprovante"><i class="fas fa-print"></i></button>
                </td>
            </tr>`;
        }).join('');
        this._renderTable('servicos-tbody', data.length ? linhas : null, 10);

        let totalValor = 0;
        let totalEstudio = 0;
        let totalRepasse = 0;
        todosFiltrados.forEach((s) => {
            const val = MoneyUtils.parse(s.valor_total);
            const isThalia = s.tatuador_nome === 'Thalia';
            const perc = isThalia ? Number(s.porcentagem_estudio ?? AppState.config.repasseEstudio) : 100;
            totalValor += val;
            totalEstudio += isThalia ? val * (perc / 100) : val;
            totalRepasse += isThalia ? val * (1 - perc / 100) : 0;
        });
        DomUtils.setText('servicos-total-valor', MoneyUtils.format(totalValor));
        DomUtils.setText('servicos-total-estudio', MoneyUtils.format(totalEstudio));
        DomUtils.setText('servicos-total-repasse', MoneyUtils.format(totalRepasse));
    },
    renderAgenda(data) {
        const linhas = data.map((a) => {
            const statusClass = {
                'Agendado': 'status-warning',
                'Confirmado': 'status-info',
                'Concluído': 'status-success',
                'Cancelado': 'status-danger'
            }[a.status] || '';
            const ativo = a.status !== 'Concluído' && a.status !== 'Cancelado';
            const idEsc = escapeHtml(a.id);
            const realizarBtn = ativo ? `<button type="button" class="btn-icon" data-acao="realizar-servico" data-id="${idEsc}" title="Realizar Serviço" aria-label="Realizar serviço"><i class="fas fa-check-circle"></i></button>` : '';
            const reagendarBtn = ativo ? `<button type="button" class="btn-icon" data-acao="reagendar-agenda" data-id="${idEsc}" title="Reagendar" aria-label="Reagendar"><i class="fas fa-calendar-plus"></i></button>` : '';
            const cancelarBtn = ativo ? `<button type="button" class="btn-icon" data-acao="cancelar-agenda" data-id="${idEsc}" title="Cancelar agendamento" aria-label="Cancelar agendamento"><i class="fas fa-ban"></i></button>` : '';
            const dt = new Date(a.data_hora);
            const dataStr = !isNaN(dt.getTime()) ? dt.toLocaleDateString('pt-BR') : '-';
            const horaStr = !isNaN(dt.getTime()) ? dt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '-';
            return `<tr>
                <td>${dataStr}</td>
                <td>${horaStr}</td>
                <td>${escapeHtml(a.cliente)}</td>
                <td>${escapeHtml(a.tatuador_nome)}</td>
                <td>${escapeHtml(a.tipo_servico)}</td>
                <td><span class="status-badge-item ${statusClass}">${escapeHtml(a.status)}</span></td>
                <td class="td-truncate" title="${escapeHtml(a.observacoes)}">${escapeHtml(a.observacoes) || '-'}</td>
                <td class="actions-cell">
                    ${realizarBtn}${reagendarBtn}${cancelarBtn}
                    <button type="button" class="btn-icon" data-acao="editar-agenda" data-id="${idEsc}" title="Editar" aria-label="Editar agendamento"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn-icon" data-acao="excluir-agenda" data-id="${idEsc}" title="Excluir" aria-label="Excluir agendamento"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>`;
        }).join('');
        this._renderTable('agenda-tbody', data.length ? linhas : null, 8);
    },
    renderEstoquePiercing(piercings) {
        const tbody = DomUtils.get('estoque-piercing-tbody');
        if (tbody) {
            tbody.innerHTML = piercings.length
                ? piercings.map((p) => `<tr>
                    <td>${escapeHtml(p.nome)}</td>
                    <td>${Number(p.quantidade) || 0}</td>
                    <td class="valor">${MoneyUtils.format(p.preco_venda)}</td>
                    <td class="valor">${MoneyUtils.format(p.custo_unitario || 0)}</td>
                    <td class="actions-cell">
                        <button type="button" class="btn-icon" data-acao="editar-piercing" data-id="${escapeHtml(p.id)}" title="Editar" aria-label="Editar piercing"><i class="fas fa-edit"></i></button>
                        <button type="button" class="btn-icon" data-acao="excluir-piercing" data-id="${escapeHtml(p.id)}" title="Excluir" aria-label="Excluir piercing"><i class="fas fa-trash-alt"></i></button>
                    </td>
                </tr>`).join('')
                : '<tr><td colspan="5">Nenhum piercing</td></tr>';
        }
        const select = DomUtils.get('venda-piercing-id');
        if (select) {
            select.innerHTML = '<option value="">Selecione</option>' + piercings
                .filter((p) => p.quantidade > 0)
                .map((p) => `<option value="${escapeHtml(p.id)}" data-preco="${escapeHtml(p.preco_venda)}" data-custo="${escapeHtml(p.custo_unitario || 0)}">${escapeHtml(p.nome)} - Venda: ${MoneyUtils.format(p.preco_venda)} | Estoque: ${Number(p.quantidade)}</option>`)
                .join('');
        }
    },
    renderVendasPiercing(vendas) {
        const tbody = DomUtils.get('vendas-piercing-tbody');
        if (tbody) {
            tbody.innerHTML = vendas.length
                ? vendas.map((v) => `<tr>
                    <td>${DateUtils.formatDate(v.data)}</td>
                    <td>${escapeHtml(v.piercing?.nome || '?')}</td>
                    <td>${Number(v.quantidade) || 0}</td>
                    <td class="valor">${MoneyUtils.format(v.valor_total)}</td>
                    <td>${escapeHtml(v.cliente || '-')}</td>
                </tr>`).join('')
                : '<tr><td colspan="5">Nenhuma venda</td></tr>';
        }
    },
    renderEstoqueMaterial(materiais) {
        const tbody = DomUtils.get('estoque-material-tbody');
        if (tbody) {
            tbody.innerHTML = materiais.length
                ? materiais.map((m) => `<tr>
                    <td>${escapeHtml(m.nome)}</td>
                    <td>${Number(m.quantidade) || 0}</td>
                    <td class="valor">${MoneyUtils.format(m.valor_unitario)}</td>
                    <td class="actions-cell">
                        <button type="button" class="btn-icon" data-acao="editar-material" data-id="${escapeHtml(m.id)}" title="Editar" aria-label="Editar material"><i class="fas fa-edit"></i></button>
                        <button type="button" class="btn-icon" data-acao="excluir-material" data-id="${escapeHtml(m.id)}" title="Excluir" aria-label="Excluir material"><i class="fas fa-trash-alt"></i></button>
                    </td>
                </tr>`).join('')
                : '<tr><td colspan="4">Nenhum material</td></tr>';
        }

        const selectUso = DomUtils.get('uso-material-id');
        if (selectUso) {
            const valorAtual = selectUso.value;
            selectUso.innerHTML = '<option value="">Selecione um material</option>' + materiais
                .filter((m) => m.quantidade > 0)
                .map((m) => `<option value="${escapeHtml(m.id)}" data-custo="${escapeHtml(m.valor_unitario)}">${escapeHtml(m.nome)} (${Number(m.quantidade)} un.) - Custo un: ${MoneyUtils.format(m.valor_unitario)}</option>`)
                .join('');
            if (valorAtual) selectUso.value = valorAtual;
        }

        // Popula também o filtro do histórico de usos
        const selectFiltro = DomUtils.get('filtro-uso-material');
        if (selectFiltro) {
            const filtroAtual = selectFiltro.value;
            selectFiltro.innerHTML = '<option value="">Todos os materiais</option>' + materiais
                .map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.nome)}</option>`)
                .join('');
            if (filtroAtual) selectFiltro.value = filtroAtual;
        }
    },
    renderUsosMateriais(usos) {
        const tbody = DomUtils.get('usos-materiais-tbody');
        if (!tbody) return;
        if (!usos || usos.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6">Nenhum uso registrado</td></tr>';
            return;
        }
        tbody.innerHTML = usos.map((u) => {
            const custoTotal = MoneyUtils.parse(u.material?.valor_unitario) * (Number(u.quantidade) || 0);
            const obs = escapeHtml(u.observacao);
            return `<tr>
                <td>${DateUtils.formatDateTime(u.data)}</td>
                <td>${escapeHtml(u.material?.nome || '?')}</td>
                <td>${Number(u.quantidade) || 0}</td>
                <td class="valor">${MoneyUtils.format(custoTotal)}</td>
                <td class="td-truncate" title="${obs}">${obs || '-'}</td>
                <td class="actions-cell">
                    <button type="button" class="btn-icon" data-acao="editar-uso-material" data-id="${escapeHtml(u.id)}" title="Editar uso" aria-label="Editar uso"><i class="fas fa-edit"></i></button>
                    <button type="button" class="btn-icon" data-acao="excluir-uso-material" data-id="${escapeHtml(u.id)}" title="Excluir uso" aria-label="Excluir uso"><i class="fas fa-trash-alt"></i></button>
                </td>
            </tr>`;
        }).join('');
    }
};

// ==================== DASHBOARD ====================
async function atualizarDashboard() {
    await Promise.all([
        DataService.loadAllServicos(),
        DataService.loadAllCaixa()
    ]);
    const proximos = await DataService.loadProximosAgendamentos(5);

    const saldoAtual = AppState.todoCaixa.length > 0 ? MoneyUtils.parse(AppState.todoCaixa[0].saldo_final) : 0;
    const totalSaidas = AppState.todoCaixa.reduce((s, i) => s + MoneyUtils.parse(i.saidas), 0);
    const servicosRealizados = AppState.todosServicos.length;
    const faturamentoBruto = AppState.todosServicos.reduce((s, sv) => s + MoneyUtils.parse(sv.valor_total), 0);
    const parteEstudio = AppState.todosServicos.reduce((s, sv) => {
        const valor = MoneyUtils.parse(sv.valor_total);
        const perc = sv.tatuador_nome === 'Thalia' ? Number(sv.porcentagem_estudio ?? AppState.config.repasseEstudio) : 100;
        return s + (sv.tatuador_nome === 'Thalia' ? valor * (perc / 100) : valor);
    }, 0);
    const repasseThalia = AppState.todosServicos.reduce((s, sv) => {
        if (sv.tatuador_nome !== 'Thalia') return s;
        const valor = MoneyUtils.parse(sv.valor_total);
        const perc = Number(sv.porcentagem_estudio ?? AppState.config.repasseEstudio);
        return s + valor * (1 - perc / 100);
    }, 0);

    DomUtils.setText('saldo-atual', MoneyUtils.format(saldoAtual));
    DomUtils.setText('faturamento-bruto', MoneyUtils.format(faturamentoBruto));
    DomUtils.setText('parte-estudio', MoneyUtils.format(parteEstudio));
    DomUtils.setText('repasse-thalia', MoneyUtils.format(repasseThalia));
    DomUtils.setText('total-saidas', MoneyUtils.format(totalSaidas));
    DomUtils.setText('servicos-realizados', String(servicosRealizados));

    const recentes = AppState.todosServicos.slice(0, 5);
    DomUtils.setHtml(
        'servicos-recentes',
        recentes.length
            ? `<ul>${recentes.map((s) => `<li>${DateUtils.formatDate(s.data)} - ${escapeHtml(s.cliente)}: <strong>${MoneyUtils.format(s.valor_total)}</strong></li>`).join('')}</ul>`
            : '<p class="text-muted-sm">Nenhum serviço registrado</p>'
    );

    DomUtils.setHtml(
        'proximos-agendamentos',
        proximos.length
            ? `<ul>${proximos.map((a) => `<li>${DateUtils.formatDateTime(a.data_hora)} - ${escapeHtml(a.cliente)} (${escapeHtml(a.tatuador_nome)})</li>`).join('')}</ul>`
            : '<p class="text-muted-sm">Nenhum agendamento futuro</p>'
    );

    if (typeof Chart === 'undefined') return;

    const canvasFaturamento = DomUtils.get('chart-faturamento');
    if (canvasFaturamento) {
        const ctx = canvasFaturamento.getContext('2d');
        const meses = [];
        const valores = [];
        const hoje = new Date();
        for (let i = 5; i >= 0; i--) {
            const d = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
            meses.push(d.toLocaleDateString('pt-BR', { month: 'short' }));
            const soma = AppState.todosServicos
                .filter((s) => {
                    if (!s.data || typeof s.data !== 'string') return false;
                    const parts = s.data.split('-');
                    if (parts.length < 2) return false;
                    return Number(parts[1]) - 1 === d.getMonth() && Number(parts[0]) === d.getFullYear();
                })
                .reduce((acc, sv) => acc + MoneyUtils.parse(sv.valor_total), 0);
            valores.push(soma);
        }
        if (!AppState.chartFaturamento) {
            AppState.chartFaturamento = new Chart(ctx, {
                type: 'bar',
                data: {
                    labels: meses,
                    datasets: [{
                        label: 'Faturamento Bruto',
                        data: valores,
                        backgroundColor: '#A0A0A0',
                        borderRadius: 6
                    }]
                },
                options: {
                    responsive: true,
                    plugins: { legend: { labels: { color: '#B0B0B0' } } },
                    scales: {
                        y: { beginAtZero: true, ticks: { color: '#808080' }, grid: { color: '#1F1F1F' } },
                        x: { ticks: { color: '#B0B0B0' }, grid: { display: false } }
                    }
                }
            });
        } else {
            AppState.chartFaturamento.data.labels = meses;
            AppState.chartFaturamento.data.datasets[0].data = valores;
            AppState.chartFaturamento.update();
        }
    }

    const canvasTipos = DomUtils.get('chart-tipos');
    if (canvasTipos) {
        const ctx = canvasTipos.getContext('2d');
        const tatuagens = AppState.todosServicos.filter((s) => s.tipo === 'Tatuagem').length;
        const piercingsServ = AppState.todosServicos.filter((s) => s.tipo === 'Piercing').length;
        if (!AppState.chartTipos) {
            AppState.chartTipos = new Chart(ctx, {
                type: 'doughnut',
                data: {
                    labels: ['Tatuagens', 'Piercings'],
                    datasets: [{ data: [tatuagens, piercingsServ], backgroundColor: ['#E0E0E0', '#5A5A5A'], borderColor: '#0C0C0C', borderWidth: 2 }]
                },
                options: {
                    responsive: true,
                    plugins: { legend: { labels: { color: '#B0B0B0' } } }
                }
            });
        } else {
            AppState.chartTipos.data.datasets[0].data = [tatuagens, piercingsServ];
            AppState.chartTipos.update();
        }
    }
}

// ==================== RELATÓRIOS ====================
async function carregarRelatorios() {
    await Promise.all([
        DataService.loadAllServicos(),
        DataService.loadAllCaixa()
    ]);

    const faturamentoPorTatuador = {};
    AppState.todosServicos.forEach((s) => {
        const nome = s.tatuador_nome || 'Não informado';
        faturamentoPorTatuador[nome] = (faturamentoPorTatuador[nome] || 0) + MoneyUtils.parse(s.valor_total);
    });
    DomUtils.setHtml(
        'faturamento-tatuador',
        Object.entries(faturamentoPorTatuador)
            .map(([nome, valor]) => `<div><strong>${escapeHtml(nome)}:</strong> ${MoneyUtils.format(valor)}</div>`)
            .join('') || 'Sem dados'
    );

    const totalRepThalia = AppState.todosServicos.reduce((s, sv) => {
        if (sv.tatuador_nome !== 'Thalia') return s;
        const valor = MoneyUtils.parse(sv.valor_total);
        const perc = Number(sv.porcentagem_estudio ?? AppState.config.repasseEstudio);
        return s + valor * (1 - perc / 100);
    }, 0);
    DomUtils.setHtml('relatorio-repasse', `<strong>Total a repassar:</strong> ${MoneyUtils.format(totalRepThalia)}`);

    const parteEstudio = AppState.todosServicos.reduce((s, sv) => {
        const valor = MoneyUtils.parse(sv.valor_total);
        const perc = sv.tatuador_nome === 'Thalia' ? Number(sv.porcentagem_estudio ?? AppState.config.repasseEstudio) : 100;
        return s + (sv.tatuador_nome === 'Thalia' ? valor * (perc / 100) : valor);
    }, 0);
    const totalSaidas = AppState.todoCaixa.reduce((s, c) => s + MoneyUtils.parse(c.saidas), 0);
    DomUtils.setHtml('relatorio-lucro-liquido', `<strong>${MoneyUtils.format(parteEstudio - totalSaidas)}</strong>`);

    const diasPorMes = {};
    AppState.todosServicos.forEach((servico) => {
        if (servico.data) {
            const mes = String(servico.data).substring(0, 7);
            if (!diasPorMes[mes]) diasPorMes[mes] = new Set();
            diasPorMes[mes].add(servico.data);
        }
    });
    const mesesOrdenados = Object.keys(diasPorMes).sort().reverse();
    const listaDias = mesesOrdenados.map((mes) => {
        const [ano, mesNum] = mes.split('-');
        const nomeMes = new Date(Number(ano), Number(mesNum) - 1, 1).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
        return `<li><strong>${escapeHtml(nomeMes)}</strong>: ${diasPorMes[mes].size} dia(s)</li>`;
    }).join('');

    const containerDias = DomUtils.get('dias-trabalhados-container');
    if (containerDias) {
        containerDias.innerHTML = `<div class="resumo-box">
            <h3><i class="fas fa-calendar-check"></i> Dias trabalhados por mês</h3>
            ${listaDias ? `<ul class="dias-list">${listaDias}</ul>` : '<p class="text-muted-sm">Sem registros ainda.</p>'}
        </div>`;
    }
}

// ==================== FUNÇÕES AUXILIARES DO CAIXA ====================
async function obterUltimoCaixa() {
    const { data, error } = await supabaseClient
        .from('caixa')
        .select('data, id, saldo_final')
        .order('data', { ascending: false })
        .order('id', { ascending: false })
        .limit(1);
    if (error) throw error;
    return data?.length ? data[0] : null;
}

async function recalcularTodosSaldosCaixa(silencioso = false) {
    const { data: lancamentos, error } = await supabaseClient
        .from('caixa')
        .select('id, data, entradas, saidas, saldo_inicial, saldo_final')
        .order('data', { ascending: true })
        .order('id', { ascending: true });
    if (error) throw error;

    let saldoAcumulado = 0;
    let ajustados = 0;

    for (const item of lancamentos || []) {
        const entradas = MoneyUtils.parse(item.entradas);
        const saidas = MoneyUtils.parse(item.saidas);
        const novoInicial = MoneyUtils.round(saldoAcumulado);
        const novoFinal = MoneyUtils.round(novoInicial + entradas - saidas);
        saldoAcumulado = novoFinal;

        const mudouInicial = Math.abs(MoneyUtils.parse(item.saldo_inicial) - novoInicial) > 0.005;
        const mudouFinal = Math.abs(MoneyUtils.parse(item.saldo_final) - novoFinal) > 0.005;

        if (mudouInicial || mudouFinal) {
            const { error: updErr } = await supabaseClient
                .from('caixa')
                .update({ saldo_inicial: novoInicial, saldo_final: novoFinal })
                .eq('id', item.id);
            if (updErr) throw updErr;
            ajustados += 1;
        }
    }

    if (!silencioso) {
        if (ajustados > 0) {
            AlertUtils.show(`Saldos recalculados! ${ajustados} lançamento(s) atualizado(s).`, 'success');
        } else {
            AlertUtils.show('Todos os saldos já estavam corretos.', 'info');
        }
    }
    return ajustados;
}

async function registrarEntradaCaixa(data, valor, descricao) {
    const valorNum = MoneyUtils.round(valor);
    if (valorNum <= 0) return;
    const ultimo = await obterUltimoCaixa();
    const saldoInicial = ultimo ? MoneyUtils.parse(ultimo.saldo_final) : 0;
    const { error } = await supabaseClient.from('caixa').insert([{
        data,
        saldo_inicial: saldoInicial,
        entradas: valorNum,
        saidas: 0,
        saldo_final: MoneyUtils.round(saldoInicial + valorNum),
        descricao
    }]);
    if (error) throw error;
    if (ultimo && data < ultimo.data) {
        await recalcularTodosSaldosCaixa(true);
    }
    await DataService.loadCaixa(AppState.paginacao.caixa.pagina, 10, DomUtils.getValue('search-caixa').trim());
    AlertUtils.show(`Entrada registrada: ${MoneyUtils.format(valorNum)}`, 'success');
}

async function registrarSaidaCaixa(data, valor, descricao) {
    const valorNum = MoneyUtils.round(valor);
    if (valorNum <= 0) return;
    const ultimo = await obterUltimoCaixa();
    const saldoInicial = ultimo ? MoneyUtils.parse(ultimo.saldo_final) : 0;
    const { error } = await supabaseClient.from('caixa').insert([{
        data,
        saldo_inicial: saldoInicial,
        entradas: 0,
        saidas: valorNum,
        saldo_final: MoneyUtils.round(saldoInicial - valorNum),
        descricao
    }]);
    if (error) throw error;
    if (ultimo && data < ultimo.data) {
        await recalcularTodosSaldosCaixa(true);
    }
    await DataService.loadCaixa(AppState.paginacao.caixa.pagina, 10, DomUtils.getValue('search-caixa').trim());
    AlertUtils.show(`Saída registrada: ${MoneyUtils.format(valorNum)}`, 'success');
}

// ==================== GERAÇÃO DE PDFs ====================
async function buscarConfigStudio() {
    const { data: studio } = await supabaseClient
        .from('studio_config')
        .select('nome, endereco, instagram, whatsapp')
        .eq('id', 1)
        .maybeSingle();
    return {
        nomeStudio: studio?.nome || 'DARK013TATTOO',
        endereco: studio?.endereco || '',
        instagram: studio?.instagram || '',
        whatsapp: studio?.whatsapp || ''
    };
}

async function exportarElementoParaPDF(element, filename) {
    document.body.appendChild(element);
    try {
        await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 60)));
        const canvas = await html2canvas(element, {
            scale: 2,
            backgroundColor: '#FFFFFF',
            logging: false,
            useCORS: true
        });
        const imgData = canvas.toDataURL('image/png');
        const jsPDF = window.jspdf.jsPDF || window.jspdf;
        const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
        const imgWidth = 190;
        const pageHeight = pdf.internal.pageSize.getHeight();
        const imgHeight = (canvas.height * imgWidth) / canvas.width;
        const yPosition = (pageHeight - imgHeight) / 2;
        pdf.addImage(imgData, 'PNG', 10, Math.max(10, yPosition), imgWidth, imgHeight);
        pdf.save(filename);
    } finally {
        if (element && element.parentNode) document.body.removeChild(element);
    }
}

async function gerarComprovanteServicoPDF(servico) {
    if (!servico) return;
    try {
        LoadingUtils.show('Gerando comprovante do serviço...');
        if (typeof html2canvas === 'undefined') throw new Error('html2canvas não carregada.');
        if (typeof window.jspdf === 'undefined') throw new Error('jsPDF não carregado.');

        const { nomeStudio, endereco, instagram, whatsapp } = await buscarConfigStudio();
        const valorTotal = MoneyUtils.parse(servico.valor_total);
        const isThalia = servico.tatuador_nome === 'Thalia';
        const percentualEstudio = isThalia ? Number(servico.porcentagem_estudio ?? AppState.config.repasseEstudio) : 100;
        const estudoValor = isThalia ? valorTotal * (percentualEstudio / 100) : valorTotal;
        const repasseValor = isThalia ? valorTotal - estudoValor : 0;

        const dataFormatada = DateUtils.formatDate(servico.data);
        const protocolo = `SRV-${escapeHtml(servico.id)}-${Date.now()}`;
        const pag1 = servico.forma_pagamento_1 || '';
        const pag2 = servico.forma_pagamento_2 || '';
        const pagamentoStr = pag2 ? `${pag1} + ${pag2}` : (pag1 || '-');

        const element = document.createElement('div');
        element.style.cssText = 'background-color:#FFFFFF;color:#000000;font-family:Inter,sans-serif;padding:30px;border-radius:20px;max-width:600px;margin:0 auto;border:1px solid #CCCCCC;position:absolute;left:-9999px;top:0;';
        element.innerHTML = `
            <div style="text-align:center;margin-bottom:25px;">
                <h1 style="color:#000000;margin:0;font-size:28px;">${escapeHtml(nomeStudio)}</h1>
                ${endereco ? `<p style="color:#333333;margin:5px 0 0;font-size:14px;">${escapeHtml(endereco)}</p>` : ''}
                ${instagram ? `<p style="color:#333333;margin:2px 0 0;font-size:14px;">${escapeHtml(instagram)}</p>` : ''}
                ${whatsapp ? `<p style="color:#333333;margin:2px 0 0;font-size:14px;">WhatsApp: ${escapeHtml(whatsapp)}</p>` : ''}
                <p style="color:#555555;margin:15px 0 0;font-size:16px;">COMPROVANTE DE SERVIÇO</p>
            </div>
            <div style="border-top:1px solid #CCCCCC;padding:15px 0;">
                <p><strong>Protocolo:</strong> ${protocolo}</p>
                <p><strong>Data do serviço:</strong> ${escapeHtml(dataFormatada)}</p>
                <p><strong>Cliente:</strong> ${escapeHtml(servico.cliente)}</p>
                <p><strong>Tatuador(a):</strong> ${escapeHtml(servico.tatuador_nome)}</p>
                <p><strong>Tipo:</strong> ${escapeHtml(servico.tipo)}</p>
                ${servico.descricao ? `<p><strong>Descrição:</strong> ${escapeHtml(servico.descricao)}</p>` : ''}
                <p><strong>Valor total:</strong> ${MoneyUtils.format(valorTotal)}</p>
                <p><strong>Forma(s) de pagamento:</strong> ${escapeHtml(pagamentoStr)}</p>
                ${pag2 ? `<p><strong>Detalhamento:</strong> ${escapeHtml(pag1)} ${MoneyUtils.format(servico.valor_pagamento_1)} + ${escapeHtml(pag2)} ${MoneyUtils.format(servico.valor_pagamento_2)}</p>` : ''}
                ${isThalia ? `
                    <div style="background:#F4F4F4;padding:10px;border-radius:12px;margin-top:12px;">
                        <p><strong>Parte do estúdio (${percentualEstudio}%):</strong> ${MoneyUtils.format(estudoValor)}</p>
                        <p><strong>Repasse para Thalia (${100 - percentualEstudio}%):</strong> ${MoneyUtils.format(repasseValor)}</p>
                    </div>
                ` : ''}
            </div>
            <div style="border-top:1px solid #CCCCCC;margin-top:15px;padding-top:15px;text-align:center;font-size:12px;color:#666666;">
                <p>Este documento serve como recibo de prestação de serviço.</p>
                <p>${escapeHtml(nomeStudio)} - Gestão Profissional</p>
            </div>`;

        const nomeCliente = String(servico.cliente || 'cliente').replace(/[^a-zA-Z0-9_-]/g, '_') || 'cliente';
        const dataArquivo = dataFormatada.replace(/\//g, '-');
        await exportarElementoParaPDF(element, `comprovante_servico_${nomeCliente}_${dataArquivo}.pdf`);
        AlertUtils.show('Comprovante de serviço gerado com sucesso!', 'success');
    } catch (error) {
        ErrorHandler.handle('gerar PDF serviço', error);
    } finally {
        LoadingUtils.hide();
    }
}

async function gerarComprovanteAgendamentoPDF(dados) {
    if (!dados) return;
    try {
        LoadingUtils.show('Gerando comprovante PDF...');
        if (typeof html2canvas === 'undefined') throw new Error('Biblioteca html2canvas não carregada.');
        if (typeof window.jspdf === 'undefined') throw new Error('Biblioteca jsPDF não carregada.');

        const { nomeStudio, endereco, instagram, whatsapp } = await buscarConfigStudio();
        const dataHora = dados.data_hora instanceof Date ? dados.data_hora : new Date(dados.data_hora);
        const dataFormatada = isNaN(dataHora.getTime()) ? '-' : dataHora.toLocaleDateString('pt-BR');
        const horaFormatada = isNaN(dataHora.getTime()) ? '-' : dataHora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        const protocolo = `DARK-${Date.now()}-${Math.floor(Math.random() * 10000)}`;
        const clienteNome = dados.cliente || 'Cliente';
        const textoReagendamento = dados.reagendado ? '<p style="color:#B45309;font-weight:bold;margin-top:10px;">REAGENDAMENTO</p>' : '';

        const element = document.createElement('div');
        element.style.cssText = 'background-color:#FFFFFF;color:#000000;font-family:Inter,sans-serif;padding:30px;border-radius:20px;max-width:600px;margin:0 auto;border:1px solid #CCCCCC;position:absolute;left:-9999px;top:0;';
        element.innerHTML = `
            <div style="text-align:center;margin-bottom:25px;">
                <h1 style="color:#000000;margin:0;font-size:28px;">${escapeHtml(nomeStudio)}</h1>
                ${endereco ? `<p style="color:#333333;margin:5px 0 0;font-size:14px;">${escapeHtml(endereco)}</p>` : ''}
                ${instagram ? `<p style="color:#333333;margin:2px 0 0;font-size:14px;">${escapeHtml(instagram)}</p>` : ''}
                ${whatsapp ? `<p style="color:#333333;margin:2px 0 0;font-size:14px;">WhatsApp: ${escapeHtml(whatsapp)}</p>` : ''}
                <p style="color:#555555;margin:15px 0 0;font-size:16px;">Comprovante de Agendamento</p>
                ${textoReagendamento}
            </div>
            <div style="border-top:1px solid #CCCCCC;padding:15px 0;">
                <p><strong>Protocolo:</strong> ${escapeHtml(protocolo)}</p>
                <p><strong>Data:</strong> ${escapeHtml(dataFormatada)} às ${escapeHtml(horaFormatada)}</p>
                <p><strong>Cliente:</strong> ${escapeHtml(clienteNome)}</p>
                <p><strong>Tatuador(a):</strong> ${escapeHtml(dados.tatuador_nome || 'N/A')}</p>
                <p><strong>Tipo:</strong> ${escapeHtml(dados.tipo_servico || 'N/A')}</p>
                <p><strong>Status:</strong> ${escapeHtml(dados.status || 'N/A')}</p>
                ${dados.observacoes ? `<p><strong>Obs:</strong> ${escapeHtml(dados.observacoes)}</p>` : ''}
            </div>
            <div style="border-top:1px solid #CCCCCC;margin-top:15px;padding-top:15px;text-align:center;font-size:12px;color:#666666;">
                <p>Em caso de cancelamento ou reagendamento, avisar com 24h de antecedência.</p>
                <p>${escapeHtml(nomeStudio)} - Gestão Profissional</p>
            </div>`;

        const safeFilename = String(clienteNome).replace(/[^a-zA-Z0-9_-]/g, '_') || 'cliente';
        const dataFile = dataFormatada.replace(/\//g, '-');
        await exportarElementoParaPDF(element, `comprovante_${safeFilename}_${dataFile}.pdf`);
        AlertUtils.show('Comprovante PDF gerado com sucesso!', 'success');
    } catch (error) {
        ErrorHandler.handle('gerar PDF', error);
    } finally {
        LoadingUtils.hide();
    }
}

// ==================== MÓDULO CAIXA ====================
const CaixaModule = {
    abrirModal: async () => {
        DomUtils.clearForm('form-caixa');
        DomUtils.setValue('caixa-id', '');
        DomUtils.setValue('caixa-data', DateUtils.nowDate());
        DomUtils.setValue('caixa-entradas', '0');
        DomUtils.setValue('caixa-saidas', '0');
        DomUtils.setValue('caixa-quantidade', '');
        DomUtils.setValue('caixa-unidade', '');
        DomUtils.setReadOnly('caixa-data', false);
        DomUtils.setReadOnly('caixa-entradas', false);
        DomUtils.setReadOnly('caixa-saidas', false);
        DomUtils.setReadOnly('caixa-saldo-inicial', true);
        const aviso = DomUtils.get('caixa-edicao-aviso');
        if (aviso) aviso.remove();
        try {
            const ultimo = await obterUltimoCaixa();
            DomUtils.setValue('caixa-saldo-inicial', ultimo ? MoneyUtils.parse(ultimo.saldo_final) : 0);
        } catch (e) {
            ErrorHandler.handle('obter saldo inicial', e);
        }
        DomUtils.setDisplay('modal-caixa', 'block');
    },
    salvar: async () => {
        const id = DomUtils.getValue('caixa-id');
        const data = DomUtils.getValue('caixa-data');
        const entradas = MoneyUtils.round(DomUtils.getValue('caixa-entradas'));
        const saidas = MoneyUtils.round(DomUtils.getValue('caixa-saidas'));
        const descricao = DomUtils.getValue('caixa-descricao').trim();
        const qtdRaw = DomUtils.getValue('caixa-quantidade');
        const quantidade = qtdRaw !== '' ? parseFloat(qtdRaw) : null;
        const unidade = DomUtils.getValue('caixa-unidade') || null;

        if (!data) { AlertUtils.show('Data é obrigatória.', 'error'); return; }
        if (!id && entradas <= 0 && saidas <= 0) {
            AlertUtils.show('Informe um valor de entrada ou saída maior que zero.', 'error');
            return;
        }
        if (entradas < 0 || saidas < 0) {
            AlertUtils.show('Valores não podem ser negativos.', 'error');
            return;
        }

        try {
            LoadingUtils.show('Salvando...');
            if (id) {
                let registroOriginal = AppState.caixa.find((c) => String(c.id) === String(id));
                if (!registroOriginal) {
                    const { data: fetched, error } = await supabaseClient.from('caixa').select('*').eq('id', id).single();
                    if (error || !fetched) throw new Error('Registro não encontrado.');
                    registroOriginal = fetched;
                }
                await DataService.saveRecord('caixa', {
                    descricao,
                    quantidade,
                    unidade
                }, id);
            } else {
                const ultimo = await obterUltimoCaixa();
                const saldoInicial = ultimo ? MoneyUtils.parse(ultimo.saldo_final) : 0;
                const saldoFinal = MoneyUtils.round(saldoInicial + entradas - saidas);
                await DataService.saveRecord('caixa', {
                    data,
                    saldo_inicial: saldoInicial,
                    entradas,
                    saidas,
                    saldo_final: saldoFinal,
                    descricao,
                    quantidade,
                    unidade
                }, null);
                if (ultimo && data < ultimo.data) {
                    await recalcularTodosSaldosCaixa(true);
                }
            }
            fecharModal('modal-caixa');
            await DataService.loadCaixa(AppState.paginacao.caixa.pagina, 10, DomUtils.getValue('search-caixa').trim());
            await atualizarDashboard();
            AlertUtils.show(id ? 'Descrição atualizada!' : 'Lançamento salvo!', 'success');
        } catch (e) {
            ErrorHandler.handle('salvar caixa', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editar: async (id) => {
        let item = AppState.caixa.find((c) => String(c.id) === String(id));
        if (!item) {
            const { data, error } = await supabaseClient.from('caixa').select('*').eq('id', id).single();
            if (error || !data) { AlertUtils.show('Lançamento não encontrado.', 'error'); return; }
            item = data;
        }
        DomUtils.clearForm('form-caixa');
        DomUtils.setValue('caixa-id', item.id);
        DomUtils.setValue('caixa-data', item.data);
        DomUtils.setValue('caixa-saldo-inicial', item.saldo_inicial);
        DomUtils.setValue('caixa-entradas', item.entradas);
        DomUtils.setValue('caixa-saidas', item.saidas);
        DomUtils.setValue('caixa-descricao', item.descricao || '');
        DomUtils.setValue('caixa-quantidade', item.quantidade ?? '');
        DomUtils.setValue('caixa-unidade', item.unidade || '');
        DomUtils.setReadOnly('caixa-data', true);
        DomUtils.setReadOnly('caixa-entradas', true);
        DomUtils.setReadOnly('caixa-saidas', true);
        DomUtils.setReadOnly('caixa-saldo-inicial', true);

        const scrollable = DomUtils.get('form-caixa')?.querySelector('.form-scrollable');
        let aviso = DomUtils.get('caixa-edicao-aviso');
        if (!aviso && scrollable) {
            aviso = document.createElement('div');
            aviso.id = 'caixa-edicao-aviso';
            aviso.className = 'info-banner';
            aviso.innerHTML = '<i class="fas fa-info-circle"></i> Apenas <strong>descrição, quantidade e unidade</strong> podem ser editadas. Alterações de valor/data exigem lançamento de ajuste.';
            scrollable.insertBefore(aviso, scrollable.firstChild);
        }
        DomUtils.setDisplay('modal-caixa', 'block');
    },
    excluir: async (id) => {
        if (!await ConfirmModal.show('Excluir este lançamento? Os saldos seguintes serão recalculados automaticamente.')) return;
        try {
            LoadingUtils.show('Excluindo e recalculando saldos...');
            await DataService.deleteRecord('caixa', id);
            await recalcularTodosSaldosCaixa(true);
            await DataService.loadCaixa(1, 10, DomUtils.getValue('search-caixa').trim());
            await atualizarDashboard();
            AlertUtils.show('Lançamento excluído e saldos recalculados.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir caixa', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    recalcularSaldos: async () => {
        if (!await ConfirmModal.show('Recalcular saldo inicial e final de todos os lançamentos em ordem cronológica?')) return;
        try {
            LoadingUtils.show('Recalculando saldos...');
            await recalcularTodosSaldosCaixa(false);
            await DataService.loadCaixa(AppState.paginacao.caixa.pagina, 10, DomUtils.getValue('search-caixa').trim());
            await atualizarDashboard();
        } catch (e) {
            ErrorHandler.handle('recalcular saldos', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    filtrar: () => DataService.loadCaixa(1, 10, DomUtils.getValue('search-caixa').trim()),
    aplicarFiltroPeriodo: () => {
        AppState.filtrosCaixa.dataInicio = DomUtils.getValue('filtro-caixa-inicio');
        AppState.filtrosCaixa.dataFim = DomUtils.getValue('filtro-caixa-fim');
        DataService.loadCaixa(1, 10, DomUtils.getValue('search-caixa').trim());
    },
    limparFiltros: () => {
        AppState.filtrosCaixa.dataInicio = '';
        AppState.filtrosCaixa.dataFim = '';
        DomUtils.setValue('filtro-caixa-inicio', '');
        DomUtils.setValue('filtro-caixa-fim', '');
        DomUtils.setValue('search-caixa', '');
        DataService.loadCaixa(1, 10, '');
    }
};

// ==================== MÓDULO SERVIÇOS ====================
let pendingAgendaId = null;

async function encontrarLancamentoServico(servicoOriginal) {
    const descricaoPadrao = `Serviço #${servicoOriginal.id}: ${servicoOriginal.cliente} - ${servicoOriginal.tipo} (${servicoOriginal.tatuador_nome})`;
    const { data, error } = await supabaseClient
        .from('caixa')
        .select('*')
        .eq('data', servicoOriginal.data)
        .eq('descricao', descricaoPadrao)
        .eq('entradas', MoneyUtils.parse(servicoOriginal.valor_total));
    if (error) {
        console.warn('Erro ao buscar lançamento no caixa:', error);
        return null;
    }
    return data?.[0] || null;
}

const ServicosModule = {
    abrirModal: () => {
        DomUtils.clearForm('form-servico');
        DomUtils.setValue('servico-id', '');
        DomUtils.setValue('servico-data', DateUtils.nowDate());
        DomUtils.setValue('servico-valor1', '0');
        DomUtils.setValue('servico-valor2', '0');
        DomUtils.setValue('servico-pagamento2', '');
        ServicosModule.calcularTotal();
        DomUtils.setDisplay('modal-servico', 'block');
    },
    calcularTotal: () => {
        const v1 = MoneyUtils.parse(DomUtils.getValue('servico-valor1'));
        const pag2 = DomUtils.getValue('servico-pagamento2');
        const v2 = pag2 ? MoneyUtils.parse(DomUtils.getValue('servico-valor2')) : 0;
        const total = MoneyUtils.round(v1 + v2);
        DomUtils.setValue('servico-valor', total.toFixed(2));
        ServicosModule.calcularRepasse();
    },
    calcularRepasse: () => {
        const valor = MoneyUtils.parse(DomUtils.getValue('servico-valor'));
        const tatuador = DomUtils.getValue('servico-tatuador');
        const isThalia = tatuador === 'Thalia';
        const percEstudio = isThalia ? (Number(AppState.config.repasseEstudio) / 100) : 1;
        const estudio = isThalia ? valor * percEstudio : valor;
        const repasse = isThalia ? valor * (1 - percEstudio) : 0;
        DomUtils.setText('valor-estudio', MoneyUtils.format(estudio));
        DomUtils.setText('valor-repasse', MoneyUtils.format(repasse));
        DomUtils.setText('repasse-percent-label', isThalia ? String(AppState.config.repasseEstudio) : '100');
        const note = DomUtils.get('repasse-thalia-note');
        if (note) note.style.display = isThalia ? 'inline' : 'none';
    },
    salvar: async () => {
        const id = DomUtils.getValue('servico-id');
        const tatuador = DomUtils.getValue('servico-tatuador');
        const v1 = MoneyUtils.round(DomUtils.getValue('servico-valor1'));
        const pagamento1 = DomUtils.getValue('servico-pagamento1');
        const pagamento2 = DomUtils.getValue('servico-pagamento2');
        const v2Raw = MoneyUtils.round(DomUtils.getValue('servico-valor2'));

        if (v1 < 0 || v2Raw < 0) {
            AlertUtils.show('Os valores de pagamento não podem ser negativos.', 'error');
            return;
        }
        if (v2Raw > 0 && !pagamento2) {
            AlertUtils.show('Selecione a Forma de pagamento 2 ou zere o segundo valor.', 'error');
            return;
        }
        const v2 = pagamento2 ? v2Raw : 0;
        const valorTotal = MoneyUtils.round(v1 + v2);

        const record = {
            data: DomUtils.getValue('servico-data'),
            cliente: DomUtils.getValue('servico-cliente').trim(),
            tatuador_nome: tatuador,
            tipo: DomUtils.getValue('servico-tipo'),
            descricao: DomUtils.getValue('servico-descricao').trim(),
            valor_total: valorTotal,
            forma_pagamento_1: pagamento1,
            valor_pagamento_1: v1,
            forma_pagamento_2: pagamento2 || null,
            valor_pagamento_2: pagamento2 && v2 > 0 ? v2 : null,
            forma_pagamento: pagamento2 ? `${pagamento1}+${pagamento2}` : pagamento1,
            porcentagem_estudio: tatuador === 'Thalia' ? Number(AppState.config.repasseEstudio) : null
        };

        if (!record.data || !record.cliente || !record.tatuador_nome || !record.tipo) {
            AlertUtils.show('Preencha todos os campos obrigatórios.', 'error');
            return;
        }
        if (valorTotal <= 0) {
            AlertUtils.show('O valor total deve ser maior que zero.', 'error');
            return;
        }

        try {
            LoadingUtils.show(id ? 'Atualizando serviço...' : 'Criando serviço...');
            if (id) {
                const { data: original, error: errOriginal } = await supabaseClient.from('servicos').select('*').eq('id', id).single();
                if (errOriginal) throw errOriginal;
                await DataService.saveRecord('servicos', record, id);

                const valorMudou = Math.abs(MoneyUtils.parse(original.valor_total) - record.valor_total) > 0.005;
                const dataMudou = original.data !== record.data;
                if (valorMudou || dataMudou) {
                    const lancamento = await encontrarLancamentoServico(original);
                    if (lancamento) {
                        const { error: delErr } = await supabaseClient.from('caixa').delete().eq('id', lancamento.id);
                        if (delErr) throw delErr;
                        await registrarEntradaCaixa(
                            record.data,
                            record.valor_total,
                            `Serviço #${id}: ${record.cliente} - ${record.tipo} (${record.tatuador_nome})`
                        );
                        await recalcularTodosSaldosCaixa(true);
                        AlertUtils.show('Serviço atualizado e caixa recalculado.', 'success');
                    } else {
                        AlertUtils.show('Serviço atualizado, mas o lançamento original no caixa não foi encontrado.', 'warning');
                    }
                } else {
                    AlertUtils.show('Serviço atualizado!', 'success');
                }
            } else {
                const { data: novo, error: insertError } = await supabaseClient.from('servicos').insert([record]).select('id').single();
                if (insertError) throw insertError;
                await registrarEntradaCaixa(
                    record.data,
                    record.valor_total,
                    `Serviço #${novo.id}: ${record.cliente} - ${record.tipo} (${record.tatuador_nome})`
                );
                AlertUtils.show('Serviço criado e registrado no caixa!', 'success');
            }

            const agendaParaConcluir = pendingAgendaId;
            fecharModal('modal-servico');

            if (agendaParaConcluir) {
                await DataService.saveRecord('agenda', { status: 'Concluído' }, agendaParaConcluir);
                await DataService.loadAgenda(AppState.paginacao.agenda.pagina);
                AlertUtils.show('Agendamento concluído!', 'success');
            }

            await DataService.loadServicos(AppState.paginacao.servicos.pagina);
            await atualizarDashboard();
        } catch (e) {
            ErrorHandler.handle('salvar serviço', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editar: async (id) => {
        let item = AppState.servicos.find((s) => String(s.id) === String(id));
        if (!item) {
            const { data, error } = await supabaseClient.from('servicos').select('*').eq('id', id).single();
            if (error || !data) { AlertUtils.show('Serviço não encontrado.', 'error'); return; }
            item = data;
        }
        DomUtils.clearForm('form-servico');
        pendingAgendaId = null;
        DomUtils.setValue('servico-id', item.id);
        DomUtils.setValue('servico-data', item.data);
        DomUtils.setValue('servico-cliente', item.cliente);
        DomUtils.setValue('servico-tatuador', item.tatuador_nome);
        DomUtils.setValue('servico-tipo', item.tipo);
        DomUtils.setValue('servico-descricao', item.descricao || '');
        DomUtils.setValue('servico-pagamento1', item.forma_pagamento_1 || 'PIX');
        DomUtils.setValue('servico-valor1', item.valor_pagamento_1 ?? item.valor_total ?? 0);
        DomUtils.setValue('servico-pagamento2', item.forma_pagamento_2 || '');
        DomUtils.setValue('servico-valor2', item.valor_pagamento_2 ?? 0);
        ServicosModule.calcularTotal();
        DomUtils.setDisplay('modal-servico', 'block');
    },
    excluir: async (id) => {
        if (!await ConfirmModal.show('Excluir este serviço? Esta ação não remove o lançamento correspondente no caixa.')) return;
        try {
            LoadingUtils.show('Excluindo...');
            await DataService.deleteRecord('servicos', id);
            await DataService.loadServicos(AppState.paginacao.servicos.pagina);
            await atualizarDashboard();
            AlertUtils.show('Serviço excluído.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir serviço', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    filtrar: () => DataService.loadServicos(1),
    limparFiltros: () => {
        DomUtils.setValue('filtro-tatuador-servico', '');
        DomUtils.setValue('filtro-tipo-servico', '');
        DomUtils.setValue('filtro-pagamento', '');
        DomUtils.setValue('filtro-data-servico', '');
        DomUtils.setValue('search-servicos', '');
        DataService.loadServicos(1);
    }
};

// ==================== MÓDULO AGENDA ====================
const AgendaModule = {
    _isReagendamento: false,
    _agendamentoOriginal: null,
    abrirModal: () => {
        DomUtils.clearForm('form-agenda');
        DomUtils.setValue('agenda-id', '');
        DomUtils.setValue('agenda-data', DateUtils.nowDate());
        AgendaModule._isReagendamento = false;
        AgendaModule._agendamentoOriginal = null;
        DomUtils.setDisplay('modal-agenda', 'block');
    },
    salvar: async () => {
        const id = DomUtils.getValue('agenda-id');
        const dataLocal = DomUtils.getValue('agenda-data');
        const horaLocal = DomUtils.getValue('agenda-horario');
        const cliente = DomUtils.getValue('agenda-cliente').trim();
        if (!dataLocal || !horaLocal || !cliente) {
            AlertUtils.show('Data, horário e cliente são obrigatórios.', 'error');
            return;
        }
        const dataHoraLocal = new Date(`${dataLocal}T${horaLocal}:00`);
        if (isNaN(dataHoraLocal.getTime())) {
            AlertUtils.show('Data/hora inválida.', 'error');
            return;
        }
        const record = {
            data_hora: dataHoraLocal.toISOString(),
            cliente,
            tatuador_nome: DomUtils.getValue('agenda-tatuador'),
            tipo_servico: DomUtils.getValue('agenda-tipo'),
            valor_estimado: 0,
            forma_pagamento: null,
            status: DomUtils.getValue('agenda-status'),
            observacoes: DomUtils.getValue('agenda-obs').trim()
        };
        try {
            LoadingUtils.show('Salvando...');
            const eraReagendamento = AgendaModule._isReagendamento;
            if (eraReagendamento) {
                const agora = new Date();
                const notaReagendamento = `[Reagendado em ${agora.toLocaleDateString('pt-BR')} às ${agora.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}]`;
                record.observacoes = record.observacoes ? `${record.observacoes} ${notaReagendamento}` : notaReagendamento;
                record.status = 'Agendado';
            }
            await DataService.saveRecord('agenda', record, id || null);
            fecharModal('modal-agenda');
            await DataService.loadAgenda(AppState.paginacao.agenda.pagina);
            await atualizarDashboard();
            AlertUtils.show(
                id ? (eraReagendamento ? 'Agendamento reagendado com sucesso!' : 'Agendamento atualizado!') : 'Agendamento salvo!',
                'success'
            );

            await gerarComprovanteAgendamentoPDF({ id, ...record, data_hora: dataHoraLocal, reagendado: eraReagendamento });
            AgendaModule._isReagendamento = false;
            AgendaModule._agendamentoOriginal = null;
        } catch (e) {
            ErrorHandler.handle('salvar agenda', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editar: async (id, isReagendamento = false) => {
        let item = AppState.agenda.find((a) => String(a.id) === String(id));
        if (!item) {
            const { data, error } = await supabaseClient.from('agenda').select('*').eq('id', id).single();
            if (error || !data) { AlertUtils.show('Agendamento não encontrado.', 'error'); return; }
            item = data;
        }
        const dt = new Date(item.data_hora);
        if (isNaN(dt.getTime())) {
            AlertUtils.show('Data do agendamento inválida.', 'error');
            return;
        }
        DomUtils.clearForm('form-agenda');
        AgendaModule._isReagendamento = isReagendamento;
        AgendaModule._agendamentoOriginal = { ...item };
        DomUtils.setValue('agenda-id', item.id);
        DomUtils.setValue('agenda-data', DateUtils.toLocalDateInput(dt));
        DomUtils.setValue('agenda-horario', DateUtils.toLocalTimeInput(dt));
        DomUtils.setValue('agenda-cliente', item.cliente);
        DomUtils.setValue('agenda-tatuador', item.tatuador_nome);
        DomUtils.setValue('agenda-tipo', item.tipo_servico);
        DomUtils.setValue('agenda-status', item.status);
        DomUtils.setValue('agenda-obs', item.observacoes || '');
        DomUtils.setDisplay('modal-agenda', 'block');
    },
    reagendar: (id) => AgendaModule.editar(id, true),
    cancelar: async (id) => {
        if (!await ConfirmModal.show('Deseja realmente cancelar este agendamento?')) return;
        try {
            LoadingUtils.show('Cancelando...');
            await DataService.saveRecord('agenda', { status: 'Cancelado' }, id);
            await DataService.loadAgenda(AppState.paginacao.agenda.pagina);
            await atualizarDashboard();
            AlertUtils.show('Agendamento cancelado.', 'success');
        } catch (e) {
            ErrorHandler.handle('cancelar agenda', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    excluir: async (id) => {
        if (!await ConfirmModal.show('Excluir este agendamento?')) return;
        try {
            LoadingUtils.show('Excluindo...');
            await DataService.deleteRecord('agenda', id);
            await DataService.loadAgenda(AppState.paginacao.agenda.pagina);
            await atualizarDashboard();
            AlertUtils.show('Agendamento excluído.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir agenda', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    realizarServico: async (id) => {
        let item = AppState.agenda.find((a) => String(a.id) === String(id));
        if (!item) {
            const { data } = await supabaseClient.from('agenda').select('*').eq('id', id).single();
            item = data;
        }
        if (!item) { AlertUtils.show('Agendamento não encontrado.', 'error'); return; }

        DomUtils.clearForm('form-servico');
        DomUtils.setValue('servico-id', '');
        DomUtils.setValue('servico-data', DateUtils.toLocalDateInput(item.data_hora) || DateUtils.nowDate());
        DomUtils.setValue('servico-cliente', item.cliente);
        DomUtils.setValue('servico-tatuador', item.tatuador_nome);
        DomUtils.setValue('servico-tipo', item.tipo_servico);
        DomUtils.setValue('servico-descricao', item.observacoes || '');
        DomUtils.setValue('servico-valor1', '0');
        DomUtils.setValue('servico-valor2', '0');
        DomUtils.setValue('servico-pagamento2', '');
        ServicosModule.calcularTotal();
        pendingAgendaId = id;
        DomUtils.setDisplay('modal-servico', 'block');
    },
    filtrar: () => DataService.loadAgenda(1),
    filtrarHoje: () => {
        DomUtils.setValue('filtro-data-agenda', DateUtils.nowDate());
        DataService.loadAgenda(1);
    },
    limparFiltros: () => {
        DomUtils.setValue('filtro-tatuador-agenda', '');
        DomUtils.setValue('filtro-status-agenda', '');
        DomUtils.setValue('filtro-data-agenda', '');
        DataService.loadAgenda(1);
    }
};

// ==================== ANÁLISE DE PIERCING ====================
async function carregarAnalisePiercing() {
    try {
        const { data: vendas, error } = await supabaseClient
            .from('vendas_piercing')
            .select('data, quantidade, valor_total, piercing_id, piercing:piercings_estoque(nome, custo_unitario)')
            .order('data', { ascending: false })
            .limit(1000);
        if (error) throw error;

        if (!vendas || vendas.length === 0) {
            DomUtils.setHtml('piercing-resumo', '<p class="text-muted-sm">Nenhuma venda registrada.</p>');
            if (AppState.piercingChart) {
                AppState.piercingChart.destroy();
                AppState.piercingChart = null;
            }
            return;
        }

        const totalVendas = vendas.reduce((sum, v) => sum + MoneyUtils.parse(v.valor_total), 0);
        const totalCusto = vendas.reduce((sum, v) => sum + (MoneyUtils.parse(v.piercing?.custo_unitario) * (Number(v.quantidade) || 0)), 0);
        const lucro = totalVendas - totalCusto;
        const margem = totalVendas > 0 ? ((lucro / totalVendas) * 100).toFixed(1) : '0.0';
        const vendasPorPiercing = {};
        vendas.forEach((v) => {
            const nome = v.piercing?.nome || 'Desconhecido';
            vendasPorPiercing[nome] = (vendasPorPiercing[nome] || 0) + (Number(v.quantidade) || 0);
        });
        const maisVendido = Object.entries(vendasPorPiercing).sort((a, b) => b[1] - a[1])[0];

        DomUtils.setHtml(
            'piercing-resumo',
            `<div class="analise-card"><div class="analise-card-label">Vendas Totais</div><div class="analise-card-value">${MoneyUtils.format(totalVendas)}</div></div>
             <div class="analise-card"><div class="analise-card-label">Custo Total</div><div class="analise-card-value text-danger">${MoneyUtils.format(totalCusto)}</div></div>
             <div class="analise-card"><div class="analise-card-label">Lucro</div><div class="analise-card-value text-success">${MoneyUtils.format(lucro)}</div><div class="analise-card-sub">Margem ${margem}%</div></div>
             <div class="analise-card"><div class="analise-card-label">Mais Vendido</div><div class="analise-card-value">${escapeHtml(maisVendido ? maisVendido[0] : '-')}</div><div class="analise-card-sub">${maisVendido ? `${maisVendido[1]} un.` : ''}</div></div>`
        );

        if (typeof Chart === 'undefined') return;
        const mesesLabels = [];
        const valoresMensais = [];
        const hoje = new Date();
        for (let i = 5; i >= 0; i--) {
            const data = new Date(hoje.getFullYear(), hoje.getMonth() - i, 1);
            const anoMes = DateUtils.toLocalYearMonth(data);
            mesesLabels.push(data.toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }));
            valoresMensais.push(
                vendas
                    .filter((v) => v.data && String(v.data).startsWith(anoMes))
                    .reduce((sum, v) => sum + MoneyUtils.parse(v.valor_total), 0)
            );
        }
        const canvas = DomUtils.get('chart-piercing-vendas');
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (AppState.piercingChart) AppState.piercingChart.destroy();
        AppState.piercingChart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: mesesLabels,
                datasets: [{ label: 'Vendas (R$)', data: valoresMensais, backgroundColor: '#C0C0C0', borderRadius: 6 }]
            },
            options: {
                responsive: true,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, ticks: { color: '#808080' }, grid: { color: '#1F1F1F' } },
                    x: { ticks: { color: '#B0B0B0' }, grid: { display: false } }
                }
            }
        });
    } catch (e) {
        console.error('Erro ao carregar análise de piercing:', e);
    }
}

// ==================== MÓDULO MATERIAIS ====================
const MateriaisModule = {
    abrirModal: async (id = null) => {
        DomUtils.clearForm('form-material');
        DomUtils.setValue('material-id', '');
        if (id) {
            try {
                const { data, error } = await supabaseClient.from('materiais_estoque').select('*').eq('id', id).single();
                if (error || !data) throw error || new Error('Material não encontrado.');
                DomUtils.setValue('material-id', data.id);
                DomUtils.setValue('material-nome', data.nome);
                DomUtils.setValue('material-qtd', data.quantidade);
                DomUtils.setValue('material-preco', data.valor_unitario);
            } catch (e) {
                ErrorHandler.handle('carregar material', e);
                return;
            }
        }
        DomUtils.setDisplay('modal-material', 'block');
    },
    salvar: async () => {
        const id = DomUtils.getValue('material-id');
        const nome = DomUtils.getValue('material-nome').trim();
        const quantidade = parseInt(DomUtils.getValue('material-qtd'), 10);
        const valor_unitario = MoneyUtils.round(DomUtils.getValue('material-preco'));
        if (!nome) { AlertUtils.show('Nome obrigatório.', 'error'); return; }
        if (valor_unitario <= 0) { AlertUtils.show('Valor unitário deve ser maior que zero.', 'error'); return; }
        if (isNaN(quantidade) || quantidade < 0) { AlertUtils.show('Quantidade não pode ser negativa.', 'error'); return; }

        try {
            LoadingUtils.show('Salvando...');
            let quantidadeAnterior = 0;
            if (id) {
                const { data } = await supabaseClient.from('materiais_estoque').select('quantidade').eq('id', id).single();
                quantidadeAnterior = Number(data?.quantidade) || 0;
            }
            await DataService.saveRecord('materiais_estoque', { nome, quantidade, valor_unitario }, id || null);
            const dataHoje = DateUtils.nowDate();
            if (!id) {
                if (quantidade * valor_unitario > 0) {
                    await registrarSaidaCaixa(dataHoje, quantidade * valor_unitario, `Compra inicial: ${quantidade} un. de ${nome}`);
                }
            } else {
                const diferenca = quantidade - quantidadeAnterior;
                if (diferenca > 0) {
                    await registrarSaidaCaixa(dataHoje, diferenca * valor_unitario, `Adição ao estoque: +${diferenca} un. de ${nome}`);
                } else if (diferenca < 0) {
                    AlertUtils.show(`Estoque reduzido em ${-diferenca} un. sem lançamento financeiro.`, 'info');
                }
            }
            fecharModal('modal-material');
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(1, 10);
            await atualizarDashboard();
            AlertUtils.show('Material salvo!', 'success');
        } catch (e) {
            ErrorHandler.handle('salvar material', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editar: (id) => MateriaisModule.abrirModal(id),
    excluir: async (id) => {
        const { count, error } = await supabaseClient.from('usos_materiais').select('*', { count: 'exact', head: true }).eq('material_id', id);
        if (error) { ErrorHandler.handle('verificar usos do material', error); return; }
        if (count > 0) { AlertUtils.show('Este material possui registros de uso e não pode ser excluído.', 'error'); return; }
        if (!await ConfirmModal.show('Excluir este material?')) return;
        try {
            await DataService.deleteRecord('materiais_estoque', id);
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(1, 10);
            AlertUtils.show('Material excluído.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir material', e);
        }
    },
    registrarUso: async () => {
        const materialId = DomUtils.getValue('uso-material-id');
        const quantidade = parseInt(DomUtils.getValue('uso-qtd'), 10) || 0;
        const observacao = DomUtils.getValue('uso-obs').trim() || null;
        if (!materialId) { AlertUtils.show('Selecione um material.', 'error'); return; }
        if (quantidade <= 0) { AlertUtils.show('Quantidade deve ser maior que zero.', 'error'); return; }

        try {
            LoadingUtils.show('Registrando uso...');
            const { data: material, error: fetchError } = await supabaseClient.from('materiais_estoque').select('*').eq('id', materialId).single();
            if (fetchError || !material) throw new Error('Material não encontrado.');
            if (material.quantidade < quantidade) throw new Error(`Estoque insuficiente. Disponível: ${material.quantidade}.`);
            const novaQuantidade = material.quantidade - quantidade;

            const { error: updErr } = await supabaseClient.from('materiais_estoque').update({ quantidade: novaQuantidade }).eq('id', materialId);
            if (updErr) throw updErr;
            const { error: insErr } = await supabaseClient.from('usos_materiais').insert([{
                material_id: materialId,
                quantidade,
                observacao,
                data: new Date().toISOString()
            }]);
            if (insErr) {
                // Tentativa de reversão simples caso o registro de uso falhe
                await supabaseClient.from('materiais_estoque').update({ quantidade: material.quantidade }).eq('id', materialId);
                throw insErr;
            }
            DomUtils.setValue('uso-qtd', '1');
            DomUtils.setValue('uso-obs', '');
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(AppState.paginacao.usosMateriais.pagina, 10);
            AlertUtils.show(`Uso de ${quantidade} unidade(s) registrado com sucesso.`, 'success');
        } catch (e) {
            ErrorHandler.handle('uso material', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editarUso: async (id) => {
        const uso = AppState.usosMateriais.find((u) => String(u.id) === String(id));
        if (!uso) { AlertUtils.show('Uso não encontrado.', 'error'); return; }

        const modal = document.createElement('div');
        modal.className = 'modal';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.style.display = 'block';
        modal.innerHTML = `<div class="modal-content" style="max-width:460px;">
            <button type="button" class="close" aria-label="Fechar modal">&times;</button>
            <h2><i class="fas fa-edit"></i> Editar Uso</h2>
            <form id="form-editar-uso" class="modal-form">
                <div class="form-scrollable">
                    <div class="form-group">
                        <label for="edit-uso-qtd">Quantidade</label>
                        <input type="number" id="edit-uso-qtd" value="${Number(uso.quantidade) || 1}" step="1" min="1" required>
                    </div>
                    <div class="form-group">
                        <label for="edit-uso-obs">Observação</label>
                        <textarea id="edit-uso-obs" rows="2">${escapeHtml(uso.observacao || '')}</textarea>
                    </div>
                </div>
                <div class="modal-footer">
                    <div class="modal-actions modal-actions-end" style="margin-top:0;">
                        <button type="button" class="btn btn-secondary" id="cancel-edit-uso">Cancelar</button>
                        <button type="submit" class="btn btn-primary">Salvar</button>
                    </div>
                </div>
            </form>
        </div>`;
        document.body.appendChild(modal);

        const onOutsideClick = (e) => { if (e.target === modal) closeModal(); };
        const onKeyDown = (e) => { if (e.key === 'Escape') closeModal(); };
        const closeModal = () => {
            modal.removeEventListener('click', onOutsideClick);
            document.removeEventListener('keydown', onKeyDown);
            modal.remove();
        };

        modal.addEventListener('click', onOutsideClick);
        document.addEventListener('keydown', onKeyDown);
        modal.querySelector('.close').addEventListener('click', closeModal);
        modal.querySelector('#cancel-edit-uso').addEventListener('click', closeModal);

        modal.querySelector('#form-editar-uso').addEventListener('submit', async (e) => {
            e.preventDefault();
            const novaQuantidade = parseInt(modal.querySelector('#edit-uso-qtd').value, 10);
            const novaObs = modal.querySelector('#edit-uso-obs').value.trim() || null;
            if (isNaN(novaQuantidade) || novaQuantidade <= 0) {
                AlertUtils.show('Quantidade inválida.', 'error');
                return;
            }
            try {
                LoadingUtils.show('Atualizando uso...');
                const { data: material, error: fetchErr } = await supabaseClient.from('materiais_estoque').select('*').eq('id', uso.material_id).single();
                if (fetchErr || !material) throw new Error('Material não encontrado.');
                const diferenca = novaQuantidade - uso.quantidade;
                const novaQuantidadeEstoque = material.quantidade - diferenca;
                if (novaQuantidadeEstoque < 0) throw new Error('Estoque ficaria negativo após ajuste.');

                const { error: uErr } = await supabaseClient.from('usos_materiais').update({ quantidade: novaQuantidade, observacao: novaObs }).eq('id', id);
                if (uErr) throw uErr;
                const { error: mErr } = await supabaseClient.from('materiais_estoque').update({ quantidade: novaQuantidadeEstoque }).eq('id', uso.material_id);
                if (mErr) throw mErr;

                await DataService.loadMateriais();
                await DataService.loadUsosMateriais(AppState.paginacao.usosMateriais.pagina, 10);
                AlertUtils.show('Uso atualizado com sucesso.', 'success');
                closeModal();
            } catch (err) {
                ErrorHandler.handle('editar uso material', err);
            } finally {
                LoadingUtils.hide();
            }
        });
    },
    excluirUso: async (id) => {
        if (!await ConfirmModal.show('Excluir este registro de uso? O material será devolvido ao estoque (sem alteração financeira).')) return;
        const uso = AppState.usosMateriais.find((u) => String(u.id) === String(id));
        if (!uso) { AlertUtils.show('Uso não encontrado.', 'error'); return; }
        try {
            LoadingUtils.show('Excluindo uso...');
            const { data: material, error: fetchErr } = await supabaseClient.from('materiais_estoque').select('*').eq('id', uso.material_id).single();
            if (fetchErr || !material) throw new Error('Material não encontrado.');
            const novaQuantidade = material.quantidade + uso.quantidade;
            const { error: mErr } = await supabaseClient.from('materiais_estoque').update({ quantidade: novaQuantidade }).eq('id', uso.material_id);
            if (mErr) throw mErr;
            const { error: dErr } = await supabaseClient.from('usos_materiais').delete().eq('id', id);
            if (dErr) throw dErr;
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(AppState.paginacao.usosMateriais.pagina, 10);
            AlertUtils.show('Uso excluído e estoque ajustado.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir uso material', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    aplicarFiltroUsos: () => {
        AppState.filtrosUsosMateriais.materialId = DomUtils.getValue('filtro-uso-material');
        AppState.filtrosUsosMateriais.dataInicio = DomUtils.getValue('filtro-uso-data-inicio');
        AppState.filtrosUsosMateriais.dataFim = DomUtils.getValue('filtro-uso-data-fim');
        DataService.loadUsosMateriais(1, 10);
    },
    limparFiltrosUsos: () => {
        AppState.filtrosUsosMateriais = { materialId: '', dataInicio: '', dataFim: '' };
        DomUtils.setValue('filtro-uso-material', '');
        DomUtils.setValue('filtro-uso-data-inicio', '');
        DomUtils.setValue('filtro-uso-data-fim', '');
        DataService.loadUsosMateriais(1, 10);
    },
    atualizarCustoUso: () => {
        const select = DomUtils.get('uso-material-id');
        const spanCusto = DomUtils.get('uso-custo-total');
        if (!spanCusto) return;
        const selectedOption = select?.options[select.selectedIndex];
        if (selectedOption && selectedOption.value && selectedOption.dataset.custo) {
            const custoUnitario = MoneyUtils.parse(selectedOption.dataset.custo);
            const quantidade = parseInt(DomUtils.getValue('uso-qtd'), 10) || 0;
            spanCusto.textContent = MoneyUtils.format(custoUnitario * Math.max(0, quantidade));
        } else {
            spanCusto.textContent = MoneyUtils.format(0);
        }
    }
};

// ==================== PIERCING ====================
const PiercingModule = {
    abrirModal: async (id = null) => {
        DomUtils.clearForm('form-piercing');
        DomUtils.setValue('piercing-id', '');
        if (id) {
            try {
                const { data, error } = await supabaseClient.from('piercings_estoque').select('*').eq('id', id).single();
                if (error || !data) throw error || new Error('Piercing não encontrado.');
                DomUtils.setValue('piercing-id', data.id);
                DomUtils.setValue('piercing-nome', data.nome);
                DomUtils.setValue('piercing-qtd', data.quantidade);
                DomUtils.setValue('piercing-preco', data.preco_venda);
                DomUtils.setValue('piercing-custo', data.custo_unitario || 0);
            } catch (e) {
                ErrorHandler.handle('carregar piercing', e);
                return;
            }
        }
        DomUtils.setDisplay('modal-piercing', 'block');
    },
    salvar: async () => {
        const id = DomUtils.getValue('piercing-id');
        const nome = DomUtils.getValue('piercing-nome').trim();
        const quantidade = parseInt(DomUtils.getValue('piercing-qtd'), 10);
        const preco_venda = MoneyUtils.round(DomUtils.getValue('piercing-preco'));
        const custo_unitario = MoneyUtils.round(DomUtils.getValue('piercing-custo'));
        if (!nome) { AlertUtils.show('Nome obrigatório.', 'error'); return; }
        if (isNaN(quantidade) || quantidade < 0) { AlertUtils.show('Quantidade inválida.', 'error'); return; }
        if (!id && custo_unitario <= 0) { AlertUtils.show('Para novo piercing, o Valor de Custo é obrigatório.', 'error'); return; }
        try {
            LoadingUtils.show('Salvando...');
            let quantidadeAnterior = 0;
            if (id) {
                const { data } = await supabaseClient.from('piercings_estoque').select('quantidade').eq('id', id).single();
                quantidadeAnterior = Number(data?.quantidade) || 0;
            }
            await DataService.saveRecord('piercings_estoque', { nome, quantidade, preco_venda, custo_unitario }, id || null);
            const dataHoje = DateUtils.nowDate();
            if (!id) {
                if (quantidade * custo_unitario > 0) {
                    await registrarSaidaCaixa(dataHoje, quantidade * custo_unitario, `Compra: ${quantidade} un. de ${nome}`);
                }
            } else {
                const aumento = quantidade - quantidadeAnterior;
                if (aumento > 0 && aumento * custo_unitario > 0) {
                    await registrarSaidaCaixa(dataHoje, aumento * custo_unitario, `Adição ao estoque: +${aumento} un. de ${nome}`);
                }
            }
            fecharModal('modal-piercing');
            await DataService.loadPiercings();
            await DataService.loadVendasPiercing();
            await carregarAnalisePiercing();
            await atualizarDashboard();
            AlertUtils.show('Piercing salvo!', 'success');
        } catch (e) {
            ErrorHandler.handle('salvar piercing', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    editar: (id) => PiercingModule.abrirModal(id),
    excluir: async (id) => {
        if (!await ConfirmModal.show('Excluir este piercing?')) return;
        try {
            await DataService.deleteRecord('piercings_estoque', id);
            await DataService.loadPiercings();
            await DataService.loadVendasPiercing();
            await carregarAnalisePiercing();
            AlertUtils.show('Piercing excluído.', 'success');
        } catch (e) {
            ErrorHandler.handle('excluir piercing', e);
        }
    },
    registrarVenda: async () => {
        const piercingId = DomUtils.getValue('venda-piercing-id');
        const quantidade = parseInt(DomUtils.getValue('venda-qtd'), 10) || 0;
        const cliente = DomUtils.getValue('venda-cliente').trim();
        if (!piercingId) { AlertUtils.show('Selecione um piercing.', 'error'); return; }
        if (quantidade <= 0) { AlertUtils.show('Quantidade deve ser maior que zero.', 'error'); return; }
        try {
            LoadingUtils.show('Registrando venda...');
            const { data: piercing, error: fetchErr } = await supabaseClient.from('piercings_estoque').select('*').eq('id', piercingId).single();
            if (fetchErr || !piercing || piercing.quantidade < quantidade) throw new Error('Estoque insuficiente.');
            const valorTotal = MoneyUtils.round(quantidade * MoneyUtils.parse(piercing.preco_venda));

            const { error: updErr } = await supabaseClient.from('piercings_estoque').update({ quantidade: piercing.quantidade - quantidade }).eq('id', piercingId);
            if (updErr) throw updErr;

            const { error: insErr } = await supabaseClient.from('vendas_piercing').insert([{
                piercing_id: piercingId,
                quantidade,
                valor_total: valorTotal,
                cliente: cliente || null,
                data: DateUtils.nowDate()
            }]);
            if (insErr) {
                await supabaseClient.from('piercings_estoque').update({ quantidade: piercing.quantidade }).eq('id', piercingId);
                throw insErr;
            }
            if (valorTotal > 0) {
                await registrarEntradaCaixa(
                    DateUtils.nowDate(),
                    valorTotal,
                    `Venda: ${quantidade} un. de ${piercing.nome}${cliente ? ` - ${cliente}` : ''}`
                );
            }
            DomUtils.setValue('venda-qtd', '1');
            DomUtils.setValue('venda-cliente', '');
            await DataService.loadPiercings();
            await DataService.loadVendasPiercing();
            await carregarAnalisePiercing();
            await atualizarDashboard();
            AlertUtils.show(`Venda registrada: ${MoneyUtils.format(valorTotal)}`, 'success');
        } catch (e) {
            ErrorHandler.handle('venda piercing', e);
        } finally {
            LoadingUtils.hide();
        }
    }
};

// ==================== BACKUP (COM REMAPPING DE CHAVES ESTRANGEIRAS) ====================
const BackupModule = {
    exportar: async () => {
        try {
            LoadingUtils.show('Gerando backup...');
            const tabelas = ['servicos', 'agenda', 'caixa', 'piercings_estoque', 'vendas_piercing', 'materiais_estoque', 'usos_materiais'];
            const backup = { data_exportacao: new Date().toISOString() };
            for (const t of tabelas) {
                const { data, error } = await supabaseClient.from(t).select('*');
                if (error) throw error;
                backup[t] = data || [];
            }
            const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `backup-dark013-${DateUtils.nowDate()}.json`;
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
            AlertUtils.show('Backup exportado com sucesso!', 'success');
        } catch (e) {
            ErrorHandler.handle('exportar backup', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    importar: async (input) => {
        const file = input.files?.[0];
        if (!file) return;
        try {
            LoadingUtils.show('Importando...');
            const text = await file.text();
            const backup = JSON.parse(text);
            if (!backup || typeof backup !== 'object' || !Array.isArray(backup.servicos)) {
                throw new Error('Arquivo de backup inválido.');
            }
            if (!await ConfirmModal.show(`Importar backup de ${backup.data_exportacao || 'data desconhecida'}? Registros existentes podem ser duplicados.`)) return;

            const piercingIdMap = new Map();
            const materialIdMap = new Map();

            for (const reg of backup.piercings_estoque || []) {
                const { id: oldId, ...rest } = reg;
                const { data: inserted, error } = await supabaseClient.from('piercings_estoque').insert([rest]).select('id').single();
                if (error) throw error;
                if (oldId !== undefined && inserted?.id !== undefined) piercingIdMap.set(String(oldId), inserted.id);
            }
            for (const reg of backup.materiais_estoque || []) {
                const { id: oldId, ...rest } = reg;
                const { data: inserted, error } = await supabaseClient.from('materiais_estoque').insert([rest]).select('id').single();
                if (error) throw error;
                if (oldId !== undefined && inserted?.id !== undefined) materialIdMap.set(String(oldId), inserted.id);
            }
            for (const reg of backup.vendas_piercing || []) {
                const { id, piercing, ...rest } = reg;
                if (rest.piercing_id !== undefined && piercingIdMap.has(String(rest.piercing_id))) {
                    rest.piercing_id = piercingIdMap.get(String(rest.piercing_id));
                }
                const { error } = await supabaseClient.from('vendas_piercing').insert([rest]);
                if (error) throw error;
            }
            for (const reg of backup.usos_materiais || []) {
                const { id, material, ...rest } = reg;
                if (rest.material_id !== undefined && materialIdMap.has(String(rest.material_id))) {
                    rest.material_id = materialIdMap.get(String(rest.material_id));
                }
                const { error } = await supabaseClient.from('usos_materiais').insert([rest]);
                if (error) throw error;
            }
            for (const tabela of ['servicos', 'agenda', 'caixa']) {
                for (const reg of backup[tabela] || []) {
                    const { id, ...rest } = reg;
                    const { error } = await supabaseClient.from(tabela).insert([rest]);
                    if (error) throw error;
                }
            }
            await recalcularTodosSaldosCaixa(true);
            AlertUtils.show('Backup importado com vínculos preservados!', 'success');
            await carregarDadosPrincipais();
        } catch (e) {
            ErrorHandler.handle('importar backup', e);
        } finally {
            LoadingUtils.hide();
            input.value = '';
        }
    }
};

// ==================== EXEMPLOS & CONFIGURAÇÕES ====================
const ExemplosModule = {
    popularPiercings: async () => {
        if (!await ConfirmModal.show('Adicionar piercings de exemplo?')) return;
        const exemplos = [
            { nome: 'Piercing Nariz Cristal', quantidade: 10, preco_venda: 80.0, custo_unitario: 25.0 },
            { nome: 'Piercing Septo Aço', quantidade: 8, preco_venda: 120.0, custo_unitario: 35.0 },
            { nome: 'Piercing Lábio Argola', quantidade: 5, preco_venda: 70.0, custo_unitario: 20.0 }
        ];
        try {
            LoadingUtils.show('Adicionando...');
            for (const item of exemplos) {
                const { data: existente } = await supabaseClient.from('piercings_estoque').select('id').eq('nome', item.nome).maybeSingle();
                if (!existente) await supabaseClient.from('piercings_estoque').insert([item]);
            }
            await DataService.loadPiercings();
            await DataService.loadVendasPiercing();
            await carregarAnalisePiercing();
            AlertUtils.show('Exemplos adicionados!', 'success');
        } catch (e) {
            ErrorHandler.handle('exemplos piercings', e);
        } finally {
            LoadingUtils.hide();
        }
    },
    popularMateriais: async () => {
        if (!await ConfirmModal.show('Adicionar materiais de exemplo?')) return;
        const exemplos = [
            { nome: 'Agulha 1207RL', quantidade: 50, valor_unitario: 2.5 },
            { nome: 'Tinta Preta Intenze', quantidade: 8, valor_unitario: 45.0 },
            { nome: 'Luvas Descartáveis M', quantidade: 100, valor_unitario: 0.8 }
        ];
        try {
            LoadingUtils.show('Adicionando...');
            for (const item of exemplos) {
                const { data: existente } = await supabaseClient.from('materiais_estoque').select('id').eq('nome', item.nome).maybeSingle();
                if (!existente) await supabaseClient.from('materiais_estoque').insert([item]);
            }
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(1, 10);
            AlertUtils.show('Exemplos adicionados!', 'success');
        } catch (e) {
            ErrorHandler.handle('exemplos materiais', e);
        } finally {
            LoadingUtils.hide();
        }
    }
};

const ConfigModule = {
    abrirModal: () => {
        DomUtils.setValue('config-repasse-estudio', AppState.config.repasseEstudio);
        DomUtils.setDisplay('modal-config-repasse', 'block');
    },
    salvar: async () => {
        const novoValor = parseInt(DomUtils.getValue('config-repasse-estudio'), 10);
        if (isNaN(novoValor) || novoValor < 0 || novoValor > 100) {
            AlertUtils.show('Porcentagem inválida (0-100).', 'error');
            return;
        }
        try {
            LoadingUtils.show('Salvando configuração...');
            const { error } = await supabaseClient.from('studio_config').update({ repasse_porcentagem_estudio: novoValor }).eq('id', 1);
            if (error) throw error;
            AppState.config.repasseEstudio = novoValor;
            atualizarLabelsRepasse();
            fecharModal('modal-config-repasse');
            await DataService.loadServicos(AppState.paginacao.servicos.pagina);
            await atualizarDashboard();
            AlertUtils.show('Porcentagem padrão atualizada!', 'success');
        } catch (e) {
            ErrorHandler.handle('salvar config repasse', e);
        } finally {
            LoadingUtils.hide();
        }
    }
};

// ==================== INICIALIZAÇÃO ====================
async function testarConexao() {
    const statusEl = DomUtils.get('status-nuvem');
    if (!supabaseClient) {
        if (statusEl) statusEl.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Cliente não inicializado';
        return false;
    }
    try {
        const { error } = await supabaseClient.from('caixa').select('id').limit(1);
        if (error) throw error;
        if (statusEl) {
            statusEl.innerHTML = '<i class="fas fa-check-circle"></i> Conectado ao Supabase';
            statusEl.className = 'status-badge status-connected';
        }
        return true;
    } catch (err) {
        if (statusEl) {
            statusEl.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Falha na conexão';
            statusEl.className = 'status-badge status-error';
        }
        ErrorHandler.handle('conexão', err);
        return false;
    }
}

async function carregarDadosPrincipais() {
    await Promise.all([
        DataService.loadCaixa(1, 10, ''),
        DataService.loadServicos(1, 10),
        DataService.loadAgenda(1, 10),
        DataService.loadPiercings(),
        DataService.loadVendasPiercing(),
        DataService.loadMateriais(),
        DataService.loadUsosMateriais(1, 10)
    ]);
    await Promise.all([
        carregarAnalisePiercing(),
        atualizarDashboard(),
        carregarRelatorios()
    ]);
}

async function carregarDadosSecao(sectionId) {
    const map = {
        dashboard: () => atualizarDashboard(),
        caixa: () => DataService.loadCaixa(1, 10, DomUtils.getValue('search-caixa').trim()),
        servicos: () => DataService.loadServicos(1, 10),
        agenda: () => DataService.loadAgenda(1, 10),
        relatorios: () => carregarRelatorios(),
        piercing: async () => {
            await DataService.loadPiercings();
            await DataService.loadVendasPiercing();
            await carregarAnalisePiercing();
        },
        materiais: async () => {
            await DataService.loadMateriais();
            await DataService.loadUsosMateriais(1, 10);
        }
    };
    if (map[sectionId]) await map[sectionId]();
}

function setupEventListeners() {
    if (eventListenersInitialized) return;
    eventListenersInitialized = true;

    document.querySelectorAll('.nav button').forEach((btn) => {
        btn.addEventListener('click', () => {
            const sectionId = btn.getAttribute('data-section');
            document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
            const target = DomUtils.get(sectionId);
            if (target) target.classList.add('active');
            document.querySelectorAll('.nav button').forEach((b) => b.classList.remove('active'));
            btn.classList.add('active');
            carregarDadosSecao(sectionId);
        });
    });

    // Fechar modais pelo botão ×, clique fora ou tecla Escape
    document.querySelectorAll('.close').forEach((close) => {
        close.addEventListener('click', () => {
            const modalId = close.getAttribute('data-modal');
            if (modalId) fecharModal(modalId);
        });
    });
    document.querySelectorAll('.modal').forEach((modal) => {
        modal.addEventListener('click', (e) => {
            if (e.target === modal && modal.id) fecharModal(modal.id);
        });
    });
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape') return;
        document.querySelectorAll('.modal').forEach((modal) => {
            if (modal.style.display === 'block' && modal.id && modal.id !== 'confirm-modal-overlay') {
                fecharModal(modal.id);
            }
        });
    });

    // Submits dos formulários dos modais
    DomUtils.get('form-caixa')?.addEventListener('submit', (e) => { e.preventDefault(); CaixaModule.salvar(); });
    DomUtils.get('form-servico')?.addEventListener('submit', (e) => { e.preventDefault(); ServicosModule.salvar(); });
    DomUtils.get('form-agenda')?.addEventListener('submit', (e) => { e.preventDefault(); AgendaModule.salvar(); });
    DomUtils.get('form-piercing')?.addEventListener('submit', (e) => { e.preventDefault(); PiercingModule.salvar(); });
    DomUtils.get('form-material')?.addEventListener('submit', (e) => { e.preventDefault(); MateriaisModule.salvar(); });
    DomUtils.get('form-config-repasse')?.addEventListener('submit', (e) => { e.preventDefault(); ConfigModule.salvar(); });

    // Caixa
    DomUtils.get('btn-novo-caixa')?.addEventListener('click', () => CaixaModule.abrirModal());
    DomUtils.get('btn-recalcular-saldos')?.addEventListener('click', () => CaixaModule.recalcularSaldos());
    DomUtils.get('search-caixa')?.addEventListener('input', debounce(() => CaixaModule.filtrar(), 300));
    DomUtils.get('btn-filtrar-caixa')?.addEventListener('click', () => CaixaModule.aplicarFiltroPeriodo());
    DomUtils.get('btn-limpar-filtros-caixa')?.addEventListener('click', () => CaixaModule.limparFiltros());

    // Serviços
    DomUtils.get('btn-novo-servico')?.addEventListener('click', () => { pendingAgendaId = null; ServicosModule.abrirModal(); });
    DomUtils.get('limpar-filtros-servicos')?.addEventListener('click', () => ServicosModule.limparFiltros());
    DomUtils.get('search-servicos')?.addEventListener('input', debounce(() => ServicosModule.filtrar(), 300));
    ['filtro-tatuador-servico', 'filtro-tipo-servico', 'filtro-pagamento', 'filtro-data-servico'].forEach((id) => {
        DomUtils.get(id)?.addEventListener('change', () => ServicosModule.filtrar());
    });
    DomUtils.get('servico-tatuador')?.addEventListener('change', () => ServicosModule.calcularRepasse());
    DomUtils.get('servico-pagamento2')?.addEventListener('change', () => ServicosModule.calcularTotal());
    DomUtils.get('servico-valor1')?.addEventListener('input', () => ServicosModule.calcularTotal());
    DomUtils.get('servico-valor2')?.addEventListener('input', () => ServicosModule.calcularTotal());

    // Agenda
    DomUtils.get('btn-novo-agendamento')?.addEventListener('click', () => AgendaModule.abrirModal());
    DomUtils.get('filtrar-agenda-hoje')?.addEventListener('click', () => AgendaModule.filtrarHoje());
    DomUtils.get('limpar-filtros-agenda')?.addEventListener('click', () => AgendaModule.limparFiltros());
    ['filtro-tatuador-agenda', 'filtro-status-agenda', 'filtro-data-agenda'].forEach((id) => {
        DomUtils.get(id)?.addEventListener('change', () => AgendaModule.filtrar());
    });

    // Piercing
    DomUtils.get('btn-add-piercing')?.addEventListener('click', () => PiercingModule.abrirModal());
    DomUtils.get('btn-registrar-venda')?.addEventListener('click', () => PiercingModule.registrarVenda());
    DomUtils.get('btn-popular-piercings')?.addEventListener('click', () => ExemplosModule.popularPiercings());

    // Materiais
    DomUtils.get('btn-add-material')?.addEventListener('click', () => MateriaisModule.abrirModal());
    DomUtils.get('btn-usar-material')?.addEventListener('click', () => MateriaisModule.registrarUso());
    DomUtils.get('btn-popular-materiais')?.addEventListener('click', () => ExemplosModule.popularMateriais());
    DomUtils.get('btn-filtrar-usos')?.addEventListener('click', () => MateriaisModule.aplicarFiltroUsos());
    DomUtils.get('btn-limpar-filtros-usos')?.addEventListener('click', () => MateriaisModule.limparFiltrosUsos());
    DomUtils.get('uso-material-id')?.addEventListener('change', () => MateriaisModule.atualizarCustoUso());
    DomUtils.get('uso-qtd')?.addEventListener('input', () => MateriaisModule.atualizarCustoUso());

    // Backup & Configurações
    DomUtils.get('btn-exportar-backup')?.addEventListener('click', () => BackupModule.exportar());
    DomUtils.get('btn-importar-backup')?.addEventListener('click', () => DomUtils.get('import-backup')?.click());
    DomUtils.get('import-backup')?.addEventListener('change', (e) => BackupModule.importar(e.target));
    DomUtils.get('btn-config-repasse')?.addEventListener('click', () => ConfigModule.abrirModal());
    DomUtils.get('btn-sincronizar')?.addEventListener('click', () => carregarDadosPrincipais());

    // Delegação de ações nas tabelas
    document.body.addEventListener('click', async (e) => {
        const btn = e.target.closest('button[data-acao]');
        if (!btn) return;
        const acao = btn.dataset.acao;
        const id = btn.dataset.id;

        if (acao === 'editar-caixa') CaixaModule.editar(id);
        else if (acao === 'excluir-caixa') CaixaModule.excluir(id);
        else if (acao === 'editar-servico') ServicosModule.editar(id);
        else if (acao === 'excluir-servico') ServicosModule.excluir(id);
        else if (acao === 'comprovante-servico') {
            const servico = AppState.servicos.find((s) => String(s.id) === String(id));
            if (servico) {
                await gerarComprovanteServicoPDF(servico);
            } else {
                AlertUtils.show('Serviço não encontrado para gerar comprovante.', 'error');
            }
        } else if (acao === 'realizar-servico') AgendaModule.realizarServico(id);
        else if (acao === 'reagendar-agenda') AgendaModule.reagendar(id);
        else if (acao === 'cancelar-agenda') AgendaModule.cancelar(id);
        else if (acao === 'editar-agenda') AgendaModule.editar(id);
        else if (acao === 'excluir-agenda') AgendaModule.excluir(id);
        else if (acao === 'editar-piercing') PiercingModule.editar(id);
        else if (acao === 'excluir-piercing') PiercingModule.excluir(id);
        else if (acao === 'editar-material') MateriaisModule.editar(id);
        else if (acao === 'excluir-material') MateriaisModule.excluir(id);
        else if (acao === 'editar-uso-material') MateriaisModule.editarUso(id);
        else if (acao === 'excluir-uso-material') MateriaisModule.excluirUso(id);
    });
}

async function inicializarApp() {
    setupEventListeners();
    const conectado = await testarConexao();
    if (conectado) {
        await carregarConfiguracoes();
        atualizarLabelsRepasse();
        await carregarDadosPrincipais();
    }
}

async function carregarConfiguracoes() {
    try {
        const { data, error } = await supabaseClient
            .from('studio_config')
            .select('repasse_porcentagem_estudio')
            .eq('id', 1)
            .maybeSingle();
        if (error) throw error;
        if (data && data.repasse_porcentagem_estudio !== null && data.repasse_porcentagem_estudio !== undefined) {
            AppState.config.repasseEstudio = Number(data.repasse_porcentagem_estudio);
        }
    } catch (e) {
        console.warn('Usando valor padrão de repasse:', e);
    }
}

document.addEventListener('DOMContentLoaded', checkSession);