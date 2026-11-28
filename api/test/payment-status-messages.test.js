import assert from 'node:assert/strict';
import test from 'node:test';
import {
    getPaymentStatusMessage,
    normalizePaymentStatusDetail
} from '../src/utils/paymentStatusMessages.js';

test('maps known card rejection details to actionable messages', () => {
    assert.match(
        getPaymentStatusMessage('rejected', 'cc_rejected_insufficient_amount'),
        /limite ou saldo insuficiente/
    );
    assert.match(
        getPaymentStatusMessage('rejected', 'cc_rejected_bad_filled_security_code'),
        /código de segurança/
    );
});

test('uses a safe generic message for unknown provider details', () => {
    assert.equal(
        getPaymentStatusMessage('rejected', 'provider_private_detail'),
        'O pagamento foi recusado pelo banco emissor. Confira os dados ou tente outro cartão.'
    );
    assert.equal(normalizePaymentStatusDetail('raw detail with spaces'), null);
});

test('provides customer-facing messages for pending and refund states', () => {
    assert.match(getPaymentStatusMessage('pending', 'pending_review_manual'), /em análise/);
    assert.match(getPaymentStatusMessage('refund_pending'), /Não faça outro pagamento/);
});