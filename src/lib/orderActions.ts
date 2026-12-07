import { supabase } from './supabase';
import { OrderStatus } from './types';

// Every merchant status change goes through here. Two writes have to happen
// together — the order's own status, and a row in order_status_history that
// the customer's tracking screen reads to draw its stepper. Doing this in
// one place means the dashboard, the order list and the order detail screen
// can never drift into updating one table but not the other.
/** Who moved it. The customer's tracking stepper prints this, and "the shop
 *  marked it on the way" is a different sentence from "your delivery partner
 *  picked it up" — so the caller says which it was rather than every row
 *  claiming to be the shop. */
export type StatusActor = 'shop' | 'rider' | 'customer' | 'system';

export async function setOrderStatus(
  orderId: string,
  next: OrderStatus,
  changedBy: StatusActor = 'shop'
): Promise<string | null> {
  const { error } = await supabase.from('orders').update({ status: next }).eq('id', orderId);
  if (error) return error.message;

  const { error: historyError } = await supabase.from('order_status_history').insert({
    order_id: orderId,
    status: next,
    changed_by: changedBy,
  });
  // The order itself moved, so this is not worth failing the action over —
  // but it does mean the customer's stepper is missing a step, so log it.
  if (historyError) {
    console.error('[orderActions] status history insert failed:', historyError.message);
  }
  return null;
}

// What the shop can do next, given where the order is now. Returning null
// means "nothing for the merchant to do here" — the rider or the customer
// owns the next move.
export const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  placed: 'confirmed',
  confirmed: 'preparing',
  preparing: 'ready_for_pickup',
  ready_for_pickup: 'picked_up',
  picked_up: 'delivered',
};
