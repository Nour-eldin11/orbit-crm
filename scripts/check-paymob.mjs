import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {verifyTransaction} from '../lib/paymob.ts';

const secret='integration-test-hmac-secret';
const obj={amount_cents:500000,created_at:'2026-12-08T12:00:00Z',currency:'EGP',error_occured:false,
  has_parent_transaction:false,id:123,integration_id:456,is_3d_secure:true,is_auth:false,
  is_capture:false,is_refunded:false,is_standalone_payment:true,is_voided:false,
  order:{id:789},owner:321,pending:false,source_data:{pan:'1234',sub_type:'Visa',type:'card'},success:true};
const signed=[obj.amount_cents,obj.created_at,obj.currency,obj.error_occured,obj.has_parent_transaction,
  obj.id,obj.integration_id,obj.is_3d_secure,obj.is_auth,obj.is_capture,obj.is_refunded,
  obj.is_standalone_payment,obj.is_voided,obj.order.id,obj.owner,obj.pending,
  obj.source_data.pan,obj.source_data.sub_type,obj.source_data.type,obj.success].map(String).join('');
const hmac=createHmac('sha512',secret).update(signed).digest('hex');
assert.equal(verifyTransaction(obj,hmac,secret),true);
assert.equal(verifyTransaction({...obj,amount_cents:800000},hmac,secret),false);
assert.equal(verifyTransaction({...obj,order:{id:999}},hmac,secret),false);
assert.equal(verifyTransaction(obj,'not-a-signature',secret),false);
assert.equal(verifyTransaction({...obj,source_data:{}},hmac,secret),false);
process.stdout.write('Paymob HMAC checks passed.\n');
