// --- CONFIGURAÇÃO INICIAL ---
// PUBLIC KEY DE PRODUÇÃO (Começa com "APP_USR-")
const mp = new MercadoPago('APP_USR-f2069842-413b-44c0-89c4-9ede49a0e6c1');

// Lógica para definir a URL da API automaticamente
// No Vercel (Prod ou Dev), a API está no mesmo domínio/porta
const API_BASE_URL = ''; 
// Se precisar rodar o backend separado localmente (ex: node server.js na porta 4000), descomente abaixo:
// const API_BASE_URL = 'http://localhost:4000';

let paymentMethodId = '';
let selectedCardBin = '';
let installmentRequestId = 0;
let intervaloVerificacao = null;
let submissionInProgress = false;

function createCheckoutRequestId() {
    return globalThis.crypto?.randomUUID?.() || `checkout-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function checkoutReference(requestId) {
    return requestId ? ` Referência: ${requestId}.` : '';
}

function setCheckoutFeedback(message, scrollTarget = null) {
    const feedback = document.getElementById('checkout-feedback');
    if (feedback) feedback.textContent = message;
    if (scrollTarget === 'status') {
        document.querySelector('.payment-box')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } else if (scrollTarget === 'message') {
        feedback?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
}

// --- PREÇOS LOCAIS (mesmas regras do backend) ---
const FRONT_PRECOS = {
    TIER_4: { COM: 999.90, SEM: 609.90 }
};

function calcularPrecoFrontend(modality) {
    return (modality === 'COM_MATERIAL') ? FRONT_PRECOS.TIER_4.COM : FRONT_PRECOS.TIER_4.SEM;
}

function formatarReal(valor) {
    return Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

function atualizarResumoPreco() {
    const summary = document.getElementById('checkout-price-summary');
    const modalidade = document.getElementById('modalidade')?.value;
    const pagamento = document.getElementById('pagamento')?.value;
    const parcelas = Number(document.getElementById('parcelas')?.value) || 1;
    if (!summary) return;

    if (!modalidade) {
        summary.innerText = 'Selecione uma modalidade para ver o valor.';
        return;
    }

    const total = calcularPrecoFrontend(modalidade);
    const parcelamento = pagamento === 'cartao'
        ? ` — ${parcelas}x (total ${formatarReal(total)})`
        : '';

    summary.innerText = `Total: ${formatarReal(total)}${parcelamento}`;
}

function normalizeCoupon(code) {
    if (!code) return '';
    const cup = String(code || '')
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .replace(/\s+/g, '')
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase();
    return cup;
}

async function fetchCouponData(couponRaw) {
    const cup = normalizeCoupon(couponRaw);
    if (!cup) return null;
    try {
        const response = await fetch(`/api/coupons/validate/${cup}`);
        if (response.ok) {
            const data = await response.json();
            if (data.valid && data.coupon) {
                return data.coupon;
            }
        }
    } catch (e) {
        console.error("Erro ao validar cupom", e);
    }
    return null;
}

let couponTimeout;
async function updateCouponPreview() {
    try {
        const feedback = document.getElementById('coupon-feedback');
        if (!feedback) return;

        const cupInput = document.getElementById('input-cupom');
        const modalidadeEl = document.getElementById('modalidade');
        const pagamentoEl = document.getElementById('pagamento');

        const cup = cupInput ? cupInput.value.trim() : '';
        clearTimeout(couponTimeout);
        const modality = modalidadeEl ? modalidadeEl.value : '';
        const pagamento = pagamentoEl ? pagamentoEl.value : 'pix';

        atualizarResumoPreco();

        if (!modality) {
            feedback.innerText = '';
            return;
        }

        const base = calcularPrecoFrontend(modality);
        let final = base;

        // Se não houver cupom digitado, limpa mensagem
        if (!cup) {
            feedback.innerText = '';
            if (selectedCardBin) refreshCardInstallments();
            return;
        }

        couponTimeout = setTimeout(async () => {
            const couponData = await fetchCouponData(cup);
            if (couponData) {
                if (couponData.type === 'FIXED_PRICE') {
                    final = couponData.discount;
                } else {
                    final = Number((base * (1 - couponData.discount / 100)).toFixed(2));
                }
                if (final <= 0 || final > base) {
                    feedback.innerHTML = '<span style="color:red;">Cupom não aplicável a esta modalidade</span>';
                    if (selectedCardBin) refreshCardInstallments();
                    return;
                }

                feedback.innerHTML = `Valor com cupom: <strong style="color:var(--highlight);">${formatarReal(final)}</strong>` +
                    (pagamento === 'cartao' ? ' — parcelas sem acréscimo disponíveis para este cartão' : '');
                atualizarResumoPreco();
            } else {
                feedback.innerHTML = `<span style="color:red;">Cupom inválido</span>`;
            }
            if (selectedCardBin) refreshCardInstallments();
        }, 500);

    } catch (e) {
        console.warn('Erro ao atualizar preview do cupom:', e.message || e);
    }
}

// 1. MÁSCARAS DE INPUT (FORMATACAO AUTOMÁTICA)

// (Adiciona a / automaticamente na data)
document.getElementById('cardExpiration').addEventListener('input', function (e) {
    let input = e.target.value.replace(/\D/g, ''); // Remove letras
    if (input.length > 2) {
        input = input.substring(0, 2) + '/' + input.substring(2, 4);
    }
    e.target.value = input;
});

// (Adiciona espaço a cada 4 dígitos do N do cartão)
document.getElementById('cardNumber').addEventListener('input', function (e) {
    let input = e.target.value.replace(/\D/g, ''); // Remove letras
    input = input.substring(0, 16); // Limita a 16 números
    if (input.length > 0) {
        input = input.match(/.{1,4}/g).join(' '); // Espaço a cada 4
    }
    e.target.value = input;
});

// --- MÁSCARA CPF (em tempo real) ---
const cpfField = document.getElementById('cpf');
if (cpfField) {
    cpfField.addEventListener('input', function (e) {
        const raw = e.target.value.replace(/\D/g, '');
        e.target.value = (typeof window.formatCPF === 'function') ? window.formatCPF(raw) : raw;
    });
}

// --- MÁSCARA TELEFONE (em tempo real) ---
const phoneField = document.getElementById('telefone');
if (phoneField) {
    phoneField.addEventListener('input', function (e) {
        let v = e.target.value.replace(/\D/g, '').slice(0, 11); // até 11 dígitos (DD + 9)
        if (v.length <= 2) {
            e.target.value = v;
            return;
        }

        const ddd = v.slice(0, 2);
        const rest = v.slice(2);

        if (rest.length <= 4) {
            e.target.value = `(${ddd}) ${rest}`;
        } else if (rest.length <= 7) {
            e.target.value = `(${ddd}) ${rest.slice(0, rest.length - 4)}-${rest.slice(-4)}`;
        } else { // 9 dígitos no corpo
            e.target.value = `(${ddd}) ${rest.slice(0, 5)}-${rest.slice(5)}`;
        }
    });
}

function resetInstallmentOptions(message) {
    const select = document.getElementById('parcelas');
    const feedback = document.getElementById('installment-feedback');
    select.innerHTML = '';
    select.disabled = true;
    const option = document.createElement('option');
    option.value = '';
    option.textContent = message;
    select.appendChild(option);
    feedback.textContent = message;
}

async function refreshCardInstallments() {
    const requestId = ++installmentRequestId;
    const select = document.getElementById('parcelas');
    const previousSelection = select.value;
    const cardNumber = document.getElementById('cardNumber').value.replace(/\D/g, '');
    const bin = cardNumber.slice(0, 6);
    selectedCardBin = /^\d{6}$/.test(bin) ? bin : '';
    paymentMethodId = '';
    resetInstallmentOptions('Consultando opções sem acréscimo...');

    if (!selectedCardBin || document.getElementById('pagamento').value !== 'cartao') {
        resetInstallmentOptions('Informe o cartão para consultar');
        return;
    }

    try {
        const paymentMethods = await mp.getPaymentMethods({ bin: selectedCardBin });
        if (requestId !== installmentRequestId) return;

        const cardMethod = paymentMethods.results?.find((method) => method.payment_type_id === 'credit_card');
        if (!cardMethod) {
            resetInstallmentOptions('Não foi possível identificar um cartão de crédito válido.');
            return;
        }

        paymentMethodId = cardMethod.id;
        const params = new URLSearchParams({
            bin: selectedCardBin,
            modality: document.getElementById('modalidade').value,
            coupon: document.getElementById('input-cupom')?.value || '',
            paymentMethodId
        });
        const response = await fetch(`${API_BASE_URL}/api/enrollment/installments?${params}`);
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Não foi possível consultar parcelas.');
        if (requestId !== installmentRequestId) return;

        const feedback = document.getElementById('installment-feedback');
        select.innerHTML = '';
        if (!result.options.length) {
            resetInstallmentOptions('Este cartão não tem parcelas sem acréscimo disponíveis. Use Pix ou outro cartão.');
            return;
        }

        result.options.forEach((installment) => {
            const option = document.createElement('option');
            option.value = `${installment.issuerId}:${installment.installments}`;
            option.dataset.issuerId = installment.issuerId;
            option.dataset.installments = String(installment.installments);
            option.textContent = `${installment.installments}x de ${formatarReal(installment.installmentAmount)} — total ${formatarReal(installment.totalAmount)}`;
            select.appendChild(option);
        });
        if ([...select.options].some((option) => option.value === previousSelection)) {
            select.value = previousSelection;
        }
        select.disabled = false;
        feedback.textContent = `Opções consultadas para total de ${formatarReal(result.amount)}.`;
        atualizarResumoPreco();
    } catch (error) {
        if (requestId !== installmentRequestId) return;
        paymentMethodId = '';
        resetInstallmentOptions(error.message || 'Falha ao consultar parcelas sem acréscimo.');
        console.error('Erro ao consultar parcelas:', error);
    }
}

let installmentRefreshTimer;
document.getElementById('cardNumber').addEventListener('input', () => {
    clearTimeout(installmentRefreshTimer);
    installmentRefreshTimer = setTimeout(refreshCardInstallments, 250);
});

// --- Escolha explícita para uma cobrança pendente ---
function showPendingPaymentModal() {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.style.position = 'fixed';
        overlay.style.left = '0';
        overlay.style.top = '0';
        overlay.style.width = '100%';
        overlay.style.height = '100%';
        overlay.style.background = 'rgba(0,0,0,0.6)';
        overlay.style.display = 'flex';
        overlay.style.alignItems = 'center';
        overlay.style.justifyContent = 'center';
        overlay.style.zIndex = '10000';

        const box = document.createElement('div');
        box.style.maxWidth = '520px';
        box.style.width = '90%';
        box.style.background = '#0b0b0b';
        box.style.padding = '20px';
        box.style.borderRadius = '12px';
        box.style.boxShadow = '0 10px 30px rgba(0,0,0,0.7)';
        box.style.color = '#fff';
        box.style.textAlign = 'center';
        box.setAttribute('role', 'dialog');
        box.setAttribute('aria-modal', 'true');
        box.setAttribute('aria-labelledby', 'pending-payment-title');

        const title = document.createElement('h2');
        title.id = 'pending-payment-title';
        title.innerText = 'Cobrança pendente encontrada';
        title.style.marginBottom = '12px';
        title.style.fontSize = '1.2rem';

        const msg = document.createElement('p');
        msg.style.marginBottom = '18px';
        msg.style.lineHeight = '1.4';
        msg.innerText = 'Você pode acompanhar a cobrança existente ou cancelá-la para tentar novamente com os dados atuais. Uma nova tentativa só será enviada depois da confirmação do cancelamento.';

        const actions = document.createElement('div');
        actions.style.display = 'flex';
        actions.style.justifyContent = 'flex-end';
        actions.style.flexWrap = 'wrap';
        actions.style.gap = '12px';

        const finish = (choice) => {
            document.removeEventListener('keydown', closeOnEscape);
            if (overlay.parentNode) overlay.parentNode.removeChild(overlay);
            resolve(choice);
        };
        const closeOnEscape = (event) => {
            if (event.key === 'Escape') finish(null);
        };
        document.addEventListener('keydown', closeOnEscape);

        const addAction = (label, value, background, border = 'none') => {
            const button = document.createElement('button');
            button.type = 'button';
            button.innerText = label;
            button.style.padding = '10px 16px';
            button.style.borderRadius = '6px';
            button.style.border = border;
            button.style.background = background;
            button.style.color = '#fff';
            button.style.cursor = 'pointer';
            button.addEventListener('click', () => finish(value));
            actions.appendChild(button);
        };

        addAction('Voltar', null, '#111', '1px solid #444');
        addAction('Acompanhar cobrança', 'resume', '#176b48');
        addAction('Cancelar e tentar novamente', 'replace', '#9d4edd');

        overlay.addEventListener('click', (event) => {
            if (event.target === overlay) finish(null);
        });
        box.appendChild(title);
        box.appendChild(msg);
        box.appendChild(actions);
        overlay.appendChild(box);
        document.body.appendChild(overlay);
        actions.querySelector('button')?.focus();
    });
}

// 3. CONTROLE DE VISIBILIDADE (CARTÃO/PIX)
document.getElementById('pagamento').addEventListener('change', function () {
    const formaPagamento = this.value;
    const cardFields = document.getElementById('card-fields');

    if (formaPagamento === 'cartao') {
        cardFields.style.display = 'block';
        refreshCardInstallments();
    } else {
        installmentRequestId += 1;
        cardFields.style.display = 'none';
        paymentMethodId = '';
        selectedCardBin = '';
        resetInstallmentOptions('Informe o cartão para consultar');
    }
});

// 4. CONTROLE DOS TERMOS (Reseta se desmarcar)
document.getElementById('termos').addEventListener('change', function () {
    if (!this.checked) {
        if (intervaloVerificacao) clearInterval(intervaloVerificacao);
        const qrBox = document.querySelector('.qr-placeholder');
        qrBox.innerHTML = '<p>O QR Code aparecerá aqui após gerar o pagamento.</p>';
        qrBox.style.opacity = '0.7';
        qrBox.style.border = '2px dashed var(--color-lime-green)';
    }
});

// 5. SUBMISSÃO DO FORMULÁRIO
document.querySelector('.checkout-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submissionInProgress) return;

    submissionInProgress = true;
    const submitButton = document.querySelector('.btn-submit');
    submitButton.disabled = true;
    submitButton.innerText = 'PROCESSANDO...';
    setCheckoutFeedback('Preparando o pagamento...');
    try {
        await processCheckout();
    } catch (error) {
        console.error('Erro ao finalizar inscrição:', error);
        setCheckoutFeedback(error.message || 'Não foi possível iniciar o pagamento.', 'message');
    } finally {
        submissionInProgress = false;
        submitButton.disabled = false;
        submitButton.innerText = 'GERAR PAGAMENTO';
    }
});

async function processCheckout() {
    // --- VALIDAÇÃO DE CPF (front-end) ---
    const cpfInput = document.getElementById('cpf');
    const cpfValue = cpfInput.value || '';
    // Se a função isValidCPF estiver disponível (foi adicionada em validateCpf.js), use-a
    if (typeof window.isValidCPF === 'function') {
        if (!window.isValidCPF(cpfValue)) {
            alert('CPF inválido. Verifique o número e tente novamente.');
            cpfInput.focus();
            return;
        }
    }

    // Formata visualmente o CPF (opcional)
    if (typeof window.formatCPF === 'function') {
        cpfInput.value = window.formatCPF(cpfValue);
    }

    const termosAceitos = document.getElementById('termos').checked;
    if (!termosAceitos) {
        alert("Você precisa ler e aceitar os Termos de Uso e Contrato para continuar.");
        return;
    }

    // Captura dados básicos (AGORA INCLUINDO O CUPOM)
    const dadosBasicos = {
        name: document.getElementById('nome').value,
        email: document.getElementById('email').value,
        phone: document.getElementById('telefone').value,
        cpf: document.getElementById('cpf').value,
        modality: document.getElementById('modalidade').value,
        paymentMethod: document.getElementById('pagamento').value,
        requestId: createCheckoutRequestId(),
        // Captura o cupom, verificando se o elemento existe para evitar erros
        coupon: document.getElementById('input-cupom') ? document.getElementById('input-cupom').value : ''
    };

    if (!dadosBasicos.modality) return alert("Selecione a modalidade!");

    // Limpa intervalo anterior se existir
    if (intervaloVerificacao) clearInterval(intervaloVerificacao);

    // --- PRE-CHECK: identifica cobranças pendentes antes de enviar outro cartão ---
    try {
        const cpfClean = (dadosBasicos.cpf || '').replace(/\D/g, '');
        if (cpfClean) {
            const params = new URLSearchParams({ cpf: cpfClean, requestId: dadosBasicos.requestId });
            const check = await fetch(`${API_BASE_URL}/api/enrollment/existing?${params}`);
            if (!check.ok) throw new Error('Não foi possível verificar se há uma cobrança pendente.');

            const info = await check.json();
            if (info.exists && info.status === 'PENDING' && info.paymentId) {
                const action = await showPendingPaymentModal();
                if (!action) {
                    setCheckoutFeedback('A cobrança pendente foi mantida. Nenhuma nova tentativa foi enviada.');
                    return;
                }

                dadosBasicos.pendingPaymentAction = action;
                if (action === 'resume') {
                    dadosBasicos.coupon = '';
                    setCheckoutFeedback('Consultando a cobrança existente...', 'status');
                    await enviarParaBackend(dadosBasicos);
                    return;
                }
            }
        }
    } catch (err) {
        console.warn('Erro ao checar inscrição existente:', err.message);
    setCheckoutFeedback((err.message || 'Não foi possível verificar a cobrança anterior. Tente novamente.') + checkoutReference(dadosBasicos.requestId), 'message');
        return;
    }

    // --- VALIDAÇÃO DO CUPOM PARA UMA NOVA TENTATIVA ---
    const cupomDigitado = (dadosBasicos.coupon || '').trim().toUpperCase();
    if (cupomDigitado) {
        const couponData = await fetchCouponData(cupomDigitado);
        if (!couponData) {
            alert("❌ Cupom inválido! Verifique-o e tente novamente.");
            return;
        }
    }

    // --- LÓGICA DO CARTÃO DE CRÉDITO ---
    if (dadosBasicos.paymentMethod === 'cartao') {
        clearTimeout(installmentRefreshTimer);
        await refreshCardInstallments();
        const installmentOption = document.getElementById('parcelas').selectedOptions[0];
        if (!paymentMethodId || !selectedCardBin || !installmentOption?.dataset.issuerId) {
            setCheckoutFeedback('Informe um cartão e aguarde a consulta das parcelas sem acréscimo.', 'message');
            return;
        }

        try {
            const expiracao = document.getElementById('cardExpiration').value;

            // Valida formato da data antes de tentar processar
            if (!expiracao.includes('/') || expiracao.length !== 5) {
                setCheckoutFeedback('Data de validade inválida. Digite todos os números.', 'message');
                return;
            }

            const cardData = {
                cardNumber: document.getElementById('cardNumber').value.replace(/\s/g, ''), // Tira espaços
                cardholderName: document.getElementById('cardholderName').value,
                cardExpirationMonth: expiracao.split('/')[0],
                cardExpirationYear: '20' + expiracao.split('/')[1], // Assume ano 20xx
                securityCode: document.getElementById('securityCode').value,
                identification: {
                    type: 'CPF',
                    number: dadosBasicos.cpf.replace(/\D/g, '') // Apenas números do CPF
                }
            };

            // GERA O TOKEN SEGURO COM O MERCADO PAGO
            const tokenResponse = await mp.createCardToken(cardData);

            // Anexa dados de pagamento ao objeto de envio
            dadosBasicos.token = tokenResponse.id;
            dadosBasicos.installments = Number(installmentOption.dataset.installments);
            dadosBasicos.paymentMethodId = paymentMethodId;
            dadosBasicos.cardBin = selectedCardBin;
            dadosBasicos.issuerId = installmentOption.dataset.issuerId;

            await enviarParaBackend(dadosBasicos);

        } catch (error) {
            console.error("Erro no cartão:", error);
            const msg = error.message || "Verifique número, validade e CVV.";
            setCheckoutFeedback('Não foi possível processar o cartão: ' + msg, 'message');
        }
    }
    // --- LÓGICA DO PIX / BOLETO ---
    else {
        dadosBasicos.installments = 1;
        await enviarParaBackend(dadosBasicos);
    }
}

// FUNÇÃO DE ENVIO PARA O SERVIDOR
async function enviarParaBackend(payload, pendingChoiceRetry = false) {
    try {
        setCheckoutFeedback(
            payload.pendingPaymentAction === 'resume'
                ? 'Consultando a cobrança existente...'
                : 'Enviando a tentativa de pagamento...'
        );
        const response = await fetch(`${API_BASE_URL}/api/enrollment/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        const resultado = await response.json();

        if (response.status === 409 && resultado.pendingActionRequired) {
            if (pendingChoiceRetry) {
                setCheckoutFeedback((resultado.error || 'A cobrança mudou de estado. Atualize a página e tente novamente.') + checkoutReference(resultado.requestId || payload.requestId), 'message');
                return;
            }
            const action = await showPendingPaymentModal();
            if (!action) {
                setCheckoutFeedback('A cobrança pendente foi mantida. Nenhuma nova tentativa foi enviada.');
                return;
            }
            payload.pendingPaymentAction = action;
            return enviarParaBackend(payload, true);
        }

        // 409 -> Já pago
        if (response.status === 409) {
            if (resultado.status === 'approved') {
                alert('Este pagamento já foi aprovado. Você será direcionado para o curso.');
                window.location.href = "/";
                return;
            }
            setCheckoutFeedback((resultado.error || 'Usuário já possui inscrição paga.') + checkoutReference(resultado.requestId || payload.requestId), 'message');
            return;
        }

        if (!response.ok) {
            setCheckoutFeedback('Erro: ' + (resultado.error || 'Erro desconhecido') + checkoutReference(resultado.requestId || payload.requestId), 'message');
            return;
        }

        if (resultado.status === 'approved') {
            setCheckoutFeedback('Pagamento aprovado. Redirecionando para o curso...');
            alert('Pagamento aprovado com sucesso! Bem-vindo(a) ao curso.');
            window.location.href = '/';
            return;
        }

        if (resultado.resume) {
            if (resultado.paymentMethod === 'cartao') {
                mostrarStatusCartao(resultado);
            } else {
                mostrarPix(resultado);
            }
            return;
        }

        if (payload.paymentMethod === 'pix') {
            mostrarPix(resultado);
        } else if (payload.paymentMethod === 'cartao') {
            if (resultado.status === 'approved') {
                alert("Pagamento Aprovado com Sucesso! Bem-vindo(a) ao curso.");
                window.location.href = "/";
            } else {
                mostrarStatusCartao(resultado);
            }
        }

    } catch (error) {
        console.error(error);
        setCheckoutFeedback('Não foi possível confirmar o resultado do pagamento. Não tente pagar novamente agora; aguarde a reconciliação ou contate o suporte.' + checkoutReference(payload.requestId), 'message');
    }
}

function mostrarStatusCartao(resultado) {
    const qrBox = document.querySelector('.qr-placeholder');
    const prefix = resultado.resume ? 'Cobrança anterior localizada. ' : '';
    const statusMessage = resultado.message || `Pagamento no cartão ${resultado.status === 'approved' ? 'aprovado' : 'em processamento'}: ${resultado.status || 'aguardando confirmação'}.`;
    qrBox.textContent = `${prefix}${statusMessage}`;
    qrBox.style.opacity = '1';
    qrBox.style.border = '2px solid #39ff14';
    setCheckoutFeedback(statusMessage + ' A cobrança está sendo acompanhada no painel de status.' + checkoutReference(resultado.requestId), 'status');

    if (resultado.paymentId && resultado.status !== 'approved') {
        startPaymentPolling(resultado.paymentId, resultado.requestId);
    }
}

function startPaymentPolling(paymentId, requestId) {
    if (intervaloVerificacao) clearInterval(intervaloVerificacao);
    let checking = false;

    intervaloVerificacao = setInterval(async () => {
        if (checking) return;
        checking = true;
        try {
            const params = new URLSearchParams();
            if (requestId) params.set('requestId', requestId);
            const statusUrl = `${API_BASE_URL}/api/enrollment/status/${encodeURIComponent(paymentId)}${params.size ? `?${params}` : ''}`;
            const response = await fetch(statusUrl);
            const statusResult = await response.json();
            if (statusResult.status === 'approved') {
                clearInterval(intervaloVerificacao);
                intervaloVerificacao = null;
                alert('Pagamento confirmado! Bem-vindo(a) ao curso.');
                window.location.href = "/";
            } else if (['rejected', 'cancelled', 'refunded', 'amount_mismatch', 'not_current_payment'].includes(statusResult.status)) {
                clearInterval(intervaloVerificacao);
                intervaloVerificacao = null;
                const terminalMessage = statusResult.message || 'Esta tentativa de pagamento foi encerrada.';
                document.querySelector('.qr-placeholder').textContent = terminalMessage;
                setCheckoutFeedback(terminalMessage + checkoutReference(statusResult.requestId || requestId), 'message');
            } else if (!response.ok) {
                clearInterval(intervaloVerificacao);
                intervaloVerificacao = null;
                const queryMessage = statusResult.message || statusResult.error || 'Não foi possível confirmar a cobrança.';
                setCheckoutFeedback(queryMessage + ' Não tente pagar novamente agora; aguarde a reconciliação ou contate o suporte.' + checkoutReference(statusResult.requestId || requestId), 'message');
            } else if (statusResult.message) {
                setCheckoutFeedback(statusResult.message + checkoutReference(statusResult.requestId || requestId), 'status');
            }
        } catch (error) {
            console.error('Erro ao verificar status do pagamento:', error);
            setCheckoutFeedback('Não foi possível consultar a atualização da cobrança. Não tente pagar novamente agora; aguarde a reconciliação ou contate o suporte.' + checkoutReference(requestId), 'message');
        } finally {
            checking = false;
        }
    }, 3000);
}

function mostrarPix(resultado) {
    const { qrCodeBase64, qrCodeCopyPaste } = resultado.payment || {};
    const { paymentId, valor } = resultado;
    const qrBox = document.querySelector('.qr-placeholder');

    qrBox.innerHTML = `
        <div style="text-align: center; gap: 15px; display: flex; flex-direction: column; align-items: center;">
            <h4 style="color: #fff;">Valor: <strong style="color: #39ff14;">${formatarReal(valor)}</strong></h4>
            <p style="color:#39ff14; font-weight:bold;">Escaneie o QR Code:</p>
            <img src="data:image/png;base64,${qrCodeBase64}" style="width:200px; border-radius:10px; border: 4px solid white;">
            <textarea readonly style="width:100%; margin-top:10px; background: #222; color: #fff; padding: 10px; border-radius: 5px;">${qrCodeCopyPaste}</textarea>
        </div>
    `;
    qrBox.style.opacity = "1";
    qrBox.style.border = "2px solid #39ff14";
    const pixMessage = resultado.message || 'O pagamento Pix está disponível no painel de status.';
    setCheckoutFeedback(pixMessage + ' A cobrança está sendo acompanhada no painel de status.' + checkoutReference(resultado.requestId), 'status');

    startPaymentPolling(paymentId, resultado.requestId);
}


// --- LÓGICA DO MODAL DE CONTRATO ---
const modal = document.getElementById('modal-contrato');
const btnAbrir = document.getElementById('btn-abrir-contrato');
const btnFechar = document.querySelector('.btn-fechar-modal');
const spanFechar = document.querySelector('.close-modal');

// Abrir Modal
btnAbrir.addEventListener('click', (e) => {
    e.preventDefault(); // Impede o link de recarregar a página
    modal.style.display = 'flex'; // Mostra o modal (flex para centralizar)
});

// Fechar Modal (Botão Inferior)
btnFechar.addEventListener('click', () => {
    modal.style.display = 'none';
});

// Fechar Modal (X no canto)
spanFechar.addEventListener('click', () => {
    modal.style.display = 'none';
});

// Fechar se clicar fora da caixa (no fundo escuro)
window.addEventListener('click', (e) => {
    if (e.target == modal) {
        modal.style.display = 'none';
    }
});

// Inicializa preview do cupom e listeners associados
document.addEventListener('DOMContentLoaded', () => {
    const cupInput = document.getElementById('input-cupom');
    const parcelasEl = document.getElementById('parcelas');
    const modalidadeEl = document.getElementById('modalidade');
    const pagamentoEl = document.getElementById('pagamento');

    if (cupInput) cupInput.addEventListener('input', updateCouponPreview);
    if (parcelasEl) parcelasEl.addEventListener('change', updateCouponPreview);
    if (modalidadeEl) modalidadeEl.addEventListener('change', () => {
        updateCouponPreview();
        if (selectedCardBin) refreshCardInstallments();
    });
    if (pagamentoEl) pagamentoEl.addEventListener('change', updateCouponPreview);

    // chamada inicial caso tenha valor preenchido ao carregar
    setTimeout(updateCouponPreview, 200);
});