-- Part B Phase 1: Idempotent Fee Demand & Installment Engine + Payroll LOP Automation

CREATE TABLE IF NOT EXISTS public.fee_demands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  school_id uuid NOT NULL REFERENCES public.schools(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  fee_structure_id uuid NOT NULL REFERENCES public.fee_structures(id) ON DELETE CASCADE,
  billing_period text NOT NULL DEFAULT 'Term 2',
  base_amount_inr numeric(12,2) NOT NULL CHECK (base_amount_inr >= 0),
  concession_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (concession_inr >= 0),
  late_fee_inr numeric(12,2) NOT NULL DEFAULT 0 CHECK (late_fee_inr >= 0),
  net_demand_inr numeric(12,2) NOT NULL CHECK (net_demand_inr >= 0),
  due_date date NOT NULL,
  status text NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Partial', 'Paid', 'Waived')),
  created_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS fee_demands_uniq
  ON public.fee_demands (school_id, student_id, fee_structure_id, billing_period);

CREATE INDEX IF NOT EXISTS fee_demands_school_stu_idx
  ON public.fee_demands (school_id, student_id, status, due_date);

ALTER TABLE public.payroll_slips
  ADD COLUMN IF NOT EXISTS lop_days numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS lop_deduction_inr numeric(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS working_days integer NOT NULL DEFAULT 26;

CREATE OR REPLACE TRIGGER fee_demands_audit
  AFTER INSERT OR UPDATE OR DELETE ON public.fee_demands
  FOR EACH ROW EXECUTE FUNCTION private.audit_row_change('fees');

ALTER TABLE public.fee_demands ENABLE ROW LEVEL SECURITY;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.fee_demands TO authenticated;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='fee_demands' AND policyname='fee_demands_tenant_select') THEN
    CREATE POLICY fee_demands_tenant_select ON public.fee_demands FOR SELECT TO authenticated
      USING (school_id = (SELECT private.current_school_id()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='fee_demands' AND policyname='fee_demands_tenant_insert') THEN
    CREATE POLICY fee_demands_tenant_insert ON public.fee_demands FOR INSERT TO authenticated
      WITH CHECK (school_id = (SELECT private.current_school_id()) AND (SELECT private.school_allows_write()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='fee_demands' AND policyname='fee_demands_tenant_update') THEN
    CREATE POLICY fee_demands_tenant_update ON public.fee_demands FOR UPDATE TO authenticated
      USING (school_id = (SELECT private.current_school_id()) AND (SELECT private.school_allows_write()))
      WITH CHECK (school_id = (SELECT private.current_school_id()) AND (SELECT private.school_allows_write()));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename='fee_demands' AND policyname='fee_demands_tenant_delete') THEN
    CREATE POLICY fee_demands_tenant_delete ON public.fee_demands FOR DELETE TO authenticated
      USING (school_id = (SELECT private.current_school_id()) AND ((SELECT private.is_admin()) OR (SELECT private.is_staff_or_admin())) AND (SELECT private.school_allows_write()));
  END IF;
END;
$$;
