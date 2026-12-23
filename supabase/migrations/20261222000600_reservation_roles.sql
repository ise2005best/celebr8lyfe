-- M2 reservations (R-01, R-02): the reservation manager's role, and the waiter's alert for a booking on their table.
-- On their own because a new enum value can't be used in the transaction that adds it (migration 20261222000700).
alter type public.staff_role add value if not exists 'reservation_manager';
alter type public.alert_type add value if not exists 'reservation';
