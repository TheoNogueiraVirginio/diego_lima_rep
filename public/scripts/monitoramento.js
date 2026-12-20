document.addEventListener('DOMContentLoaded', ()=>{
  // Dados de exemplo para desenhar os gráficos iniciais (substituiremos por dados reais depois)
  const lineData = [6.8,7.0,8.5,7.2,7.0,7.8,8.1,8.3];
  const lineLabels = ['Sim 1','Sim 2','Sim 3','Sim 4','Sim 5','Sim 6','Sim 7','Sim 8'];
  const barData = [2,18,36,22];
  const barLabels = ['0-4','5-6','7-8','9-10'];

  // Desenha gráficos simples em canvas (implementação própria, sem libs externas)
  const lineCanvas = document.getElementById('lineChart');
  const barCanvas = document.getElementById('barChart');
  if (lineCanvas && lineCanvas.getContext) drawLineChart(lineCanvas, lineData, lineLabels);
  if (barCanvas && barCanvas.getContext) drawBarChart(barCanvas, barData, barLabels);

  // Buscar alunos PAID e popular a tabela (inicial)
  initCustomSelect();
  const courseSelect = document.getElementById('courseFilter');
  const classSelect = document.getElementById('classFilter');
  const searchInput = document.getElementById('studentSearch');
  const currentSearch = searchInput ? searchInput.value : '';
  const currentCourse = getCourseValue();
  const currentClass = getClassValue();
  const currentSeason = getSeasonValue();
  fetchSeasons();
  fetchPaidStudents(currentSearch || '', currentCourse || '', currentClass || '', currentSeason || '');
  fetchEnrollmentSummary();
  fetchCommentsForDashboard();

  // Busca dinâmica enquanto digita (debounce)
  if (searchInput) {
    searchInput.addEventListener('input', debounce((e) => {
      const q = e.target.value || '';
      const mod = getCourseValue();
      const cls = getClassValue();
      const season = getSeasonValue();
      fetchPaidStudents(q, mod, cls, season);
    }, 300));
  }

  // Listeners para ordenação
  const thProgress = document.getElementById('th-progress');
  if (thProgress) {
    thProgress.addEventListener('click', () => handleHeaderClick('progress'));
  }
  const thName = document.getElementById('th-name');
  if (thName) {
    thName.addEventListener('click', () => handleHeaderClick('name'));
  }
  
  // Inicializa ícones de ordenação
  updateSortIcons();
});

function drawLineChart(canvas, data, labels){
  const ctx = canvas.getContext('2d');
  const DPR = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.scale(DPR, DPR);
  ctx.clearRect(0,0,W,H);

  const padding = 10;
  const max = Math.max(...data) * 1.1;
  const min = Math.min(...data) * 0.95;
  const range = max - min || 1;

  // grid
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  for (let i=0;i<4;i++){
    const y = padding + (H - padding*2) * (i/3);
    ctx.beginPath(); ctx.moveTo(padding,y); ctx.lineTo(W-padding,y); ctx.stroke();
  }

  // line
  ctx.beginPath();
  data.forEach((v,i)=>{
    const x = padding + (W - padding*2) * (i/(data.length-1));
    const y = padding + (H - padding*2) * (1 - (v - min)/range);
    if (i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.strokeStyle = '#6ee7b7';
  ctx.lineWidth = 2;
  ctx.stroke();

  // points
  data.forEach((v,i)=>{
    const x = padding + (W - padding*2) * (i/(data.length-1));
    const y = padding + (H - padding*2) * (1 - (v - min)/range);
    ctx.fillStyle = '#6ee7b7';
    ctx.beginPath(); ctx.arc(x,y,3,0,Math.PI*2); ctx.fill();
  });
}

function drawBarChart(canvas, data, labels){
  const ctx = canvas.getContext('2d');
  const DPR = window.devicePixelRatio || 1;
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  canvas.width = W * DPR;
  canvas.height = H * DPR;
  ctx.scale(DPR, DPR);
  ctx.clearRect(0,0,W,H);

  const padding = 14;
  const max = Math.max(...data) * 1.2 || 1;
  const barW = (W - padding*2) / data.length * 0.7;

  data.forEach((v,i)=>{
    const x = padding + i * ((W - padding*2) / data.length) + ((W - padding*2) / data.length - barW)/2;
    const h = (H - padding*2) * (v/max);
    const y = H - padding - h;
    ctx.fillStyle = '#3ab0ff';
    ctx.fillRect(x,y,barW,h);
  });
}

// Variáveis globais para ordenação e cache
let cachedStudents = [];
let sortCol = 'progress'; // 'name' | 'progress'
let sortAsc = false; // false = desc (maior primeiro), true = asc (A-Z ou menor primeiro)

function handleHeaderClick(colName) {
  if (sortCol === colName) {
    // Se clicar na mesma, inverte
    sortAsc = !sortAsc;
  } else {
    // Nova coluna
    sortCol = colName;
    // Padrões iniciais: Nome -> A-Z (asc), Progresso -> Maior% (desc)
    if (colName === 'name') sortAsc = true;
    else sortAsc = false;
  }
  updateSortIcons();
  sortStudentsAndRender();
}

function updateSortIcons() {
  const map = { 'name': 'th-name', 'progress': 'th-progress' };
  
  // Limpa todos e seta o ativo
  Object.keys(map).forEach(key => {
    const th = document.getElementById(map[key]);
    if (!th) return;
    const span = th.querySelector('span');
    if (!span) return;

    if (key === sortCol) {
      span.textContent = sortAsc ? '▲' : '▼';
      th.classList.add('sort-active'); // opcional, para CSS futuro
    } else {
      span.textContent = '⇅'; // ou vazio se preferir
      th.classList.remove('sort-active');
    }
  });
}

function sortStudentsAndRender(){
  if (!cachedStudents || cachedStudents.length === 0) return;

  cachedStudents.sort((a,b) => {
    if (sortCol === 'name') {
      const na = (a.name || '').trim();
      const nb = (b.name || '').trim();
      return sortAsc 
        ? na.localeCompare(nb, 'pt-BR', { sensitivity: 'base' })
        : nb.localeCompare(na, 'pt-BR', { sensitivity: 'base' });
    } else {
      // progress
      const pa = Number(a.lessonsPercent || (a.lessons && a.lessons.percent) || 0);
      const pb = Number(b.lessonsPercent || (b.lessons && b.lessons.percent) || 0);
      return sortAsc ? (pa - pb) : (pb - pa);
    }
  });

  renderStudentsTable(cachedStudents);
}

function renderStudentsTable(students){
  const tbody = document.getElementById('studentsBody');
  tbody.innerHTML = '';

  if (!Array.isArray(students)) {
     tbody.innerHTML = `<tr><td colspan="7" style="color:var(--muted)">Erro ao exibir dados.</td></tr>`;
     return;
  }

  if (students.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">Nenhum aluno encontrado.</td></tr>';
    return;
  }

  students.forEach(s => {
    const tr = document.createElement('tr');
    
    let lastAccessStr = '—';
    if (s.lastAccess) {
      lastAccessStr = new Date(s.lastAccess).toLocaleString('pt-BR', { day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
    }

    const percent = Number(s.lessonsPercent || (s.lessons && s.lessons.percent) || 0);

    tr.innerHTML = `
      <td>${escapeHtml(s.name)}</td>
      <td>${lastAccessStr}</td>
      <td>${escapeHtml(s.modality || '')}</td>
      <td><div class="progress"><div style="width:${percent}%"></div></div>${percent}%</td>
      <td>—</td>
      <td>${escapeHtml(s.classDay || '—')}</td>
      <td><button class="link-btn" onclick="openStudentDetails('${s.id}', '${escapeHtml(s.name.replace(/'/g, "\\'"))}')">Ver Detalhes</button></td>
    `;
    tbody.appendChild(tr);
  });
}

// Estilo para o botão parecer link
const styleBtn = document.createElement('style');
styleBtn.textContent = `.link-btn { background:none; border:none; color:#8fb7ff; cursor:pointer; text-decoration:none; font-size:inherit; padding:0; } .link-btn:hover { text-decoration:underline; }`;
document.head.appendChild(styleBtn);

async function openStudentDetails(studentId, studentName) {
  const modal = document.getElementById('studentDetailsModal');
  const tbody = document.getElementById('detailsTableBody');
  const nameDisplay = document.getElementById('studentNameDisplay');
  
  if(nameDisplay) nameDisplay.textContent = studentName;
  if(tbody) tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; padding:20px; color:var(--muted)">Carregando histórico...</td></tr>';
  
  if(modal) modal.classList.add('open');

  try {
    const res = await fetch(`/api/progress/student/${studentId}`);
    if (!res.ok) throw new Error('Erro ao buscar detalhes');
    const history = await res.json();

    if(tbody) {
      tbody.innerHTML = '';
      if (!history || history.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align:center; color:var(--muted); padding:20px;">Nenhum histórico de visualização encontrado.</td></tr>';
        return;
      }

      history.forEach(item => {
        const lessonName = getLessonName(item.lessonId) || `ID: ${item.lessonId}`;
        const statusMap = { 'COMPLETED': 'Concluído', 'IN_PROGRESS': 'Em andamento' };
        const statusLabel = statusMap[item.status] || item.status;
        const color = item.status === 'COMPLETED' ? 'var(--accent)' : 'var(--muted)';
        
        let timeWatched = formatSeconds(item.watchedSeconds);
        const date = new Date(item.watchedAt).toLocaleString('pt-BR');

        const tr = document.createElement('tr');
        tr.innerHTML = `
          <td>${escapeHtml(lessonName)}</td>
          <td style="color:${color}; font-weight:600;">${statusLabel}</td>
          <td>${timeWatched}</td>
          <td style="font-size:0.9em; color:var(--muted);">${date}</td>
        `;
        tbody.appendChild(tr);
      });
    }

  } catch (err) {
    console.error(err);
    if(tbody) tbody.innerHTML = '<tr><td colspan="4" style="color:var(--danger); text-align:center;">Erro ao carregar dados.</td></tr>';
  }
}

function closeStudentDetails() {
  const modal = document.getElementById('studentDetailsModal');
  if(modal) modal.classList.remove('open');
}

function formatSeconds(sec) {
  if (!sec) return '0s';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

function getLessonName(lessonId) {
  if (!window.cursoData) return null;
  
  if (!window._lessonMapCache) {
    window._lessonMapCache = {};
    Object.values(window.cursoData).forEach(mod => {
      if (mod.aulas) {
        mod.aulas.forEach((aula, idx) => {
        });
      }
    });
  }
  
  // Solução robusta de varredura (lenta, mas ok para poucos itens)
  for (const modId in window.cursoData) {
    const mod = window.cursoData[modId];
    if (mod.aulas) {
      for (let i = 0; i < mod.aulas.length; i++) {
        const aula = mod.aulas[i];
        const aulaIdMain = `${modId}.${i + 1}`;
        if (String(lessonId) === aulaIdMain) return `${mod.tituloModulo} - ${aula.titulo}`;
        
        if (aula.subAulas) {
          for (let j = 0; j < aula.subAulas.length; j++) {
            const sub = aula.subAulas[j];
            const subId = `${modId}.${i + 1}.${j + 1}`;
            if (String(lessonId) === subId) return `${mod.tituloModulo} - ${aula.titulo}: ${sub.titulo}`;
          }
        }
      }
    }
  }
  return null;
}

async function fetchPaidStudents(q = '', modality = '', classDay = '', seasonId = ''){
  const debugElId = 'studentsDebug';
  try{
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (modality) params.set('modality', modality);
    if (classDay) params.set('classDay', classDay);
    if (seasonId) params.set('seasonId', seasonId);
    const url = '/api/enrollment/paid' + (params.toString() ? '?' + params.toString() : '');
    const res = await fetch(url);
    const tbody = document.getElementById('studentsBody');
    const debugContainer = getOrCreateDebugContainer();
    debugContainer.textContent = `HTTP ${res.status} ${res.statusText}  q=${q} modality=${modality} classDay=${classDay} seasonId=${seasonId}`;

    let students = [];
    try { students = await res.json(); } catch(e) { console.error('Erro ao parsear JSON', e); debugContainer.textContent += '\nJSON parse error'; }

    // Salva no cache global
    cachedStudents = Array.isArray(students) ? students : [];

    // Se houve erro no backend (objeto de erro retornado em vez de array)
    if (!Array.isArray(students)) {
        const msg = students && (students.error || students.message) ? (students.error || students.message) : 'Resposta inesperada do servidor';
        const tbody = document.getElementById('studentsBody'); // Precisa pegar aqui pois removemos a lógica inline
        tbody.innerHTML = `<tr><td colspan="7" style="color:var(--muted)">Erro ao carregar alunos: ${escapeHtml(String(msg))}</td></tr>`;
        return;
    }

    sortStudentsAndRender();

    debugContainer.textContent += `\nEncontrados ${students.length} alunos`;
  }catch(err){
    console.error(err);
    const tbody = document.getElementById('studentsBody');
    tbody.innerHTML = '<tr><td colspan="7" style="color:var(--muted)">Erro ao carregar alunos.</td></tr>';
    // const debugContainer = getOrCreateDebugContainer(); // Já criado acima no try, mas se falhar antes...
  }
}

async function fetchEnrollmentSummary(){
  try{
    const res = await fetch('/api/enrollment/summary');
    if (!res.ok) return;
    const json = await res.json();
    const paidEl = document.getElementById('activeStudentsCount');
    const pctEl = document.getElementById('activeStudentsPercent');
    const avgEl = document.getElementById('averageLessonsPercent');
    if (paidEl) paidEl.textContent = (json.paidCount || 0).toLocaleString('pt-BR');
    if (pctEl) pctEl.textContent = `${(json.percent || 0)}%`;
    if (avgEl) avgEl.textContent = `${(json.averageLessonsPercent != null ? json.averageLessonsPercent : 0)}%`;
  }catch(e){
    console.error('Erro ao buscar resumo de inscrições', e);
  }
}

function getCourseValue(){
  const cs = document.getElementById('courseFilter');
  if (!cs) return '';
  if (cs.classList.contains('custom-select')) return cs.getAttribute('data-value') || '';
  return cs.value || '';
}

function getClassValue(){
  const cs = document.getElementById('classFilter');
  if (!cs) return '';
  if (cs.classList.contains('custom-select')) return cs.getAttribute('data-value') || '';
  return cs.value || '';
}

function getSeasonValue(){
  const cs = document.getElementById('seasonFilter');
  if (!cs) return '';
  return cs.getAttribute('data-value') || '';
}

async function fetchSeasons(){
  try {
    const res = await fetch('/api/enrollment/seasons');
    if (!res.ok) return;
    const seasons = await res.json();
    const seasonSelect = document.getElementById('seasonFilter');
    const options = seasonSelect?.querySelector('.cs-options');
    if (!options || !Array.isArray(seasons)) return;

    options.innerHTML = '<li data-value="">Todas</li>';
    seasons
      .sort((a, b) => Number(b.name) - Number(a.name))
      .forEach((season) => {
        const li = document.createElement('li');
        li.setAttribute('data-value', season.id);
        li.textContent = `Temporada ${season.name}`;
        options.appendChild(li);
      });

    const label = seasonSelect.querySelector('.cs-label');
    seasonSelect.querySelectorAll('.cs-options li').forEach((li) => {
      li.addEventListener('click', (event) => {
        event.stopPropagation();
        const val = li.getAttribute('data-value') || '';
        seasonSelect.setAttribute('data-value', val);
        label.textContent = val ? li.textContent : 'Temporada: Todas';
        seasonSelect.classList.remove('open');

        const q = document.getElementById('studentSearch')?.value || '';
        const mod = getCourseValue();
        const cls = getClassValue();
        fetchPaidStudents(q, mod, cls, val);
      });
    });
  } catch (error) {
    console.warn('Erro ao carregar temporadas:', error.message);
  }
}

function initCustomSelect(){
  const customSelects = document.querySelectorAll('.custom-select');
  
  customSelects.forEach(cs => {
    const label = cs.querySelector('.cs-label');
    const options = cs.querySelectorAll('.cs-options li');

    cs.addEventListener('click', (e)=>{
      cs.classList.toggle('open');
    });

    options.forEach(li=>{
      li.addEventListener('click', (e)=>{
        e.stopPropagation();
        const val = li.getAttribute('data-value') || '';
        cs.setAttribute('data-value', val);
        label.textContent = li.textContent;
        cs.classList.remove('open');
        
        // Trigger filtro
        const q = document.getElementById('studentSearch')?.value || '';
        const mod = getCourseValue();
        const cls = getClassValue();
        const season = getSeasonValue();
        fetchPaidStudents(q, mod, cls, season);
      });
    });

    // Close when clicking outside
    document.addEventListener('click', (e)=>{
      if (!cs.contains(e.target)) cs.classList.remove('open');
    });

    // keyboard
    cs.addEventListener('keydown', (e)=>{
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); cs.classList.toggle('open'); }
      if (e.key === 'Escape') cs.classList.remove('open');
    });
  });
}

function debounce(fn, wait){
  let t;
  return function(...args){
    clearTimeout(t);
    t = setTimeout(()=>fn.apply(this,args), wait);
  }
}

function escapeHtml(str){
  if (!str) return '';
  return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#039;');
}

function getOrCreateDebugContainer(){
  let el = document.getElementById('studentsDebug');
  if (!el) {
    el = document.createElement('pre');
    el.id = 'studentsDebug';
    el.style.color = 'var(--muted)';
    el.style.fontSize = '12px';
    el.style.marginTop = '8px';
    const table = document.querySelector('.panel .students-table');
    if (table && table.parentElement) table.parentElement.appendChild(el);
    else document.body.appendChild(el);
  }
  return el;
}

// --- Lógica de Comentários ---
async function fetchCommentsForDashboard() {
  const listEl = document.getElementById('comments-list');
  try {
    const res = await fetch('/api/comments?limit=5');
    if (!res.ok) throw new Error('Erro ao buscar comentários');
    const comments = await res.json();
    
    listEl.innerHTML = '';
    if (comments.length === 0) {
      listEl.innerHTML = '<div style="color:var(--muted); padding:5px;">Nenhum comentário recente.</div>';
      return;
    }

    comments.forEach(c => {
      const div = document.createElement('div');
      div.style.padding = '8px 0';
      div.style.borderBottom = '1px solid rgba(255,255,255,0.05)';
      
      const date = new Date(c.createdAt).toLocaleDateString('pt-BR');
      const name = c.enrollment ? c.enrollment.name.split(' ')[0] : 'Anônimo';
      
      div.innerHTML = `
        <div style="font-size:0.85em; color:var(--text-secondary); display:flex; justify-content:space-between;">
           <span>${escapeHtml(name)}</span> <span>${date}</span>
        </div>
        <div style="font-size:0.95em; margin-top:2px;">${escapeHtml(c.content.substring(0, 60))}${c.content.length>60?'...':''}</div>
        <div style="font-size:0.75em; color:var(--muted); margin-top:2px;">Aula ID: ${c.lessonId}</div>
      `;
      listEl.appendChild(div);
    });

    // Setup Modal
    const btn = document.getElementById('view-all-comments');
    const modal = document.getElementById('commentsModal');
    const close = document.getElementById('closeCommentsModal');
    
    if(btn && modal && close) {
        btn.onclick = () => {
             modal.style.display = 'flex';
             fetchAllCommentsForModal();
        };
        close.onclick = () => { modal.style.display = 'none'; };
        
        // Close on click outside
        modal.onclick = (e) => {
           if(e.target === modal) modal.style.display = 'none';
        };
    }

  } catch (e) {
    console.error(e);
    if(listEl) listEl.innerHTML = '<div style="color:red">Erro ao carregar comments</div>';
  }
}

async function fetchAllCommentsForModal() {
    const container = document.getElementById('modalCommentsList');
    container.innerHTML = 'Carregando todos os comentários...';
    
    try {
        const res = await fetch('/api/comments?limit=100');
        const comments = await res.json();
        
        container.innerHTML = '';
        if (comments.length === 0) {
            container.innerHTML = 'Nenhum comentário encontrado.';
            return;
        }
        
        comments.forEach(c => {
            const div = document.createElement('div');
            div.style.background = 'rgba(255,255,255,0.03)';
            div.style.padding = '10px';
            div.style.marginBottom = '10px';
            div.style.borderRadius = '5px';
            
            const date = new Date(c.createdAt).toLocaleString('pt-BR');
            const name = c.enrollment ? c.enrollment.name : 'Desconhecido';
            const email = c.enrollment ? c.enrollment.email : '';
            
            div.innerHTML = `
                <div style="display:flex; justify-content:space-between; margin-bottom:5px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:5px;">
                    <strong style="color:#6ee7b7">${escapeHtml(name)} <span style="font-weight:normal; color:var(--muted); font-size:0.9em;">(${email})</span></strong>
                    <span style="font-size:0.85em; color:var(--text-secondary)">${date}</span>
                </div>
                <div style="margin-bottom:5px; white-space:pre-wrap;">${escapeHtml(c.content)}</div>
                <div style="font-size:0.8em; color:var(--muted); text-align:right;">Aula: ${c.lessonId}</div>
            `;
            container.appendChild(div);
        });
        
    } catch(e) {
        container.innerHTML = 'Erro ao carregar comentários.';
    }
}

/* ADMIN STUDENT CREATION & PANEL MANAGEMENT */
document.addEventListener('DOMContentLoaded', () => {
    // Dropdown functionality
    const trigger = document.getElementById('panelDropdownTrigger');
    const menu = document.getElementById('panelDropdownMenu');
    const titleText = document.getElementById('panelTitleText');
    const items = document.querySelectorAll('.dropdown-item');
    
    // Toggle dropdown
    if (trigger && menu) {
        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            menu.classList.toggle('show');
            trigger.classList.toggle('active');
        });

        // Close when clicking outside
        document.addEventListener('click', (e) => {
            if (!trigger.contains(e.target) && !menu.contains(e.target)) {
                menu.classList.remove('show');
                trigger.classList.remove('active');
            }
        });
    }

    // Handle selection
    if (items) {
        items.forEach(item => {
            item.addEventListener('click', (e) => {
                const value = item.getAttribute('data-value');
                const text = item.textContent;

                // Update Title
                if (titleText) titleText.textContent = text;
                
                // Update UI state
                items.forEach(i => i.classList.remove('active'));
                item.classList.add('active');
                
                // Hide all sections
                const sections = ['content-cadastro', 'content-pdfs', 'content-videos', 'content-cupons', 'content-outros'];
                sections.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) el.style.display = 'none';
                });

                // Show selected section
                const targetId = 'content-' + value;
                const target = document.getElementById(targetId);
                if (target) {
                    target.style.display = (value === 'cadastro') ? 'block' : 'flex'; // maintain original display types
                    if (value !== 'cadastro') target.style.flexDirection = 'column';
                }

                // Close menu
                if (menu) {
                    menu.classList.remove('show');
                    if (trigger) trigger.classList.remove('active');
                }
            });
        });
    }

    const adminForm = document.getElementById('adminStudentForm');
    const updateModeCheckbox = document.getElementById('adminUpdateMode');
    const nameInput = document.getElementById('adminName');
    const emailInput = document.getElementById('adminEmail');
    const submitBtn = document.getElementById('adminSubmitBtn');

    if (updateModeCheckbox) {
        updateModeCheckbox.addEventListener('change', (e) => {
            const isUpdate = e.target.checked;
            if (isUpdate) {
                if(nameInput) {
                    nameInput.style.display = 'none';
                    nameInput.removeAttribute('required');
                }
                if(emailInput) {
                    emailInput.style.display = 'none';
                    emailInput.removeAttribute('required');
                }
                if(submitBtn) submitBtn.textContent = 'Atualizar Modalidade';
            } else {
                if(nameInput) {
                    nameInput.style.display = 'block';
                    nameInput.setAttribute('required', 'true');
                }
                if(emailInput) {
                    emailInput.style.display = 'block';
                    emailInput.setAttribute('required', 'true');
                }
                if(submitBtn) submitBtn.textContent = 'Cadastrar Aluno';
            }
        });
    }

    if (adminForm) {
        adminForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const msgDiv = document.getElementById('adminMsg');
            if (msgDiv) {
                msgDiv.textContent = 'Processando...';
                msgDiv.style.color = 'var(--muted)';
            }
            
            const isUpdate = updateModeCheckbox ? updateModeCheckbox.checked : false;
            const cpfEl = document.getElementById('adminCpf');
            const modEl = document.getElementById('adminModality');
            
            const cpf = cpfEl ? cpfEl.value : '';
            const modality = modEl ? modEl.value : '';
            
            let url = '/api/enrollment/admin/create';
            let method = 'POST';
            let body = {};

            if (isUpdate) {
                url = '/api/enrollment/admin/modality'; 
                method = 'PUT';
                body = { cpf, modality };
            } else {
                const name = document.getElementById('adminName').value;
                const email = document.getElementById('adminEmail').value;
                body = { name, email, cpf, modality };
            }

            try {
                const res = await fetch(url, {
                    method: method,
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(body)
                });
                
                const data = await res.json();
                
                if (!res.ok) {
                    if (msgDiv) {
                        msgDiv.textContent = data.error || 'Erro ao processar solicitação';
                        msgDiv.style.color = 'var(--danger)';
                    }
                } else {
                    if (msgDiv) {
                        msgDiv.textContent = isUpdate ? 'Modalidade atualizada com sucesso!' : 'Aluno cadastrado com sucesso!';
                        msgDiv.style.color = 'var(--accent)';
                    }
                    adminForm.reset();
                    
                    // Reset checkbox logic manually if needed
                    if (updateModeCheckbox && updateModeCheckbox.checked) {
                         updateModeCheckbox.checked = false; 
                         // Trigger change to restore inputs
                         updateModeCheckbox.dispatchEvent(new Event('change'));
                    }

                    // Atualiza a lista se estiver visível
                    const searchInput = document.getElementById('studentSearch');
                    const q = searchInput ? searchInput.value : '';
                    const mod = (typeof getCourseValue === 'function') ? getCourseValue() : '';
                    if (typeof fetchPaidStudents === 'function') fetchPaidStudents(q, mod);
                }
            } catch (err) {
                console.error(err);
                if (msgDiv) {
                    msgDiv.textContent = 'Erro de conexão/servidor.';
                    msgDiv.style.color = 'var(--danger)';
                }
            }
        });
    }
});

// Helper para escape (reuso se já existir, senão define)
if (typeof window.escapeHtml !== 'function') {
    window.escapeHtml = function(text) {
      if (!text) return '';
      return text
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
    }
};

/* --- Admin - Gerenciamento de Vídeos e PDFs --- */
document.addEventListener('input', (e) => {
    // Dropdown change in Admin Module selection
    if(e.target.id === 'video-module-select') {
        const modId = e.target.value;
        if(modId) loadAdminModuleVideos(modId);
    }
    if(e.target.id === 'video-subject-select') {
        const idx = e.target.selectedIndex;
        const subjectOrder = e.target.options[idx].dataset.subjectOrder;
        if(subjectOrder) loadAdminLessons(subjectOrder);
    }
    if(e.target.id === 'video-lesson-select') {
        const val = e.target.value;
        if(val === 'new') setupNewLessonForm();
        else if(val) fillLessonForm(val);
    }
});

let currentModuleData = null;

async function loadAdminModuleVideos(modId) {
    try {
        const res = await fetch(`/api/courses/${modId}`);
        if(!res.ok) throw new Error('Erro ao carregar módulo');
        const data = await res.json();
        currentModuleData = data;
        
        const subjSelect = document.getElementById('video-subject-select');
        subjSelect.innerHTML = '<option value="">Selecione Assunto</option>';
        subjSelect.disabled = false;
        
        document.getElementById('video-lesson-select').innerHTML = '<option value="">Selecione Aula</option>';
        document.getElementById('video-lesson-select').disabled = true;
        document.getElementById('video-edit-form').style.display = 'none';
        
        try { document.getElementById('video-reorder-container').style.display = 'none'; } catch(e) {}
        try { document.getElementById('btn-reorder-videos').style.display = 'none'; } catch(e) {}

        // data.aulas is array of subjects
        // Subject might have Main Video (lessonOrder 0) and SubVideos
        // Or just subvideos
        // If subject has main video, it is "Subject Name"
        
        // We will list Subjects here. 
        // ID_Assunto logic: Use subjectOrder from data?
        // Our controller returned array sorted by order.
        // But the data structure from controller is:
        // { tituloModulo: '...', aulas: [ { titulo: '...', subAulas: [], ... } ] }
        // We need to map back to subjectOrder.
        // Wait, currentModuleData.aulas is an array. The index+1 is roughly subjectOrder if strict.
        // But better if backend returns subjectOrder.
        
        // Let's assume index+1 (1-based) is subjectOrder for now as we grouped them sorted.
        data.aulas.forEach((subj, idx) => {
            const opt = document.createElement('option');
            const order = subj.subjectOrder || (idx + 1);
            opt.value = order;
            opt.dataset.subjectOrder = order;
            opt.textContent = `${order}. ${subj.titulo}`;
            subjSelect.appendChild(opt);
        });

    } catch (e) {
        console.error(e);
        alert('Erro ao carregar dados do módulo.');
    }
}

function loadAdminLessons(subjectOrder) {
    if(!currentModuleData) return;
    // Find subject by its real subjectOrder value (DB may have non-contiguous orders)
    const subj = currentModuleData.aulas.find(s => String(s.subjectOrder) === String(subjectOrder));
    if (!subj) {
        console.warn('Assunto não encontrado para subjectOrder=', subjectOrder);
        return;
    }
    
    const lessonSelect = document.getElementById('video-lesson-select');
    lessonSelect.innerHTML = '<option value="">Selecione Aula</option><option value="new">+ Nova Aula</option>';
    lessonSelect.disabled = false;
    
    const reorderBtn = document.getElementById('btn-reorder-videos');
    if (reorderBtn) {
        if (subj.subAulas && subj.subAulas.length > 1) {
            reorderBtn.style.display = 'inline-block';
        } else {
            reorderBtn.style.display = 'none';
        }
    }
    document.getElementById('video-reorder-container').style.display = 'none';

    // Add main video if exists (it's the subject itself in our model logic)
    // Or if vimeoId isn't empty
    if(subj.vimeoId) {
        const opt = document.createElement('option');
        opt.value = subj.dbId || 'main'; // Use DB ID if available
        opt.textContent = `${subj.titulo} (Aula Principal)`;
        lessonSelect.appendChild(opt);
    }

    if(subj.subAulas && subj.subAulas.length > 0) {
        subj.subAulas.forEach(sub => {
            const opt = document.createElement('option');
            opt.value = sub.dbId; // Use DB ID
            opt.textContent = sub.titulo;
            lessonSelect.appendChild(opt);
        });
    }
}

function fillLessonForm(val) {
    const form = document.getElementById('video-edit-form');
    form.style.display = 'flex';
    document.getElementById('video-reorder-container').style.display = 'none';
    
    // Find selected data
    const subjOrder = document.getElementById('video-subject-select').value;
    const subj = currentModuleData.aulas.find(s => String(s.subjectOrder) === String(subjOrder));
    if (!subj) {
        console.warn('Assunto não encontrado para subjectOrder=', subjOrder);
        return;
    }

    // Check if val is main video ID (dbId) or 'main'
    // We compare with subj.dbId string
    if(val === (subj.dbId || 'main')) {
        document.getElementById('video-id').value = subj.dbId || '';
        document.getElementById('video-title').value = subj.titulo;
        document.getElementById('video-vimeo').value = subj.vimeoId;
        document.getElementById('video-duration').value = subj.duracao;
        // Enable delete button for main lesson
        const delBtnMain = document.getElementById('btn-delete-video');
        if (delBtnMain) {
            delBtnMain.disabled = !(subj.dbId);
            delBtnMain.dataset.dbId = subj.dbId || '';
        }
    } else {
        // Sub Lesson
        // sub.id is composite, sub.dbId is UUID. val is dbId.
        const sub = subj.subAulas.find(s => s.dbId === val);
        if(sub) {
            document.getElementById('video-id').value = sub.dbId;
            document.getElementById('video-title').value = sub.titulo;
            document.getElementById('video-vimeo').value = sub.vimeoId;
            document.getElementById('video-duration').value = sub.duracao;
            document.getElementById('video-modality').value = sub.requiredModality || '';
            const delBtnMain = document.getElementById('btn-delete-video');
            if (delBtnMain) {
                delBtnMain.disabled = false;
                delBtnMain.dataset.dbId = sub.dbId;
            }
        }
    }
}

function setupNewLessonForm() {
    const form = document.getElementById('video-edit-form');
    form.style.display = 'flex';
    document.getElementById('video-reorder-container').style.display = 'none';
    form.reset();
    document.getElementById('video-id').value = '';
    
    const subjOrder = document.getElementById('video-subject-select').value;
    const subj = currentModuleData.aulas.find(s => String(s.subjectOrder) === String(subjOrder));
    if (!subj) {
        console.warn('Assunto não encontrado para subjectOrder=', subjOrder);
        return;
    }
    
    document.getElementById('video-subject-order').value = subjOrder;
    document.getElementById('video-subject-name').value = subj.titulo;
    const delBtnMain = document.getElementById('btn-delete-video');
    if (delBtnMain) {
        delBtnMain.disabled = true;
        delete delBtnMain.dataset.dbId;
    }
}

// Reorder functionality
const reorderList = document.getElementById('video-reorder-list');
document.getElementById('btn-reorder-videos').addEventListener('click', (e) => {
    e.preventDefault();
    document.getElementById('video-edit-form').style.display = 'none';
    document.getElementById('video-reorder-container').style.display = 'flex';
    
    reorderList.innerHTML = '';
    
    const subjOrder = document.getElementById('video-subject-select').value;
    const subj = currentModuleData.aulas.find(s => String(s.subjectOrder) === String(subjOrder));
    if (!subj) {
        console.warn('Assunto não encontrado para subjectOrder=', subjOrder);
        return;
    }
    
    if (subj.subAulas) {
        subj.subAulas.forEach((sub, idx) => {
            const div = document.createElement('div');
            div.className = 'reorder-item';
            div.style.padding = '10px';
            div.style.background = 'rgba(255,255,255,0.1)';
            div.style.border = '1px solid #444';
            div.style.borderRadius = '5px';
            div.style.cursor = 'grab';
            div.style.display = 'flex';
            div.style.alignItems = 'center';
            div.style.gap = '10px';
            
            // drag handle icon
            const span = document.createElement('span');
            span.innerHTML = '☰';
            span.style.color = '#ccc';
            
            const title = document.createElement('span');
            title.textContent = sub.titulo;

            // delete button for this sub-lesson
            const delBtn = document.createElement('button');
            delBtn.type = 'button';
            delBtn.className = 'delete-lesson-btn';
            delBtn.style.marginLeft = 'auto';
            delBtn.style.background = 'transparent';
            delBtn.style.border = 'none';
            delBtn.style.color = '#ff7b7b';
            delBtn.style.cursor = 'pointer';
            delBtn.textContent = 'Apagar';
            delBtn.dataset.dbId = sub.dbId;

            delBtn.addEventListener('click', async (ev) => {
                ev.stopPropagation();
                ev.preventDefault();
                if (!confirm(`Confirma exclusão da aula "${sub.titulo}"?`)) return;
                try {
                    const res = await fetch(`/api/courses/lessons/${encodeURIComponent(sub.dbId)}`, { method: 'DELETE' });
                    if (res.ok) {
                        // remove from DOM and refresh module listing
                        div.remove();
                        const modId = document.getElementById('video-module-select').value;
                        loadAdminModuleVideos(modId);
                    } else {
                        const data = await res.json().catch(()=>({}));
                        alert('Erro ao apagar aula: ' + (data.error || 'Erro desconhecido'));
                    }
                } catch (err) {
                    console.error(err);
                    alert('Erro de conexão ao apagar aula.');
                }
            });

            div.appendChild(span);
            div.appendChild(title);
            div.appendChild(delBtn);
            
            div.dataset.dbId = sub.dbId;
            div.draggable = true;
            
            div.addEventListener('dragstart', handleDragStart);
            div.addEventListener('dragover', handleDragOver);
            div.addEventListener('drop', handleDrop);
            div.addEventListener('dragenter', handleDragEnter);
            div.addEventListener('dragleave', handleDragLeave);
            
            reorderList.appendChild(div);
        });
    }
});

let dragSrcEl = null;

function handleDragStart(e) {
    dragSrcEl = this;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/html', this.innerHTML);
    e.dataTransfer.setData('text/plain', this.dataset.dbId);
    this.style.opacity = '0.4';
}

function handleDragOver(e) {
    if (e.preventDefault) {
        e.preventDefault();
    }
    e.dataTransfer.dropEffect = 'move';
    return false;
}

function handleDragEnter(e) {
    this.style.border = '2px dashed #6ee7b7';
}

function handleDragLeave(e) {
    this.style.border = '1px solid #444';
}

function handleDrop(e) {
    if (e.stopPropagation) {
        e.stopPropagation();
    }
    if (dragSrcEl !== this) {
        const list = document.getElementById('video-reorder-list');
        const items = Array.from(list.children);
        const srcIdx = items.indexOf(dragSrcEl);
        const targetIdx = items.indexOf(this);
        
        if (srcIdx < targetIdx) {
            this.after(dragSrcEl);
        } else {
            this.before(dragSrcEl);
        }
    }
    dragSrcEl.style.opacity = '1';
    this.style.border = '1px solid #444';
    return false;
}

document.getElementById('btn-save-video-order').addEventListener('click', async (e) => {
    e.preventDefault();
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = 'Salvando...';
    
    const items = reorderList.querySelectorAll('.reorder-item');
    const orderData = Array.from(items).map((item, idx) => ({
        id: item.dataset.dbId,
        lessonOrder: idx + 1 // Sub-lessons start at 1
    }));
    
    try {
        const res = await fetch('/api/courses/lessons/reorder', {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({ videos: orderData })
        });
        
        if (res.ok) {
            alert('Ordem atualizada com sucesso!');
            const modId = document.getElementById('video-module-select').value;
            loadAdminModuleVideos(modId);
            document.getElementById('video-reorder-container').style.display = 'none';
        } else {
            const data = await res.json();
            alert('Erro: ' + data.error);
        }
    } catch (err) {
        alert('Erro ao salvar nova ordem');
    }
    btn.disabled = false;
    btn.textContent = 'Salvar Ordem';
});

// Form Submit Handler
document.getElementById('video-edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = document.getElementById('video-id').value;
    
    const payload = {
        title: document.getElementById('video-title').value,
        vimeoId: document.getElementById('video-vimeo').value,
        duration: parseInt(document.getElementById('video-duration').value) || 0,
        requiredModality: document.getElementById('video-modality').value
    };

    if (id && !id.startsWith('main_')) {
        // Update existing
        const res = await fetch(`/api/courses/lessons/${id}`, {
            method: 'PUT',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(payload)
        });
        if(res.ok) alert('Atualizado com sucesso!');
    } else {
        // Create new
         const module = document.getElementById('video-module-select').value;
         const subjectOrder = document.getElementById('video-subject-order').value;
         const subjectName = document.getElementById('video-subject-name').value;
         
         const newPayload = { ...payload, module: parseInt(module), subjectOrder: parseInt(subjectOrder), subjectName, lessonOrder: 99 }; // 99 or auto
         
         const res = await fetch('/api/courses/lessons', {
            method: 'POST',
             headers: {'Content-Type': 'application/json'},
            body: JSON.stringify(newPayload)
         });
         if(res.ok) alert('Criado com sucesso!');
    }
    
    // Refresh
    const modId = document.getElementById('video-module-select').value;
    loadAdminModuleVideos(modId);
});

// Delete button in edit form
const btnDeleteVideo = document.getElementById('btn-delete-video');
if (btnDeleteVideo) {
    btnDeleteVideo.addEventListener('click', async (e) => {
        e.preventDefault();
        const id = btnDeleteVideo.dataset.dbId || document.getElementById('video-id').value;
        if (!id) return alert('Nenhuma aula selecionada para excluir.');
        if (!confirm('Confirma exclusão desta aula?')) return;
        try {
            const res = await fetch(`/api/courses/lessons/${encodeURIComponent(id)}`, { method: 'DELETE' });
            if (res.ok) {
                alert('Aula excluída com sucesso!');
                // Refresh UI
                const modId = document.getElementById('video-module-select').value;
                loadAdminModuleVideos(modId);
                document.getElementById('video-edit-form').style.display = 'none';
            } else {
                const data = await res.json().catch(()=>({}));
                alert('Erro ao apagar aula: ' + (data.error || 'Erro desconhecido'));
            }
        } catch (err) {
            console.error(err);
            alert('Erro de conexão ao apagar aula.');
        }
    });
}


/* --- PDF Management --- */
document.addEventListener('input', (e) => {
    if(e.target.id === 'pdf-module-select') {
        const modId = e.target.value;
        if(modId) loadAdminModulePdfs(modId);
    }
    if(e.target.id === 'pdf-subject-select') {
        const idx = e.target.selectedIndex;
        const subjectOrder = e.target.options[idx].dataset.subjectOrder;
        if(subjectOrder) {
            renderPdfList(subjectOrder);
            const sections = populatePdfSectionSelect(parseInt(subjectOrder));
            const sectionSelect = document.getElementById('pdf-section-select');
            const reorderBtn = document.getElementById('btn-reorder-pdfs');
            const reorderContainer = document.getElementById('pdf-reorder-container');

            if (sectionSelect) {
                sectionSelect.disabled = sections.length === 0;
                sectionSelect.value = sections[0] ? sections[0].key : '';
            }
            if (reorderBtn) reorderBtn.style.display = sections.length > 0 ? 'inline-block' : 'none';
            if (reorderContainer) reorderContainer.style.display = 'none';
        }
    }
    if(e.target.id === 'pdf-section-select') {
        const subjectSelect = document.getElementById('pdf-subject-select');
        const subjectOrder = subjectSelect ? parseInt(subjectSelect.value) : null;
        if (subjectOrder && e.target.value) {
            renderPdfReorderList(subjectOrder, e.target.value);
        }
    }
});

let currentPdfModuleData = null; // Can reuse currentModuleData if fetches cover both

function getPdfSectionsForSubject(subj) {
    if (!subj || !subj.materiais) return [];

    const categoryLabels = {
        teoria: 'Teoria',
        listas: 'Listas',
        gabaritos: 'Gabaritos'
    };

    const sections = [];
    Object.entries(categoryLabels).forEach(([categoryKey, categoryLabel]) => {
        const bucket = subj.materiais[categoryKey] || {};
        Object.entries(bucket).forEach(([modKey, items]) => {
            if (!Array.isArray(items) || items.length === 0) return;
            const label = modKey === 'default' ? `${categoryLabel} - Geral` : `${categoryLabel} - ${modKey}`;
            sections.push({ key: `${categoryKey}:${modKey}`, categoryKey, modKey, label, items });
        });
    });

    return sections;
}

function populatePdfSectionSelect(subjectOrder) {
    const sectionSelect = document.getElementById('pdf-section-select');
    if (!sectionSelect || !currentPdfModuleData) return [];

    const subj = currentPdfModuleData.aulas.find(s => String(s.subjectOrder) === String(subjectOrder));
    if (!subj) {
        console.warn('PDF: assunto não encontrado para subjectOrder=', subjectOrder);
        return [];
    }
    const sections = getPdfSectionsForSubject(subj);

    sectionSelect.innerHTML = '<option value="">Selecione a seção para ordenar</option>';
    sectionSelect.disabled = sections.length === 0;

    sections.forEach((section, index) => {
        const opt = document.createElement('option');
        opt.value = section.key;
        opt.textContent = `${index + 1}. ${section.label} (${section.items.length})`;
        sectionSelect.appendChild(opt);
    });

    return sections;
}

function renderPdfReorderList(subjectOrder, sectionKey) {
    if (!currentPdfModuleData) return;

    const subj = currentPdfModuleData.aulas.find(s => String(s.subjectOrder) === String(subjectOrder));
    if (!subj) {
        console.warn('PDF: assunto não encontrado para subjectOrder=', subjectOrder);
        const list = document.getElementById('pdf-reorder-list');
        if (list) list.innerHTML = '<div style="color: var(--muted);">Assunto não encontrado.</div>';
        return;
    }
    const sections = getPdfSectionsForSubject(subj);
    const section = sections.find(item => item.key === sectionKey) || sections[0];
    const list = document.getElementById('pdf-reorder-list');

    if (!list) return;
    list.innerHTML = '';

    if (!section) {
        list.innerHTML = '<div style="color: var(--muted);">Nenhum PDF encontrado para ordenar.</div>';
        return;
    }

    section.items.forEach((pdf, index) => {
        const div = document.createElement('div');
        div.className = 'reorder-item';
        div.style.padding = '10px';
        div.style.background = 'rgba(255,255,255,0.1)';
        div.style.border = '1px solid #444';
        div.style.borderRadius = '5px';
        div.style.cursor = 'grab';
        div.style.display = 'flex';
        div.style.alignItems = 'center';
        div.style.gap = '10px';

        const handle = document.createElement('span');
        handle.innerHTML = '☰';
        handle.style.color = '#ccc';

        const title = document.createElement('span');
        const displayTitle = pdf.title || pdf.filename.split('/').pop();
        title.textContent = `${index + 1}. ${displayTitle}`;

        div.appendChild(handle);
        div.appendChild(title);
        div.dataset.dbId = pdf.id;
        div.draggable = true;

        div.addEventListener('dragstart', handlePdfDragStart);
        div.addEventListener('dragover', handlePdfDragOver);
        div.addEventListener('drop', handlePdfDrop);
        div.addEventListener('dragenter', handlePdfDragEnter);
        div.addEventListener('dragleave', handlePdfDragLeave);

        list.appendChild(div);
    });
}

let dragPdfSrcEl = null;

function handlePdfDragStart(e) {
    dragPdfSrcEl = this;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', this.dataset.dbId);
    this.style.opacity = '0.4';
}

function handlePdfDragOver(e) {
    if (e.preventDefault) e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    return false;
}

function handlePdfDragEnter() {
    this.style.border = '2px dashed #6ee7b7';
}

function handlePdfDragLeave() {
    this.style.border = '1px solid #444';
}

function handlePdfDrop(e) {
    if (e.stopPropagation) e.stopPropagation();
    if (dragPdfSrcEl !== this) {
        const list = document.getElementById('pdf-reorder-list');
        const items = Array.from(list.children);
        const srcIdx = items.indexOf(dragPdfSrcEl);
        const targetIdx = items.indexOf(this);

        if (srcIdx < targetIdx) this.after(dragPdfSrcEl);
        else this.before(dragPdfSrcEl);
    }
    dragPdfSrcEl.style.opacity = '1';
    this.style.border = '1px solid #444';
    return false;
}

async function loadAdminModulePdfs(modId) {
    try {
        const res = await fetch(`/api/courses/${modId}`); // Reusing same endpoint which returns both videos and materials structure
        if(!res.ok) throw new Error('Erro ao carregar dados');
        const data = await res.json();
        currentPdfModuleData = data;

        const subjSelect = document.getElementById('pdf-subject-select');
        subjSelect.innerHTML = '<option value="">Selecione Assunto</option>';
        subjSelect.disabled = false;
        
        data.aulas.forEach((subj, idx) => {
            const opt = document.createElement('option');
            const order = subj.subjectOrder || (idx + 1);
            opt.value = order;
            opt.dataset.subjectOrder = order;
            opt.textContent = `${order}. ${subj.titulo}`;
            subjSelect.appendChild(opt);
        });

        const sectionSelect = document.getElementById('pdf-section-select');
        if (sectionSelect) {
            sectionSelect.innerHTML = '<option value="">Selecione a seção para ordenar</option>';
            sectionSelect.disabled = true;
        }

        const reorderBtn = document.getElementById('btn-reorder-pdfs');
        if (reorderBtn) reorderBtn.style.display = 'none';

        const reorderContainer = document.getElementById('pdf-reorder-container');
        if (reorderContainer) reorderContainer.style.display = 'none';

    } catch (e) {
        console.error(e);
        alert('Erro ao carregar módulo PDF.');
    }
}

function renderPdfList(subjectOrder) {
    if(!currentPdfModuleData) return;
    const subj = currentPdfModuleData.aulas.find(s => String(s.subjectOrder) === String(subjectOrder));
    if (!subj) {
        console.warn('PDF: assunto não encontrado para subjectOrder=', subjectOrder);
        const container = document.getElementById('pdf-list');
        if (container) container.innerHTML = '<p>Assunto não encontrado.</p>';
        return;
    }
    const container = document.getElementById('pdf-list');
    container.innerHTML = '';
    
    // Helper to render section
    const renderSection = (title, items) => {
        if(!items || Object.keys(items).length === 0) return;
        const div = document.createElement('div');
        div.innerHTML = `<h5>${title}</h5>`;
        
        Object.entries(items).forEach(([k, v]) => {
            const list = (Array.isArray(v) ? [...v] : [v]).sort((a, b) => {
                const orderA = Number.isFinite(a.displayOrder) ? a.displayOrder : Number.MAX_SAFE_INTEGER;
                const orderB = Number.isFinite(b.displayOrder) ? b.displayOrder : Number.MAX_SAFE_INTEGER;
                if (orderA !== orderB) return orderA - orderB;
                const titleA = String(a.title || a.filename || '');
                const titleB = String(b.title || b.filename || '');
                return titleA.localeCompare(titleB, 'pt-BR', { sensitivity: 'base' });
            });
            list.forEach(val => {
                const displayTitle = val.title || val.filename.split('/').pop();
                div.innerHTML += `<div style="font-size:0.9em; padding-left:10px; margin-bottom: 4px;">
                    <span style="color:var(--muted); font-size:0.85em;">[${k}]</span> 
                    <a href="${val.filename}" target="_blank" style="color:#6ee7b7">${escapeHtml(displayTitle)}</a> 
                    <button class="edit-pdf-btn" data-id="${val.id}" data-filename="${val.filename}" data-title="${val.title || ''}" style="font-size:0.8em; color:#facc15; border:none; background:none; cursor:pointer; margin-left:5px;">[Editar]</button>
                    <button class="delete-pdf-btn" data-id="${val.id}" style="font-size:0.8em; color:red; border:none; background:none; cursor:pointer; margin-left:5px;">[X]</button>
                </div>`;
            });
        });
        container.appendChild(div);
    };

    if (subj.materiais) {
        renderSection('Teoria', subj.materiais.teoria);
        renderSection('Listas', subj.materiais.listas);
        renderSection('Gabaritos', subj.materiais.gabaritos);
    } else {
        container.innerHTML = '<p>Nenhum material encontrado.</p>';
    }
}

document.getElementById('btn-reorder-pdfs').addEventListener('click', (e) => {
    e.preventDefault();
    const subjectSelect = document.getElementById('pdf-subject-select');
    const sectionSelect = document.getElementById('pdf-section-select');
    const subjectOrder = subjectSelect ? parseInt(subjectSelect.value) : null;
    const sectionKey = sectionSelect ? sectionSelect.value : '';

    if (!subjectOrder || !sectionKey) {
        alert('Selecione um assunto e uma seção com PDFs para ordenar.');
        return;
    }

    const reorderContainer = document.getElementById('pdf-reorder-container');
    if (reorderContainer) reorderContainer.style.display = 'flex';
    renderPdfReorderList(subjectOrder, sectionKey);
});

const reorderPdfList = document.getElementById('pdf-reorder-list');

document.getElementById('btn-save-pdf-order').addEventListener('click', async (e) => {
    e.preventDefault();
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = 'Salvando...';

    const items = reorderPdfList.querySelectorAll('.reorder-item');
    const orderData = Array.from(items).map((item, idx) => ({
        id: item.dataset.dbId,
        displayOrder: idx + 1
    }));

    try {
        const res = await fetch('/api/courses/pdfs/reorder', {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ items: orderData })
        });

        if (res.ok) {
            alert('Ordem dos PDFs atualizada com sucesso!');
            const modId = document.getElementById('pdf-module-select').value;
            const subjOrder = document.getElementById('pdf-subject-select').value;
            const sectionKey = document.getElementById('pdf-section-select').value;

            loadAdminModulePdfs(modId).then(() => {
                document.getElementById('pdf-subject-select').value = subjOrder;
                const sections = populatePdfSectionSelect(parseInt(subjOrder));
                if (sectionKey) {
                    const sectionSelect = document.getElementById('pdf-section-select');
                    if (sectionSelect) sectionSelect.value = sectionKey;
                    renderPdfReorderList(parseInt(subjOrder), sectionKey);
                } else if (sections[0]) {
                    renderPdfReorderList(parseInt(subjOrder), sections[0].key);
                }
                renderPdfList(subjOrder);
            });

            const reorderContainer = document.getElementById('pdf-reorder-container');
            if (reorderContainer) reorderContainer.style.display = 'none';
        } else {
            const data = await res.json();
            alert('Erro: ' + data.error);
        }
    } catch (err) {
        alert('Erro ao salvar nova ordem dos PDFs');
    }

    btn.disabled = false;
    btn.textContent = 'Salvar Ordem';
});

// Handler for adding new PDF
document.getElementById('pdf-add-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const modId = document.getElementById('pdf-module-select').value;
    const subjOrderIdx = parseInt(document.getElementById('pdf-subject-select').value);
    
    // We need subjectName and REAL subjectOrder
    if(!currentPdfModuleData) return;
    const subj = currentPdfModuleData.aulas.find(s => String(s.subjectOrder) === String(subjOrderIdx));
    if (!subj) {
        console.warn('PDF add: assunto não encontrado para subjectOrder=', subjOrderIdx);
        return;
    }
    
    // Use real subjectOrder from DB object, fallback to index
    const subjectOrder = subj.subjectOrder || subjOrderIdx;
    const subjectName = subj.titulo;

    const category = document.getElementById('pdf-category').value;
    const modality = document.getElementById('pdf-modality').value;
    const filename = document.getElementById('pdf-filename').value;
    const title = document.getElementById('pdf-title').value;

    try {
        const res = await fetch('/api/courses/pdfs', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
                module: parseInt(modId),
                subjectOrder: parseInt(subjectOrder),
                subjectName,
                category,
                modality: modality || 'default',
                filename,
                title
            })
        });

        if(res.ok) {
            alert('PDF adicionado com sucesso!');
            // Refresh list
            loadAdminModulePdfs(modId).then(() => {
                 document.getElementById('pdf-subject-select').value = subjOrderIdx;
                  populatePdfSectionSelect(subjOrderIdx);
                 renderPdfList(subjOrderIdx);
            });
            e.target.reset();
        } else {
            alert('Erro ao adicionar PDF.');
        }

    } catch (err) {
        console.error(err);
        alert('Erro de servidor.');
    }
});

// Delete/Edit PDF Handler
document.getElementById('pdf-list').addEventListener('click', async (e) => {
    if(e.target.classList.contains('edit-pdf-btn')) {
        const id = e.target.getAttribute('data-id');
        const oldFilename = e.target.getAttribute('data-filename');
        const oldTitle = e.target.getAttribute('data-title') || '';
        
        const filename = prompt('Digite o novo caminho/URL do PDF:', oldFilename);
        if (filename === null) return; // Cancelled
        
        const title = prompt('Digite o novo título (opcional):', oldTitle);
        if (title === null) return; // Cancelled
        
        try {
            const res = await fetch(`/api/courses/pdfs/${id}`, {
                method: 'PUT',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({ filename, title })
            });

            if(res.ok) {
                // Refresh
                const modId = document.getElementById('pdf-module-select').value;
                const subjOrderIdx = parseInt(document.getElementById('pdf-subject-select').value);
                loadAdminModulePdfs(modId).then(() => {
                    document.getElementById('pdf-subject-select').value = subjOrderIdx;
                    populatePdfSectionSelect(subjOrderIdx);
                    renderPdfList(subjOrderIdx);
                });
            } else {
                alert('Erro ao atualizar PDF');
            }
        } catch(err) {
            console.error(err);
            alert('Erro de conexão');
        }
    }

    if(e.target.classList.contains('delete-pdf-btn')) {
        if(!confirm('Tem certeza que deseja excluir este PDF?')) return;
        const id = e.target.getAttribute('data-id');
        try {
            const res = await fetch(`/api/courses/pdfs/${id}`, { method: 'DELETE' });
            if(res.ok) {
                // Refresh
                const modId = document.getElementById('pdf-module-select').value;
                const subjOrderIdx = parseInt(document.getElementById('pdf-subject-select').value);
                loadAdminModulePdfs(modId).then(() => {
                    document.getElementById('pdf-subject-select').value = subjOrderIdx;
                    populatePdfSectionSelect(subjOrderIdx);
                    renderPdfList(subjOrderIdx);
                });
            } else {
                alert('Erro ao excluir PDF');
            }
        } catch(err) {
            console.error(err);
            alert('Erro de conexão');
        }
    }
});



// ---- COUPON MANAGEMENT ----
const couponAddForm = document.getElementById('coupon-add-form');
const couponsList = document.getElementById('coupons-list');
const couponMsg = document.getElementById('coupon-msg');

async function loadCoupons() {
    try {
        const res = await fetch('/api/coupons', {
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}` // Adjust as needed
            }
        });
        if (!res.ok) throw new Error('Falha ao carregar cupons');
        const coupons = await res.json();
        
        if (!couponsList) return;
        couponsList.innerHTML = '';
        
        if (coupons.length === 0) {
            couponsList.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:15px; color:var(--muted);">Nenhum cupom cadastrado.</td></tr>';
            return;
        }

        coupons.forEach(c => {
            const tr = document.createElement('tr');
            const isFixed = c.type === 'FIXED_PRICE';
            const displayDiscount = isFixed ? `R$ ${c.discount.toFixed(2)}` : `${c.discount}%`;
            tr.innerHTML = `
                <td style="font-weight:bold; color:var(--accent);">${c.code}</td>
                <td>${displayDiscount}</td>
                <td>
                    <button class="delete-coupon-btn admin-btn secondary" data-id="${c.id}" style="padding:4px 8px; font-size:0.8em; background: rgba(255,0,0,0.1); border:1px solid rgba(255,0,0,0.3); color:#ff4d4d;">Apagar</button>
                </td>
            `;
            couponsList.appendChild(tr);
        });

        // Add event listeners to delete buttons
        document.querySelectorAll('.delete-coupon-btn').forEach(btn => {
            btn.addEventListener('click', async (e) => {
                const id = e.target.getAttribute('data-id');
                if(confirm('Tem certeza que deseja apagar este cupom?')) {
                    await deleteCoupon(id);
                }
            });
        });

    } catch (err) {
        console.error(err);
        if (couponsList) couponsList.innerHTML = '<tr><td colspan="3" style="text-align:center; padding:15px; color:#ff4d4d;">Erro ao carregar cupons.</td></tr>';
    }
}

async function deleteCoupon(id) {
    try {
        const res = await fetch(`/api/coupons/${id}`, {
            method: 'DELETE',
            headers: {
                'Authorization': `Bearer ${localStorage.getItem('token')}` // Adjust as needed
            }
        });
        if (res.ok) {
            loadCoupons();
        } else {
            alert('Erro ao apagar cupom.');
        }
    } catch (err) {
        console.error('Erro:', err);
        alert('Erro de conexão ao apagar cupom.');
    }
}

if (couponAddForm) {
    couponAddForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        const codeInput = document.getElementById('coupon-code');
        const typeInput = document.getElementById('coupon-type');
        const discountInput = document.getElementById('coupon-discount');
        
        try {
            if (couponMsg) {
                couponMsg.textContent = 'Criando...';
                couponMsg.style.color = 'var(--muted)';
            }

            const res = await fetch('/api/coupons', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${localStorage.getItem('token')}` // Adjust as needed
                },
                body: JSON.stringify({
                    code: codeInput.value,
                    type: typeInput ? typeInput.value : 'PERCENTAGE',
                    discount: discountInput.value
                })
            });

            const data = await res.json();

            if (res.ok) {
                if (couponMsg) {
                    couponMsg.textContent = data.message || 'Cupom criado!';
                    couponMsg.style.color = '#4ade80';
                }
                codeInput.value = '';
                discountInput.value = '';
                loadCoupons();
                
                setTimeout(() => { if (couponMsg) couponMsg.textContent = ''; }, 3000);
            } else {
                if (couponMsg) {
                    couponMsg.textContent = data.error || 'Erro ao criar cupom.';
                    couponMsg.style.color = '#ff4d4d';
                }
            }
        } catch (err) {
            console.error('Erro:', err);
            if (couponMsg) {
                couponMsg.textContent = 'Erro de conexão ao criar cupom.';
                couponMsg.style.color = '#ff4d4d';
            }
        }
    });
}
loadCoupons();
