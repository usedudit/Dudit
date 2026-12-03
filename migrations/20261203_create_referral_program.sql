-- ============================================================================
-- Programa Híbrido de Indique e Ganhe (Afiliados Dudit)
-- - Indicado: ganha 15 dias grátis no primeiro plano pago (MP free_trial)
-- - Indicador: ganha 20% recorrente a cada mensalidade paga do indicado
-- - Pagamento: controle manual no painel admin (/ddt-admin/indicacoes)
-- ============================================================================

-- 1. Perfil de indicação de cada usuário (código único + chave Pix para repasse)
CREATE TABLE IF NOT EXISTS public.referral_profiles (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text NOT NULL UNIQUE,
  pix_key text,
  pix_key_type text CHECK (pix_key_type IS NULL OR pix_key_type IN ('cpf', 'cnpj', 'email', 'phone', 'random')),
  commission_rate numeric(5,4) NOT NULL DEFAULT 0.2000 CHECK (commission_rate >= 0 AND commission_rate <= 0.5000),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_profiles_code_upper
  ON public.referral_profiles (upper(referral_code));

-- 2. Vínculo de indicação (1 parceiro pode ter no máximo 1 indicador)
CREATE TABLE IF NOT EXISTS public.partner_referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  referred_partner_id uuid NOT NULL UNIQUE REFERENCES public.partners(id) ON DELETE CASCADE,
  referred_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referral_code text NOT NULL,
  trial_applied_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chk_partner_referrals_no_self CHECK (referrer_user_id <> referred_user_id)
);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_referrer_user_id
  ON public.partner_referrals (referrer_user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_partner_referrals_referred_user_id
  ON public.partner_referrals (referred_user_id);

-- 3. Ledger de comissões recorrentes por mensalidade paga (idempotente por billing_purchase_id)
CREATE TABLE IF NOT EXISTS public.referral_commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referral_id uuid NOT NULL REFERENCES public.partner_referrals(id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE RESTRICT,
  referred_partner_id uuid NOT NULL REFERENCES public.partners(id) ON DELETE CASCADE,
  billing_purchase_id uuid NOT NULL UNIQUE REFERENCES public.billing_purchases(id) ON DELETE CASCADE,
  subscription_id uuid REFERENCES public.subscriptions(id) ON DELETE SET NULL,
  plan_slug text,
  plan_name text,
  cycle_key text,
  gross_amount numeric(12,2) NOT NULL CHECK (gross_amount >= 0),
  commission_rate numeric(5,4) NOT NULL DEFAULT 0.2000 CHECK (commission_rate >= 0 AND commission_rate <= 0.5000),
  commission_amount numeric(12,2) NOT NULL CHECK (commission_amount >= 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'cancelled')),
  paid_at timestamptz,
  paid_by_admin_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  payout_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_referrer_status
  ON public.referral_commissions (referrer_user_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_status_created
  ON public.referral_commissions (status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_referred_partner
  ON public.referral_commissions (referred_partner_id);

CREATE INDEX IF NOT EXISTS idx_referral_commissions_referral_id
  ON public.referral_commissions (referral_id);

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.referral_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.partner_referrals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.referral_commissions ENABLE ROW LEVEL SECURITY;

-- Usuários podem visualizar seu próprio perfil de indicação
DROP POLICY IF EXISTS "Users can view own referral profile" ON public.referral_profiles;
CREATE POLICY "Users can view own referral profile"
  ON public.referral_profiles
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = user_id);

-- Usuários podem visualizar parceiros que eles mesmos indicaram
DROP POLICY IF EXISTS "Referrers can view own referrals" ON public.partner_referrals;
CREATE POLICY "Referrers can view own referrals"
  ON public.partner_referrals
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = referrer_user_id);

-- Usuários podem visualizar suas próprias comissões
DROP POLICY IF EXISTS "Referrers can view own commissions" ON public.referral_commissions;
CREATE POLICY "Referrers can view own commissions"
  ON public.referral_commissions
  FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = referrer_user_id);
