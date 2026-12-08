import {createHmac,timingSafeEqual} from 'node:crypto';

type RecordValue=Record<string,unknown>;
const asRecord=(value:unknown):RecordValue=>value!==null&&typeof value==='object'&&!Array.isArray(value)?value as RecordValue:{};

// Paymob's transaction processed callback signs these 20 values in this order.
export function verifyTransaction(payload:unknown,hmac:string,secret:string){
  const obj=asRecord(payload);
  const order=asRecord(obj.order);
  const source=asRecord(obj.source_data);
  const fields=[obj.amount_cents,obj.created_at,obj.currency,obj.error_occured,
    obj.has_parent_transaction,obj.id,obj.integration_id,obj.is_3d_secure,
    obj.is_auth,obj.is_capture,obj.is_refunded,obj.is_standalone_payment,
    obj.is_voided,order.id,obj.owner,obj.pending,source.pan,source.sub_type,
    source.type,obj.success];
  if(!/^[a-f0-9]{128}$/i.test(hmac)||fields.some(value=>value===undefined||value===null))return false;
  const calculated=createHmac('sha512',secret).update(fields.map(String).join('')).digest('hex');
  const expected=Buffer.from(calculated,'hex');
  const actual=Buffer.from(hmac,'hex');
  return expected.length===actual.length&&timingSafeEqual(expected,actual);
}
