const PAYMENT_DETAIL_MESSAGES = {
    cc_rejected_bad_filled_card_number: 'Confira o número do cartão e tente novamente.',
    cc_rejected_bad_filled_date: 'Confira a validade do cartão e tente novamente.',
    cc_rejected_bad_filled_security_code: 'Confira o código de segurança e tente novamente.',
    cc_rejected_bad_filled_other: 'Confira os dados do cartão e tente novamente.',
    cc_rejected_bad_filled_cardholder_name: 'Confira o nome impresso no cartão e tente novamente.',
    cc_rejected_bad_filled_identification_number: 'Confira o CPF informado no pagamento.',
    cc_rejected_insufficient_amount: 'O banco não autorizou a compra por limite ou saldo insuficiente. Confira com o emissor do cartão.',
    cc_rejected_call_for_authorize: 'O banco emissor precisa autorizar esta compra. Entre em contato com o banco ou tente outro cartão.',
    cc_rejected_card_disabled: 'Este cartão está bloqueado ou desabilitado para compras. Fale com o banco emissor ou tente outro cartão.',
    cc_rejected_card_expired: 'Este cartão está vencido. Confira a validade ou tente outro cartão.',
    cc_rejected_max_attempts: 'O limite de tentativas deste cartão foi atingido. Aguarde ou tente outro cartão.',
    cc_rejected_high_risk: 'O pagamento não foi autorizado pela validação de segurança. Tente outro cartão ou fale com o banco emissor.',
    cc_rejected_duplicated_payment: 'O provedor identificou uma tentativa duplicada. Aguarde alguns minutos antes de tentar novamente.',
    cc_rejected_invalid_installments: 'O parcelamento selecionado não foi autorizado. Atualize as parcelas e tente novamente.',
    cc_rejected_card_type_not_allowed: 'Este tipo de cartão não é aceito para esta compra. Tente outro cartão.',
    cc_rejected_other_reason: 'O banco emissor não autorizou o pagamento. Confira os dados ou tente outro cartão.',
    pending_review_manual: 'O pagamento está em análise. Aguarde a atualização do status antes de tentar novamente.',
    pending_contingency: 'O pagamento está passando por uma validação de segurança. Aguarde a atualização do status.',
    pending_waiting_payment: 'Aguardando a confirmação do pagamento pelo provedor.'
};

const GENERIC_STATUS_MESSAGES = {
    approved: 'Pagamento aprovado.',
    pending: 'O pagamento está pendente. Aguarde a atualização antes de tentar novamente.',
    in_process: 'O pagamento está em processamento. Aguarde a atualização antes de tentar novamente.',
    authorized: 'O pagamento foi autorizado e está aguardando confirmação.',
    rejected: 'O pagamento foi recusado pelo banco emissor. Confira os dados ou tente outro cartão.',
    cancelled: 'Esta tentativa de pagamento foi cancelada. Você pode iniciar uma nova tentativa.',
    refunded: 'O pagamento foi estornado.',
    refund_pending: 'O estorno está em processamento. Não faça outro pagamento enquanto ele não for confirmado.',
    amount_mismatch: 'O valor confirmado pelo provedor divergiu do esperado. A matrícula não foi liberada; contate o suporte.',
    not_current_payment: 'Esta cobrança não está mais vinculada à inscrição. Atualize a página ou contate o suporte.'
};

export function normalizePaymentStatusDetail(value) {
    if (typeof value !== 'string') return null;
    const detail = value.trim();
    return /^[a-zA-Z0-9_.-]{1,80}$/.test(detail) ? detail : null;
}

export function getPaymentStatusMessage(status, statusDetail) {
    const normalizedDetail = normalizePaymentStatusDetail(statusDetail);
    return PAYMENT_DETAIL_MESSAGES[normalizedDetail] ||
        GENERIC_STATUS_MESSAGES[status] ||
        'Não foi possível confirmar o estado do pagamento. Aguarde ou contate o suporte antes de tentar novamente.';
}